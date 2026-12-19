import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type {
  AdminOverview,
  DashboardMetrics,
  Order,
  Product,
  ReceiveOrderResponse,
  StockMovement,
  StockMovementResult,
  User,
} from "@repo/api-contract";
import { z } from "zod";
import { all, api } from "./api.js";

const STATUS = ["Pending", "Approved", "Ordered", "Received", "Partially Received", "Rejected", "Cancelled"] as const;
const OPEN = ["Pending", "Approved", "Ordered"];
const MAX_CONTEXT_ITEMS = 100;
const DEFAULT_CONTEXT_ITEMS = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const date = z.string().optional().describe("YYYY-MM-DD or ISO date-time");
const productRef = z.string().describe("product name, SKU or id");
const contextLimit = z.number().int().min(1).max(MAX_CONTEXT_ITEMS).default(DEFAULT_CONTEXT_ITEMS);

function build(writes: boolean) {
const server = new McpServer({ name: "supply-sync", version: "0.1.0" });
const register = server.registerTool.bind(server) as unknown as (
  name: string,
  config: unknown,
  cb: (args: Record<string, unknown>) => Promise<CallToolResult>,
) => void;

function tool<S extends z.ZodRawShape>(
  name: string,
  description: string,
  shape: S,
  run: (args: z.infer<z.ZodObject<S>>) => Promise<unknown>,
  readOnly = true,
) {
  register(name, { description, inputSchema: shape, annotations: { readOnlyHint: readOnly } }, async (args) => {
    try {
      return { content: [{ type: "text", text: JSON.stringify(await run(args as z.infer<z.ZodObject<S>>)) }] };
    } catch (e) {
      return { isError: true, content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }] };
    }
  });
}

async function product(ref: string): Promise<Product> {
  if (UUID.test(ref)) return api<Product>(`/products/${ref}`);
  const found = await all<Product>("/products", { search: ref });
  const exact = found.filter((p) => [p.sku, p.name].some((v) => v.toLowerCase() === ref.toLowerCase()));
  const hits = exact.length === 1 ? exact : found;
  if (hits.length === 1) return hits[0]!;
  throw new Error(hits.length ? `ambiguous product, candidates: ${hits.map((p) => `${p.name} (${p.sku})`).join(", ")}` : `no product matches "${ref}"`);
}

const stock = (p: Product) => ({
  name: p.name, sku: p.sku, unit: p.unit,
  current_stock: p.current_stock, minimum_stock: p.minimum_stock, target_stock: p.target_stock,
  is_low: p.current_stock <= p.minimum_stock,
});

const orderContext = (o: Order) => ({
  order_id: o.id, product_name: o.product_name, product_sku: o.product_sku,
  quantity: o.quantity, received_quantity: o.received_quantity, status: o.status,
  is_automatic: o.is_automatic, created_at: o.created_at, ordered_at: o.ordered_at,
  received_at: o.received_at,
});

const movementContext = (m: StockMovement) => ({
  product_name: m.product_name, product_sku: m.product_sku,
  movement_type: m.movement_type, quantity: m.quantity, timestamp: m.timestamp,
});

const end = (d: string) => (d.length === 10 ? new Date(d).getTime() + 864e5 : new Date(d).getTime());
const inRange = (at: string, from?: string, to?: string) =>
  (!from || Date.parse(at) >= Date.parse(from)) && (!to || Date.parse(at) < end(to));

tool("whoami", "Current account role. Does not return account identity. Read-only.", {},
  async () => ({ role: (await api<User>("/auth/me")).role }));

tool("list_products", "List up to limit products with stock levels. Supplier, cost and internal IDs are omitted. Read-only.",
  { search: z.string().optional(), limit: contextLimit },
  async ({ search, limit }) => (await all<Product>("/products", { search }, limit)).map(stock));

tool("get_stock", "Current stock of one product against its minimum and target. Read-only.",
  { product: productRef }, async ({ product: ref }) => stock(await product(ref)));

tool("list_low_stock", "List up to limit products at or below minimum stock, with the quantity needed to reach target. Read-only.",
  { limit: contextLimit },
  async ({ limit }) => (await all<Product>("/products"))
    .filter((p) => p.current_stock <= p.minimum_stock)
    .slice(0, limit)
    .map((p) => ({ ...stock(p), to_target: Math.max(0, p.target_stock - p.current_stock) })));

tool("get_pending_orders", "List up to limit pending reorder requests. Personal identifiers, supplier details, costs and notes are omitted. Read-only.",
  { limit: contextLimit },
  async ({ limit }) => (await all<Order>("/orders", { status: "Pending" }, limit)).map(orderContext));

tool("list_orders", "List up to limit orders by status or product. User IDs, costs, supplier details and notes are omitted. Read-only.",
  { status: z.enum(STATUS).optional(), product: productRef.optional(), limit: contextLimit },
  async ({ status, product: ref, limit }) =>
    (await all<Order>("/orders", { status, product_id: ref ? (await product(ref)).id : undefined }, limit)).map(orderContext));

tool("get_order", "One order by id, with personal identifiers, supplier details, costs and notes omitted. Read-only.",
  { order_id: z.string() },
  async ({ order_id }) => orderContext(await api<Order>(`/orders/${order_id}`)));

tool("query_movements", "Stock movements, newest first, filtered by product, type and date range. User identity, notes and internal IDs are omitted. Read-only.",
  { product: productRef.optional(), type: z.enum(["IN", "OUT", "ADJUSTMENT"]).optional(), date_from: date, date_to: date, limit: contextLimit },
  async ({ product: ref, type, date_from, date_to, limit }) =>
    (await all<StockMovement>("/stock-movements",
      { product_id: ref ? (await product(ref)).id : undefined, type, date_from, date_to }, limit))
      .slice(0, limit)
      .map(movementContext));

tool("get_top_moving_products", "Products ranked by total quantity moved (in, out and adjustments) in a date range. Read-only.",
  { date_from: date, date_to: date, limit: z.number().int().min(1).max(50).default(5) },
  async ({ date_from, date_to, limit }) => {
    const totals = new Map<string, { product_name: string; quantity_moved: number }>();
    for (const m of await all<StockMovement>("/stock-movements", { date_from, date_to })) {
      const t = totals.get(m.product_id) ?? { product_name: m.product_name, quantity_moved: 0 };
      t.quantity_moved += Math.abs(m.quantity);
      totals.set(m.product_id, t);
    }
    return [...totals].map(([, t]) => t).sort((a, b) => b.quantity_moved - a.quantity_moved).slice(0, limit);
  });

// the api only records shortfalls on receive and has no read route, so derive them from partially received orders
tool("get_shortfalls", "Deliveries that arrived short, in a date range of the receive date. Internal IDs and supplier details are omitted. Read-only.",
  { date_from: date, date_to: date, limit: contextLimit },
  async ({ date_from, date_to, limit }) =>
    (await all<Order>("/orders", { status: "Partially Received" }))
      .filter((o) => inRange(o.received_at ?? o.updated_at, date_from, date_to))
      .slice(0, limit)
      .map((o) => ({
        product_name: o.product_name, product_sku: o.product_sku,
        ordered_quantity: o.quantity, received_quantity: o.received_quantity,
        shortfall_quantity: o.quantity - o.received_quantity, received_at: o.received_at ?? o.updated_at,
      })));

tool("get_dashboard", "Dashboard counts and recent stock movements. Personal identifiers, notes and inventory valuation are omitted. Read-only.", {},
  async () => {
    const result = await api<DashboardMetrics>("/dashboard");
    return {
      low_stock_count: result.low_stock_count,
      pending_approval_count: result.pending_approval_count,
      delivery_shortfall_count: result.delivery_shortfall_count,
      recent_movements: result.recent_movements.map(movementContext),
    };
  });

tool("get_business_summary",
  "Fetch a small, allowlisted set of live inventory facts for you to summarize. This tool does not call an AI endpoint. Read-only.",
  {},
  async () => {
    const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const [products, pending, partial, movements] = await Promise.all([
      all<Product>("/products"),
      all<Order>("/orders", { status: "Pending" }),
      all<Order>("/orders", { status: "Partially Received" }),
      all<StockMovement>("/stock-movements", { date_from: since }),
    ]);
    const top = new Map<string, { product_name: string; quantity_moved: number }>();
    for (const movement of movements) {
      const current = top.get(movement.product_id) ?? {
        product_name: movement.product_name, quantity_moved: 0,
      };
      current.quantity_moved += Math.abs(movement.quantity);
      top.set(movement.product_id, current);
    }
    return {
      period_days: 30,
      low_stock_products: products
        .filter((p) => p.current_stock <= p.minimum_stock)
        .slice(0, 20)
        .map((p) => ({
          name: p.name,
          current_stock: p.current_stock,
          minimum_stock: p.minimum_stock,
          target_stock: p.target_stock,
          to_target: Math.max(0, p.target_stock - p.current_stock),
        })),
      pending_orders: pending.slice(0, 20).map((o) => ({
        product_name: o.product_name,
        quantity: o.quantity,
        is_automatic: o.is_automatic,
      })),
      recent_shortfalls: partial
        .filter((o) => inRange(o.received_at ?? o.updated_at, since))
        .slice(0, 20)
        .map((o) => ({
          product_name: o.product_name,
          ordered_quantity: o.quantity, received_quantity: o.received_quantity,
          shortfall_quantity: o.quantity - o.received_quantity,
        })),
      top_moving_products: [...top.values()]
        .sort((a, b) => b.quantity_moved - a.quantity_moved)
        .slice(0, 5),
    };
  });

tool("get_admin_overview", "Aggregate administration counts. Admin accounts only; inventory valuation is omitted. Read-only.", {},
  async () => {
    const result = await api<AdminOverview>("/admin/overview");
    return {
      total_users: result.total_users,
      active_users: result.active_users,
      users_by_role: result.users_by_role,
      total_products: result.total_products,
      low_stock_products: result.low_stock_products,
      stock_movement_count: result.stock_movement_count,
      total_orders: result.total_orders,
      pending_orders: result.pending_orders,
      delivery_shortfalls: result.delivery_shortfalls,
    };
  });

// an open order means a request already exists, so return it instead of stacking a duplicate
tool("draft_reorder_request",
  "Create a pending reorder request for a product. It only drafts: a manager must still approve it, and stock is never changed.",
  { product: productRef, quantity: z.number().int().positive().optional().describe("defaults to target stock minus current stock") },
  async ({ product: ref, quantity }) => {
    const p = await product(ref);
    const existing = (await all<Order>("/orders", { product_id: p.id })).find((o) => OPEN.includes(o.status));
    if (existing) return { created: false, reason: `an open order already exists (${existing.status})`, order: orderContext(existing) };
    const qty = quantity ?? p.target_stock - p.current_stock;
    if (qty <= 0) throw new Error(`${p.name} is already at or above target stock, pass a quantity`);
    return { created: true, order: orderContext(await api<Order>("/orders", { product_id: p.id, quantity: qty })) };
  }, false);

// project.md keeps the assistant from approving orders or changing stock, so these only exist when opted in
if (writes) {
  const act = (id: string, action: string, body: object = {}) => api<Order>(`/orders/${id}/${action}`, body);
  const orderId = z.string().describe("order id");

  tool("approve_order", "Approve a Pending order. Manager and Admin accounts only. Changes data.",
    { order_id: orderId }, async ({ order_id }) => orderContext(await act(order_id, "approve")), false);
  tool("reject_order", "Reject a Pending order without storing a free-text note. Manager and Admin accounts only. Changes data.",
    { order_id: orderId }, async ({ order_id }) => orderContext(await act(order_id, "reject")), false);
  tool("mark_order_ordered", "Mark an Approved order as Ordered. Manager and Admin accounts only. Changes data.",
    { order_id: orderId }, async ({ order_id }) => orderContext(await act(order_id, "ordered")), false);
  tool("receive_order", "Receive goods on an Ordered order. Stock rises by the received quantity and a shortfall is recorded if it is short. Changes data.",
    { order_id: orderId, received_quantity: z.number().int().positive() },
    async ({ order_id, received_quantity }) => {
      const result = await api<ReceiveOrderResponse>(`/orders/${order_id}/receive`, { received_quantity });
      return {
        order: orderContext(result.order),
        shortfall_quantity: result.shortfall,
        current_stock: result.current_stock,
      };
    }, false);
  tool("cancel_order", "Cancel an open order. Changes data.", { order_id: orderId },
    async ({ order_id }) => orderContext(await act(order_id, "cancel")), false);
  tool("record_stock_movement",
    "Record a stock movement (IN, OUT or ADJUSTMENT, which may be negative). Notes are not accepted or returned. It changes stock and can trigger an automatic reorder. Changes data.",
    { product: productRef, movement_type: z.enum(["IN", "OUT", "ADJUSTMENT"]), quantity: z.number().int().refine((n) => n !== 0, "must not be 0") },
    async ({ product: ref, movement_type, quantity }) => {
      const result = await api<StockMovementResult>("/stock-movements", {
        product_id: (await product(ref)).id, movement_type, quantity,
      });
      return {
        movement: movementContext(result.movement),
        product: stock(result.product),
        automatic_order: result.automatic_order ? orderContext(result.automatic_order) : null,
      };
    }, false);
}

return server;
}

const port = Number(process.env.MCP_PORT ?? process.env.PORT ?? 8001);
if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error("MCP_PORT must be an integer between 1 and 65535");
}

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  if (url.pathname !== "/mcp" || req.method !== "POST") {
    res.writeHead(404).end();
    return;
  }
  const expected = process.env.SUPPLY_SYNC_MCP_TOKEN;
  const expectedBytes = Buffer.from(expected ?? "");
  if (
    expectedBytes.length < 32 ||
    expected?.split(".").length === 3
  ) {
    res.writeHead(503, { "content-type": "text/plain" }).end(
      "Configure a separate MCP token with at least 32 bytes; API bearer tokens are not accepted.",
    );
    return;
  }
  const provided = /^Bearer (.+)$/i.exec(req.headers.authorization ?? "")?.[1];
  const providedBytes = Buffer.from(provided ?? "");
  if (
    !provided ||
    providedBytes.length !== expectedBytes.length ||
    !timingSafeEqual(providedBytes, expectedBytes)
  ) {
    res.writeHead(401).end();
    return;
  }
  let raw = "";
  req.on("data", (c: Buffer) => (raw += c));
  req.on("end", () =>
    void (async () => {
      const writes =
        process.env.SUPPLY_SYNC_ALLOW_WRITES === "1" ||
        url.searchParams.get("writes") === "1";
      const server = build(writes);
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      res.on("close", () => void server.close());
      await server.connect(transport);
      await transport.handleRequest(req, res, JSON.parse(raw || "null"));
    })().catch(() => res.headersSent || res.writeHead(400).end()),
  );
}).listen(port);
