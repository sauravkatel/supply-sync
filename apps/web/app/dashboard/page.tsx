"use client";

import type { BusinessSummary, StockMovement } from "@repo/api-contract";
import { ArrowRight } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { Badge } from "@/components/ds/badge";
import { Button } from "@/components/ds/button";
import { Card } from "@/components/ds/card";
import { DataTable, type Column } from "@/components/ds/data-table";
import { Notice } from "@/components/ds/notice";
import { StatStrip } from "@/components/ds/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MovementChart } from "../../components/movement-chart";
import { Screen } from "../../components/screen";
import { api } from "../../lib/api";
import { money, when } from "../../lib/fmt";
import { errMsg, useLoad } from "../../lib/use-load";

const cols: Column<StockMovement>[] = [
  { key: "t", header: "When", render: (m) => when(m.timestamp) },
  { key: "p", header: "Product", render: (m) => m.product_name },
  { key: "ty", header: "Type", render: (m) => <Badge tone={m.movement_type === "IN" ? "ok" : m.movement_type === "OUT" ? "warn" : "info"}>{m.movement_type}</Badge> },
  { key: "q", header: "Qty", numeric: true, render: (m) => m.quantity },
  { key: "u", header: "By", render: (m) => m.user_name },
];

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

function More({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground">
      {children}
      <ArrowRight className="size-3.5" />
    </a>
  );
}

function Wait() {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      <Skeleton className="h-72" />
      <div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-64 lg:col-span-2" /><Skeleton className="h-64" /></div>
    </>
  );
}

function Body() {
  const { data, error } = useLoad(api.dashboard);
  const products = useLoad(api.products);
  const [range, setRange] = useState("14");
  const [sum, setSum] = useState<BusinessSummary>();
  const [sumErr, setSumErr] = useState<string>();
  const gen = () => api.summary().then(setSum, (e: unknown) => setSumErr(errMsg(e)));

  if (error) return <Notice bad>{error}</Notice>;
  if (!data) return <Wait />;
  const n = products.data?.items.length;
  return (
    <>
      <StatStrip
        items={[
          { label: "Inventory value", value: money(data.total_inventory_value), hint: n === undefined ? undefined : `Across ${n} products` },
          { label: "Low-stock products", value: String(data.low_stock_count), alert: data.low_stock_count > 0, hint: data.low_stock_count > 0 ? "Need attention" : "All above minimum" },
          { label: "Pending approvals", value: String(data.pending_approval_count), hint: data.pending_approval_count > 0 ? "Waiting on a manager" : "Nothing waiting" },
          { label: "Delivery shortfalls", value: String(data.delivery_shortfall_count), alert: data.delivery_shortfall_count > 0, hint: data.delivery_shortfall_count > 0 ? "Received less than ordered" : "All deliveries complete" },
        ]}
      />
      <div className="grid gap-4">
        <Card
          title="Stock movement"
          description="Units received and used per day."
          action={
            <Tabs value={range} onValueChange={setRange}>
              <TabsList>
                <TabsTrigger value="7">7D</TabsTrigger>
                <TabsTrigger value="14">14D</TabsTrigger>
              </TabsList>
            </Tabs>
          }
        >
          <MovementChart data={data.movement_chart.slice(-Number(range))} />
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card flush className="lg:col-span-2" title="Recent stock movements" action={<More href="/movements">View all</More>}>
          <DataTable columns={cols} rows={data.recent_movements.slice(0, 6)} rowKey={(m) => m.id} />
        </Card>
        <Card title="Business summary" action={<Button size="sm" onClick={gen}>Generate</Button>}>
          {sumErr ? <Notice bad>{sumErr}</Notice> : null}
          {sum ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm leading-relaxed">{sum.summary}</p>
              <div className="flex flex-wrap gap-1.5">
                {sum.low_stock_products.map((p, i) => <Badge key={`${p.name}-${i}`} tone="bad">{p.name} {p.current_stock}/{p.minimum_stock}</Badge>)}
                {sum.pending_orders.map((o, i) => <Badge key={`${o.product_name}-${i}`} tone="warn">{o.product_name} x{o.quantity}</Badge>)}
                {sum.recent_shortfalls.map((s, i) => <Badge key={`${s.product_name}-${i}`} tone="bad">{s.product_name} short {s.shortfall_quantity}</Badge>)}
                {sum.top_moving_products.map((t, i) => <Badge key={`${t.product_name}-${i}`} tone="info">{t.product_name} {t.movement_quantity}</Badge>)}
              </div>
            </div>
          ) : (
            <span className="text-sm text-muted-foreground">Generate a briefing built from live data.</span>
          )}
        </Card>
      </div>
    </>
  );
}

export default function Dashboard() {
  return (
    <Screen href="/dashboard" title={(u) => `${greeting()}, ${u.name}.`} subtitle="Here's what's happening across your supply chain today.">
      {() => <Body />}
    </Screen>
  );
}
