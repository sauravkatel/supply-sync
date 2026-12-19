import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  CreateProductRequest,
  PaginatedResponse,
  Product,
  UpdateProductRequest,
} from "@repo/api-contract";
import { isDatabaseConfigured, query } from "../../database.js";
import { readJsonBody, sendJson } from "../auth/auth.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const productFields = [
  "name",
  "sku",
  "unit",
  "minimum_stock",
  "target_stock",
  "supplier_name",
  "unit_cost",
] as const;
type ProductField = (typeof productFields)[number];
const allowedProductFields = new Set<string>(productFields);

class ProductStoreError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code: string,
  ) {
    super(message);
  }
}

function productFromRow(row: Record<string, unknown>): Product {
  const timestamp = (value: unknown): string =>
    value instanceof Date ? value.toISOString() : String(value);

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

function stockQuery(whereClause: string): string {
  return `select p.id, p.name, p.sku, p.unit, p.minimum_stock, p.target_stock,
                 p.supplier_name, p.unit_cost, p.created_at, p.updated_at,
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
            ) stock on true
            ${whereClause}`;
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

function sendProductStoreError(
  response: ServerResponse,
  error: unknown,
  action: string,
): void {
  if (error instanceof ProductStoreError) {
    sendJson(response, error.statusCode, {
      code: error.code,
      message: error.message,
    });
    return;
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  ) {
    sendJson(response, 409, {
      code: "duplicate_sku",
      message: "A product with this SKU already exists.",
      details: { field: "sku" },
    });
    return;
  }

  console.error(`Product ${action} failed.`, error);
  sendJson(response, 503, {
    code: "service_unavailable",
    message: "Product service is temporarily unavailable.",
  });
}

function parsePageParameters(
  request: IncomingMessage,
):
  | { page: number; pageSize: number; search: string | null }
  | { fields: Record<string, string> } {
  const url = new URL(
    request.url ?? "/",
    `http://${request.headers.host ?? "localhost"}`,
  );
  const pageText = url.searchParams.get("page");
  const pageSizeText = url.searchParams.get("page_size");
  const searchText = url.searchParams.get("search");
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

  const search = searchText?.trim() ?? null;
  if (searchText !== null && (!search || search.length > 100)) {
    fields.search = "Search must contain between 1 and 100 characters.";
  }

  return Object.keys(fields).length > 0
    ? { fields }
    : { page, pageSize, search };
}

function validateProductInput(
  input: unknown,
  partial: boolean,
): { value: Partial<CreateProductRequest>; fields: Record<string, string> } {
  const fields: Record<string, string> = {};
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return {
      value: {},
      fields: { body: "Request body must be a JSON object." },
    };
  }

  const source = input as Record<string, unknown>;
  const value: Partial<CreateProductRequest> = {};
  for (const key of Object.keys(source)) {
    if (!allowedProductFields.has(key)) {
      fields[key] = "Unknown field.";
    }
  }
  if (partial && Object.keys(source).length === 0) {
    fields.body = "At least one product field must be provided.";
  }

  const stringRules = {
    name: { max: 150, label: "Name" },
    sku: { max: 64, label: "SKU" },
    unit: { label: "Unit" },
    supplier_name: { max: 150, label: "Supplier name" },
  } as const;

  for (const key of Object.keys(stringRules) as Array<
    keyof typeof stringRules
  >) {
    const raw = source[key];
    if (raw === undefined && partial) {
      continue;
    }
    const rule = stringRules[key];
    if (typeof raw !== "string" || raw.trim().length === 0) {
      fields[key] = `${rule.label} is required.`;
      continue;
    }
    const text = raw.trim();
    if ("max" in rule && text.length > rule.max) {
      fields[key] = `${rule.label} must be at most ${rule.max} characters.`;
      continue;
    }
    value[key] = text;
  }

  for (const key of ["minimum_stock", "target_stock"] as const) {
    const raw = source[key];
    if (raw === undefined && partial) {
      continue;
    }
    if (typeof raw !== "number" || !Number.isSafeInteger(raw) || raw < 0) {
      fields[key] = `${key} must be a non-negative integer.`;
      continue;
    }
    value[key] = raw;
  }

  const unitCost = source.unit_cost;
  if (!(unitCost === undefined && partial)) {
    if (
      typeof unitCost !== "number" ||
      !Number.isFinite(unitCost) ||
      unitCost < 0
    ) {
      fields.unit_cost = "Unit cost must be a non-negative number.";
    } else {
      value.unit_cost = unitCost;
    }
  }

  return { value, fields };
}

function fieldColumns(fields: Partial<CreateProductRequest>): ProductField[] {
  return productFields.filter((field) => fields[field] !== undefined);
}

function ensureDatabaseConfigured(): void {
  if (!isDatabaseConfigured()) {
    throw new ProductStoreError(
      "Product service is temporarily unavailable.",
      503,
      "service_unavailable",
    );
  }
}

async function findProduct(
  productId: string,
): Promise<Record<string, unknown> | undefined> {
  const result = await query(
    `${stockQuery("where p.id = $1")}
      limit 1`,
    [productId],
  );
  return result.rows[0] as Record<string, unknown> | undefined;
}

export async function handleListProducts(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const parameters = parsePageParameters(request);
  if ("fields" in parameters) {
    sendValidationError(response, parameters.fields);
    return;
  }

  const { page, pageSize, search } = parameters;
  const filter =
    search === null ? "" : "where p.name ilike $1 or p.sku ilike $1";
  const values = search === null ? [] : [`%${search}%`];
  try {
    ensureDatabaseConfigured();
    const countResult = await query(
      `select count(*)::int as total
         from public.products p
         ${filter}`,
      values,
    );
    const listValues = [...values, pageSize, (page - 1) * pageSize];
    const limitPosition = listValues.length - 1;
    const offsetPosition = listValues.length;
    const result = await query(
      `${stockQuery(filter)}
        order by p.name, p.id
        limit $${limitPosition} offset $${offsetPosition}`,
      listValues,
    );
    const payload: PaginatedResponse<Product> = {
      items: result.rows.map((row) =>
        productFromRow(row as Record<string, unknown>),
      ),
      total: Number(countResult.rows[0]?.total ?? 0),
      page,
      page_size: pageSize,
    };
    sendJson(response, 200, payload);
  } catch (error) {
    sendProductStoreError(response, error, "list");
  }
}

export async function handleGetProduct(
  productId: string,
  response: ServerResponse,
): Promise<void> {
  if (!uuidPattern.test(productId)) {
    sendJson(response, 404, {
      code: "not_found",
      message: "The requested product was not found.",
    });
    return;
  }

  try {
    ensureDatabaseConfigured();
    const row = await findProduct(productId);
    if (!row) {
      sendJson(response, 404, {
        code: "not_found",
        message: "The requested product was not found.",
      });
      return;
    }
    sendJson(response, 200, productFromRow(row));
  } catch (error) {
    sendProductStoreError(response, error, "lookup");
  }
}

export async function handleCreateProduct(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const body = await readJsonBody(request);
  if (body === undefined) {
    sendValidationError(response, { body: "Request body must be valid JSON." });
    return;
  }
  const { value, fields } = validateProductInput(body, false);
  if (Object.keys(fields).length > 0) {
    sendValidationError(response, fields);
    return;
  }

  const product = value as CreateProductRequest;
  try {
    ensureDatabaseConfigured();
    const duplicate = await query(
      `select 1 from public.products where lower(sku) = lower($1) limit 1`,
      [product.sku],
    );
    if (duplicate.rows.length > 0) {
      sendJson(response, 409, {
        code: "duplicate_sku",
        message: `A product with SKU ${product.sku} already exists.`,
        details: { field: "sku", value: product.sku },
      });
      return;
    }

    const id = randomUUID();
    const inserted = await query(
      `insert into public.products
         (id, name, sku, unit, minimum_stock, target_stock, supplier_name, unit_cost)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       returning id, name, sku, unit, minimum_stock, target_stock,
                 supplier_name, unit_cost, created_at, updated_at`,
      [
        id,
        product.name,
        product.sku,
        product.unit,
        product.minimum_stock,
        product.target_stock,
        product.supplier_name,
        product.unit_cost,
      ],
    );
    const row = inserted.rows[0] as Record<string, unknown> | undefined;
    if (!row) {
      throw new Error("Product insert did not return the created product.");
    }
    sendJson(response, 201, productFromRow({ ...row, current_stock: 0 }));
  } catch (error) {
    sendProductStoreError(response, error, "creation");
  }
}

export async function handleUpdateProduct(
  productId: string,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (!uuidPattern.test(productId)) {
    sendJson(response, 404, {
      code: "not_found",
      message: "The requested product was not found.",
    });
    return;
  }
  const body = await readJsonBody(request);
  if (body === undefined) {
    sendValidationError(response, { body: "Request body must be valid JSON." });
    return;
  }
  const { value, fields } = validateProductInput(body, true);
  if (Object.keys(fields).length > 0) {
    sendValidationError(response, fields);
    return;
  }

  const update = value as UpdateProductRequest;
  const columns = fieldColumns(update);
  try {
    ensureDatabaseConfigured();
    if (update.sku !== undefined) {
      const duplicate = await query(
        `select 1 from public.products
          where lower(sku) = lower($1) and id <> $2
          limit 1`,
        [update.sku, productId],
      );
      if (duplicate.rows.length > 0) {
        sendJson(response, 409, {
          code: "duplicate_sku",
          message: `A product with SKU ${update.sku} already exists.`,
          details: { field: "sku" },
        });
        return;
      }
    }

    const values: (string | number | boolean | null)[] = columns.map(
      (column) => update[column] as string | number,
    );
    values.push(productId);
    const assignments = columns.map(
      (column, index) => `${column} = $${index + 1}`,
    );
    assignments.push("updated_at = now()");
    const result = await query(
      `update public.products
          set ${assignments.join(", ")}
        where id = $${values.length}
       returning id`,
      values,
    );
    if (result.rows.length === 0) {
      sendJson(response, 404, {
        code: "not_found",
        message: "The requested product was not found.",
      });
      return;
    }

    const row = await findProduct(productId);
    if (!row) {
      sendJson(response, 404, {
        code: "not_found",
        message: "The requested product was not found.",
      });
      return;
    }
    sendJson(response, 200, productFromRow(row));
  } catch (error) {
    sendProductStoreError(response, error, "update");
  }
}
