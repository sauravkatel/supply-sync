import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "node:http";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { Order, Product, StockMovement, User } from "@repo/api-contract";
import { z } from "zod";
import { all, api, caller } from "./api.js";

const STATUS = ["Pending", "Approved", "Ordered", "Received", "Partially Received", "Rejected", "Cancelled"] as const;
const OPEN = ["Pending", "Approved", "Ordered"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const date = z.string().optional().describe("YYYY-MM-DD or ISO date-time");
const productRef = z.string().describe("product name, SKU or id");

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
  id: p.id, name: p.name, sku: p.sku, unit: p.unit, supplier: p.supplier_name, unit_cost: p.unit_cost,
  current_stock: p.current_stock, minimum_stock: p.minimum_stock, target_stock: p.target_stock,
  is_low: p.current_stock <= p.minimum_stock,
});

const end = (d: string) => (d.length === 10 ? new Date(d).getTime() + 864e5 : new Date(d).getTime());
const inRange = (at: string, from?: string, to?: string) =>
  (!from || Date.parse(at) >= Date.parse(from)) && (!to || Date.parse(at) < end(to));

tool("whoami", "Current account and role the server is signed in as. Read-only.", {}, () => api<User>("/auth/me"));

tool("list_products", "List products with current stock, optionally filtered by a name/SKU search. Read-only.",
  { search: z.string().optional() },
  async ({ search }) => (await all<Product>("/products", { search })).map(stock));

tool("get_stock", "Current stock of one product against its minimum and target. Read-only.",
  { product: productRef }, async ({ product: ref }) => stock(await product(ref)));

tool("list_low_stock", "Products at or below their minimum stock, with the quantity needed to reach target. Read-only.", {},
  async () => (await all<Product>("/products"))
    .filter((p) => p.current_stock <= p.minimum_stock)
    .map((p) => ({ ...stock(p), to_target: Math.max(0, p.target_stock - p.current_stock) })));

tool("get_pending_orders", "Reorder requests waiting for manager approval. Read-only.", {},
  () => all<Order>("/orders", { status: "Pending" }));

tool("list_orders", "List orders, optionally by status and product. Read-only.",
  { status: z.enum(STATUS).optional(), product: productRef.optional() },
  async ({ status, product: ref }) => all<Order>("/orders", { status, product_id: ref ? (await product(ref)).id : undefined }));

tool("get_order", "One order by id. Read-only.", { order_id: z.string() }, ({ order_id }) => api<Order>(`/orders/${order_id}`));

tool("query_movements", "Stock movements, newest first, filtered by product, type and date range. Read-only.",
  { product: productRef.optional(), type: z.enum(["IN", "OUT", "ADJUSTMENT"]).optional(), date_from: date, date_to: date },
  async ({ product: ref, type, date_from, date_to }) =>
    all<StockMovement>("/stock-movements", { product_id: ref ? (await product(ref)).id : undefined, type, date_from, date_to }));

tool("get_top_moving_products", "Products ranked by total quantity moved (in, out and adjustments) in a date range. Read-only.",
  { date_from: date, date_to: date, limit: z.number().int().min(1).max(50).default(5) },
  async ({ date_from, date_to, limit }) => {
    const totals = new Map<string, { product_name: string; movements: number; quantity_moved: number }>();
    for (const m of await all<StockMovement>("/stock-movements", { date_from, date_to })) {
      const t = totals.get(m.product_id) ?? { product_name: m.product_name, movements: 0, quantity_moved: 0 };
      t.movements += 1;
      t.quantity_moved += Math.abs(m.quantity);
      totals.set(m.product_id, t);
    }
    return [...totals].map(([product_id, t]) => ({ product_id, ...t })).sort((a, b) => b.quantity_moved - a.quantity_moved).slice(0, limit);
  });

// the api only records shortfalls on receive and has no read route, so derive them from partially received orders
tool("get_shortfalls", "Deliveries that arrived short, in a date range of the receive date. Read-only.",
  { date_from: date, date_to: date },
  async ({ date_from, date_to }) =>
    (await all<Order>("/orders", { status: "Partially Received" }))
      .filter((o) => inRange(o.received_at ?? o.updated_at, date_from, date_to))
      .map((o) => ({
        order_id: o.id, product_name: o.product_name, supplier: o.supplier_name,
        ordered_quantity: o.quantity, received_quantity: o.received_quantity,
        shortfall_quantity: o.quantity - o.received_quantity, received_at: o.received_at ?? o.updated_at,
      })));

tool("get_dashboard", "Dashboard metrics: low stock, pending approvals, shortfalls, inventory value, recent movements. Read-only.", {},
  () => api("/dashboard"));

tool("get_admin_overview", "Users, products, orders and inventory totals. Admin accounts only. Read-only.", {}, () => api("/admin/overview"));

tool("list_users", "List users and roles. Admin and Manager accounts only. Read-only.", {}, () => all<User>("/users"));

// an open order means a request already exists, so return it instead of stacking a duplicate
tool("draft_reorder_request",
  "Create a pending reorder request for a product. It only drafts: a manager must still approve it, and stock is never changed.",
  { product: productRef, quantity: z.number().int().positive().optional().describe("defaults to target stock minus current stock") },
  async ({ product: ref, quantity }) => {
    const p = await product(ref);
    const existing = (await all<Order>("/orders", { product_id: p.id })).find((o) => OPEN.includes(o.status));
    if (existing) return { created: false, reason: `an open order already exists (${existing.status})`, order: existing };
    const qty = quantity ?? p.target_stock - p.current_stock;
    if (qty <= 0) throw new Error(`${p.name} is already at or above target stock, pass a quantity`);
    return { created: true, order: await api<Order>("/orders", { product_id: p.id, quantity: qty }) };
  }, false);

// project.md keeps the assistant from approving orders or changing stock, so these only exist when opted in
if (writes) {
  const act = (id: string, action: string, body: object = {}) => api<unknown>(`/orders/${id}/${action}`, body);
  const orderId = z.string().describe("order id");

  tool("approve_order", "Approve a Pending order. Manager and Admin accounts only. Changes data.",
    { order_id: orderId }, ({ order_id }) => act(order_id, "approve"), false);
  tool("reject_order", "Reject a Pending order with an optional note. Manager and Admin accounts only. Changes data.",
    { order_id: orderId, note: z.string().optional() }, ({ order_id, note }) => act(order_id, "reject", { note }), false);
  tool("mark_order_ordered", "Mark an Approved order as Ordered. Manager and Admin accounts only. Changes data.",
    { order_id: orderId }, ({ order_id }) => act(order_id, "ordered"), false);
  tool("receive_order", "Receive goods on an Ordered order. Stock rises by the received quantity and a shortfall is recorded if it is short. Changes data.",
    { order_id: orderId, received_quantity: z.number().int().positive() },
    ({ order_id, received_quantity }) => act(order_id, "receive", { received_quantity }), false);
  tool("cancel_order", "Cancel an open order. Changes data.", { order_id: orderId }, ({ order_id }) => act(order_id, "cancel"), false);
  tool("record_stock_movement",
    "Record a stock movement (IN, OUT or ADJUSTMENT, which may be negative). It changes stock and can trigger an automatic reorder. Changes data.",
    { product: productRef, movement_type: z.enum(["IN", "OUT", "ADJUSTMENT"]), quantity: z.number().int().refine((n) => n !== 0, "must not be 0"), note: z.string().optional() },
    async ({ product: ref, movement_type, quantity, note }) =>
      api("/stock-movements", { product_id: (await product(ref)).id, movement_type, quantity, note }), false);
}

return server;
}

const port = Number(process.env.MCP_PORT);
if (!port) {
  await build(process.env.SUPPLY_SYNC_ALLOW_WRITES === "1").connect(new StdioServerTransport());
} else {
  // stateless: each request brings its own bearer token and gets its own server
  createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    const token = /^Bearer (.+)$/i.exec(req.headers.authorization ?? "")?.[1];
    if (url.pathname !== "/mcp" || req.method !== "POST" || !token) {
      res.writeHead(token ? 404 : 401).end();
      return;
    }
    let raw = "";
    req.on("data", (c: Buffer) => (raw += c));
    req.on("end", () =>
      void caller.run(token, async () => {
        const server = build(url.searchParams.get("writes") === "1");
        const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
        res.on("close", () => void server.close());
        await server.connect(transport);
        await transport.handleRequest(req, res, JSON.parse(raw || "null"));
      }).catch(() => res.headersSent || res.writeHead(400).end()),
    );
  }).listen(port);
}
