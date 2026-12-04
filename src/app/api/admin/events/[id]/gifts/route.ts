import { z } from "zod";
import { audit, requireEventAdmin } from "@/lib/authz";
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
    const [{ data: event }, { data: gifts }, { data: selections }, { data: participants }] = await Promise.all([
      db
        .from("events")
        .select("delivery_reminder_message, delivery_reminder_sent_at")
        .eq("id", id.data)
        .maybeSingle(),
      db.from("gift_numbers").select("id, number").eq("event_id", id.data).order("number", { ascending: true }),
      db
        .from("gift_selections")
        .select(
          "id, gift_id, giver_participant_id, selected_at, name_first_viewed_at, delivery_status, delivery_note, delivery_updated_at",
        )
        .eq("event_id", id.data),
      db.from("event_participants").select("id, user_id").eq("event_id", id.data),
    ]);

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
        deliveryStatus: sel?.delivery_status ?? "pending",
        deliveryNote: sel?.delivery_note ?? null,
        deliveryUpdatedAt: sel?.delivery_updated_at ?? null,
        giverParticipantId: sel?.giver_participant_id ?? null,
        giverName: giverProfile?.full_name ?? null,
        giverEmail: giverProfile?.email ?? null,
      };
    });

    return json({
      gifts: rows,
      reminder: {
        message: event?.delivery_reminder_message ?? null,
        sentAt: event?.delivery_reminder_sent_at ?? null,
      },
    });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reset_selection"),
    participantId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("send_delivery_reminder"),
    message: z.string().trim().min(3).max(500),
  }),
  z.object({
    action: z.literal("update_delivery_status"),
    participantId: z.string().uuid(),
    status: z.enum(["pending", "shipped", "delivered"]),
  }),
]);

export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    const user = await requireEventAdmin(id.data);

    const parsed = postSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request." }, 400);

    const db = adminClient();
    const a = parsed.data;

    if (a.action === "reset_selection") {
      const { error } = await db.rpc("admin_reset_selection", {
        p_actor: user.id,
        p_event: id.data,
        p_participant: a.participantId,
      });
      if (error) return dbError(error.message);
      return json({ ok: true });
    }

    if (a.action === "send_delivery_reminder") {
      const nowIso = new Date().toISOString();
      const { error } = await db
        .from("events")
        .update({ delivery_reminder_message: a.message, delivery_reminder_sent_at: nowIso })
        .eq("id", id.data);
      if (error) return json({ error: "Could not send reminder." }, 500);
      await audit(id.data, user.id, "delivery_reminder_sent", "event", id.data, { message: a.message, sentAt: nowIso });
      return json({ ok: true, sentAt: nowIso });
    }

    if (a.action === "update_delivery_status") {
      const nowIso = new Date().toISOString();
      const { error } = await db
        .from("gift_selections")
        .update({ delivery_status: a.status, delivery_updated_at: nowIso })
        .eq("event_id", id.data)
        .eq("giver_participant_id", a.participantId);
      if (error) return json({ error: "Could not update delivery status." }, 500);
      await audit(id.data, user.id, "admin_delivery_status_updated", "participant", a.participantId, {
        status: a.status,
      });
      return json({ ok: true });
    }

    return json({ error: "Invalid request." }, 400);
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
