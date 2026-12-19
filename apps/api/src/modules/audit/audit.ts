import type { IncomingMessage, ServerResponse } from "node:http";
import type { AuditEntry, PaginatedResponse } from "@repo/api-contract";
import { isDatabaseConfigured, query } from "../../database.js";
import { sendJson } from "../auth/auth.js";

export async function handleListAuditEntries(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const url = new URL(
    request.url ?? "/",
    `http://${request.headers.host ?? "localhost"}`,
  );
  const page = Number(url.searchParams.get("page") ?? 1);
  const pageSize = Number(url.searchParams.get("page_size") ?? 100);
  const offset = (page - 1) * pageSize;
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 100 ||
    !Number.isSafeInteger(offset)
  ) {
    sendJson(response, 422, {
      code: "validation_error",
      message: "One or more fields are invalid.",
      details: {
        fields: {
          ...(!Number.isSafeInteger(page) || page < 1
            ? { page: "Page must be an integer greater than or equal to 1." }
            : {}),
          ...(!Number.isSafeInteger(offset)
            ? { page: "Page is too large." }
            : {}),
          ...(!Number.isSafeInteger(pageSize) ||
          pageSize < 1 ||
          pageSize > 100
            ? { page_size: "Page size must be an integer between 1 and 100." }
            : {}),
        },
      },
    });
    return;
  }
  if (!isDatabaseConfigured()) {
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Audit service is temporarily unavailable.",
    });
    return;
  }

  try {
    const [count, rows] = await Promise.all([
      query("select count(*)::int as total from public.audit_log"),
      query(
        `select id, created_at as at, user_name, role, action
           from public.audit_log
          order by created_at desc, id desc
          limit $1 offset $2`,
        [pageSize, offset],
      ),
    ]);
    const result: PaginatedResponse<AuditEntry> = {
      items: rows.rows.map((row) => ({
        id: String(row.id),
        at: row.at instanceof Date ? row.at.toISOString() : String(row.at),
        user_name: String(row.user_name),
        role: String(row.role) as AuditEntry["role"],
        action: String(row.action),
      })),
      total: Number(count.rows[0]?.total ?? 0),
      page,
      page_size: pageSize,
    };
    sendJson(response, 200, result);
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? String((error as { code?: unknown }).code) : "";
    if (code === "42P01") {
      sendJson(response, 503, {
        code: "service_unavailable",
        message: "Audit log table is missing. Run database/init.sql to create it.",
      });
      return;
    }
    console.error("Audit log lookup failed.", error);
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "Audit service is temporarily unavailable.",
    });
  }
}
