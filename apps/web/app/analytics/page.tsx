"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Badge } from "@/components/ds/badge";
import { Button } from "@/components/ds/button";
import { Card } from "@/components/ds/card";
import { DataTable, type Column } from "@/components/ds/data-table";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { LoadError } from "../../components/load-error";
import { Screen } from "../../components/screen";
import { api } from "../../lib/api";
import { downloadCsv } from "../../lib/csv";
import { money } from "../../lib/fmt";
import type { Analytics } from "../../lib/sales";
import { useLoad } from "../../lib/use-load";

type Row = Analytics["products"][number];
const short = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" });
const k = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));
const rev = { revenue: { label: "Revenue", color: "var(--chart-1)" } } satisfies ChartConfig;

const cols: Column<Row>[] = [
  { key: "n", header: "Product", sort: (a, b) => a.name.localeCompare(b.name), render: (p) => <><strong>{p.name}</strong><div className="text-xs text-muted-foreground">{p.sku}</div></> },
  { key: "u", header: "Units sold", numeric: true, sort: (a, b) => a.units - b.units, render: (p) => p.units },
  { key: "r", header: "Revenue", numeric: true, sort: (a, b) => a.revenue - b.revenue, render: (p) => money(p.revenue) },
  { key: "t", header: "15-day trend", numeric: true, sort: (a, b) => a.trend - b.trend, render: (p) => <Badge tone={p.trend > 0 ? "ok" : p.trend < 0 ? "bad" : "info"}>{p.trend > 0 ? "+" : ""}{p.trend}%</Badge> },
];

function Ranked({ rows, color }: { rows: { name: string; sub?: string; value: number }[]; color: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-5">
      {rows.map((r) => (
        <li key={r.name} className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate text-sm font-medium">{r.name}{r.sub ? <span className="ml-2 text-xs font-normal text-muted-foreground">{r.sub}</span> : null}</span>
            <span className="shrink-0 text-sm tabular-nums">{money(r.value)}</span>
          </div>
          <div className="h-1.5 rounded-full bg-muted">
            <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-card p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function Body() {
  const { data: a, error, reload, loading } = useLoad(api.analytics);
  const top = (a?.products ?? []).slice(0, 6);
  return (
    <>
      <LoadError error={error} retry={() => void reload()} />
      {a ? (
        <>
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => downloadCsv("product-performance.csv", ["name", "sku", "units", "revenue", "trend_pct"], a.products.map((p) => [p.name, p.sku, p.units, p.revenue, p.trend]))}>Export products</Button>
            <Button size="sm" variant="secondary" onClick={() => downloadCsv("daily-revenue.csv", ["date", "revenue", "units"], a.revenue_by_day.map((d) => [d.date, d.revenue, d.units]))}>Export daily revenue</Button>
            <Button size="sm" variant="secondary" onClick={() => downloadCsv("top-customers.csv", ["customer", "spent"], a.top_customers.map((c) => [c.name, c.spent]))}>Export customers</Button>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Revenue (90 days)" value={money(a.totals.revenue)} />
            <Kpi label="Units sold" value={a.totals.units.toLocaleString("en-US")} />
            <Kpi label="Customers" value={String(a.totals.customers)} />
            <Kpi label="Avg order value" value={money(a.totals.avg_order)} />
          </div>
          <Card title="Revenue, last 30 days">
            <ChartContainer config={rev} className="aspect-auto h-60 w-full">
              <AreaChart data={a.revenue_by_day} margin={{ left: 0, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="fill-rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-revenue)" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="var(--color-revenue)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} tickFormatter={short} />
                <YAxis tickLine={false} axisLine={false} width={40} tickFormatter={k} />
                <ChartTooltip content={<ChartTooltipContent indicator="dot" labelFormatter={(v) => short(String(v))} />} />
                <Area dataKey="revenue" type="monotone" stroke="var(--color-revenue)" strokeWidth={2} fill="url(#fill-rev)" />
              </AreaChart>
            </ChartContainer>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Top products by revenue">
              <Ranked rows={top.map((p) => ({ name: p.name, sub: `${p.units} units`, value: p.revenue }))} color="var(--chart-1)" />
            </Card>
            <Card title="Top customers">
              <Ranked rows={a.top_customers.map((c) => ({ name: c.name, value: c.spent }))} color="var(--chart-1)" />
            </Card>
          </div>
          <Card flush title="Product performance">
            <DataTable columns={cols} rows={a.products} rowKey={(p) => p.id} loading={loading} empty="No sales yet." searchBy={(p) => p.name} />
          </Card>
        </>
      ) : null}
    </>
  );
}

export default function AnalyticsPage() {
  return (
    <Screen href="/analytics" title="Analytics" subtitle="Sales performance. Sample data.">
      {() => <Body />}
    </Screen>
  );
}
