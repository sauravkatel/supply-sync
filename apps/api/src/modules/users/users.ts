import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { PaginatedResponse, Role, User } from "@repo/api-contract";
import bcrypt from "bcryptjs";
import { isDatabaseConfigured, query } from "../../database.js";
import { readJsonBody, sendForbidden, sendJson } from "../auth/auth.js";

const roles: readonly Role[] = ["Admin", "Manager", "Warehouse Staff"];
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface UserColumns {
  name: string | null;
  password: string | null;
  role: string | null;
}

class UserStoreError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code: string,
  ) {
    super(message);
  }
}

function normalizeRole(value: unknown): Role {
  if (typeof value === "string") {
    const role = roles.find(
      (candidate) => candidate.toLowerCase() === value.toLowerCase(),
    );
    if (role) {
      return role;
    }
  }
  return "Warehouse Staff";
}

function userFromRow(row: Record<string, unknown>, columns: UserColumns): User {
  const email = String(row.email);
  return {
    id: String(row.id),
    name:
      columns.name && typeof row[columns.name] === "string"
        ? String(row[columns.name])
        : (email.split("@")[0] ?? email),
    email,
    role: normalizeRole(columns.role ? row[columns.role] : undefined),
  };
}

async function getUserColumns(): Promise<UserColumns> {
  if (!isDatabaseConfigured()) {
    throw new UserStoreError(
      "User service is temporarily unavailable.",
      503,
      "service_unavailable",
    );
  }

  const result = await query(
    `select column_name
       from information_schema.columns
      where table_schema = 'public'
        and table_name = 'users'`,
  );
  const columns = new Set(
    result.rows.map((row) => String(row.column_name).toLowerCase()),
  );
  if (!columns.has("id") || !columns.has("email")) {
    throw new UserStoreError(
      "User storage is unavailable.",
      503,
      "service_unavailable",
    );
  }

  return {
    name:
      ["name", "full_name", "display_name"].find((column) =>
        columns.has(column),
      ) ?? null,
    password:
      ["password_hash", "password", "hashed_password"].find((column) =>
        columns.has(column),
      ) ?? null,
    role: columns.has("role") ? "role" : null,
  };
}

function sendStoreError(
  response: ServerResponse,
  error: unknown,
  action: string,
): void {
  if (error instanceof UserStoreError) {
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
      code: "conflict",
      message: "A user with this email address already exists.",
    });
    return;
  }

  console.error(`User ${action} failed.`, error);
  sendJson(response, 503, {
    code: "service_unavailable",
    message: "User service is temporarily unavailable.",
  });
}

export async function handleListUsers(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const url = new URL(
    request.url ?? "/",
    `http://${request.headers.host ?? "localhost"}`,
  );
  const pageText = url.searchParams.get("page");
  const pageSizeText = url.searchParams.get("page_size");
  const page = pageText === null ? 1 : Number(pageText);
  const pageSize = pageSizeText === null ? 20 : Number(pageSizeText);
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 100
  ) {
    sendJson(response, 422, {
      code: "validation_error",
      message: "One or more fields are invalid.",
      details: {
        fields: {
          ...(pageText !== null && (!Number.isInteger(page) || page < 1)
            ? { page: "Page must be an integer greater than or equal to 1." }
            : {}),
          ...(pageSizeText !== null &&
          (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
            ? { page_size: "Page size must be an integer between 1 and 100." }
            : {}),
        },
      },
    });
    return;
  }

  try {
    const columns = await getUserColumns();
    const selected = [
      "id",
      "email",
      ...(columns.name ? [columns.name] : []),
      ...(columns.role ? [columns.role] : []),
    ];
    const [countResult, usersResult] = await Promise.all([
      query("select count(*)::int as total from public.users where is_active"),
      query(
        `select ${selected.join(", ")}
           from public.users
          where is_active
          order by email
          limit $1 offset $2`,
        [pageSize, (page - 1) * pageSize],
      ),
    ]);
    const result: PaginatedResponse<User> = {
      items: usersResult.rows.map((row) =>
        userFromRow(row as Record<string, unknown>, columns),
      ),
      total: Number(countResult.rows[0]?.total ?? 0),
      page,
      page_size: pageSize,
    };
    sendJson(response, 200, result);
  } catch (error) {
    sendStoreError(response, error, "list");
  }
}

export async function handleGetUser(
  userId: string,
  authenticatedUser: User,
  response: ServerResponse,
): Promise<void> {
  if (!uuidPattern.test(userId)) {
    sendJson(response, 422, {
      code: "validation_error",
      message: "The user ID must be a UUID.",
    });
    return;
  }
  if (
    authenticatedUser.id.toLowerCase() !== userId.toLowerCase() &&
    authenticatedUser.role !== "Admin" &&
    authenticatedUser.role !== "Manager"
  ) {
    sendForbidden(response, ["Admin", "Manager", "self"]);
    return;
  }

  try {
    const columns = await getUserColumns();
    const selected = [
      "id",
      "email",
      ...(columns.name ? [columns.name] : []),
      ...(columns.role ? [columns.role] : []),
    ];
    const result = await query(
      `select ${selected.join(", ")}
         from public.users
        where lower(id::text) = lower($1) and is_active
        limit 1`,
      [userId],
    );
    const row = result.rows[0] as Record<string, unknown> | undefined;
    if (!row) {
      sendJson(response, 404, {
        code: "not_found",
        message: "The requested user was not found.",
      });
      return;
    }
    sendJson(response, 200, userFromRow(row, columns));
  } catch (error) {
    sendStoreError(response, error, "lookup");
  }
}

export async function handleCreateUser(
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
    sendJson(response, 422, {
      code: "validation_error",
      message: "One or more fields are invalid.",
      details: { fields: { body: "Request body must be a JSON object." } },
    });
    return;
  }

  const input = body as Record<string, unknown>;
  const fields: Record<string, string> = {};
  if (typeof input.name !== "string" || input.name.trim().length === 0) {
    fields.name = "Name is required.";
  }
  if (
    typeof input.email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)
  ) {
    fields.email = "A valid email address is required.";
  }
  if (typeof input.password !== "string" || input.password.length === 0) {
    fields.password = "Password is required.";
  } else if (input.password.length < 12 || input.password.length > 128) {
    fields.password = "Password must contain between 12 and 128 characters.";
  }
  if (typeof input.role !== "string" || !roles.includes(input.role as Role)) {
    fields.role = "A valid user role is required.";
  }
  const allowedFields = new Set(["name", "email", "password", "role"]);
  for (const key of Object.keys(input)) {
    if (!allowedFields.has(key)) {
      fields[key] = "Unknown field.";
    }
  }
  if (Object.keys(fields).length > 0) {
    sendJson(response, 422, {
      code: "validation_error",
      message: "One or more fields are invalid.",
      details: { fields },
    });
    return;
  }

  if (authenticatedUser.role === "Manager" && input.role === "Admin") {
    sendForbidden(response, ["Admin", "Manager without Admin assignment"]);
    return;
  }

  try {
    const columns = await getUserColumns();
    if (!columns.name || !columns.role || !columns.password) {
      throw new UserStoreError(
        "User creation is temporarily unavailable.",
        503,
        "service_unavailable",
      );
    }
    const email = (input.email as string).trim();
    const existing = await query(
      `select 1
         from public.users
        where lower(email) = lower($1)
        limit 1`,
      [email],
    );
    if (existing.rows.length > 0) {
      throw new UserStoreError(
        "A user with this email address already exists.",
        409,
        "conflict",
      );
    }

    const id = randomUUID();
    const passwordHash = await bcrypt.hash(input.password as string, 12);
    await query(
      `insert into public.users (id, ${columns.name}, email, ${columns.role}, ${columns.password})
       values ($1, $2, $3, $4, $5)`,
      [
        id,
        (input.name as string).trim(),
        email,
        input.role as Role,
        passwordHash,
      ],
    );
    const user: User = {
      id,
      name: (input.name as string).trim(),
      email,
      role: input.role as Role,
    };
    sendJson(response, 201, user);
  } catch (error) {
    sendStoreError(response, error, "creation");
  }
}
