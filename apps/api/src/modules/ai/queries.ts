import type { Order, Product, Shortfall, StockMovement } from "@repo/api-contract";
import { query } from "../../database.js";

/*
 * The only data the assistant can see. Every function is a fixed, parameterised
 * query, so the model picks a function and arguments but never writes SQL.
 */

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v));

const stockSelect = `select p.id, p.name, p.sku, p.unit, p.minimum_stock, p.target_stock,
       p.supplier_name, p.unit_cost, p.created_at, p.updated_at, stock.current_stock
  from public.products p
  left join lateral (
    select coalesce(sum(case when movement_type = 'OUT' then -quantity else quantity end), 0) as current_stock
      from public.stock_movements where product_id = p.id
  ) stock on true`;

const toProduct = (r: Record<string, unknown>): Product => ({
  id: String(r.id), name: String(r.name), sku: String(r.sku), unit: String(r.unit),
  minimum_stock: Number(r.minimum_stock), target_stock: Number(r.target_stock),
  supplier_name: String(r.supplier_name), unit_cost: Number(r.unit_cost),
  current_stock: Number(r.current_stock), created_at: iso(r.created_at), updated_at: iso(r.updated_at),
});

const toOrder = (r: Record<string, unknown>): Order => ({
  id: String(r.id), product_id: String(r.product_id), product_name: String(r.product_name),
  product_sku: String(r.product_sku), quantity: Number(r.quantity), received_quantity: Number(r.received_quantity),
  unit_cost: Number(r.unit_cost), supplier_name: String(r.supplier_name), status: String(r.status) as Order["status"],
  is_automatic: Boolean(r.is_automatic), created_by: String(r.created_by),
  created_by_name: r.created_by_name == null ? undefined : String(r.created_by_name),
  approved_by: r.approved_by === null ? null : String(r.approved_by), rejection_note: r.rejection_note === null ? null : String(r.rejection_note),
  created_at: iso(r.created_at), updated_at: iso(r.updated_at),
  ordered_at: r.ordered_at === null ? null : iso(r.ordered_at), received_at: r.received_at === null ? null : iso(r.received_at),
});

const toMovement = (r: Record<string, unknown>): StockMovement => ({
  id: String(r.id), product_id: String(r.product_id), product_name: String(r.product_name), product_sku: String(r.product_sku),
  quantity: Number(r.quantity), movement_type: String(r.movement_type) as StockMovement["movement_type"],
  user_id: String(r.user_id), user_name: String(r.user_name), note: r.note === null ? null : String(r.note), timestamp: iso(r.timestamp),
});

export class QueryError extends Error {}

const day = /^\d{4}-\d{2}-\d{2}$/;
function date(value: unknown, name: string): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) throw new QueryError(`${name} must be a date like 2026-12-01`);
  return day.test(value) ? value : new Date(value).toISOString();
}

/** Upper bound is exclusive, so a plain date means the whole of that day. */
function dateEnd(value: unknown, name: string): string | null {
  const d = date(value, name);
  if (!d) return d;
  return new Date(Date.parse(d) + (day.test(d) ? 864e5 : 1)).toISOString();
}

export async function findProduct(ref: unknown): Promise<Product> {
  if (typeof ref !== "string" || !ref.trim()) throw new QueryError("product is required (name or SKU)");
  const term = ref.trim().slice(0, 100);
  const { rows } = await query(`${stockSelect} where p.name ilike $1 or p.sku ilike $1 order by p.name limit 6`, [`%${term}%`]);
  const found = rows.map(toProduct);
  const exact = found.filter((p) => [p.name, p.sku].some((v) => v.toLowerCase() === term.toLowerCase()));
  const hits = exact.length === 1 ? exact : found;
  if (hits.length === 1) return hits[0]!;
  if (hits.length === 0) throw new QueryError(`no product matches "${term}"`);
  throw new QueryError(`ambiguous product, candidates: ${hits.map((p) => `${p.name} (${p.sku})`).join(", ")}`);
}

export async function listProducts(): Promise<Product[]> {
  return (await query(`${stockSelect} order by p.name`)).rows.map(toProduct);
}

export async function getStock(product: unknown): Promise<Product> {
  return findProduct(product);
}

export async function listLowStock(): Promise<Product[]> {
  return (await query(`select * from (${stockSelect}) s where s.current_stock <= s.minimum_stock order by s.name`)).rows.map(toProduct);
}

const orderSelect = `select o.id, o.product_id, p.name as product_name, p.sku as product_sku, o.quantity, o.received_quantity,
       o.unit_cost, o.supplier_name, o.status, o.is_automatic, o.created_by, cu.name as created_by_name, o.approved_by, o.rejection_note,
       o.created_at, o.updated_at, o.ordered_at, o.received_at
  from public.orders o join public.products p on p.id = o.product_id
  left join public.users cu on cu.id::text = o.created_by::text`;

export async function getPendingOrders(): Promise<Order[]> {
  return (await query(`${orderSelect} where o.status = 'Pending' order by o.created_at desc limit 50`)).rows.map(toOrder);
}

export async function queryMovements(args: { product?: unknown; date_from?: unknown; date_to?: unknown; type?: unknown }): Promise<StockMovement[]> {
  const type = args.type === undefined || args.type === null || args.type === "" ? null : String(args.type).toUpperCase();
  if (type && !["IN", "OUT", "ADJUSTMENT"].includes(type)) throw new QueryError("type must be IN, OUT or ADJUSTMENT");
  const from = date(args.date_from, "date_from");
  const to = dateEnd(args.date_to, "date_to");
  const productId = args.product ? (await findProduct(args.product)).id : null;
  const { rows } = await query(
    `select m.id, m.product_id, p.name as product_name, p.sku as product_sku, m.quantity, m.movement_type, m.user_id,
            coalesce(u.name, u.email, 'Unknown user') as user_name, m.note, m.timestamp
       from public.stock_movements m
       join public.products p on p.id = m.product_id
       left join public.users u on u.id::text = m.user_id::text
      where ($1::uuid is null or m.product_id = $1::uuid)
        and ($2::text is null or m.movement_type = $2)
        and ($3::timestamptz is null or m.timestamp >= $3::timestamptz)
        and ($4::timestamptz is null or m.timestamp < $4::timestamptz)
      order by m.timestamp desc limit 50`,
    [productId, type, from, to],
  );
  return rows.map(toMovement);
}

export async function getShortfalls(args: { date_from?: unknown; date_to?: unknown }): Promise<Shortfall[]> {
  const from = date(args.date_from, "date_from");
  const to = dateEnd(args.date_to, "date_to");
  const { rows } = await query(
    `select s.id, s.order_id, s.product_id, p.name as product_name, s.ordered_quantity, s.received_quantity,
            s.shortfall_quantity, s.recorded_at
       from public.delivery_shortfalls s join public.products p on p.id = s.product_id
      where ($1::timestamptz is null or s.recorded_at >= $1::timestamptz)
        and ($2::timestamptz is null or s.recorded_at < $2::timestamptz)
      order by s.recorded_at desc limit 50`,
    [from, to],
  );
  return rows.map((r) => ({
    id: String(r.id), order_id: String(r.order_id), product_id: String(r.product_id), product_name: String(r.product_name),
    ordered_quantity: Number(r.ordered_quantity), received_quantity: Number(r.received_quantity),
    shortfall_quantity: Number(r.shortfall_quantity), recorded_at: iso(r.recorded_at),
  }));
}

export async function topMovingProducts(args: { date_from?: unknown; date_to?: unknown; limit?: unknown }) {
  const from = date(args.date_from, "date_from");
  const to = dateEnd(args.date_to, "date_to");
  const limit = Math.min(20, Math.max(1, Number.isInteger(args.limit) ? (args.limit as number) : 5));
  const { rows } = await query(
    `select p.id as product_id, p.name as product_name, sum(abs(m.quantity))::int as movement_quantity
       from public.stock_movements m join public.products p on p.id = m.product_id
      where ($1::timestamptz is null or m.timestamp >= $1::timestamptz)
        and ($2::timestamptz is null or m.timestamp < $2::timestamptz)
      group by p.id, p.name order by movement_quantity desc, p.name limit $3`,
    [from, to, limit],
  );
  return rows.map((r) => ({ product_id: String(r.product_id), product_name: String(r.product_name), movement_quantity: Number(r.movement_quantity) }));
}
