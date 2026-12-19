import type { IncomingMessage, ServerResponse } from "node:http";
import type { AdminOverview, AdminUser, Role, User } from "@repo/api-contract";
import bcrypt from "bcryptjs";
import {
  isDatabaseConfigured,
  query,
  withTransaction,
} from "../../database.js";
import { readJsonBody, sendJson } from "../auth/auth.js";

const roles: readonly Role[] = ["Admin", "Manager", "Warehouse Staff"];
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pageSizeMaximum = 100;

interface AdminUserRow {
  [column: string]: unknown;
  id: string;
  name: string;
  email: string;
  role: Role;
  is_active: boolean;
  created_at: Date | string;
}

function adminUserFromRow(row: AdminUserRow): AdminUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    is_active: row.is_active,
    created_at:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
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

function sendAdministrationError(
  response: ServerResponse,
  error: unknown,
  action: string,
): void {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  ) {
    sendJson(response, 409, {
      code: "conflict",
      message: "A user with this email address already exists.",
    });
    return;
  }
  console.error(`Administration ${action} failed.`, error);
  sendJson(response, 503, {
    code: "service_unavailable",
    message: "Administration service is temporarily unavailable.",
  });
}

export async function handleGetAdminOverview(
  response: ServerResponse,
): Promise<void> {
  if (!isDatabaseConfigured()) {
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Administration service is temporarily unavailable.",
    });
    return;
  }

  try {
    const [counts, usersByRole] = await Promise.all([
      query(
        `select
           (select count(*)::int from public.users) as total_users,
           (select count(*)::int from public.users where is_active)
             as active_users,
           (select count(*)::int from public.products) as total_products,
           (select count(*)::int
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
             where stock.current_stock <= p.minimum_stock
           ) as low_stock_products,
           (select count(*)::int from public.stock_movements)
             as stock_movement_count,
           (select count(*)::int from public.orders) as total_orders,
           (select count(*)::int from public.orders where status = 'Pending')
             as pending_orders,
           (select count(*)::int from public.delivery_shortfalls)
             as delivery_shortfalls,
           (select coalesce(sum(stock.current_stock * p.unit_cost), 0)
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
           ) as total_inventory_value`,
      ),
      query(
        `select role, count(*)::int as count,
                count(*) filter (where is_active)::int as active_count
           from public.users
          group by role`,
      ),
    ]);

    const row = counts.rows[0] as Record<string, unknown> | undefined;
    const roleRows = new Map(
      usersByRole.rows.map((item) => [
        String(item.role),
        {
          count: Number(item.count),
          active_count: Number(item.active_count),
        },
      ]),
    );
    const overview: AdminOverview = {
      total_users: Number(row?.total_users ?? 0),
      active_users: Number(row?.active_users ?? 0),
      users_by_role: roles.map((role) => ({
        role,
        ...(roleRows.get(role) ?? { count: 0, active_count: 0 }),
      })),
      total_products: Number(row?.total_products ?? 0),
      low_stock_products: Number(row?.low_stock_products ?? 0),
      stock_movement_count: Number(row?.stock_movement_count ?? 0),
      total_orders: Number(row?.total_orders ?? 0),
      pending_orders: Number(row?.pending_orders ?? 0),
      delivery_shortfalls: Number(row?.delivery_shortfalls ?? 0),
      total_inventory_value: Number(row?.total_inventory_value ?? 0),
    };
    sendJson(response, 200, overview);
  } catch (error) {
    sendAdministrationError(response, error, "overview lookup");
  }
}

export async function handleListAdminUsers(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const url = new URL(
    request.url ?? "/",
    `http://${request.headers.host ?? "localhost"}`,
  );
  const page = Number(url.searchParams.get("page") ?? 1);
  const pageSize = Number(url.searchParams.get("page_size") ?? 20);
  const search = url.searchParams.get("search")?.trim() ?? "";
  const roleFilter = url.searchParams.get("role");
  const activeFilter = url.searchParams.get("active");
  const fields: Record<string, string> = {};

  if (!Number.isSafeInteger(page) || page < 1) {
    fields.page = "Page must be an integer greater than or equal to 1.";
  }
  if (
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > pageSizeMaximum
  ) {
    fields.page_size = `Page size must be an integer between 1 and ${pageSizeMaximum}.`;
  }
  if (search.length > 100) {
    fields.search = "Search must be at most 100 characters.";
  }
  if (roleFilter !== null && roleFilter !== undefined) {
    if (!roles.includes(roleFilter as Role)) {
      fields.role = "Role must be Admin, Manager, or Warehouse Staff.";
    }
  }
  if (
    activeFilter !== null &&
    activeFilter !== undefined &&
    activeFilter !== "true" &&
    activeFilter !== "false"
  ) {
    fields.active = "Active must be true or false.";
  }
  if (Object.keys(fields).length > 0) {
    sendValidationError(response, fields);
    return;
  }

  const clauses: string[] = [];
  const values: (string | number | boolean)[] = [];
  if (search) {
    values.push(`%${search}%`);
    clauses.push(
      `(name ilike $${values.length} or email ilike $${values.length})`,
    );
  }
  if (roleFilter) {
    values.push(roleFilter);
    clauses.push(`role = $${values.length}`);
  }
  if (activeFilter !== null && activeFilter !== undefined) {
    values.push(activeFilter === "true");
    clauses.push(`is_active = $${values.length}`);
  }
  const whereClause = clauses.length ? `where ${clauses.join(" and ")}` : "";

  try {
    if (!isDatabaseConfigured()) {
      throw new Error("Database connection is not configured.");
    }
    const countResult = await query(
      `select count(*)::int as total from public.users ${whereClause}`,
      values,
    );
    const listValues = [...values, pageSize, (page - 1) * pageSize];
    const result = await query<AdminUserRow>(
      `select id, name, email, role, is_active, created_at
         from public.users
         ${whereClause}
        order by created_at desc, email
        limit $${listValues.length - 1} offset $${listValues.length}`,
      listValues,
    );
    sendJson(response, 200, {
      items: result.rows.map(adminUserFromRow),
      total: Number(countResult.rows[0]?.total ?? 0),
      page,
      page_size: pageSize,
    });
  } catch (error) {
    sendAdministrationError(response, error, "user listing");
  }
}

export async function handleUpdateAdminUser(
  userId: string,
  request: IncomingMessage,
  authenticatedUser: User,
  response: ServerResponse,
): Promise<void> {
  if (!uuidPattern.test(userId)) {
    sendJson(response, 404, {
      code: "not_found",
      message: "The requested user was not found.",
    });
    return;
  }

  const body = await readJsonBody(request);
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    sendValidationError(response, {
      body: "Request body must be a valid JSON object.",
    });
    return;
  }

  const input = body as Record<string, unknown>;
  const allowedFields = new Set([
    "name",
    "email",
    "role",
    "password",
    "is_active",
  ]);
  const fields: Record<string, string> = {};
  for (const key of Object.keys(input)) {
    if (!allowedFields.has(key)) fields[key] = "Unknown field.";
  }
  if (Object.keys(input).length === 0) {
    fields.body = "At least one user field must be provided.";
  }
  if (
    input.name !== undefined &&
    (typeof input.name !== "string" ||
      input.name.trim().length === 0 ||
      input.name.trim().length > 150)
  ) {
    fields.name = "Name must contain between 1 and 150 characters.";
  }
  if (
    input.email !== undefined &&
    (typeof input.email !== "string" ||
      input.email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim()))
  ) {
    fields.email =
      "A valid email address of at most 254 characters is required.";
  }
  if (
    input.role !== undefined &&
    (typeof input.role !== "string" || !roles.includes(input.role as Role))
  ) {
    fields.role = "Role must be Admin, Manager, or Warehouse Staff.";
  }
  if (
    input.password !== undefined &&
    (typeof input.password !== "string" || input.password.length < 12)
  ) {
    fields.password = "Password must contain at least 12 characters.";
  }
  if (input.is_active !== undefined && typeof input.is_active !== "boolean") {
    fields.is_active = "is_active must be a boolean.";
  }
  if (Object.keys(fields).length > 0) {
    sendValidationError(response, fields);
    return;
  }

  try {
    const passwordHash =
      typeof input.password === "string"
        ? await bcrypt.hash(input.password, 12)
        : undefined;

    const updatedUser = await withTransaction(async (client) => {
      await client.query("select pg_advisory_xact_lock($1)", [734130]);
      const currentResult = await client.query<{
        id: string;
        role: Role;
        is_active: boolean;
      }>(
        `select id, role, is_active
           from public.users
          where id = $1
          for update`,
        [userId],
      );
      const current = currentResult.rows[0];
      if (!current) return { kind: "not_found" as const };

      const nextRole = (input.role as Role | undefined) ?? current.role;
      const nextActive =
        (input.is_active as boolean | undefined) ?? current.is_active;
      const removingActiveAdmin =
        current.role === "Admin" &&
        current.is_active &&
        (nextRole !== "Admin" || !nextActive);

      if (
        removingActiveAdmin &&
        current.id.toLowerCase() === authenticatedUser.id.toLowerCase()
      ) {
        return { kind: "self_demotion" as const };
      }
      if (removingActiveAdmin) {
        const adminCount = await client.query<{ count: string }>(
          `select count(*)::text as count
             from public.users
            where role = 'Admin' and is_active`,
        );
        if (Number(adminCount.rows[0]?.count ?? 0) <= 1) {
          return { kind: "last_admin" as const };
        }
      }

      const assignments: string[] = [];
      const values: (string | boolean)[] = [];
      if (typeof input.name === "string") {
        values.push(input.name.trim());
        assignments.push(`name = $${values.length}`);
      }
      if (typeof input.email === "string") {
        values.push(input.email.trim());
        assignments.push(`email = $${values.length}`);
      }
      if (typeof input.role === "string") {
        values.push(input.role);
        assignments.push(`role = $${values.length}`);
      }
      if (passwordHash !== undefined) {
        values.push(passwordHash);
        assignments.push(`password_hash = $${values.length}`);
      }
      if (typeof input.is_active === "boolean") {
        values.push(input.is_active);
        assignments.push(`is_active = $${values.length}`);
      }
      values.push(userId);
      const result = await client.query<AdminUserRow>(
        `update public.users
            set ${assignments.join(", ")}
          where id = $${values.length}
          returning id, name, email, role, is_active, created_at`,
        values,
      );
      return {
        kind: "success" as const,
        user: adminUserFromRow(result.rows[0]!),
      };
    });

    if (updatedUser.kind === "not_found") {
      sendJson(response, 404, {
        code: "not_found",
        message: "The requested user was not found.",
      });
    } else if (updatedUser.kind === "self_demotion") {
      sendJson(response, 409, {
        code: "cannot_change_own_admin_access",
        message: "An Admin cannot deactivate or demote their own account.",
      });
    } else if (updatedUser.kind === "last_admin") {
      sendJson(response, 409, {
        code: "last_admin_required",
        message: "At least one active Admin account must remain.",
      });
    } else {
      sendJson(response, 200, updatedUser.user);
    }
  } catch (error) {
    sendAdministrationError(response, error, "user update");
  }
}
