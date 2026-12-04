import { requireEventAdmin } from "@/lib/authz";
import { evaluateReveal, type EventSettingsRow } from "@/lib/reveal";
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
    const [
      { data: event },
      { data: settings },
      { count: totalParticipants },
      { count: registeredParticipants },
      { count: giftBoxes },
      { count: selectionsCompleted },
    ] = await Promise.all([
      db.from("events").select("*").eq("id", id.data).maybeSingle(),
      db.from("event_settings").select("*").eq("event_id", id.data).maybeSingle(),
      db.from("event_participants").select("id", { count: "exact", head: true }).eq("event_id", id.data),
      db.from("event_participants").select("id", { count: "exact", head: true }).eq("event_id", id.data).eq("status", "registered"),
      db.from("gift_numbers").select("id", { count: "exact", head: true }).eq("event_id", id.data),
      db.from("gift_selections").select("id", { count: "exact", head: true }).eq("event_id", id.data),
    ]);

    if (!event) return json({ error: "Not found." }, 404);
    const reveal = evaluateReveal((settings as EventSettingsRow | null) ?? null, Date.now());
    const reg = registeredParticipants ?? 0;
    const sel = selectionsCompleted ?? 0;

    return json({
      event,
      stats: {
        totalParticipants: totalParticipants ?? 0,
        registeredParticipants: reg,
        giftBoxesGenerated: giftBoxes ?? 0,
        selectionsCompleted: sel,
        pendingSelections: Math.max(0, reg - sel),
      },
      reveal,
      settings: settings ?? null,
    });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
