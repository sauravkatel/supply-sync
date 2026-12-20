"use client";

import type { DashboardMetrics } from "@repo/api-contract";
import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

const config = {
  in_quantity: { label: "Stock in", color: "var(--chart-1)" },
  out_quantity: { label: "Stock out", color: "var(--chart-2)" },
} satisfies ChartConfig;

const short = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" });

export function MovementChart({ data }: { data: DashboardMetrics["movement_chart"] }) {
  // Stock out is plotted below the zero line so the two curves never overlap.
  const rows = data.map((d) => ({ ...d, out_quantity: -d.out_quantity }));
  // Same range above and below zero keeps the zero line in the middle.
  const peak = Math.max(10, ...data.map((d) => Math.max(d.in_quantity, d.out_quantity)));
  const step = peak > 100 ? 50 : 10;
  const lim = Math.ceil(peak / step) * step;
  return (
    <ChartContainer config={config} className="aspect-auto h-56 w-full" aria-label="Stock in and out over time">
      <AreaChart data={rows} margin={{ left: 0, right: 8, top: 8 }}>
        <defs>
          {(["in_quantity", "out_quantity"] as const).map((k) => (
            <linearGradient key={k} id={`fill-${k}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={`var(--color-${k})`} stopOpacity={0.35} />
              <stop offset="95%" stopColor={`var(--color-${k})`} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <ReferenceLine y={0} stroke="var(--border)" />
        <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} tickFormatter={short} />
        <YAxis domain={[-lim, lim]} ticks={[-lim, -lim / 2, 0, lim / 2, lim]} tickLine={false} axisLine={false} tickMargin={8} width={36} allowDecimals={false} tickFormatter={(v: number) => String(Math.abs(v))} />
        <ChartTooltip cursor={{ strokeDasharray: "3 3" }} content={<ChartTooltipContent indicator="dot" labelFormatter={(v) => short(String(v))} formatter={(v, name) => <span className="flex w-full items-center justify-between gap-6"><span className="text-muted-foreground">{config[name as keyof typeof config]?.label ?? name}</span><b className="tabular-nums">{Math.abs(Number(v))}</b></span>} />} />
        <Area dataKey="out_quantity" type="monotone" stroke="var(--color-out_quantity)" strokeWidth={2} fill="url(#fill-out_quantity)" />
        <Area dataKey="in_quantity" type="monotone" stroke="var(--color-in_quantity)" strokeWidth={2} fill="url(#fill-in_quantity)" />
        <ChartLegend content={<ChartLegendContent />} />
      </AreaChart>
    </ChartContainer>
  );
}
