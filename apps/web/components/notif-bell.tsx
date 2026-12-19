"use client";

import type { User } from "@repo/api-contract";
import { Bell, BellSlash, ClipboardText, Truck, Warning, X } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type Kind = "low" | "order" | "short";
type Note = { id: string; kind: Kind; title: string; body: string; href: string; at?: string };

const READ = "ss-notif-read";
const GONE = "ss-notif-gone";
const rank: Record<Kind, number> = { short: 0, low: 1, order: 2 };
const look: Record<Kind, { Icon: typeof Bell; chip: string }> = {
  low: { Icon: Warning, chip: "bg-red-500/15 text-red-400" },
  short: { Icon: Truck, chip: "bg-amber-500/15 text-amber-400" },
  order: { Icon: ClipboardText, chip: "bg-blue-500/15 text-blue-400" },
};

const get = (k: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "[]");
  } catch {
    return [];
  }
};
const put = (k: string, v: string[]) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
const ago = (iso?: string) => {
  if (!iso) return "";
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 6e4));
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.round(m / 60)}h`;
  return `${Math.round(m / 1440)}d`;
};

export function NotifBell({ user }: { user: User }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [read, setRead] = useState<string[]>([]);
  const [gone, setGone] = useState<string[]>([]);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const mgr = user.role !== "Warehouse Staff";

  const load = useCallback(async () => {
    setRead(get(READ));
    setGone(get(GONE));
    const [p, o] = await Promise.all([api.products().catch(() => undefined), api.orders().catch(() => undefined)]);
    const n: Note[] = [];
    for (const x of p?.items ?? []) {
      if (x.current_stock <= x.minimum_stock) {
        n.push({ id: `low-${x.id}-${x.current_stock}`, kind: "low", title: `${x.name} is low`, body: `${x.current_stock} ${x.unit} left. Minimum is ${x.minimum_stock}.`, href: `/products/${x.id}` });
      }
    }
    for (const x of o?.items ?? []) {
      if (mgr && x.status === "Pending") n.push({ id: `ord-${x.id}`, kind: "order", title: "Order needs approval", body: `${x.quantity} × ${x.product_name} from ${x.supplier_name}`, href: "/orders", at: x.created_at });
      if (x.status === "Partially Received") n.push({ id: `short-${x.id}`, kind: "short", title: "Delivery arrived short", body: `${x.product_name}: got ${x.received_quantity} of ${x.quantity}`, href: "/orders", at: x.updated_at });
    }
    setNotes(n.sort((a, b) => rank[a.kind] - rank[b.kind]));
  }, [mgr]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 30000);
    return () => clearInterval(t);
  }, [load]);

  const visible = notes.filter((n) => !gone.includes(n.id));
  const unread = visible.filter((n) => !read.includes(n.id));
  const shown = tab === "unread" ? unread : visible;
  const markRead = (ids: string[]) => {
    const next = [...new Set([...read, ...ids])];
    setRead(next);
    put(READ, next);
  };
  const dismiss = (id: string) => {
    const next = [...new Set([...gone, id])];
    setGone(next);
    put(GONE, next);
  };

  return (
    <DropdownMenu onOpenChange={(o) => { if (o) void load(); }}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell className="size-5" />
          {unread.length ? (
            <span className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] leading-none font-semibold text-white">
              {unread.length > 9 ? "9+" : unread.length}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[22rem] max-w-[calc(100vw-2rem)] rounded-xl p-0 shadow-2xl">
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <span className="text-base font-semibold">Notifications</span>
          <button type="button" disabled={!unread.length} className="text-xs text-muted-foreground enabled:hover:text-foreground disabled:opacity-40" onClick={() => markRead(visible.map((n) => n.id))}>
            Mark all read
          </button>
        </div>
        <div className="flex gap-1 px-3 pb-2">
          {(["all", "unread"] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)} className={cn("rounded-full px-3 py-1 text-xs font-medium", tab === t ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}>
              {t === "all" ? `All ${visible.length}` : `Unread ${unread.length}`}
            </button>
          ))}
        </div>
        <div className="max-h-[26rem] overflow-y-auto px-1.5 pb-1.5">
          {shown.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-muted-foreground">
              <BellSlash className="size-8" />
              <span className="text-sm">{tab === "unread" ? "Nothing unread." : "You're all caught up."}</span>
            </div>
          ) : null}
          {shown.map((n) => {
            const { Icon, chip } = look[n.kind];
            const isNew = !read.includes(n.id);
            return (
              <DropdownMenuItem key={n.id} className="group/n items-start gap-3 rounded-lg px-2.5 py-2.5" onSelect={() => { markRead([n.id]); location.assign(n.href); }}>
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", chip)}>
                  <Icon className="size-[18px]" weight="fill" />
                </span>
                <span className="grid min-w-0 flex-1 gap-0.5 leading-snug">
                  <span className={cn("truncate text-sm", isNew ? "font-semibold" : "font-medium text-muted-foreground")}>{n.title}</span>
                  <span className="text-xs text-muted-foreground">{n.body}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1.5">
                  <span className="text-[11px] text-muted-foreground">{ago(n.at)}</span>
                  {isNew ? <span className="size-2 rounded-full bg-blue-500" /> : null}
                </span>
                <button
                  type="button"
                  aria-label="Dismiss"
                  className="absolute top-1.5 right-1.5 hidden rounded-md p-1 text-muted-foreground hover:bg-background hover:text-foreground group-hover/n:block"
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); dismiss(n.id); }}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <X className="size-3.5" />
                </button>
              </DropdownMenuItem>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
