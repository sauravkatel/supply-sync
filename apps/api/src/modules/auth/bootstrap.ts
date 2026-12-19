import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { withTransaction } from "../../database.js";

const bootstrapLockId = 734129;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function bootstrapInitialAdmin(): Promise<void> {
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim();
  const password = process.env.INITIAL_ADMIN_PASSWORD;
  const name = process.env.INITIAL_ADMIN_NAME?.trim();

  if (!email && !password && !name) {
    return;
  }
  if (!email || !emailPattern.test(email) || !password) {
    throw new Error(
      "INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD must both be configured with valid values.",
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const adminName = name || email.split("@")[0] || email;
  const created = await withTransaction(async (client) => {
    await client.query("select pg_advisory_xact_lock($1)", [bootstrapLockId]);
    const result = await client.query<{ has_users: boolean }>(
      "select exists (select 1 from public.users) as has_users",
    );
    if (result.rows[0]?.has_users !== false) {
      return false;
    }

    await client.query(
      `insert into public.users (id, name, email, role, password_hash)
       values ($1, $2, $3, 'Admin', $4)`,
      [randomUUID(), adminName, email, passwordHash],
    );
    return true;
  });

  console.info(
    created
      ? "Created the initial Admin account from environment configuration."
      : "Skipped initial Admin bootstrap because users already exist.",
  );
}
