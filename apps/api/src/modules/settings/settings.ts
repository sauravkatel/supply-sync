import type { IncomingMessage, ServerResponse } from "node:http";
import { query } from "../../database.js";
import { readJsonBody, sendJson } from "../auth/auth.js";

let ready: Promise<unknown> | undefined;
const table = () => (ready ??= query("create table if not exists public.settings (key text primary key, value text not null)").catch((e) => { ready = undefined; throw e; }));

export async function getCompanyName(): Promise<string> {
  try {
    await table();
    const r = await query("select value from public.settings where key = 'company_name'");
    return String(r.rows[0]?.value || process.env.COMPANY_NAME || "");
  } catch {
    return process.env.COMPANY_NAME ?? "";
  }
}

export async function handleGetSettings(response: ServerResponse): Promise<void> {
  sendJson(response, 200, { company_name: await getCompanyName() });
}

export async function handleUpdateSettings(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const body = (await readJsonBody(request)) as { company_name?: unknown } | null | undefined;
  const name = typeof body?.company_name === "string" ? body.company_name.trim() : null;
  if (name === null || name.length > 120) {
    sendJson(response, 422, {
      code: "validation_error",
      message: "Request validation failed.",
      details: { fields: { company_name: "Company name must be text up to 120 characters." } },
    });
    return;
  }
  try {
    await table();
    await query(
      "insert into public.settings (key, value) values ('company_name', $1) on conflict (key) do update set value = excluded.value",
      [name],
    );
    sendJson(response, 200, { company_name: name });
  } catch (error) {
    console.error("Settings update failed.", error);
    sendJson(response, 503, { code: "service_unavailable", message: "The API service is temporarily unavailable." });
  }
}
