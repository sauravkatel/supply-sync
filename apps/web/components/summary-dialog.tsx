"use client";

import type { BusinessSummary } from "@repo/api-contract";
import { ClipboardText } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ds/button";
import { Notice } from "@/components/ds/notice";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "../lib/api";
import { errMsg } from "../lib/use-load";

type Row = { name: string; value: string };

const group = (rows: { name: string; n: number }[]) => {
  const m = new Map<string, { n: number; c: number }>();
  for (const r of rows) m.set(r.name, { n: (m.get(r.name)?.n ?? 0) + r.n, c: (m.get(r.name)?.c ?? 0) + 1 });
  return [...m].sort((a, b) => b[1].n - a[1].n);
};

function parse(text: string) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const pick = (k: string) => lines.find((l) => l.startsWith(k))?.slice(k.length).trim();
  return {
    headline: pick("HEADLINE:"),
    action: pick("ACTION:"),
    bullets: lines.filter((l) => l.startsWith("- ")).map((l) => l.slice(2)),
    plain: lines.some((l) => l.startsWith("HEADLINE:")) ? undefined : text,
  };
}

function Panel({ title, rows, tone }: { title: string; rows: Row[]; tone?: string }) {
  if (!rows.length) return null;
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-muted/60 p-3">
      <span className="text-xs font-medium text-muted-foreground">{title}</span>
      <ul className="flex flex-col gap-1.5">
        {rows.slice(0, 5).map((r) => (
          <li key={r.name} className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{r.name}</span>
            <span className={`shrink-0 tabular-nums ${tone ?? "text-muted-foreground"}`}>{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Body({ sum }: { sum: BusinessSummary }) {
  const t = parse(sum.summary);
  const pend = group(sum.pending_orders.map((o) => ({ name: o.product_name, n: o.quantity })));
  const short = group(sum.recent_shortfalls.map((s) => ({ name: s.product_name, n: s.shortfall_quantity })));
  return (
    <div className="flex flex-col gap-4">
      {t.plain ? <p className="text-sm leading-relaxed">{t.plain}</p> : null}
      {t.headline ? <p className="text-lg leading-snug font-medium">{t.headline}</p> : null}
      {t.bullets.length ? (
        <ul className="flex flex-col gap-2 text-sm leading-relaxed">
          {t.bullets.map((b) => (
            <li key={b} className="flex gap-2"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground/50" />{b}</li>
          ))}
        </ul>
      ) : null}
      {t.action ? (
        <div className="rounded-xl border border-border bg-background p-3">
          <span className="text-xs font-medium text-muted-foreground">Do this first</span>
          <p className="mt-1 text-sm font-medium">{t.action}</p>
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Panel title={`Low stock (${sum.low_stock_products.length})`} tone="text-destructive" rows={sum.low_stock_products.map((p) => ({ name: p.name, value: `${p.current_stock} / ${p.minimum_stock}` }))} />
        <Panel title={`Pending approvals (${sum.pending_orders.length})`} rows={pend.map(([name, v]) => ({ name, value: `${v.n} units · ${v.c} order${v.c > 1 ? "s" : ""}` }))} />
        <Panel title={`Delivery shortfalls (${sum.recent_shortfalls.length})`} tone="text-destructive" rows={short.map(([name, v]) => ({ name, value: `${v.n} short` }))} />
        <Panel title="Top moving" rows={sum.top_moving_products.map((p) => ({ name: p.product_name, value: String(p.movement_quantity) }))} />
      </div>
    </div>
  );
}

export function SummaryDialog(): ReactNode {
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
        <Button size="sm"><ClipboardText className="size-4" />Business summary</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[88vh] gap-4 overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Business summary</DialogTitle>
          <DialogDescription>Last 30 days, from your live data.</DialogDescription>
        </DialogHeader>
        {err ? <Notice bad>{err}</Notice> : null}
        {busy ? (
          <div className="flex flex-col gap-3"><Skeleton className="h-6 w-3/4" /><Skeleton className="h-4" /><Skeleton className="h-4" /><Skeleton className="h-4 w-2/3" /></div>
        ) : sum ? <Body sum={sum} /> : null}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">{sum?.source === "ai" ? "Written by AI" : sum ? "Assembled from live data" : ""}</span>
          <Button size="sm" variant="ghost" onClick={gen} disabled={busy}>Regenerate</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
