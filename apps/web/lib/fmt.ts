import type { Order, OrderStatus } from "@repo/api-contract";
import type { Tone } from "@/components/ds/badge";

export const money = (n: number) => `Rs ${n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
export const when = (iso: string) => {
  const d = new Date(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleString(undefined, { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }), hour: "numeric", minute: "2-digit" });
};
export const orderTone: Record<OrderStatus, Tone> = {
  Pending: "warn", Approved: "info", Ordered: "info", Received: "ok",
  "Partially Received": "bad", Rejected: "neutral", Cancelled: "neutral",
};

/** Who made an order: a name, never a raw id. */
export const orderBy = (o: Order) =>
  o.created_by_name ?? (/^[0-9a-f-]{32,36}$/i.test(o.created_by) ? (o.is_automatic ? "System" : "Unknown user") : o.created_by);
