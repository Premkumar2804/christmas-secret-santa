import { audit, requireEventAdmin } from "@/lib/authz";
import { adminClient } from "@/lib/supabase/admin";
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
      if (a.value && ev.finalized_at) return json({ error: "The event is already finalized." }, 409);
      await db.from("events").update({ registration_open: a.value }).eq("id", id.data);
    } else {
      if (a.value && !ev.finalized_at) return json({ error: "Finalize the participant list first." }, 409);
      await db.from("events").update({ selection_open: a.value }).eq("id", id.data);
    }
    await audit(id.data, user.id, a.action, "event", id.data, { value: a.value });
    return json({ ok: true });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
