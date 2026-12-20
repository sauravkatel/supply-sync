import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  MovementType,
  Order,
  PaginatedResponse,
  Product,
  StockMovement,
  StockMovementResult,
} from "@repo/api-contract";
import {
  isDatabaseConfigured,
  query,
  withTransaction,
} from "../../database.js";
import { readJsonBody, sendJson } from "../auth/auth.js";
import { sendLowStockEmail } from "../notify/email.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const movementTypes: readonly MovementType[] = ["IN", "OUT", "ADJUSTMENT"];

function timestamp(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function movementFromRow(row: Record<string, unknown>): StockMovement {
  return {
    id: String(row.id),
    product_id: String(row.product_id),
    product_name: String(row.product_name),
    product_sku: String(row.product_sku),
    quantity: Number(row.quantity),
    movement_type: String(row.movement_type) as MovementType,
    user_id: String(row.user_id),
    user_name: String(row.user_name),
    note: row.note === null ? null : String(row.note),
    timestamp: timestamp(row.timestamp),
  };
}

function productFromRow(row: Record<string, unknown>): Product {
  return {
    id: String(row.id),
    name: String(row.name),
    sku: String(row.sku),
    unit: String(row.unit),
    minimum_stock: Number(row.minimum_stock),
    target_stock: Number(row.target_stock),
    supplier_name: String(row.supplier_name),
    unit_cost: Number(row.unit_cost),
    current_stock: Number(row.current_stock),
    created_at: timestamp(row.created_at),
    updated_at: timestamp(row.updated_at),
  };
}

function orderFromRow(row: Record<string, unknown>): Order {
  const nullableTimestamp = (value: unknown): string | null =>
    value === null || value === undefined ? null : timestamp(value);

  return {
    id: String(row.id),
    product_id: String(row.product_id),
    product_name: String(row.product_name),
    product_sku: String(row.product_sku),
    quantity: Number(row.quantity),
    received_quantity: Number(row.received_quantity),
    unit_cost: Number(row.unit_cost),
    supplier_name: String(row.supplier_name),
    status: String(row.status) as Order["status"],
    is_automatic: Boolean(row.is_automatic),
    created_by: String(row.created_by),
    approved_by: row.approved_by === null ? null : String(row.approved_by),
    rejection_note:
      row.rejection_note === null ? null : String(row.rejection_note),
    created_at: timestamp(row.created_at),
    updated_at: timestamp(row.updated_at),
    ordered_at: nullableTimestamp(row.ordered_at),
    received_at: nullableTimestamp(row.received_at),
  };
}

function sendValidationError(
  response: ServerResponse,
  fields: Record<string, string>,
): void {
  sendJson(response, 422, {
    code: "validation_error",
    message: "One or more fields are invalid.",
    details: { fields },
  });
}

function sendNotFound(response: ServerResponse, productId?: string): void {
  sendJson(response, 404, {
    code: "product_not_found",
    message: "Product was not found.",
    ...(productId ? { details: { product_id: productId } } : {}),
  });
}

function ensureDatabaseConfigured(): boolean {
  if (isDatabaseConfigured()) return true;
  return false;
}

const movementSelect = `select m.id, m.product_id, p.name as product_name,
                               p.sku as product_sku, m.quantity,
                               m.movement_type, m.user_id,
                               coalesce(u.name, u.email, 'Unknown user') as user_name,
                               m.note, m.timestamp
                          from public.stock_movements m
                          join public.products p on p.id = m.product_id
                          left join public.users u on u.id::text = m.user_id::text`;

const productStockSelect = `select p.id, p.name, p.sku, p.unit,
                                   p.minimum_stock, p.target_stock,
                                   p.supplier_name, p.unit_cost,
                                   p.created_at, p.updated_at,
                                   stock.current_stock
                              from public.products p
                              left join lateral (
                                select coalesce(sum(
                                  case
                                    when movement_type = 'IN' then quantity
                                    when movement_type = 'OUT' then -quantity
                                    when movement_type = 'ADJUSTMENT' then quantity
                                    else 0
                                  end
                                ), 0) as current_stock
                                  from public.stock_movements
                                 where product_id = p.id
                              ) stock on true`;

const orderSelect = `select o.id, o.product_id, p.name as product_name,
                            p.sku as product_sku, o.quantity,
                            o.received_quantity, o.unit_cost,
                            o.supplier_name, o.status, o.is_automatic,
                            o.created_by, o.approved_by, o.rejection_note,
                            o.created_at, o.updated_at, o.ordered_at, o.received_at
                       from public.orders o
                       join public.products p on p.id = o.product_id`;

export async function handleListStockMovements(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const url = new URL(
    request.url ?? "/",
    `http://${request.headers.host ?? "localhost"}`,
  );
  const productId = url.searchParams.get("product_id");
  const dateFrom = url.searchParams.get("date_from");
  const dateTo = url.searchParams.get("date_to");
  const typeText = url.searchParams.get("type");
  const pageText = url.searchParams.get("page");
  const pageSizeText = url.searchParams.get("page_size");
  const page = pageText === null ? 1 : Number(pageText);
  const pageSize = pageSizeText === null ? 20 : Number(pageSizeText);
  const fields: Record<string, string> = {};

  if (!Number.isSafeInteger(page) || page < 1) {
    fields.page = "Page must be an integer greater than or equal to 1.";
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    fields.page_size = "Page size must be an integer between 1 and 100.";
  }
  if (
    Number.isSafeInteger(page) &&
    Number.isSafeInteger(pageSize) &&
    !Number.isSafeInteger((page - 1) * pageSize)
  ) {
    fields.page = "Page is too large.";
  }
  if (productId !== null && !uuidPattern.test(productId)) {
    fields.product_id = "Product ID must be a UUID.";
  }
  for (const [field, value] of [
    ["date_from", dateFrom],
    ["date_to", dateTo],
  ] as const) {
    if (
      value !== null &&
      (!value.trim() || !Number.isFinite(Date.parse(value)))
    ) {
      fields[field] = "A valid date-time is required.";
    }
  }
  if (
    dateFrom !== null &&
    dateTo !== null &&
    Number.isFinite(Date.parse(dateFrom)) &&
    Number.isFinite(Date.parse(dateTo)) &&
    Date.parse(dateFrom) > Date.parse(dateTo)
  ) {
    fields.date_from = "Must be earlier than or equal to date_to.";
  }
  if (typeText !== null && !movementTypes.includes(typeText as MovementType)) {
    fields.type = "Type must be IN, OUT, or ADJUSTMENT.";
  }
  if (Object.keys(fields).length > 0) {
    sendValidationError(response, fields);
    return;
  }
  if (!ensureDatabaseConfigured()) {
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Inventory service is temporarily unavailable.",
    });
    return;
  }

  const values: (string | number)[] = [];
  const clauses: string[] = [];
  if (productId !== null) {
    values.push(productId);
    clauses.push(`m.product_id = $${values.length}`);
  }
  if (dateFrom !== null) {
    values.push(dateFrom);
    clauses.push(`m.timestamp >= $${values.length}`);
  }
  if (dateTo !== null) {
    values.push(dateTo);
    clauses.push(`m.timestamp <= $${values.length}`);
  }
  if (typeText !== null) {
    values.push(typeText);
    clauses.push(`m.movement_type = $${values.length}`);
  }
  const where = clauses.length > 0 ? `where ${clauses.join(" and ")}` : "";

  try {
    const countResult = await query(
      `select count(*)::int as total
         from public.stock_movements m
         ${where}`,
      values,
    );
    const listValues = [...values, pageSize, (page - 1) * pageSize];
    const result = await query(
      `${movementSelect}
       ${where}
       order by m.timestamp desc, m.id
       limit $${listValues.length - 1} offset $${listValues.length}`,
      listValues,
    );
    const payload: PaginatedResponse<StockMovement> = {
      items: result.rows.map((row) =>
        movementFromRow(row as Record<string, unknown>),
      ),
      total: Number(countResult.rows[0]?.total ?? 0),
      page,
      page_size: pageSize,
    };
    sendJson(response, 200, payload);
  } catch (error) {
    console.error("Inventory movement listing failed.", error);
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Inventory service is temporarily unavailable.",
    });
  }
}

export async function handleCreateStockMovement(
  request: IncomingMessage,
  response: ServerResponse,
  authenticatedUserId: string,
): Promise<void> {
  const body = await readJsonBody(request);
  if (
    body === undefined ||
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body)
  ) {
    sendValidationError(response, {
      body: "Request body must be a valid JSON object.",
    });
    return;
  }

  const input = body as Record<string, unknown>;
  const fields: Record<string, string> = {};
  if (
    typeof input.product_id !== "string" ||
    !uuidPattern.test(input.product_id)
  ) {
    fields.product_id = "Product ID must be a UUID.";
  }
  if (
    typeof input.movement_type !== "string" ||
    !movementTypes.includes(input.movement_type as MovementType)
  ) {
    fields.movement_type = "Type must be IN, OUT, or ADJUSTMENT.";
  }
  if (
    typeof input.quantity !== "number" ||
    !Number.isSafeInteger(input.quantity) ||
    input.quantity === 0 ||
    Math.abs(input.quantity) > 1_000_000 ||
    ((input.movement_type === "IN" || input.movement_type === "OUT") &&
      input.quantity < 0)
  ) {
    fields.quantity =
      "Quantity must be a nonzero integer up to 1,000,000; IN and OUT quantities must be positive.";
  }
  if (
    input.note !== undefined &&
    (typeof input.note !== "string" || input.note.length > 500)
  ) {
    fields.note = "Note must be a string with at most 500 characters.";
  }
  for (const key of Object.keys(input)) {
    if (!["product_id", "quantity", "movement_type", "note"].includes(key)) {
      fields[key] = "Unknown field.";
    }
  }
  if (Object.keys(fields).length > 0) {
    sendValidationError(response, fields);
    return;
  }
  if (!ensureDatabaseConfigured()) {
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Inventory service is temporarily unavailable.",
    });
    return;
  }

  const productId = input.product_id as string;
  const quantity = input.quantity as number;
  const movementType = input.movement_type as MovementType;
  const note =
    typeof input.note === "string" ? input.note.trim() || null : null;

  try {
    const result = await withTransaction(async (client) => {
      const productResult = await client.query(
        `select id, name, sku, unit, minimum_stock, target_stock,
                supplier_name, unit_cost, created_at, updated_at
           from public.products
          where id = $1
          for update`,
        [productId],
      );
      const productRow = productResult.rows[0] as
        Record<string, unknown> | undefined;
      if (!productRow) return { kind: "not_found" as const };

      const stockResult = await client.query(
        `select coalesce(sum(
                  case
                    when movement_type = 'IN' then quantity
                    when movement_type = 'OUT' then -quantity
                    when movement_type = 'ADJUSTMENT' then quantity
                    else 0
                  end
                ), 0) as current_stock
           from public.stock_movements
          where product_id = $1`,
        [productId],
      );
      const currentStock = Number(stockResult.rows[0]?.current_stock ?? 0);
      const nextStock =
        currentStock + (movementType === "OUT" ? -quantity : quantity);
      if (!Number.isSafeInteger(nextStock) || nextStock < 0) {
        return {
          kind: "insufficient_stock" as const,
          availableStock: currentStock,
        };
      }

      const movementId = randomUUID();
      await client.query(
        `insert into public.stock_movements
           (id, product_id, quantity, movement_type, user_id, note)
         values ($1, $2, $3, $4, $5, $6)`,
        [
          movementId,
          productId,
          quantity,
          movementType,
          authenticatedUserId,
          note,
        ],
      );

      let automaticOrderId: string | null = null;
      if (
        movementType === "OUT" &&
        nextStock <= Number(productRow.minimum_stock)
      ) {
        const openOrderResult = await client.query(
          `select 1
             from public.orders
            where product_id = $1
              and status not in ('Received', 'Rejected', 'Cancelled')
            limit 1`,
          [productId],
        );
        const reorderQuantity = Number(productRow.target_stock) - nextStock;
        if (openOrderResult.rows.length === 0 && reorderQuantity > 0) {
          automaticOrderId = randomUUID();
          await client.query(
            `insert into public.orders
               (id, product_id, quantity, received_quantity, unit_cost,
                supplier_name, status, is_automatic, created_by)
             values ($1, $2, $3, 0, $4, $5, 'Pending', true, $6)`,
            [
              automaticOrderId,
              productId,
              reorderQuantity,
              Number(productRow.unit_cost),
              String(productRow.supplier_name),
              authenticatedUserId,
            ],
          );
        }
      }

      const movementResult = await client.query(
        `${movementSelect} where m.id = $1`,
        [movementId],
      );
      const updatedProductResult = await client.query(
        `${productStockSelect} where p.id = $1`,
        [productId],
      );
      let order: Order | null = null;
      if (automaticOrderId) {
        const orderResult = await client.query(
          `${orderSelect} where o.id = $1`,
          [automaticOrderId],
        );
        const row = orderResult.rows[0] as Record<string, unknown> | undefined;
        if (!row) throw new Error("Automatic reorder could not be loaded.");
        order = orderFromRow(row);
      }

      const movementRow = movementResult.rows[0] as
        Record<string, unknown> | undefined;
      const updatedProductRow = updatedProductResult.rows[0] as
        Record<string, unknown> | undefined;
      if (!movementRow || !updatedProductRow) {
        throw new Error("Recorded stock movement could not be loaded.");
      }
      return {
        kind: "success" as const,
        movement: movementFromRow(movementRow),
        product: productFromRow(updatedProductRow),
        automaticOrder: order,
        low:
          movementType === "OUT" &&
          currentStock > Number(productRow.minimum_stock) &&
          nextStock <= Number(productRow.minimum_stock)
            ? { name: String(productRow.name), stock: nextStock, minimum: Number(productRow.minimum_stock) }
            : null,
      };
    });

    if (result.kind === "not_found") {
      sendNotFound(response, productId);
      return;
    }
    if (result.kind === "insufficient_stock") {
      sendJson(response, 409, {
        code: "insufficient_stock",
        message:
          movementType === "OUT"
            ? "The requested OUT quantity exceeds available stock."
            : "The stock adjustment would reduce inventory below zero.",
        details: {
          available_stock: result.availableStock,
          requested_quantity: quantity,
        },
      });
      return;
    }
    if (result.low) await sendLowStockEmail(authenticatedUserId, result.low);
    const payload: StockMovementResult = {
      movement: result.movement,
      product: result.product,
      automatic_order: result.automaticOrder,
    };
    sendJson(response, 201, payload);
  } catch (error) {
    console.error("Inventory movement creation failed.", error);
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Inventory service is temporarily unavailable.",
    });
  }
}
