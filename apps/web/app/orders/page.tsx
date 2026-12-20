"use client";

import type { Order, Role, User } from "@repo/api-contract";
import { Badge } from "@/components/ds/badge";
import { Button } from "@/components/ds/button";
import { Card } from "@/components/ds/card";
import { DataTable, type Column } from "@/components/ds/data-table";
import { Input, Select } from "@/components/ds/input";
import { DotsThree } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LoadError } from "../../components/load-error";
import { Screen } from "../../components/screen";
import { api } from "../../lib/api";
import { orderBy, orderTone, when } from "../../lib/fmt";
import { formError } from "../../lib/validate";
import { errMsg, useLoad } from "../../lib/use-load";
import { Notice } from "@/components/ds/notice";

const MGR: Role[] = ["Admin", "Manager"];
type Panel = { kind: "reject" | "receive"; o: Order };

function Body({ user }: { user: User }) {
  const orders = useLoad(api.orders);
  const products = useLoad(api.products);
  const [panel, setPanel] = useState<Panel>();
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState("all");
  useEffect(() => {
    const open = () => {
      if (location.hash !== "#new") return;
      history.replaceState(null, "", location.pathname);
      setCreating(true);
    };
    open();
    addEventListener("hashchange", open);
    return () => removeEventListener("hashchange", open);
  }, []);
  const [ferr, setFerr] = useState<string>();
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>();
  useEffect(() => setFerr(undefined), [panel, creating]);
  const isMgr = MGR.includes(user.role);

  const run = async (fn: () => Promise<string | void>) => {
    try {
      const text = await fn();
      setMsg(text ? { text } : undefined);
      setPanel(undefined);
      setCreating(false);
      await orders.reload();
    } catch (x) {
      setMsg({ text: errMsg(x), bad: true });
    }
  };

  const confirm = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!panel) return;
    const bad = formError(e.currentTarget);
    if (bad) return setFerr(bad);
    setFerr(undefined);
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
    const bad = formError(form);
    if (bad) return setFerr(bad);
    setFerr(undefined);
    const f = new FormData(form);
    void run(async () => {
      await api.createOrder({ product_id: String(f.get("product_id")), quantity: Number(f.get("quantity")) });
      form.reset();
    });
  };

  const OPEN = ["Approved", "Ordered", "Partially Received"];
  const inView = (o: Order) => view === "all" || (view === "open" ? OPEN.includes(o.status) : view === "closed" ? o.status !== "Pending" && !OPEN.includes(o.status) : o.status === view);
  const all = orders.data?.items ?? [];
  const count = (v: string) => all.filter((o) => v === "all" || (v === "open" ? OPEN.includes(o.status) : v === "closed" ? o.status !== "Pending" && !OPEN.includes(o.status) : o.status === v)).length;
  const who = orderBy;
  const go = (fn: () => Promise<unknown>) => void run(async () => { await fn(); });
  const actions = (o: Order) => {
    const menu: { label: string; fn: () => void }[] = [];
    let main: { label: string; fn: () => void } | undefined;
    if (isMgr && o.status === "Pending") {
      main = { label: "Approve", fn: () => go(() => api.approve(o.id)) };
      menu.push({ label: "Reject", fn: () => setPanel({ kind: "reject", o }) });
    } else if (isMgr && o.status === "Approved") main = { label: "Mark ordered", fn: () => go(() => api.markOrdered(o.id)) };
    else if (["Ordered", "Partially Received"].includes(o.status)) main = { label: "Receive", fn: () => setPanel({ kind: "receive", o }) };
    if (isMgr && ["Pending", "Approved", "Ordered"].includes(o.status)) menu.push({ label: "Cancel order", fn: () => go(() => api.cancel(o.id)) });
    return { main, menu };
  };
  const actionCell = (o: Order) => {
    const { main, menu } = actions(o);
    if (!isMgr && o.status === "Pending") return <span className="block text-right text-xs text-muted-foreground">Needs manager approval</span>;
    if (!main && !menu.length) return <span className="block text-right text-xs text-muted-foreground">—</span>;
    return (
      <span className="flex items-center justify-end gap-1.5 whitespace-nowrap">
        {main ? <Button size="sm" className="min-w-28" onClick={main.fn}>{main.label}</Button> : null}
        {menu.length ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button size="sm" variant="ghost" aria-label="More actions" className="size-8 px-0"><DotsThree className="size-5" weight="bold" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {menu.map((m) => <DropdownMenuItem key={m.label} onSelect={m.fn}>{m.label}</DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : <span className="size-8" aria-hidden />}
      </span>
    );
  };
  const card = (o: Order) => (
    <div className="flex flex-col gap-3 px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <strong className="block truncate">{o.product_name}</strong>
          <div className="truncate text-xs text-muted-foreground">{o.supplier_name}</div>
        </div>
        <Badge tone={orderTone[o.status]}>{o.status}</Badge>
      </div>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="flex items-center gap-1.5 tabular-nums">
          {o.received_quantity > 0 ? `${o.received_quantity} of ${o.quantity} units` : `${o.quantity} units`}
          {o.status === "Partially Received" ? <Badge tone="bad">Short {o.quantity - o.received_quantity}</Badge> : null}
        </span>
        <span className="truncate text-xs text-muted-foreground">{who(o)}{o.is_automatic ? " · auto" : ""} · {when(o.created_at)}</span>
      </div>
      {o.rejection_note ? <span className="text-xs text-muted-foreground">{o.rejection_note}</span> : null}
      {actionCell(o)}
    </div>
  );
  const cols: Column<Order>[] = [
    { key: "p", header: "Product", sort: (a, b) => a.product_name.localeCompare(b.product_name), render: (o) => <><strong>{o.product_name}</strong><div className="text-xs text-muted-foreground">{o.supplier_name}</div></> },
    {
      key: "q", header: "Quantity", sort: (a, b) => a.quantity - b.quantity,
      render: (o) => (
        <div className="flex min-w-24 flex-col gap-1">
          <span className="tabular-nums">{o.received_quantity > 0 ? `${o.received_quantity} of ${o.quantity}` : o.quantity}</span>
          {o.received_quantity > 0 ? <div className="h-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-foreground/70" style={{ width: `${Math.min(100, (o.received_quantity / o.quantity) * 100)}%` }} /></div> : null}
        </div>
      ),
    },
    {
      key: "s", header: "Status",
      render: (o) => (
        <div className="flex flex-col items-start gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={orderTone[o.status]}>{o.status}</Badge>
            {o.status === "Partially Received" ? <Badge tone="bad">Short {o.quantity - o.received_quantity}</Badge> : null}
          </div>
          {o.rejection_note ? <span className="max-w-56 truncate text-xs text-muted-foreground" title={o.rejection_note}>{o.rejection_note}</span> : null}
        </div>
      ),
    },
    { key: "c", header: "Requested", sort: (a, b) => a.created_at.localeCompare(b.created_at), render: (o) => <>{who(o)}{o.is_automatic ? <span className="text-muted-foreground"> · auto</span> : null}<div className="text-xs text-muted-foreground">{when(o.created_at)}</div></> },
    { key: "a", header: "", render: actionCell },
  ];

  return (
    <>
      <LoadError error={orders.error ?? products.error} retry={() => { void orders.reload(); void products.reload(); }} />
      {msg ? <Notice bad={msg.bad}>{msg.text}</Notice> : null}
      <Dialog open={!!panel} onOpenChange={(o) => { if (!o) setPanel(undefined); }}>
        <DialogContent className="gap-5 rounded-2xl border-0 bg-popover p-7 shadow-2xl sm:max-w-md">
          {panel ? (
            <>
              <DialogHeader className="gap-1.5">
                <DialogTitle className="text-lg">{panel.kind === "reject" ? `Reject ${panel.o.product_name}` : `Receive ${panel.o.product_name}`}</DialogTitle>
              </DialogHeader>
              <form noValidate key={panel.o.id + panel.kind} onSubmit={confirm} className="flex flex-col gap-5">
                {ferr ? <Notice bad>{ferr}</Notice> : null}
                {panel.kind === "reject" ? <Input label="Note (optional)" name="note" /> : <Input label="Quantity received" hint={`${panel.o.quantity - panel.o.received_quantity} remaining`} name="qty" type="number" min={1} max={panel.o.quantity - panel.o.received_quantity} defaultValue={panel.o.quantity - panel.o.received_quantity} required />}
                <DialogFooter className="gap-2">
                  <Button type="button" variant="secondary" onClick={() => setPanel(undefined)}>Cancel</Button>
                  <Button type="submit">Confirm</Button>
                </DialogFooter>
              </form>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="gap-5 rounded-2xl border-0 bg-popover p-7 shadow-2xl sm:max-w-md">
          <DialogHeader className="gap-1.5">
            <DialogTitle className="text-lg">New reorder request</DialogTitle>
          </DialogHeader>
          <form noValidate onSubmit={create} className="flex flex-col gap-5">
            {ferr ? <Notice bad>{ferr}</Notice> : null}
            <Select label="Product" name="product_id" required options={products.data?.items.map((p) => ({ value: p.id, label: p.name })) ?? []} />
            <Input label="Quantity" name="quantity" type="number" min={1} required />
            <DialogFooter className="gap-2">
              <Button type="button" variant="secondary" onClick={() => setCreating(false)}>Cancel</Button>
              <Button type="submit">Create request</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Card flush title="Orders" action={<div className="flex flex-wrap items-center gap-3"><Tabs value={view} onValueChange={setView}><TabsList>{["all", "Pending", "open", "closed"].map((v) => <TabsTrigger key={v} value={v}>{v === "all" ? "All" : v[0]!.toUpperCase() + v.slice(1)} <span className="ml-1 text-muted-foreground tabular-nums">{count(v)}</span></TabsTrigger>)}</TabsList></Tabs><Button size="sm" onClick={() => setCreating(true)}>New reorder request</Button></div>}>
        <DataTable mobileCard={card} columns={cols} rows={all.filter(inView)} rowKey={(o) => o.id} searchBy={(o) => `${o.product_name} ${o.supplier_name} ${who(o)}`} loading={orders.loading} empty="No reorder requests yet." />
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
