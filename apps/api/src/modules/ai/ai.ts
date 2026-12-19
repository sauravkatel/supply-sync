import type { IncomingMessage, ServerResponse } from "node:http";
import type { AiChatResponse, BusinessSummary } from "@repo/api-contract";
import { readJsonBody, sendJson } from "../auth/auth.js";
import { AiError, askWithTools, isAiConfigured, writeText, type ToolDeclaration } from "./gemini.js";
import { getCompanyName } from "../settings/settings.js";
import * as q from "./queries.js";

const company = async () => {
  const name = await getCompanyName();
  return name ? ` for ${name}` : "";
};

const dateArg = (d: string) => ({ type: "STRING" as const, description: d });
const tools: ToolDeclaration[] = [
  { name: "list_products", description: "Every product with current stock, minimum, target, supplier and unit cost." },
  { name: "get_stock", description: "Current stock of one product against its minimum and target.", parameters: { type: "OBJECT", properties: { product: { type: "STRING", description: "Product name or SKU" } } } },
  { name: "list_low_stock", description: "Products at or below their minimum stock." },
  { name: "get_pending_orders", description: "Reorder requests waiting for manager approval." },
  {
    name: "query_movements",
    description: "Stock movements, newest first, optionally filtered by product, type and date range.",
    parameters: { type: "OBJECT", properties: { product: { type: "STRING", description: "Product name or SKU" }, type: { type: "STRING", description: "IN, OUT or ADJUSTMENT" }, date_from: dateArg("YYYY-MM-DD"), date_to: dateArg("YYYY-MM-DD, inclusive") } },
  },
  { name: "get_shortfalls", description: "Deliveries that arrived short, optionally in a date range.", parameters: { type: "OBJECT", properties: { date_from: dateArg("YYYY-MM-DD"), date_to: dateArg("YYYY-MM-DD, inclusive") } } },
  {
    name: "get_top_moving_products",
    description: "Products ranked by total quantity moved in a date range.",
    parameters: { type: "OBJECT", properties: { date_from: dateArg("YYYY-MM-DD"), date_to: dateArg("YYYY-MM-DD, inclusive"), limit: { type: "INTEGER", description: "How many, default 5" } } },
  },
];

async function run(name: string, args: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case "list_products": return q.listProducts();
    case "get_stock": return q.getStock(args.product);
    case "list_low_stock": return q.listLowStock();
    case "get_pending_orders": return q.getPendingOrders();
    case "query_movements": return q.queryMovements(args);
    case "get_shortfalls": return q.getShortfalls(args);
    case "get_top_moving_products": return q.topMovingProducts(args);
    default: throw new q.QueryError(`unknown function ${name}`);
  }
}

const system = (co: string) =>
  `You are the inventory assistant${co}. Today is ${new Date().toISOString().slice(0, 10)}. ` +
  `Money is in Nepali rupees (Rs). Answer only from the results of the functions you call, never from memory, and never invent products, quantities, dates or orders. ` +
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
      system: system(await company()), message, tools, run,
      onCall: (name, result) => { supporting[name] = result; },
    });
    sendJson(response, 200, { answer, supporting_data: supporting } satisfies AiChatResponse);
  } catch (e) {
    unavailable(response, e);
  }
}

function fallbackSummary(d: Omit<BusinessSummary, "summary">): string {
  const low = d.low_stock_products.map((p) => `${p.name} (${p.current_stock} left, minimum ${p.minimum_stock})`);
  const lines = [
    low.length ? `${low.length} product${low.length > 1 ? "s are" : " is"} at or below minimum: ${low.join(", ")}.` : "No products are below their minimum stock.",
    d.pending_orders.length ? `${d.pending_orders.length} reorder request${d.pending_orders.length > 1 ? "s wait" : " waits"} for approval.` : "No reorder requests are waiting for approval.",
    d.recent_shortfalls.length ? `${d.recent_shortfalls.length} recent delivery shortfall${d.recent_shortfalls.length > 1 ? "s" : ""}: ${d.recent_shortfalls.map((s) => `${s.product_name} short by ${s.shortfall_quantity}`).join(", ")}.` : "No recent delivery shortfalls.",
    d.top_moving_products.length ? `Fastest movers: ${d.top_moving_products.map((p) => `${p.product_name} (${p.movement_quantity})`).join(", ")}.` : "",
  ];
  return lines.filter(Boolean).join("\n");
}

export async function handleAiSummary(response: ServerResponse): Promise<void> {
  try {
    const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const [low, pending, shortfalls, top] = await Promise.all([
      q.listLowStock(), q.getPendingOrders(), q.getShortfalls({ date_from: since }), q.topMovingProducts({ date_from: since, limit: 5 }),
    ]);
    const data = { low_stock_products: low, pending_orders: pending, recent_shortfalls: shortfalls, top_moving_products: top };
    let summary = fallbackSummary(data);
    let source: BusinessSummary["source"] = "fallback";
    if (isAiConfigured()) {
      try {
        summary = await writeText(
          `You write short daily briefings for the manager${await company()}. Use only the data given, never invent figures. Money is in Rs.`,
          `Write a concise business briefing (under 110 words, plain text, no markdown) covering low-stock products, pending approvals, recent delivery shortfalls and top-moving products, and end with the one thing to do first. Data for the last 30 days:\n${JSON.stringify({
            low_stock: low.map((p) => ({ name: p.name, stock: p.current_stock, minimum: p.minimum_stock, target: p.target_stock, supplier: p.supplier_name })),
            pending_orders: pending.map((o) => ({ product: o.product_name, quantity: o.quantity, automatic: o.is_automatic, supplier: o.supplier_name })),
            shortfalls: shortfalls.map((s) => ({ product: s.product_name, ordered: s.ordered_quantity, received: s.received_quantity })),
            top_moving: top,
          })}`,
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
