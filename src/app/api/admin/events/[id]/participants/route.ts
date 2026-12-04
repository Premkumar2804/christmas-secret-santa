import { requireEventAdmin } from "@/lib/authz";
import { adminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";
import { json } from "@/lib/errors";

/** Admin participant list. Full addresses are deliberately NOT returned here (export-only, audited in Phase 5). */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    await requireEventAdmin(id.data);
    const db = adminClient();
    const { data: parts } = await db.from("event_participants").select("id,user_id,status,registered_at").eq("event_id", id.data).order("registered_at");
    const ids = (parts ?? []).map((p) => p.user_id);
    const { data: profs } = ids.length ? await db.from("profiles").select("id,full_name,email,city,state").in("id", ids) : { data: [] };
    const byId = new Map((profs ?? []).map((p) => [p.id, p]));
    return json({
      participants: (parts ?? []).map((p) => ({
        id: p.id, status: p.status, registeredAt: p.registered_at,
        name: byId.get(p.user_id)?.full_name, email: byId.get(p.user_id)?.email,
        city: byId.get(p.user_id)?.city, state: byId.get(p.user_id)?.state,
      })),
    });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
