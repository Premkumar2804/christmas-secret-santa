import { z } from "zod";
import { audit, requireUser } from "@/lib/authz";
import { getActiveParticipation } from "@/lib/participant-event";
import { evaluateReveal, type EventSettingsRow } from "@/lib/reveal";
import { adminClient } from "@/lib/supabase/admin";
import { json } from "@/lib/errors";

const schema = z.object({
  eventId: z.string().uuid().optional(),
  status: z.enum(["pending", "shipped", "delivered"]),
  note: z.string().trim().max(300).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid delivery status." }, 400);

    const part = await getActiveParticipation(user.id, parsed.data.eventId);
    if (!part) return json({ error: "Not a participant." }, 403);

    const db = adminClient();
    const { data: settings } = await db
      .from("event_settings")
      .select("*")
      .eq("event_id", part.eventId)
      .maybeSingle();

    const reveal = evaluateReveal((settings as EventSettingsRow | null) ?? null, Date.now());
    if (!reveal.addressRevealed) {
      return json({ error: "Delivery details are not unlocked yet." }, 403);
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error } = await db
      .from("gift_selections")
      .update({
        delivery_status: parsed.data.status,
        delivery_note: parsed.data.note ? parsed.data.note : null,
        delivery_updated_at: nowIso,
      })
      .eq("event_id", part.eventId)
      .eq("giver_participant_id", part.participantId)
      .select("id, delivery_status, delivery_note, delivery_updated_at")
      .maybeSingle();

    if (error || !updated) {
      return json({ error: "Could not update delivery status." }, 400);
    }

    await audit(part.eventId, user.id, "delivery_status_updated", "gift_selection", updated.id, {
      status: parsed.data.status,
      note: parsed.data.note ?? null,
    });

    return json({ ok: true, delivery: updated });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
