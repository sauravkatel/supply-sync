import { randomUUID } from "node:crypto";
import type { ServerResponse } from "node:http";
import type { User } from "@repo/api-contract";
import { isDatabaseConfigured, query } from "../../database.js";

async function recordAuditEntry(user: User, action: string): Promise<void> {
  if (!isDatabaseConfigured()) {
    throw new Error("Database connection is not configured.");
  }
  await query(
    `insert into public.audit_log (id, user_id, user_name, role, action)
     values ($1, $2, $3, $4, $5)`,
    [randomUUID(), user.id, user.name, user.role, action],
  );
}

export function recordAuditOnSuccess(
  response: ServerResponse,
  user: User,
  action: string,
): void {
  response.once("finish", () => {
    if (response.statusCode < 200 || response.statusCode >= 300) return;
    void recordAuditEntry(user, action).catch((error: unknown) =>
      console.error("Audit entry could not be recorded.", error),
    );
  });
}
