import type { ServerResponse } from "node:http";
import type { Health } from "@repo/api-contract";
import { isDatabaseConfigured, query } from "../../database.js";
import { sendJson } from "../auth/auth.js";

export async function handleGetHealth(response: ServerResponse): Promise<void> {
  if (!isDatabaseConfigured()) {
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "The API service is temporarily unavailable.",
    });
    return;
  }

  try {
    await query("select 1");
    const health: Health = { status: "ok" };
    sendJson(response, 200, health);
  } catch (error) {
    console.error("Health database check failed.", error);
    sendJson(response, 503, {
      code: "service_unavailable",
      message: "The API service is temporarily unavailable.",
    });
  }
}
