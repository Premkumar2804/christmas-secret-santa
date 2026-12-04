import { audit, requireEventAdmin } from "@/lib/authz";
import { adminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";
import { json } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    const user = await requireEventAdmin(id.data);

    const db = adminClient();
    const [{ data: gifts }, { data: assigns }, { data: selections }, { data: participants }] = await Promise.all([
      db.from("gift_numbers").select("id, number").eq("event_id", id.data).order("number", { ascending: true }),
      db.from("gift_assignments").select("gift_id, recipient_participant_id").eq("event_id", id.data),
      db
        .from("gift_selections")
        .select("gift_id, giver_participant_id, selected_at, name_first_viewed_at, delivery_status, task_description, task_url, task_sent_at, task_completed_at")
        .eq("event_id", id.data),
      db.from("event_participants").select("id, user_id").eq("event_id", id.data),
    ]);

    const userIds = (participants ?? []).map((p) => p.user_id);
    const { data: profiles } = userIds.length
      ? await db.from("profiles").select("id, full_name, email, city, state").in("id", userIds)
      : { data: [] };

    const profileByUser = new Map((profiles ?? []).map((p) => [p.id, p]));
    const partById = new Map((participants ?? []).map((p) => [p.id, p]));
    const assignByGift = new Map((assigns ?? []).map((a) => [a.gift_id, a.recipient_participant_id]));
    const selByGift = new Map((selections ?? []).map((s) => [s.gift_id, s]));

    const rows = (gifts ?? []).map((g) => {
      const recPartId = assignByGift.get(g.id);
      const recPart = recPartId ? partById.get(recPartId) : undefined;
      const recProfile = recPart ? profileByUser.get(recPart.user_id) : undefined;

      const sel = selByGift.get(g.id);
      const giverPart = sel ? partById.get(sel.giver_participant_id) : undefined;
      const giverProfile = giverPart ? profileByUser.get(giverPart.user_id) : undefined;

      return {
        giftNumber: g.number,
        selected: Boolean(sel),
        selectedAt: sel?.selected_at ?? null,
        nameFirstViewedAt: sel?.name_first_viewed_at ?? null,
        giverName: giverProfile?.full_name ?? null,
        giverEmail: giverProfile?.email ?? null,
        recipientName: recProfile?.full_name ?? "—",
        recipientEmail: recProfile?.email ?? "—",
        recipientLocation: recProfile ? `${recProfile.city}, ${recProfile.state}` : "—",
        deliveryStatus: sel?.delivery_status ?? "pending",
        taskDescription: sel?.task_description ?? null,
        taskUrl: sel?.task_url ?? null,
        taskCompletedAt: sel?.task_completed_at ?? null,
      };
    });

    await audit(id.data, user.id, "admin_viewed_assignments", "event", id.data);
    return json({ assignments: rows });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
