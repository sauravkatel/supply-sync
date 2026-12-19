"use client";

import { Label } from "@/components/ui/label";
import type { MovementType, StockMovement } from "@repo/api-contract";
import { Badge } from "@/components/ds/badge";
import { Button } from "@/components/ds/button";
import { Card } from "@/components/ds/card";
import { DataTable, type Column } from "@/components/ds/data-table";
import { Input, Select } from "@/components/ds/input";
import { useState } from "react";
import { LoadError } from "../../components/load-error";
import { Screen } from "../../components/screen";
import { api } from "../../lib/api";
import { when } from "../../lib/fmt";
import { cn } from "@/lib/utils";
import { errMsg, useLoad } from "../../lib/use-load";
import { Notice } from "@/components/ds/notice";


function Body() {
  const products = useLoad(api.products);
  const moves = useLoad(api.movements);
  const sku = new Map((products.data?.items ?? []).map((p) => [p.id, p.sku]));
  const cols: Column<StockMovement>[] = [
    { key: "t", header: "When", sort: (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp), render: (m) => when(m.timestamp) },
    { key: "p", header: "Product", render: (m) => <><strong>{m.product_name}</strong><div className="text-xs text-muted-foreground">{sku.get(m.product_id) ?? ""}</div></> },
    { key: "ty", header: "Type", render: (m) => <Badge tone={m.movement_type === "IN" ? "ok" : m.movement_type === "OUT" ? "warn" : "info"}>{m.movement_type}</Badge> },
    {
      key: "q", header: "Qty", sort: (a, b) => a.quantity - b.quantity,
      render: (m) => <span className={cn("font-medium tabular-nums", m.movement_type === "IN" && "text-emerald-500", m.movement_type === "OUT" && "text-amber-500")}>{m.movement_type === "IN" ? "+" : m.movement_type === "OUT" ? "−" : ""}{m.quantity}</span>,
    },
    { key: "u", header: "By", render: (m) => m.user_name },
    { key: "n", header: "Note", render: (m) => <span className="text-muted-foreground">{m.note ?? "—"}</span> },
  ];
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>();
  const [pid, setPid] = useState("");
  const [type, setType] = useState<MovementType>("OUT");
  const [qty, setQty] = useState("");
  const [busy, setBusy] = useState(false);

  const product_id = pid || products.data?.items[0]?.id || "";
  const stock = products.data?.items.find((p) => p.id === product_id)?.current_stock;
  const n = Number(qty);
  const valid = qty !== "" && Number.isInteger(n) && (type === "ADJUSTMENT" ? n !== 0 : n > 0);
  const after = stock === undefined || !valid ? undefined : stock + (type === "OUT" ? -n : n);
  const hint =
    after === undefined
      ? type === "ADJUSTMENT" ? "Signed whole number, e.g. -3" : "Whole number, 1 or more"
      : after < 0 ? `Only ${stock} in stock` : `Stock after: ${after}`;

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!valid || (after !== undefined && after < 0)) {
      setMsg({ text: after !== undefined && after < 0 ? hint : "Enter a valid quantity.", bad: true });
      return;
    }
    const form = e.currentTarget;
    const note = String(new FormData(form).get("note") ?? "") || undefined;
    const t0 = Date.now();
    setBusy(true);
    try {
      await api.createMovement({ product_id, movement_type: type, quantity: n, note });
      const auto = (await api.orders()).items.find((o) => o.product_id === product_id && o.is_automatic && Date.parse(o.created_at) >= t0 - 1000);
      setMsg({ text: auto ? `Recorded. Stock hit the minimum: reorder request for ${auto.quantity} created automatically.` : "Recorded." });
      form.reset();
      setQty("");
      await Promise.all([products.reload(), moves.reload()]);
    } catch (x) {
      setMsg({ text: errMsg(x), bad: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <LoadError error={products.error ?? moves.error} retry={() => { void products.reload(); void moves.reload(); }} />
      <Card title="Record movement">
        <form onSubmit={submit} onChange={() => setMsg(undefined)} className="flex flex-col gap-3">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] items-start gap-3.5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,.8fr)_minmax(0,1.2fr)_auto]">
            <Select label="Product" value={product_id} onValueChange={setPid} options={products.data?.items.map((p) => ({ value: p.id, label: `${p.name} (${p.current_stock} in stock)` })) ?? []} />
            <Select
              label="Type"
              value={type}
              onValueChange={(v) => setType(v as MovementType)}
              options={[
                { value: "IN", label: "IN (stock received)" },
                { value: "OUT", label: "OUT (sale / use)" },
                { value: "ADJUSTMENT", label: "ADJUSTMENT (signed, e.g. -3)" },
              ]}
            />
            <Input label="Quantity" type="number" step={1} value={qty} onChange={(e) => setQty(e.target.value)} placeholder="Whole number" hint={after === undefined ? undefined : hint} required />
            <Input label="Note" name="note" placeholder="Optional" />
            <div className="flex flex-col gap-1.5">
              <Label aria-hidden className="invisible">.</Label>
              <Button type="submit" className="h-10 px-8" disabled={busy}>{busy ? "Recording..." : "Record"}</Button>
            </div>
          </div>
          {msg ? <Notice bad={msg.bad}>{msg.text}</Notice> : null}
        </form>
      </Card>
      <Card flush title="History">
        <DataTable columns={cols} rows={moves.data?.items ?? []} rowKey={(m) => m.id} loading={moves.loading} empty="No movements yet." searchBy={(m) => `${m.product_name} ${m.user_name} ${m.note ?? ""}`} />
      </Card>
    </>
  );
}

export default function Movements() {
  return (
    <Screen href="/movements" title="Stock movements" subtitle="A sale that drops stock to the minimum creates a reorder request.">
      {() => <Body />}
    </Screen>
  );
}
