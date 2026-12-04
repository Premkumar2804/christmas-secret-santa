import { requireEventAdmin } from "@/lib/authz";
import { adminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";
import { json } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    await requireEventAdmin(id.data);

    const db = adminClient();
    const [{ data: auditLogs }, { data: accessLogs }] = await Promise.all([
      db
        .from("audit_logs")
        .select("id, actor_id, action, entity, entity_id, metadata, created_at")
        .eq("event_id", id.data)
        .order("created_at", { ascending: false })
        .limit(200),
      db
        .from("address_access_logs")
        .select("id, viewer_user_id, field, accessed_at")
        .eq("event_id", id.data)
        .order("accessed_at", { ascending: false })
        .limit(200),
    ]);

    return json({
      auditLogs: auditLogs ?? [],
      accessLogs: accessLogs ?? [],
    });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
