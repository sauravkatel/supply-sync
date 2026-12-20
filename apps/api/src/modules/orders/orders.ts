import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  CreateOrderRequest,
  Order,
  OrderStatus,
  PaginatedResponse,
  ReceiveOrderRequest,
  ReceiveOrderResponse,
  User,
} from "@repo/api-contract";
import {
  isDatabaseConfigured,
  query,
  withTransaction,
} from "../../database.js";
import { readJsonBody, sendJson } from "../auth/auth.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const orderStatuses: readonly OrderStatus[] = [
  "Pending",
  "Approved",
  "Ordered",
  "Received",
  "Partially Received",
  "Rejected",
  "Cancelled",
];

class OrderStoreError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code: string,
  ) {
    super(message);
  }
}

function timestamp(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function orderFromRow(row: Record<string, unknown>): Order {
  return {
    id: String(row.id),
    product_id: String(row.product_id),
    product_name: String(row.product_name),
    product_sku: String(row.product_sku),
    quantity: Number(row.quantity),
    received_quantity: Number(row.received_quantity),
    unit_cost: Number(row.unit_cost),
    supplier_name: String(row.supplier_name),
    status: String(row.status) as OrderStatus,
    is_automatic: Boolean(row.is_automatic),
    created_by: String(row.created_by),
    created_by_name: row.created_by_name == null ? undefined : String(row.created_by_name),
    approved_by: row.approved_by === null ? null : String(row.approved_by),
    rejection_note:
      row.rejection_note === null ? null : String(row.rejection_note),
    created_at: timestamp(row.created_at) ?? "",
    updated_at: timestamp(row.updated_at) ?? "",
    ordered_at: timestamp(row.ordered_at),
    received_at: timestamp(row.received_at),
  };
}

const orderSelect = `select o.id, o.product_id, p.name as product_name,
                            p.sku as product_sku, o.quantity,
                            o.received_quantity, o.unit_cost,
                            o.supplier_name, o.status, o.is_automatic,
                            o.created_by, cu.name as created_by_name, o.approved_by, o.rejection_note,
                            o.created_at, o.updated_at, o.ordered_at, o.received_at
                       from public.orders o
                       join public.products p on p.id = o.product_id
                       left join public.users cu on cu.id::text = o.created_by::text`;

function ensureDatabaseConfigured(): void {
  if (!isDatabaseConfigured()) {
    throw new OrderStoreError(
      "Order service is temporarily unavailable.",
      503,
      "service_unavailable",
    );
  }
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

function sendStoreError(
  response: ServerResponse,
  error: unknown,
  action: string,
): void {
  if (error instanceof OrderStoreError) {
    sendJson(response, error.statusCode, {
      code: error.code,
      message: error.message,
    });
    return;
  }
  console.error(`Order ${action} failed.`, error);
  sendJson(response, 503, {
    code: "service_unavailable",
    message: "Order service is temporarily unavailable.",
  });
}

function sendInvalidTransition(
  response: ServerResponse,
  message: string,
  status: string,
  extra: Record<string, unknown> = {},
): void {
  sendJson(response, 409, {
    code: "invalid_order_transition",
    message,
    details: { current_status: status, ...extra },
  });
}

async function findOrder(
  orderId: string,
): Promise<Record<string, unknown> | undefined> {
  const result = await query(`${orderSelect} where o.id = $1 limit 1`, [
    orderId,
  ]);
  return result.rows[0] as Record<string, unknown> | undefined;
}

function sendNotFound(response: ServerResponse): void {
  sendJson(response, 404, {
    code: "not_found",
    message: "The requested order was not found.",
  });
}

export async function handleListOrders(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const url = new URL(
    request.url ?? "/",
    `http://${request.headers.host ?? "localhost"}`,
  );
  const statusText = url.searchParams.get("status");
  const productId = url.searchParams.get("product_id");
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
    statusText !== null &&
    !orderStatuses.includes(statusText as OrderStatus)
  ) {
    fields.status = "Status must be one of the supported order statuses.";
  }
  if (productId !== null && !uuidPattern.test(productId)) {
    fields.product_id = "Product ID must be a UUID.";
  }
  if (Object.keys(fields).length > 0) {
    sendValidationError(response, fields);
    return;
  }

  const values: (string | number)[] = [];
  const clauses: string[] = [];
  if (statusText !== null) {
    values.push(statusText);
    clauses.push(`o.status = $${values.length}`);
  }
  if (productId !== null) {
    values.push(productId);
    clauses.push(`o.product_id = $${values.length}`);
  }
  const where = clauses.length > 0 ? `where ${clauses.join(" and ")}` : "";

  try {
    ensureDatabaseConfigured();
    const count = await query(
      `select count(*)::int as total
         from public.orders o
         ${where}`,
      values,
    );
    const listValues = [...values, pageSize, (page - 1) * pageSize];
    const result = await query(
      `${orderSelect} ${where}
        order by o.created_at desc, o.id
        limit $${listValues.length - 1} offset $${listValues.length}`,
      listValues,
    );
    const payload: PaginatedResponse<Order> = {
      items: result.rows.map((row) =>
        orderFromRow(row as Record<string, unknown>),
      ),
      total: Number(count.rows[0]?.total ?? 0),
      page,
      page_size: pageSize,
    };
    sendJson(response, 200, payload);
  } catch (error) {
    sendStoreError(response, error, "list");
  }
}

export async function handleGetOrder(
  orderId: string,
  response: ServerResponse,
): Promise<void> {
  if (!uuidPattern.test(orderId)) {
    sendNotFound(response);
    return;
  }
  try {
    ensureDatabaseConfigured();
    const row = await findOrder(orderId);
    if (!row) {
      sendNotFound(response);
      return;
    }
    sendJson(response, 200, orderFromRow(row));
  } catch (error) {
    sendStoreError(response, error, "lookup");
  }
}

export async function handleCreateOrder(
  request: IncomingMessage,
  response: ServerResponse,
  authenticatedUser: User,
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
    typeof input.quantity !== "number" ||
    !Number.isSafeInteger(input.quantity) ||
    input.quantity < 1 ||
    input.quantity > 1_000_000
  ) {
    fields.quantity = "Quantity must be an integer between 1 and 1,000,000.";
  }
  for (const key of Object.keys(input)) {
    if (key !== "product_id" && key !== "quantity") {
      fields[key] = "Unknown field.";
    }
  }
  if (Object.keys(fields).length > 0) {
    sendValidationError(response, fields);
    return;
  }

  const value = input as unknown as CreateOrderRequest;
  try {
    ensureDatabaseConfigured();
    const product = await query(
      `select id, supplier_name, unit_cost
         from public.products
        where id = $1
        limit 1`,
      [value.product_id],
    );
    const productRow = product.rows[0] as Record<string, unknown> | undefined;
    if (!productRow) {
      sendJson(response, 404, {
        code: "product_not_found",
        message: "Product was not found.",
        details: { product_id: value.product_id },
      });
      return;
    }

    const id = randomUUID();
    const inserted = await query(
      `insert into public.orders
         (id, product_id, quantity, received_quantity, unit_cost,
          supplier_name, status, is_automatic, created_by)
       values ($1, $2, $3, 0, $4, $5, 'Pending', false, $6)
       returning id`,
      [
        id,
        value.product_id,
        value.quantity,
        Number(productRow.unit_cost),
        String(productRow.supplier_name),
        authenticatedUser.id,
      ],
    );
    if (inserted.rows.length === 0) {
      throw new Error("Order insert did not return the created order.");
    }
    const row = await findOrder(id);
    if (!row) {
      throw new Error("Created order could not be loaded.");
    }
    sendJson(response, 201, orderFromRow(row));
  } catch (error) {
    sendStoreError(response, error, "creation");
  }
}

export async function handleApproveOrder(
  orderId: string,
  authenticatedUser: User,
  response: ServerResponse,
): Promise<void> {
  if (!uuidPattern.test(orderId)) {
    sendNotFound(response);
    return;
  }
  try {
    ensureDatabaseConfigured();
    const current = await findOrder(orderId);
    if (!current) {
      sendNotFound(response);
      return;
    }
    if (current.status !== "Pending") {
      sendInvalidTransition(
        response,
        "Only Pending orders can be approved.",
        String(current.status),
        { allowed_status: "Pending" },
      );
      return;
    }
    await query(
      `update public.orders
          set status = 'Approved', approved_by = $1,
              rejection_note = null, updated_at = now()
        where id = $2`,
      [authenticatedUser.id, orderId],
    );
    const row = await findOrder(orderId);
    sendJson(response, 200, row ? orderFromRow(row) : null);
  } catch (error) {
    sendStoreError(response, error, "approval");
  }
}

export async function handleRejectOrder(
  orderId: string,
  request: IncomingMessage,
  _authenticatedUser: User,
  response: ServerResponse,
): Promise<void> {
  if (!uuidPattern.test(orderId)) {
    sendNotFound(response);
    return;
  }
  const body = await readJsonBody(request);
  if (body !== null && body !== undefined) {
    if (
      typeof body !== "object" ||
      Array.isArray(body) ||
      Object.keys(body).some((key) => key !== "note")
    ) {
      sendValidationError(response, {
        body: "Request body must be a JSON object containing only note.",
      });
      return;
    }
  }
  const note =
    body === null || body === undefined
      ? null
      : (body as Record<string, unknown>).note;
  if (note !== null && note !== undefined) {
    if (typeof note !== "string" || note.length < 1 || note.length > 500) {
      sendValidationError(response, {
        note: "Note must contain between 1 and 500 characters.",
      });
      return;
    }
  }

  try {
    ensureDatabaseConfigured();
    const current = await findOrder(orderId);
    if (!current) {
      sendNotFound(response);
      return;
    }
    if (current.status !== "Pending") {
      sendInvalidTransition(
        response,
        "Only Pending orders can be rejected.",
        String(current.status),
      );
      return;
    }
    await query(
      `update public.orders
          set status = 'Rejected', approved_by = null,
              rejection_note = $1, updated_at = now()
        where id = $2`,
      [typeof note === "string" ? note.trim() : null, orderId],
    );
    const row = await findOrder(orderId);
    sendJson(response, 200, row ? orderFromRow(row) : null);
  } catch (error) {
    sendStoreError(response, error, "rejection");
  }
}

export async function handleMarkOrderOrdered(
  orderId: string,
  _authenticatedUser: User,
  response: ServerResponse,
): Promise<void> {
  if (!uuidPattern.test(orderId)) {
    sendNotFound(response);
    return;
  }
  try {
    ensureDatabaseConfigured();
    const current = await findOrder(orderId);
    if (!current) {
      sendNotFound(response);
      return;
    }
    if (current.status !== "Approved") {
      sendInvalidTransition(
        response,
        "Only Approved orders can be marked as Ordered.",
        String(current.status),
      );
      return;
    }
    await query(
      `update public.orders
          set status = 'Ordered', ordered_at = now(), updated_at = now()
        where id = $1`,
      [orderId],
    );
    const row = await findOrder(orderId);
    sendJson(response, 200, row ? orderFromRow(row) : null);
  } catch (error) {
    sendStoreError(response, error, "ordered transition");
  }
}

export async function handleCancelOrder(
  orderId: string,
  _authenticatedUser: User,
  response: ServerResponse,
): Promise<void> {
  if (!uuidPattern.test(orderId)) {
    sendNotFound(response);
    return;
  }
  try {
    ensureDatabaseConfigured();
    const current = await findOrder(orderId);
    if (!current) {
      sendNotFound(response);
      return;
    }
    const status = String(current.status);
    if (
      status === "Received" ||
      status === "Rejected" ||
      status === "Cancelled"
    ) {
      sendInvalidTransition(
        response,
        status === "Received"
          ? "A fully Received order cannot be cancelled."
          : `A ${status} order cannot be cancelled.`,
        status,
      );
      return;
    }
    await query(
      `update public.orders
          set status = 'Cancelled', updated_at = now()
        where id = $1`,
      [orderId],
    );
    const row = await findOrder(orderId);
    sendJson(response, 200, row ? orderFromRow(row) : null);
  } catch (error) {
    sendStoreError(response, error, "cancellation");
  }
}

export async function handleReceiveOrder(
  orderId: string,
  request: IncomingMessage,
  authenticatedUser: User,
  response: ServerResponse,
): Promise<void> {
  if (!uuidPattern.test(orderId)) {
    sendNotFound(response);
    return;
  }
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
    typeof input.received_quantity !== "number" ||
    !Number.isSafeInteger(input.received_quantity) ||
    input.received_quantity < 1
  ) {
    fields.received_quantity =
      "Received quantity must be an integer greater than or equal to 1.";
  }
  if (
    input.note !== undefined &&
    (typeof input.note !== "string" || input.note.length > 500)
  ) {
    fields.note = "Note must be a string with at most 500 characters.";
  }
  for (const key of Object.keys(input)) {
    if (key !== "received_quantity" && key !== "note") {
      fields[key] = "Unknown field.";
    }
  }
  if (Object.keys(fields).length > 0) {
    sendValidationError(response, fields);
    return;
  }
  const value = input as unknown as ReceiveOrderRequest;

  try {
    ensureDatabaseConfigured();
    const result = await withTransaction(async (client) => {
      const orderResult = await client.query(
        `${orderSelect} where o.id = $1 for update of o limit 1`,
        [orderId],
      );
      const current = orderResult.rows[0] as
        Record<string, unknown> | undefined;
      if (!current) {
        return { kind: "not_found" as const };
      }

      const status = String(current.status);
      if (status !== "Ordered" && status !== "Partially Received") {
        return {
          kind: "invalid_transition" as const,
          message:
            "Goods can only be received for Ordered or Partially Received orders.",
          status,
        };
      }

      const orderedQuantity = Number(current.quantity);
      const alreadyReceived = Number(current.received_quantity);
      const remaining = orderedQuantity - alreadyReceived;
      if (value.received_quantity > remaining) {
        return {
          kind: "invalid_receipt" as const,
          details: {
            ordered_quantity: orderedQuantity,
            already_received_quantity: alreadyReceived,
            remaining_quantity: remaining,
            requested_received_quantity: value.received_quantity,
          },
        };
      }

      const newReceived = alreadyReceived + value.received_quantity;
      const fullyReceived = newReceived >= orderedQuantity;
      const newStatus: OrderStatus = fullyReceived
        ? "Received"
        : "Partially Received";

      await client.query(
        `update public.orders
            set received_quantity = $1, status = $2,
                received_at = case when $3 then now() else received_at end,
                updated_at = now()
          where id = $4`,
        [newReceived, newStatus, fullyReceived, orderId],
      );

      await client.query(
        `insert into public.stock_movements
           (id, product_id, quantity, movement_type, user_id, note)
         values ($1, $2, $3, 'IN', $4, $5)`,
        [
          randomUUID(),
          String(current.product_id),
          value.received_quantity,
          authenticatedUser.id,
          value.note?.trim() || null,
        ],
      );

      let deliveryShortfallId: string | null = null;
      const shortfall = orderedQuantity - newReceived;
      if (shortfall > 0) {
        const shortfallResult = await client.query(
          `insert into public.delivery_shortfalls
             (id, order_id, product_id, ordered_quantity,
              received_quantity, shortfall_quantity)
           values ($1, $2, $3, $4, $5, $6)
           returning id`,
          [
            randomUUID(),
            orderId,
            String(current.product_id),
            orderedQuantity,
            newReceived,
            shortfall,
          ],
        );
        deliveryShortfallId = String(shortfallResult.rows[0]?.id ?? "");
      }

      const stockResult = await client.query(
        `select coalesce(sum(
                  case
                    when movement_type = 'IN' then quantity
                    when movement_type = 'OUT' then -quantity
                    when movement_type = 'ADJUSTMENT' then quantity
                    else 0
                  end
                ), 0)::int as current_stock
           from public.stock_movements
          where product_id = $1`,
        [String(current.product_id)],
      );
      const updated = await client.query(
        `${orderSelect} where o.id = $1 limit 1`,
        [orderId],
      );

      return {
        kind: "success" as const,
        order: orderFromRow(updated.rows[0] as Record<string, unknown>),
        shortfall,
        currentStock: Number(stockResult.rows[0]?.current_stock ?? 0),
        deliveryShortfallId,
      };
    });

    if (result.kind === "not_found") {
      sendNotFound(response);
      return;
    }
    if (result.kind === "invalid_transition") {
      sendInvalidTransition(response, result.message, result.status);
      return;
    }
    if (result.kind === "invalid_receipt") {
      sendJson(response, 409, {
        code: "invalid_receipt",
        message:
          "Received quantity exceeds the remaining quantity on this order.",
        details: result.details,
      });
      return;
    }

    const payload: ReceiveOrderResponse = {
      order: result.order,
      shortfall: result.shortfall,
      current_stock: result.currentStock,
      delivery_shortfall_id: result.deliveryShortfallId,
    };
    sendJson(response, 200, payload);
  } catch (error) {
    sendStoreError(response, error, "receipt");
  }
}
