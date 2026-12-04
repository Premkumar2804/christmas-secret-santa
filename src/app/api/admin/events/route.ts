import { audit, requireOrganizer, requireUser } from "@/lib/authz";
import { adminClient } from "@/lib/supabase/admin";
import { eventCreateSchema } from "@/lib/validation";
import { zonedLocalToUtcIso } from "@/lib/time";
import { json } from "@/lib/errors";

export async function GET() {
  try {
    const user = await requireUser();
    const db = adminClient();
    const { data: admins } = await db.from("event_admins").select("event_id").eq("user_id", user.id);
    const ids = (admins ?? []).map((a) => a.event_id);
    if (!ids.length) return json({ events: [] });
    const { data: events } = await db.from("events").select("*").in("id", ids).order("created_at", { ascending: false });
    const out = await Promise.all((events ?? []).map(async (e) => {
      const [{ count: participants }, { count: selections }] = await Promise.all([
        db.from("event_participants").select("id", { count: "exact", head: true }).eq("event_id", e.id).eq("status", "registered"),
        db.from("gift_selections").select("id", { count: "exact", head: true }).eq("event_id", e.id),
      ]);
      return { ...e, participants: participants ?? 0, selections: selections ?? 0 };
    }));
    return json({ events: out });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireOrganizer();
    const parsed = eventCreateSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Please check the form.", issues: parsed.error.flatten().fieldErrors }, 400);
    const v = parsed.data;
    const utc = (s?: string) => (s ? zonedLocalToUtcIso(s, v.timezone) : null);

    const db = adminClient();
    const { data: ev, error } = await db.from("events").insert({
      name: v.name, description: v.description || null, celebration_date: v.celebrationDate, timezone: v.timezone,
      registration_opens_at: utc(v.registrationOpensAt), registration_closes_at: utc(v.registrationClosesAt),
      selection_opens_at: utc(v.selectionOpensAt), selection_closes_at: utc(v.selectionClosesAt),
      profile_lock_at: utc(v.profileLockAt), created_by: user.id,
    }).select("id").single();
    if (error || !ev) return json({ error: `Could not create the event: ${error?.message ?? "Check the dates."}` }, 400);

    const rest = await Promise.all([
      db.from("event_admins").insert({ event_id: ev.id, user_id: user.id, role: "owner" }),
      db.from("event_settings").insert({
        event_id: ev.id,
        name_reveal_mode: v.nameReveal.mode, name_reveal_at: utc(v.nameReveal.at),
        address_reveal_mode: v.addressReveal.mode, address_reveal_at: utc(v.addressReveal.at),
        phone_reveal_mode: v.phoneReveal.mode, phone_reveal_at: utc(v.phoneReveal.at),
      }),
    ]);
    if (rest.some((r) => r.error)) {
      await db.from("events").delete().eq("id", ev.id);   // roll back the half-created event
      return json({ error: "Could not create the event." }, 500);
    }
    await audit(ev.id, user.id, "event_created", "event", ev.id);
    return json({ ok: true, id: ev.id }, 201);
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
