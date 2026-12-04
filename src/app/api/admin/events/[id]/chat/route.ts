import { z } from "zod";
import { audit, requireEventAdmin } from "@/lib/authz";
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
    const { data: rows, error } = await db
      .from("event_chat_messages")
      .select("id, sender_user_id, alias_name, avatar_url, message, created_at")
      .eq("event_id", id.data)
      .order("created_at", { ascending: false })
      .limit(250);

    if (error) return json({ error: "Could not load chat logs." }, 500);

    const userIds = Array.from(new Set((rows ?? []).map((r) => r.sender_user_id)));
    const { data: profiles } = userIds.length
      ? await db.from("profiles").select("id, full_name, email").in("id", userIds)
      : { data: [] };

    const profById = new Map((profiles ?? []).map((p) => [p.id, p]));

    return json({
      messages: (rows ?? []).map((r) => {
        const pr = profById.get(r.sender_user_id);
        return {
          id: r.id,
          aliasName: r.alias_name,
          avatarUrl: r.avatar_url,
          message: r.message,
          createdAt: r.created_at,
          senderUserId: r.sender_user_id,
          senderName: pr?.full_name ?? "Unknown",
          senderEmail: pr?.email ?? "",
        };
      }),
    });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}

const delSchema = z.object({ messageId: z.string().uuid() });

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    const adminUser = await requireEventAdmin(id.data);

    const parsed = delSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request." }, 400);

    await adminClient()
      .from("event_chat_messages")
      .delete()
      .eq("id", parsed.data.messageId)
      .eq("event_id", id.data);

    await audit(id.data, adminUser.id, "admin_deleted_chat_message", "event_chat_messages", parsed.data.messageId);
    return json({ ok: true });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
