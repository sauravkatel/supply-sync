import { query } from "../../database.js";

type Low = { name: string; stock: number; minimum: number };

/** Emails the alert recipients through Resend. Never throws: stock updates must not fail because of mail. */
export async function sendLowStockEmail(userId: string, low: Low): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;
  try {
    let to = (process.env.ALERT_EMAIL_TO ?? "").split(",").map((e) => e.trim()).filter(Boolean);
    if (!to.length) {
      const { rows } = await query<{ email: string }>("select email from public.users where id::text = $1", [userId]);
      to = rows[0] ? [rows[0].email] : [];
    }
    if (!to.length) return;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RESEND_FROM ?? "SupplySync <onboarding@resend.dev>",
        to,
        subject: `Low stock: ${low.name} (${low.stock} left)`,
        text: `${low.name} is down to ${low.stock} units, at or below its minimum of ${low.minimum}.\nA reorder request is waiting for approval in SupplySync if none was open already.`,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error("Low-stock email failed.", res.status, await res.text());
  } catch (error) {
    console.error("Low-stock email failed.", error);
  }
}
