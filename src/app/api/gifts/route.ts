import { requireUser } from "@/lib/authz";
import { getActiveParticipation } from "@/lib/participant-event";
import { adminClient } from "@/lib/supabase/admin";
import { sessionClient } from "@/lib/supabase/server";
import { idSchema } from "@/lib/validation";
import { json } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const rawEventId = url.searchParams.get("event");
    if (rawEventId && !idSchema.safeParse(rawEventId).success) {
      return json({ error: "Invalid event ID." }, 400);
    }

    const part = await getActiveParticipation(user.id, rawEventId);
    if (!part) {
      return json({ error: "You are not registered for an active event." }, 404);
    }

    // Use the user's session client for get_gift_board (uses auth.uid(), returns ONLY gift_number, taken, mine)
    const { data: board, error } = await sessionClient().rpc("get_gift_board", { p_event: part.eventId });
    if (error) {
      return json({ error: "Could not load gift boxes." }, 500);
    }

    const nowMs = Date.now();
    const ev = part.event;
    const opensOk = !ev.selection_opens_at || Date.parse(ev.selection_opens_at) <= nowMs;
    const closesOk = !ev.selection_closes_at || Date.parse(ev.selection_closes_at) >= nowMs;
    const canSelect = Boolean(ev.finalized_at && ev.selection_open && opensOk && closesOk);

    // Also fetch total count of selections for progress display without revealing identities
    const { data: mySel } = await adminClient()
      .from("gift_selections")
      .select("gift_id, selected_at, gift_numbers!inner(number)")
      .eq("event_id", part.eventId)
      .eq("giver_participant_id", part.participantId)
      .maybeSingle();

    const myGiftNumber = mySel
      ? (Array.isArray(mySel.gift_numbers) ? mySel.gift_numbers[0]?.number : (mySel.gift_numbers as { number: number })?.number) ?? null
      : null;

    return json({
      event: {
        id: ev.id,
        name: ev.name,
        celebrationDate: ev.celebration_date,
        timezone: ev.timezone,
        finalized: Boolean(ev.finalized_at),
        selectionOpen: ev.selection_open,
        selectionOpensAt: ev.selection_opens_at,
        selectionClosesAt: ev.selection_closes_at,
        canSelect,
      },
      myGiftNumber,
      gifts: (board ?? []).map((g: { gift_number: number; taken: boolean; mine: boolean }) => ({
        number: g.gift_number,
        taken: g.taken,
        mine: g.mine,
      })),
    });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
