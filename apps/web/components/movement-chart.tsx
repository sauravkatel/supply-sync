"use client";

import type { DashboardMetrics } from "@repo/api-contract";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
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
  return (
    <ChartContainer config={config} className="aspect-auto h-64 w-full" aria-label="Stock in and out over time">
      <BarChart data={data} margin={{ left: 0, right: 8, top: 8 }} barGap={2} barCategoryGap="22%">
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} tickFormatter={short} />
        <YAxis tickLine={false} axisLine={false} tickMargin={8} width={36} allowDecimals={false} />
        <ChartTooltip cursor={{ fill: "var(--muted)", opacity: 0.4 }} content={<ChartTooltipContent indicator="dot" labelFormatter={(v) => short(String(v))} />} />
        <Bar dataKey="in_quantity" fill="var(--color-in_quantity)" radius={[4, 4, 0, 0]} maxBarSize={18} />
        <Bar dataKey="out_quantity" fill="var(--color-out_quantity)" radius={[4, 4, 0, 0]} maxBarSize={18} />
        <ChartLegend content={<ChartLegendContent />} />
      </BarChart>
    </ChartContainer>
  );
}
