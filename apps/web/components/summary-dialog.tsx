"use client";

import type { BusinessSummary } from "@repo/api-contract";
import { Sparkle } from "@phosphor-icons/react";
import { useState } from "react";
import { Badge } from "@/components/ds/badge";
import { Button } from "@/components/ds/button";
import { Notice } from "@/components/ds/notice";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "../lib/api";
import { errMsg } from "../lib/use-load";

function Group({ title, children }: { title: string; children: React.ReactNode[] }) {
  if (!children.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{title}</span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

export function SummaryDialog() {
  const [sum, setSum] = useState<BusinessSummary>();
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  const gen = () => {
    setBusy(true);
    setErr(undefined);
    api.summary().then(setSum, (e: unknown) => setErr(errMsg(e))).finally(() => setBusy(false));
  };
  return (
    <Dialog onOpenChange={(open) => open && !sum && !busy && gen()}>
      <DialogTrigger asChild>
        <Button size="sm"><Sparkle className="size-4" />Business summary</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] gap-4 overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Business summary</DialogTitle>
          <DialogDescription>A briefing built from your live data.</DialogDescription>
        </DialogHeader>
        {err ? <Notice bad>{err}</Notice> : null}
        {busy ? (
          <div className="flex flex-col gap-2"><Skeleton className="h-4" /><Skeleton className="h-4" /><Skeleton className="h-4 w-2/3" /></div>
        ) : sum ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm leading-relaxed">{sum.summary}</p>
            <Group title="Low stock">{sum.low_stock_products.map((p, i) => <Badge key={`${p.name}-${i}`} tone="bad">{p.name} {p.current_stock}/{p.minimum_stock}</Badge>)}</Group>
            <Group title="Pending orders">{sum.pending_orders.map((o, i) => <Badge key={`${o.product_name}-${i}`} tone="warn">{o.product_name} x{o.quantity}</Badge>)}</Group>
            <Group title="Delivery shortfalls">{sum.recent_shortfalls.map((s, i) => <Badge key={`${s.product_name}-${i}`} tone="bad">{s.product_name} short {s.shortfall_quantity}</Badge>)}</Group>
            <Group title="Top moving">{sum.top_moving_products.map((t, i) => <Badge key={`${t.product_name}-${i}`} tone="info">{t.product_name} {t.movement_quantity}</Badge>)}</Group>
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">{sum?.source === "ai" ? "Written by AI" : sum ? "Assembled from live data" : ""}</span>
          <Button size="sm" variant="ghost" onClick={gen} disabled={busy}>Regenerate</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
