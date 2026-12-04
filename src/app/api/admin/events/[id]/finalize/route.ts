import { requireEventAdmin } from "@/lib/authz";
import { adminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";
import { dbError, json } from "@/lib/errors";

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    const user = await requireEventAdmin(id.data);
    const { data, error } = await adminClient().rpc("finalize_event", { p_actor: user.id, p_event: id.data });
    if (error) return dbError(error.message);
    return json({ ok: true, giftCount: data });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
