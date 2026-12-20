import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { randomUUID } from "node:crypto";
import type {
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  User,
} from "@repo/api-contract";
import bcrypt from "bcryptjs";
import { isDatabaseConfigured, query } from "../../database.js";
import { recordAuditOnSuccess } from "../audit/store.js";

interface TokenPayload {
  sub: string;
  exp: number;
}

const revokedTokens = new Set<string>();

interface DatabaseUser {
  id: string;
  name: string;
  email: string;
  role: User["role"];
  passwordHash?: string | null;
}

function normalizeRole(value: unknown): User["role"] {
  if (typeof value !== "string") {
    return "Warehouse Staff";
  }
  if (value.toLowerCase() === "admin") {
    return "Admin";
  }
  if (value.toLowerCase() === "manager") {
    return "Manager";
  }
  return "Warehouse Staff";
}

async function findUserByEmail(email: string): Promise<DatabaseUser | null> {
  if (!isDatabaseConfigured()) {
    throw new Error("Database connection is not configured.");
  }

  const authResult = await query(
    `select id, email, encrypted_password,
              coalesce(raw_user_meta_data, '{}'::jsonb) as raw_user_meta_data,
              coalesce(raw_app_meta_data, '{}'::jsonb) as raw_app_meta_data
         from auth.users
        where lower(email) = lower($1)
        limit 1`,
    [email],
  ).catch(() => ({ rows: [] }));
  const authUser = authResult.rows[0] as
    | {
      id: string;
      email: string;
      encrypted_password: string | null;
      raw_user_meta_data: Record<string, unknown>;
      raw_app_meta_data: Record<string, unknown>;
    }
    | undefined;
  if (authUser) {
    const metadata = {
      ...authUser.raw_app_meta_data,
      ...authUser.raw_user_meta_data,
    };
    return {
      id: authUser.id,
      name:
        typeof metadata.name === "string"
          ? metadata.name
          : typeof metadata.full_name === "string"
            ? metadata.full_name
            : (authUser.email.split("@")[0] ?? authUser.email),
      email: authUser.email,
      role: normalizeRole(metadata.role),
      passwordHash: authUser.encrypted_password,
    };
  }

  const columnsResult = await query(
    `select column_name
       from information_schema.columns
      where table_schema = 'public'
        and table_name = 'users'`,
  );
  const columns = new Set(
    columnsResult.rows.map((row) => String(row.column_name).toLowerCase()),
  );
  if (!columns.has("id") || !columns.has("email")) {
    return null;
  }

  const passwordColumn = ["password_hash", "password", "hashed_password"].find(
    (column) => columns.has(column),
  );
  const nameColumn = ["name", "full_name", "display_name"].find((column) =>
    columns.has(column),
  );
  const roleColumn = columns.has("role") ? "role" : null;
  const activeColumn = columns.has("is_active") ? "is_active" : null;
  const selectColumns = [
    "id",
    "email",
    ...(nameColumn ? [nameColumn] : []),
    ...(roleColumn ? [roleColumn] : []),
    ...(activeColumn ? [activeColumn] : []),
    ...(passwordColumn ? [passwordColumn] : []),
  ];

  const userResult = await query(
    `select ${selectColumns.join(", ")}
       from public.users
      where lower(email) = lower($1)
      limit 1`,
    [email],
  );
  const row = userResult.rows[0] as Record<string, unknown> | undefined;
  if (!row) {
    return null;
  }
  if (activeColumn && row[activeColumn] === false) {
    return null;
  }

  return {
    id: String(row.id),
    name:
      nameColumn && typeof row[nameColumn] === "string"
        ? String(row[nameColumn])
        : (String(row.email).split("@")[0] ?? String(row.email)),
    email: String(row.email),
    role: normalizeRole(roleColumn ? row.role : undefined),
    passwordHash: passwordColumn ? String(row[passwordColumn] ?? "") : null,
  };
}

async function findUserById(id: string): Promise<DatabaseUser | null> {
  if (!isDatabaseConfigured()) {
    throw new Error("Database connection is not configured.");
  }

  const authResult = await query(
    `select id, email,
              coalesce(raw_user_meta_data, '{}'::jsonb) as raw_user_meta_data,
              coalesce(raw_app_meta_data, '{}'::jsonb) as raw_app_meta_data
         from auth.users
        where id::text = $1
        limit 1`,
    [id],
  ).catch(() => ({ rows: [] }));
  const authUser = authResult.rows[0] as
    | {
      id: string;
      email: string;
      raw_user_meta_data: Record<string, unknown>;
      raw_app_meta_data: Record<string, unknown>;
    }
    | undefined;
  if (authUser) {
    const metadata = {
      ...authUser.raw_app_meta_data,
      ...authUser.raw_user_meta_data,
    };
    return {
      id: authUser.id,
      name:
        typeof metadata.name === "string"
          ? metadata.name
          : typeof metadata.full_name === "string"
            ? metadata.full_name
            : (authUser.email.split("@")[0] ?? authUser.email),
      email: authUser.email,
      role: normalizeRole(metadata.role),
    };
  }

  const columnsResult = await query(
    `select column_name
       from information_schema.columns
      where table_schema = 'public'
        and table_name = 'users'`,
  );
  const columns = new Set(
    columnsResult.rows.map((row) => String(row.column_name).toLowerCase()),
  );
  if (!columns.has("id") || !columns.has("email")) {
    return null;
  }
  const nameColumn = ["name", "full_name", "display_name"].find((column) =>
    columns.has(column),
  );
  const roleColumn = columns.has("role") ? "role" : null;
  const activeColumn = columns.has("is_active") ? "is_active" : null;
  const selectColumns = [
    "id",
    "email",
    ...(nameColumn ? [nameColumn] : []),
    ...(roleColumn ? [roleColumn] : []),
    ...(activeColumn ? [activeColumn] : []),
  ];
  const userResult = await query(
    `select ${selectColumns.join(", ")}
       from public.users
      where id::text = $1
      limit 1`,
    [id],
  );
  const row = userResult.rows[0] as Record<string, unknown> | undefined;
  if (!row) {
    return null;
  }
  if (activeColumn && row[activeColumn] === false) {
    return null;
  }
  return {
    id: String(row.id),
    name:
      nameColumn && typeof row[nameColumn] === "string"
        ? String(row[nameColumn])
        : (String(row.email).split("@")[0] ?? String(row.email)),
    email: String(row.email),
    role: normalizeRole(roleColumn ? row[roleColumn] : undefined),
  };
}

function base64UrlEncode(value: object | string): string {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return Buffer.from(text).toString("base64url");
}

function sign(value: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be configured in production.");
  }
  return createHmac(
    "sha256",
    secret ?? "supply-sync-development-secret",
  ).update(value).digest("base64url");
}

function createAccessToken(userId: string): string {
  const header = base64UrlEncode({ alg: "HS256", typ: "JWT" });
  const payload = base64UrlEncode({
    sub: userId,
    exp: Math.floor(Date.now() / 1000) + 8 * 60 * 60,
  } satisfies TokenPayload);
  const unsigned = `${header}.${payload}`;
  return `${unsigned}.${sign(unsigned)}`;
}

function signaturesMatch(expected: string, actual: string): boolean {
  const expectedBuffer = Buffer.from(expected);
  const actualBuffer = Buffer.from(actual);
  return (
    expectedBuffer.length === actualBuffer.length &&
    timingSafeEqual(expectedBuffer, actualBuffer)
  );
}

export async function verifyAccessToken(token: string): Promise<User | null> {
  if (revokedTokens.has(token)) {
    return null;
  }

  const segments = token.split(".");
  if (segments.length !== 3) {
    return null;
  }

  const [header, payloadSegment, signature] = segments;
  if (
    !header ||
    !payloadSegment ||
    !signature ||
    !signaturesMatch(sign(`${header}.${payloadSegment}`), signature)
  ) {
    return null;
  }

  try {
    const headerData = JSON.parse(
      Buffer.from(header, "base64url").toString("utf8"),
    ) as { alg?: string };
    if (headerData.alg !== "HS256") {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(payloadSegment, "base64url").toString("utf8"),
    ) as Partial<TokenPayload>;
    if (
      typeof payload.sub !== "string" ||
      typeof payload.exp !== "number" ||
      payload.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    const account = await findUserById(payload.sub);
    return account
      ? {
        id: account.id,
        name: account.name,
        email: account.email,
        role: account.role,
      }
      : null;
  } catch {
    return null;
  }
}

export function getBearerToken(request: IncomingMessage): string | null {
  const authorization = request.headers.authorization;
  if (!authorization) {
    return null;
  }

  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  return match?.[1] ?? null;
}

export async function getAuthenticatedUser(
  request: IncomingMessage,
): Promise<User | null> {
  const token = getBearerToken(request);
  return token ? verifyAccessToken(token) : null;
}

export function revokeBearerToken(request: IncomingMessage): void {
  const token = getBearerToken(request);
  if (token) {
    revokedTokens.add(token);
  }
}

export async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (chunks.length === 0) {
    return null;
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return undefined;
  }
}

export function sendJson(
  response: ServerResponse,
  statusCode: number,
  body: unknown,
): void {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(body));
}

export function sendUnauthorized(response: ServerResponse): void {
  sendJson(response, 401, {
    code: "unauthorized",
    message: "Authentication is required to access this resource.",
  });
}

export function sendForbidden(
  response: ServerResponse,
  requiredRoles: readonly string[],
): void {
  sendJson(response, 403, {
    code: "forbidden",
    message: "Your role does not have permission to perform this operation.",
    details: { required_roles: requiredRoles },
  });
}

export async function handleLogin(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const body = await readJsonBody(request);
  if (body === undefined) {
    sendJson(response, 422, {
      code: "validation_error",
      message: "One or more fields are invalid.",
      details: { fields: { body: "Request body must be valid JSON." } },
    });
    return;
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    sendJson(response, 422, {
      code: "validation_error",
      message: "One or more fields are invalid.",
      details: { fields: { body: "Request body must be a JSON object." } },
    });
    return;
  }

  const credentials = body as Partial<LoginRequest>;
  const fields: Record<string, string> = {};
  if (
    typeof credentials.email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(credentials.email)
  ) {
    fields.email = "A valid email address is required.";
  }
  if (
    typeof credentials.password !== "string" ||
    credentials.password.length < 1
  ) {
    fields.password = "Password is required.";
  }
  if (Object.keys(fields).length > 0) {
    sendJson(response, 422, {
      code: "validation_error",
      message: "One or more fields are invalid.",
      details: { fields },
    });
    return;
  }

  let account: DatabaseUser | null;
  try {
    account = await findUserByEmail(credentials.email!.trim());
  } catch (error) {
    console.error("PostgreSQL authentication lookup failed.", error);
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Authentication service is temporarily unavailable.",
    });
    return;
  }
  if (!account) {
    sendJson(response, 403, {
      code: "Invalid email or password",
      message: "Please enter a valid email or password.",
    });
    return;
  }

  let passwordMatches = false;
  if (account.passwordHash) {
    try {
      passwordMatches =
        account.passwordHash.startsWith("$2") &&
        (await bcrypt.compare(credentials.password!, account.passwordHash));
    } catch {
      passwordMatches = false;
    }
  }
  if (!passwordMatches) {
    sendJson(response, 403, {
      code: "Invalid email or password",
      message: "Please enter a valid email or password.",
    });
    return;
  }

  const user: User = {
    id: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
  };
  const result: LoginResponse = {
    access_token: createAccessToken(user.id),
    token_type: "bearer",
    user,
  };
  sendJson(response, 200, result);
}

export async function handleRegister(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const body = await readJsonBody(request);
  if (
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

  const input = body as Partial<RegisterRequest>;
  const fields: Record<string, string> = {};
  if (
    typeof input.name !== "string" ||
    input.name.trim().length === 0 ||
    input.name.trim().length > 150
  ) {
    fields.name = "Name must contain between 1 and 150 characters.";
  }
  if (
    typeof input.email !== "string" ||
    input.email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())
  ) {
    fields.email = "A valid email address is required.";
  }
  if (
    typeof input.password !== "string" ||
    input.password.length < 12 ||
    input.password.length > 128
  ) {
    fields.password = "Password must contain between 12 and 128 characters.";
  }
  if (
    Object.keys(body).some(
      (key) => !["name", "email", "password"].includes(key),
    )
  ) {
    fields.body = "Only name, email, and password are accepted.";
  }
  if (Object.keys(fields).length > 0) {
    sendJson(response, 422, {
      code: "validation_error",
      message: "One or more fields are invalid.",
      details: { fields },
    });
    return;
  }
  if (!isDatabaseConfigured()) {
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Authentication service is temporarily unavailable.",
    });
    return;
  }

  const name = input.name!.trim();
  const email = input.email!.trim().toLowerCase();
  try {
    if (await findUserByEmail(email)) {
      sendJson(response, 409, {
        code: "email_taken",
        message: "An account with this email address already exists.",
      });
      return;
    }
    const passwordHash = await bcrypt.hash(input.password!, 12);
    const inserted = await query(
      `insert into public.users (id, name, email, role, password_hash)
       values ($1, $2, $3, 'Warehouse Staff', $4)
       returning id`,
      [randomUUID(), name, email, passwordHash],
    );
    const id = String(inserted.rows[0]?.id ?? "");
    if (!id) {
      throw new Error("User registration did not return the created user.");
    }

    const user: User = { id, name, email, role: "Warehouse Staff" };
    recordAuditOnSuccess(response, user, "Registered account");
    const result: LoginResponse = {
      access_token: createAccessToken(user.id),
      token_type: "bearer",
      user,
    };
    sendJson(response, 201, result);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      sendJson(response, 409, {
        code: "email_taken",
        message: "An account with this email address already exists.",
      });
      return;
    }
    console.error("User registration failed.", error);
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Authentication service is temporarily unavailable.",
    });
  }
}

const roles: readonly User["role"][] = ["Admin", "Manager", "Warehouse Staff"];

export async function handleSetOwnRole(
  request: IncomingMessage,
  response: ServerResponse,
  user: User,
): Promise<void> {
  const body = await readJsonBody(request);
  const role = (body as { role?: unknown } | null)?.role;
  if (!roles.includes(role as User["role"])) {
    sendJson(response, 422, {
      code: "validation_error",
      message: "One or more fields are invalid.",
      details: { fields: { role: "Role must be Admin, Manager or Warehouse Staff." } },
    });
    return;
  }
  const { rows } = await query<{ total: number }>(
    "select count(*)::int as total from public.users where is_active",
  );
  if ((rows[0]?.total ?? 0) > 1) {
    sendJson(response, 403, {
      code: "forbidden",
      message: "Only the sole member of the company can change their own role. Ask an admin.",
    });
    return;
  }
  await query("update public.users set role = $1 where id::text = $2", [role as string, user.id]);
  sendJson(response, 200, { ...user, role });
}
