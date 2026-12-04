import { z } from "zod";
import { requireUser } from "@/lib/authz";
import { getActiveParticipation } from "@/lib/participant-event";
import { adminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { dbError, json } from "@/lib/errors";

const selectSchema = z.object({
  eventId: z.string().uuid().optional(),
  giftNumber: z.number().int().positive().max(5000),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const rl = rateLimit(`select:${user.id}`, 20, 60_000);
    if (!rl.ok) {
      return json({ error: "Too many attempts. Please wait a moment." }, 429, {
        "retry-after": String(rl.retryAfterSec),
      });
    }

    const parsed = selectSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return json({ error: "Invalid gift selection request." }, 400);
    }

    const part = await getActiveParticipation(user.id, parsed.data.eventId);
    if (!part) {
      return json({ error: "You are not registered for this event." }, 403);
    }

    // Transactional lazy-swap matching in Postgres; never returns recipient identity.
    const { data, error } = await adminClient().rpc("select_gift", {
      p_user_id: user.id,
      p_event: part.eventId,
      p_gift_number: parsed.data.giftNumber,
    });

    if (error) return dbError(error.message);

    return json({ ok: true, giftNumber: data });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
