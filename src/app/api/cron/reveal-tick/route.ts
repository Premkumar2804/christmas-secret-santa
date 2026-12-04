import { adminClient } from "@/lib/supabase/admin";
import { json } from "@/lib/errors";

export const dynamic = "force-dynamic";

/**
 * Vercel Cron job (/api/cron/reveal-tick).
 * Stamps *_released_at on event_settings when an automatic reveal deadline is reached.
 * Even if a cron run is delayed, evaluateReveal() checks *_reveal_at <= now() directly.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return json({ error: "Unauthorized" }, 401);
  }

  const db = adminClient();
  const nowIso = new Date().toISOString();
  const updated: { eventId: string; fields: string[] }[] = [];

  const { data: rows, error } = await db.from("event_settings").select("*");
  if (error) return json({ error: "Database error" }, 500);

  for (const row of rows ?? []) {
    const patch: Record<string, string> = {};
    const fields: string[] = [];

    if (
      row.name_reveal_mode === "auto" &&
      !row.name_revoked &&
      !row.name_released_at &&
      row.name_reveal_at &&
      Date.parse(row.name_reveal_at) <= Date.now()
    ) {
      patch.name_released_at = nowIso;
      fields.push("name");
    }
    if (
      row.address_reveal_mode === "auto" &&
      !row.address_revoked &&
      !row.address_released_at &&
      row.address_reveal_at &&
      Date.parse(row.address_reveal_at) <= Date.now()
    ) {
      patch.address_released_at = nowIso;
      fields.push("address");
    }
    if (
      row.phone_reveal_mode === "auto" &&
      !row.phone_revoked &&
      !row.phone_released_at &&
      row.phone_reveal_at &&
      Date.parse(row.phone_reveal_at) <= Date.now()
    ) {
      patch.phone_released_at = nowIso;
      fields.push("phone");
    }

    if (fields.length > 0) {
      await db.from("event_settings").update(patch).eq("event_id", row.event_id);
      await db.from("audit_logs").insert({
        event_id: row.event_id,
        actor_id: null,
        action: "cron_auto_reveal",
        entity: "event_settings",
        entity_id: row.event_id,
        metadata: { fields, at: nowIso },
      });
      updated.push({ eventId: row.event_id, fields });
    }
  }

  return json({ ok: true, checked: rows?.length ?? 0, updated });
}
