"use client";

import type { Order, Role, User } from "@repo/api-contract";
import { Badge } from "@/components/ds/badge";
import { Button } from "@/components/ds/button";
import { Card } from "@/components/ds/card";
import { DataTable, type Column } from "@/components/ds/data-table";
import { Input, Select } from "@/components/ds/input";
import { useState } from "react";
import { LoadError } from "../../components/load-error";
import { Screen } from "../../components/screen";
import { api } from "../../lib/api";
import { orderTone, when } from "../../lib/fmt";
import { errMsg, useLoad } from "../../lib/use-load";
import { Notice } from "@/components/ds/notice";

const MGR: Role[] = ["Admin", "Manager"];
type Panel = { kind: "reject" | "receive"; o: Order };

function Body({ user }: { user: User }) {
  const orders = useLoad(api.orders);
  const products = useLoad(api.products);
  const [panel, setPanel] = useState<Panel>();
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>();
  const isMgr = MGR.includes(user.role);

  const run = async (fn: () => Promise<string | void>) => {
    try {
      const text = await fn();
      setMsg(text ? { text } : undefined);
      setPanel(undefined);
      await orders.reload();
    } catch (x) {
      setMsg({ text: errMsg(x), bad: true });
    }
  };

  const confirm = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!panel) return;
    const f = new FormData(e.currentTarget);
    if (panel.kind === "reject")
      void run(async () => {
        await api.reject(panel.o.id, String(f.get("note") ?? "") || undefined);
      });
    else
      void run(async () => {
        const r = await api.receive(panel.o.id, { received_quantity: Number(f.get("qty")) });
        return r.shortfall > 0
          ? `Received ${r.order.received_quantity} of ${r.order.quantity}. Shortfall of ${r.shortfall} recorded. Stock now ${r.current_stock}.`
          : `Received in full. Stock now ${r.current_stock}.`;
      });
  };

  const create = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    void run(async () => {
      await api.createOrder({ product_id: String(f.get("product_id")), quantity: Number(f.get("quantity")) });
      form.reset();
    });
  };

  const cols: Column<Order>[] = [
    { key: "p", header: "Product", render: (o) => <><strong>{o.product_name}</strong><div className="text-xs text-muted-foreground">{o.supplier_name}</div></> },
    { key: "q", header: "Ordered", numeric: true, render: (o) => o.quantity },
    { key: "r", header: "Received", numeric: true, render: (o) => (o.received_at ? o.received_quantity : "—") },
    {
      key: "s", header: "Status",
      render: (o) => (
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={orderTone[o.status]}>{o.status}</Badge>
          {o.is_automatic ? <Badge tone="info">Auto</Badge> : null}
          {o.status === "Partially Received" ? <Badge tone="bad">Short {o.quantity - o.received_quantity}</Badge> : null}
          {o.rejection_note ? <span className="text-xs text-muted-foreground">{o.rejection_note}</span> : null}
        </div>
      ),
    },
    { key: "c", header: "Created", render: (o) => <>{o.created_by}<div className="text-xs text-muted-foreground">{when(o.created_at)}</div></> },
    {
      key: "a", header: "",
      render: (o) => (
        <span className="inline-flex flex-wrap gap-2">
          {isMgr && o.status === "Pending" ? <><Button size="sm" onClick={() => void run(async () => { await api.approve(o.id); })}>Approve</Button><Button size="sm" variant="danger" onClick={() => setPanel({ kind: "reject", o })}>Reject</Button></> : null}
          {!isMgr && o.status === "Pending" ? <span className="text-xs text-muted-foreground">Needs manager approval</span> : null}
          {isMgr && o.status === "Approved" ? <Button size="sm" onClick={() => void run(async () => { await api.markOrdered(o.id); })}>Mark ordered</Button> : null}
          {o.status === "Ordered" ? <Button size="sm" onClick={() => setPanel({ kind: "receive", o })}>Receive</Button> : null}
          {isMgr && ["Pending", "Approved", "Ordered"].includes(o.status) ? <Button size="sm" variant="ghost" onClick={() => void run(async () => { await api.cancel(o.id); })}>Cancel</Button> : null}
        </span>
      ),
    },
  ];

  return (
    <>
      <LoadError error={orders.error ?? products.error} retry={() => { void orders.reload(); void products.reload(); }} />
      {msg ? <Notice bad={msg.bad}>{msg.text}</Notice> : null}
      {panel ? (
        <Card title={panel.kind === "reject" ? `Reject ${panel.o.product_name}` : `Receive ${panel.o.product_name} (ordered ${panel.o.quantity})`}>
          <form key={panel.o.id + panel.kind} onSubmit={confirm} className="grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] items-end gap-3.5">
            {panel.kind === "reject" ? <Input label="Note (optional)" name="note" /> : <Input label="Quantity received" name="qty" type="number" min={1} max={panel.o.quantity} defaultValue={panel.o.quantity} required />}
            <span className="inline-flex flex-wrap gap-2">
              <Button type="submit">Confirm</Button>
              <Button variant="secondary" onClick={() => setPanel(undefined)}>Cancel</Button>
            </span>
          </form>
        </Card>
      ) : null}
      <Card title="New reorder request">
        <form onSubmit={create} className="grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] items-end gap-3.5">
          <Select label="Product" name="product_id" required options={products.data?.items.map((p) => ({ value: p.id, label: p.name })) ?? []} />
          <Input label="Quantity" name="quantity" type="number" min={1} required />
          <Button type="submit">Create request</Button>
        </form>
      </Card>
      <Card flush title="All orders">
        <DataTable columns={cols} rows={orders.data?.items ?? []} rowKey={(o) => o.id} loading={orders.loading} empty="No reorder requests yet." />
      </Card>
    </>
  );
}

export default function Orders() {
  return (
    <Screen href="/orders" title="Orders" subtitle="Pending, approve, order, receive. Short deliveries are flagged.">
      {(user) => <Body user={user} />}
    </Screen>
  );
}
