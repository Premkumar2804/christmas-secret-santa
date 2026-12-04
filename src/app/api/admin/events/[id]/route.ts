import { audit, requireEventAdmin } from "@/lib/authz";
import { adminClient } from "@/lib/supabase/admin";
import { zonedLocalToUtcIso } from "@/lib/time";
import { eventActionSchema, idSchema } from "@/lib/validation";
import { json } from "@/lib/errors";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    const user = await requireEventAdmin(id.data);
    const parsed = eventActionSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request." }, 400);

    const db = adminClient();
    const { data: ev } = await db.from("events").select("finalized_at").eq("id", id.data).single();
    if (!ev) return json({ error: "Not found." }, 404);
    const a = parsed.data;

    if (a.action === "set_registration_open") {
      if (a.value && ev.finalized_at) return json({ error: "The event is already finalized. Use Re-open registration if no gifts are selected." }, 409);
      await db.from("events").update({ registration_open: a.value }).eq("id", id.data);
      await audit(id.data, user.id, a.action, "event", id.data, { value: a.value });
    } else if (a.action === "set_selection_open") {
      if (a.value && !ev.finalized_at) return json({ error: "Finalize the participant list first." }, 409);
      await db.from("events").update({ selection_open: a.value }).eq("id", id.data);
      await audit(id.data, user.id, a.action, "event", id.data, { value: a.value });
    } else if (a.action === "reopen_registration") {
      const { count } = await db
        .from("gift_selections")
        .select("id", { count: "exact", head: true })
        .eq("event_id", id.data);
      if ((count ?? 0) > 0) {
        return json({ error: "Cannot re-open registration after participants have already selected gifts." }, 409);
      }
      await db.from("gift_assignments").delete().eq("event_id", id.data);
      await db.from("gift_numbers").delete().eq("event_id", id.data);
      await db
        .from("events")
        .update({ finalized_at: null, selection_open: false, registration_open: true })
        .eq("id", id.data);
      await audit(id.data, user.id, "reopen_registration", "event", id.data);
    } else if (a.action === "update_event") {
      const utc = (s?: string) => (s ? zonedLocalToUtcIso(s, a.timezone) : null);
      const { error } = await db
        .from("events")
        .update({
          name: a.name,
          description: a.description || null,
          celebration_date: a.celebrationDate,
          timezone: a.timezone,
          registration_opens_at: utc(a.registrationOpensAt),
          registration_closes_at: utc(a.registrationClosesAt),
          selection_opens_at: utc(a.selectionOpensAt),
          selection_closes_at: utc(a.selectionClosesAt),
          profile_lock_at: utc(a.profileLockAt),
        })
        .eq("id", id.data);
      if (error) return json({ error: `Could not update event: ${error.message}` }, 400);
      await audit(id.data, user.id, "update_event", "event", id.data, { name: a.name });
    }

    return json({ ok: true });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
