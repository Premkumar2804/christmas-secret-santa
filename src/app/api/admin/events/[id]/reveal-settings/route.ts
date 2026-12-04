import { z } from "zod";
import { audit, requireEventAdmin } from "@/lib/authz";
import { evaluateReveal, type EventSettingsRow } from "@/lib/reveal";
import { adminClient } from "@/lib/supabase/admin";
import { zonedLocalToUtcIso } from "@/lib/time";
import { idSchema } from "@/lib/validation";
import { json } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    await requireEventAdmin(id.data);

    const db = adminClient();
    const [{ data: event }, { data: settings }] = await Promise.all([
      db.from("events").select("id, name, timezone, celebration_date").eq("id", id.data).maybeSingle(),
      db.from("event_settings").select("*").eq("event_id", id.data).maybeSingle(),
    ]);
    if (!event) return json({ error: "Not found." }, 404);

    return json({
      event,
      settings: settings ?? null,
      reveal: evaluateReveal((settings as EventSettingsRow | null) ?? null, Date.now()),
    });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}

const localDt = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).nullable().optional().or(z.literal(""));
const modeEnum = z.enum(["auto", "manual", "disabled"]);

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_schedule"),
    nameRevealMode: modeEnum.optional(),
    nameRevealAt: localDt,
    addressRevealMode: modeEnum.optional(),
    addressRevealAt: localDt,
    phoneRevealMode: modeEnum.optional(),
    phoneRevealAt: localDt,
    taskRevealMode: modeEnum.optional(),
    taskRevealAt: localDt,
    santaRevealMode: modeEnum.optional(),
    santaRevealAt: localDt,
  }),
  z.object({
    action: z.literal("manual_release"),
    target: z.enum(["name", "address", "phone", "address_and_phone", "task", "santa"]),
  }),
  z.object({
    action: z.literal("revoke"),
    target: z.enum(["name", "address", "phone", "task", "santa", "all"]),
    revoked: z.boolean(),
  }),
]);

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    const user = await requireEventAdmin(id.data);

    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request." }, 400);

    const db = adminClient();
    const { data: ev } = await db.from("events").select("timezone").eq("id", id.data).maybeSingle();
    if (!ev) return json({ error: "Not found." }, 404);

    await db.from("event_settings").upsert({ event_id: id.data }, { onConflict: "event_id" });

    const a = parsed.data;
    const patch: Record<string, unknown> = {};
    const nowIso = new Date().toISOString();

    if (a.action === "update_schedule") {
      const toUtc = (v: string | null | undefined) => (v ? zonedLocalToUtcIso(v, ev.timezone) : null);
      if (a.nameRevealMode) patch.name_reveal_mode = a.nameRevealMode;
      if (a.nameRevealAt !== undefined) patch.name_reveal_at = toUtc(a.nameRevealAt);
      if (a.addressRevealMode) patch.address_reveal_mode = a.addressRevealMode;
      if (a.addressRevealAt !== undefined) patch.address_reveal_at = toUtc(a.addressRevealAt);
      if (a.phoneRevealMode) patch.phone_reveal_mode = a.phoneRevealMode;
      if (a.phoneRevealAt !== undefined) patch.phone_reveal_at = toUtc(a.phoneRevealAt);
      if (a.taskRevealMode) patch.task_reveal_mode = a.taskRevealMode;
      if (a.taskRevealAt !== undefined) patch.task_reveal_at = toUtc(a.taskRevealAt);
      if (a.santaRevealMode) patch.santa_reveal_mode = a.santaRevealMode;
      if (a.santaRevealAt !== undefined) patch.santa_reveal_at = toUtc(a.santaRevealAt);
    } else if (a.action === "manual_release") {
      if (a.target === "name") {
        patch.name_released_at = nowIso;
        patch.name_revoked = false;
      }
      if (a.target === "address" || a.target === "address_and_phone") {
        patch.address_released_at = nowIso;
        patch.address_revoked = false;
      }
      if (a.target === "phone" || a.target === "address_and_phone") {
        patch.phone_released_at = nowIso;
        patch.phone_revoked = false;
      }
      if (a.target === "task") {
        patch.task_released_at = nowIso;
        patch.task_revoked = false;
      }
      if (a.target === "santa") {
        patch.santa_released_at = nowIso;
        patch.santa_revoked = false;
      }
    } else if (a.action === "revoke") {
      if (a.target === "name" || a.target === "all") patch.name_revoked = a.revoked;
      if (a.target === "address" || a.target === "all") patch.address_revoked = a.revoked;
      if (a.target === "phone" || a.target === "all") patch.phone_revoked = a.revoked;
      if (a.target === "task" || a.target === "all") patch.task_revoked = a.revoked;
      if (a.target === "santa" || a.target === "all") patch.santa_revoked = a.revoked;
    }

    const { error } = await db.from("event_settings").update(patch).eq("event_id", id.data);
    if (error) return json({ error: "Could not update reveal settings." }, 500);

    await audit(id.data, user.id, `reveal_${a.action}`, "event_settings", id.data, a);
    return json({ ok: true });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
