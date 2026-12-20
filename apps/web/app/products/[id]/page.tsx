"use client";

import type { Order, StockMovement } from "@repo/api-contract";
import { useParams } from "next/navigation";
import { useCallback } from "react";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ds/badge";
import { Card } from "@/components/ds/card";
import { DataTable, type Column } from "@/components/ds/data-table";
import { StatStrip } from "@/components/ds/stat-card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { LoadError } from "../../../components/load-error";
import { Screen } from "../../../components/screen";
import { api } from "../../../lib/api";
import { money, orderBy, orderTone, when } from "../../../lib/fmt";
import { useLoad } from "../../../lib/use-load";

const DAY = 864e5;
const cfg = { stock: { label: "Stock", color: "var(--chart-1)" } } satisfies ChartConfig;
const short = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" });
const delta = (m: StockMovement) => (m.movement_type === "OUT" ? -m.quantity : m.quantity);

const mcols: Column<StockMovement>[] = [
  { key: "t", header: "When", render: (m) => when(m.timestamp) },
  { key: "ty", header: "Type", render: (m) => <Badge tone={m.movement_type === "IN" ? "ok" : m.movement_type === "OUT" ? "warn" : "info"}>{m.movement_type}</Badge> },
  { key: "q", header: "Qty", numeric: true, render: (m) => (delta(m) > 0 ? "+" : "−") + Math.abs(delta(m)) },
  { key: "u", header: "By", render: (m) => m.user_name },
];
const ocols: Column<Order>[] = [
  { key: "t", header: "Created", render: (o) => when(o.created_at) },
  { key: "q", header: "Qty", numeric: true, render: (o) => `${o.received_quantity}/${o.quantity}` },
  { key: "s", header: "Status", render: (o) => <Badge tone={orderTone[o.status]}>{o.status}</Badge> },
  { key: "b", header: "By", render: (o) => orderBy(o) },
];

function Body({ id }: { id: string }) {
  const loadProduct = useCallback(() => api.product(id), [id]);
  const loadMovements = useCallback(() => api.movements(id), [id]);
  const loadOrders = useCallback(() => api.orders(id), [id]);
  const product = useLoad(loadProduct);
  const moves = useLoad(loadMovements);
  const orders = useLoad(loadOrders);
  const p = product.data;
  const ms = (moves.data?.items ?? []).filter((m) => m.product_id === id).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const os = (orders.data?.items ?? []).filter((o) => o.product_id === id);
  const err = product.error ?? moves.error ?? orders.error;

  let series: { date: string; stock: number }[] = [];
  if (p) {
    const today = Math.floor(Date.now() / DAY) * DAY;
    series = Array.from({ length: 30 }, (_, i) => {
      const end = today - (29 - i) * DAY + DAY;
      const after = ms.filter((m) => Date.parse(m.timestamp) >= end).reduce((s, m) => s + delta(m), 0);
      return { date: new Date(end - DAY).toISOString().slice(0, 10), stock: p.current_stock - after };
    });
  }
  const low = !!p && p.current_stock <= p.minimum_stock;

  return (
    <>
      <LoadError error={err} retry={() => { void product.reload(); void moves.reload(); void orders.reload(); }} />
      {product.data === undefined && !product.loading && !product.error ? <p className="text-sm text-muted-foreground">Product not found. <a className="underline" href="/products">Back to products</a></p> : null}
      {p ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <a href="/products" className="text-sm text-muted-foreground hover:text-foreground">← Products</a>
            <h2 className="text-xl font-semibold">{p.name}</h2>
            <span className="text-sm text-muted-foreground">{p.sku} · {p.unit} · {p.supplier_name}</span>
            {low ? <Badge tone="bad">Low stock</Badge> : null}
          </div>
          <StatStrip items={[
            { label: "In stock", value: String(p.current_stock), alert: low },
            { label: "Minimum", value: String(p.minimum_stock) },
            { label: "Target", value: String(p.target_stock) },
            { label: "Stock value", value: money(p.current_stock * p.unit_cost), hint: `${money(p.unit_cost)} per unit` },
          ]} />
          <Card title="Stock level, last 30 days">
            <ChartContainer config={cfg} className="aspect-auto h-56 w-full">
              <AreaChart data={series} margin={{ left: 0, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="fill-stock" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-stock)" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="var(--color-stock)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} tickFormatter={short} />
                <YAxis tickLine={false} axisLine={false} width={36} allowDecimals={false} />
                <ChartTooltip content={<ChartTooltipContent indicator="dot" labelFormatter={(v) => short(String(v))} />} />
                <Area dataKey="stock" type="stepAfter" stroke="var(--color-stock)" strokeWidth={2} fill="url(#fill-stock)" />
              </AreaChart>
            </ChartContainer>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card flush title="Recent movements">
              <DataTable columns={mcols} rows={ms.slice(0, 10)} rowKey={(m) => m.id} loading={moves.loading} empty="No movements." />
            </Card>
            <Card flush title="Orders">
              <DataTable columns={ocols} rows={os} rowKey={(o) => o.id} loading={orders.loading} empty="No orders." />
            </Card>
          </div>
        </>
      ) : null}
    </>
  );
}

export default function ProductPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <Screen href="/products" title="Product details">
      {() => <Body id={id} />}
    </Screen>
  );
}
