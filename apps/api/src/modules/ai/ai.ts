import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  AiChatResponse,
  BusinessSummary,
  Order,
  Product,
  Shortfall,
  StockMovement,
} from "@repo/api-contract";
import { readJsonBody, sendJson } from "../auth/auth.js";
import { AiError, askWithTools, isAiConfigured, writeText, type ToolDeclaration } from "./gemini.js";
import * as q from "./queries.js";

const dateArg = (d: string) => ({ type: "STRING" as const, description: d });
const tools: ToolDeclaration[] = [
  { name: "list_products", description: "Up to 100 product names, SKUs, units and current/minimum/target stock levels." },
  { name: "get_stock", description: "Current stock of one product against its minimum and target.", parameters: { type: "OBJECT", properties: { product: { type: "STRING", description: "Product name or SKU" } } } },
  { name: "list_low_stock", description: "Up to 100 products at or below their minimum stock." },
  { name: "get_pending_orders", description: "Up to 50 reorder requests waiting for manager approval." },
  {
    name: "query_movements",
    description: "Up to 50 stock movements, newest first, optionally filtered by product, type and date range.",
    parameters: { type: "OBJECT", properties: { product: { type: "STRING", description: "Product name or SKU" }, type: { type: "STRING", description: "IN, OUT or ADJUSTMENT" }, date_from: dateArg("YYYY-MM-DD"), date_to: dateArg("YYYY-MM-DD, inclusive") } },
  },
  { name: "get_shortfalls", description: "Up to 50 deliveries that arrived short, optionally in a date range.", parameters: { type: "OBJECT", properties: { date_from: dateArg("YYYY-MM-DD"), date_to: dateArg("YYYY-MM-DD, inclusive") } } },
  {
    name: "get_top_moving_products",
    description: "Up to 20 products ranked by total quantity moved in a date range.",
    parameters: { type: "OBJECT", properties: { date_from: dateArg("YYYY-MM-DD"), date_to: dateArg("YYYY-MM-DD, inclusive"), limit: { type: "INTEGER", description: "How many, default 5" } } },
  },
];

const productContext = (p: Product) => ({
  name: p.name,
  sku: p.sku,
  unit: p.unit,
  current_stock: p.current_stock,
  minimum_stock: p.minimum_stock,
  target_stock: p.target_stock,
});

const orderContext = (o: Order) => ({
  product_name: o.product_name,
  quantity: o.quantity,
  received_quantity: o.received_quantity,
  status: o.status,
  is_automatic: o.is_automatic,
  created_at: o.created_at,
  ordered_at: o.ordered_at,
  received_at: o.received_at,
});

const movementContext = (m: StockMovement) => ({
  product_name: m.product_name,
  product_sku: m.product_sku,
  quantity: m.quantity,
  movement_type: m.movement_type,
  timestamp: m.timestamp,
});

const shortfallContext = (s: Shortfall) => ({
  product_name: s.product_name,
  ordered_quantity: s.ordered_quantity,
  received_quantity: s.received_quantity,
  shortfall_quantity: s.shortfall_quantity,
  recorded_at: s.recorded_at,
});

async function run(name: string, args: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case "list_products": return (await q.listProducts()).slice(0, 100).map(productContext);
    case "get_stock": return productContext(await q.getStock(args.product));
    case "list_low_stock": return (await q.listLowStock()).slice(0, 100).map(productContext);
    case "get_pending_orders": return (await q.getPendingOrders()).map(orderContext);
    case "query_movements": return (await q.queryMovements(args)).map(movementContext);
    case "get_shortfalls": return (await q.getShortfalls(args)).map(shortfallContext);
    case "get_top_moving_products":
      return (await q.topMovingProducts(args)).map(({ product_name, movement_quantity }) => ({
        product_name,
        movement_quantity,
      }));
    default: throw new q.QueryError(`unknown function ${name}`);
  }
}

const system = () =>
  `You are the inventory assistant. Today is ${new Date().toISOString().slice(0, 10)}. ` +
  `Answer only from the results of the functions you call, never from memory, and never invent products, quantities, dates or orders. ` +
  `If a function returns an error or nothing, say so plainly. Call a function whenever the question needs data. Keep answers short and concrete: ` +
  `lead with the answer, then list the products with their numbers. Plain text only, no markdown tables. You can only read data; you cannot change anything.`;

function unavailable(response: ServerResponse, e: unknown): void {
  if (e instanceof AiError) sendJson(response, 502, { code: "ai_unavailable", message: e.message });
  else sendJson(response, 503, { code: "service_unavailable", message: "The AI assistant is temporarily unavailable." });
}

const notConfigured = (response: ServerResponse) =>
  sendJson(response, 503, { code: "ai_not_configured", message: "The AI assistant needs GEMINI_API_KEY to be set on the server." });

export async function handleAiChat(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const body = (await readJsonBody(request)) as { message?: unknown } | undefined;
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 1000) {
    sendJson(response, 422, { code: "validation_error", message: "One or more fields are invalid.", details: { fields: { message: "Message must contain between 1 and 1000 characters." } } });
    return;
  }
  if (!isAiConfigured()) return notConfigured(response);
  const supporting: Record<string, unknown> = {};
  try {
    const answer = await askWithTools({
      system: system(), message, tools, run,
      onCall: (name, result) => { supporting[name] = result; },
    });
    sendJson(response, 200, { answer, supporting_data: supporting } satisfies AiChatResponse);
  } catch (e) {
    unavailable(response, e);
  }
}

const sumBy = <T,>(rows: T[], name: (r: T) => string, n: (r: T) => number) => {
  const m = new Map<string, { name: string; total: number; rows: number }>();
  for (const r of rows) {
    const e = m.get(name(r)) ?? { name: name(r), total: 0, rows: 0 };
    e.total += n(r);
    e.rows += 1;
    m.set(e.name, e);
  }
  return [...m.values()].sort((x, y) => y.total - x.total);
};

function fallbackSummary(d: Omit<BusinessSummary, "summary">): string {
  const low = d.low_stock_products;
  const pend = sumBy(d.pending_orders, (o) => o.product_name, (o) => o.quantity);
  const short = sumBy(d.recent_shortfalls, (s) => s.product_name, (s) => s.shortfall_quantity);
  const top = d.top_moving_products[0];
  return [
    `HEADLINE: ${low.length ? `${low.length} product${low.length > 1 ? "s need" : " needs"} restocking` : "Stock levels look healthy"}`,
    low.length ? `- Below minimum: ${low.map((p) => `${p.name} (${p.current_stock}/${p.minimum_stock})`).join(", ")}.` : "",
    pend.length ? `- ${d.pending_orders.length} orders await approval, across ${pend.length} product${pend.length > 1 ? "s" : ""}.` : "",
    short.length ? `- Delivery shortfalls: ${short.map((s) => `${s.name} (${s.total})`).join(", ")}.` : "",
    top ? `- Fastest mover: ${top.product_name} (${top.movement_quantity}).` : "",
    `ACTION: ${low[0] ? `Restock ${low[0].name} first.` : pend[0] ? `Review the ${pend[0].name} orders.` : "No action needed."}`,
  ].filter(Boolean).join("\n");
}

export async function handleAiSummary(response: ServerResponse): Promise<void> {
  try {
    const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const [low, pending, shortfalls, top] = await Promise.all([
      q.listLowStock(), q.getPendingOrders(), q.getShortfalls({ date_from: since }), q.topMovingProducts({ date_from: since, limit: 5 }),
    ]);
    const data: Omit<BusinessSummary, "summary" | "source"> = {
      low_stock_products: low.slice(0, 100).map((p) => ({
        name: p.name,
        current_stock: p.current_stock,
        minimum_stock: p.minimum_stock,
      })),
      pending_orders: pending.map((o) => ({
        product_name: o.product_name,
        quantity: o.quantity,
      })),
      recent_shortfalls: shortfalls.map((s) => ({
        product_name: s.product_name,
        shortfall_quantity: s.shortfall_quantity,
      })),
      top_moving_products: top.map(({ product_name, movement_quantity }) => ({
        product_name,
        movement_quantity,
      })),
    };
    let summary = fallbackSummary(data);
    let source: BusinessSummary["source"] = "fallback";
    if (isAiConfigured()) {
      try {
        const brief = {
          low_stock: data.low_stock_products,
          pending_orders_by_product: sumBy(data.pending_orders, (o) => o.product_name, (o) => o.quantity).map((e) => ({ product: e.name, units: e.total, orders: e.rows })),
          shortfalls_by_product: sumBy(data.recent_shortfalls, (x) => x.product_name, (x) => x.shortfall_quantity).map((e) => ({ product: e.name, units_short: e.total })),
          top_moving: data.top_moving_products,
        };
        summary = await writeText(
          "You write inventory briefings for a busy operations manager. Use only the data given, never invent figures, plain text only, no markdown.",
          `Write a briefing for the last 30 days in EXACTLY this format:\nHEADLINE: one sentence of at most 14 words giving the overall status\n- up to 4 bullets, each one fact under 18 words, most urgent first (stock risks, pending approvals, delivery shortfalls, fast movers); name products and give the key number\nACTION: one sentence, the single most important thing to do first\nPending orders are reorder requests already placed that wait for a manager to approve them, so never suggest ordering again for those products: suggest approving them. No other text. Data:\n${JSON.stringify(brief)}`,
        );
        source = "ai";
      } catch {
        /* keep the data-only briefing when the model is unavailable */
      }
    }
    sendJson(response, 200, { summary, ...data, source } satisfies BusinessSummary);
  } catch (e) {
    unavailable(response, e);
  }
}
