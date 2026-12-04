import { z } from "zod";
import { requireUser } from "@/lib/authz";
import { getActiveParticipation } from "@/lib/participant-event";
import { evaluateReveal, type EventSettingsRow } from "@/lib/reveal";
import { adminClient } from "@/lib/supabase/admin";
import { json } from "@/lib/errors";

const bodySchema = z.object({ eventId: z.string().uuid().optional() });

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return json({ error: "Invalid request." }, 400);

    const part = await getActiveParticipation(user.id, parsed.data.eventId);
    if (!part) return json({ error: "Not a participant." }, 403);

    const db = adminClient();
    const { data: settings } = await db
      .from("event_settings")
      .select("*")
      .eq("event_id", part.eventId)
      .maybeSingle();

    const reveal = evaluateReveal((settings as EventSettingsRow | null) ?? null, Date.now());
    if (!reveal.nameRevealed) {
      return json({ error: "Recipient reveal is not open yet." }, 403);
    }

    const nowIso = new Date().toISOString();
    const { data: updated } = await db
      .from("gift_selections")
      .update({ name_first_viewed_at: nowIso })
      .eq("event_id", part.eventId)
      .eq("giver_participant_id", part.participantId)
      .is("name_first_viewed_at", null)
      .select("name_first_viewed_at")
      .maybeSingle();

    if (updated) {
      await db.from("address_access_logs").insert({
        event_id: part.eventId,
        viewer_user_id: user.id,
        field: "name",
      });
    }

    return json({ ok: true, viewedAt: updated?.name_first_viewed_at ?? nowIso });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
