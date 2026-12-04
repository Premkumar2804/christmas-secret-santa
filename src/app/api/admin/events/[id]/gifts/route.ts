import { z } from "zod";
import { requireEventAdmin } from "@/lib/authz";
import { adminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";
import { dbError, json } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    await requireEventAdmin(id.data);

    const db = adminClient();
    const { data: gifts } = await db
      .from("gift_numbers")
      .select("id, number")
      .eq("event_id", id.data)
      .order("number", { ascending: true });

    const { data: selections } = await db
      .from("gift_selections")
      .select("id, gift_id, giver_participant_id, selected_at, name_first_viewed_at")
      .eq("event_id", id.data);

    const { data: participants } = await db
      .from("event_participants")
      .select("id, user_id")
      .eq("event_id", id.data);

    const userIds = (participants ?? []).map((p) => p.user_id);
    const { data: profiles } = userIds.length
      ? await db.from("profiles").select("id, full_name, email").in("id", userIds)
      : { data: [] };

    const profileByUser = new Map((profiles ?? []).map((p) => [p.id, p]));
    const partById = new Map((participants ?? []).map((p) => [p.id, p]));
    const selByGift = new Map((selections ?? []).map((s) => [s.gift_id, s]));

    const rows = (gifts ?? []).map((g) => {
      const sel = selByGift.get(g.id);
      const giverPart = sel ? partById.get(sel.giver_participant_id) : undefined;
      const giverProfile = giverPart ? profileByUser.get(giverPart.user_id) : undefined;
      return {
        giftId: g.id,
        number: g.number,
        taken: Boolean(sel),
        selectedAt: sel?.selected_at ?? null,
        nameFirstViewedAt: sel?.name_first_viewed_at ?? null,
        giverParticipantId: sel?.giver_participant_id ?? null,
        giverName: giverProfile?.full_name ?? null,
        giverEmail: giverProfile?.email ?? null,
      };
    });

    return json({ gifts: rows });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}

const resetSchema = z.object({
  action: z.literal("reset_selection"),
  participantId: z.string().uuid(),
});

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    const user = await requireEventAdmin(id.data);

    const parsed = resetSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request." }, 400);

    const { error } = await adminClient().rpc("admin_reset_selection", {
      p_actor: user.id,
      p_event: id.data,
      p_participant: parsed.data.participantId,
    });

    if (error) return dbError(error.message);
    return json({ ok: true });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
