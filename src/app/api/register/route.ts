import { requireUser } from "@/lib/authz";
import { adminClient } from "@/lib/supabase/admin";
import { resolveRegistrationEvent } from "@/lib/events";
import { registrationSchema } from "@/lib/validation";
import { dbError, json } from "@/lib/errors";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const rl = rateLimit(`register:${user.id}:${clientIp(req)}`, 10, 10 * 60_000);
    if (!rl.ok) return json({ error: "Too many attempts. Try again later." }, 429, { "retry-after": String(rl.retryAfterSec) });

    const parsed = registrationSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Please check the form.", issues: parsed.error.flatten().fieldErrors }, 400);
    const b = parsed.data;

    const event = await resolveRegistrationEvent(b.eventId);
    if (!event) return json({ error: "No event is open for registration." }, 404);

    // Email comes from the verified session, never from the request body.
    const { error } = await adminClient().rpc("register_participant", {
      p_user_id: user.id, p_event: event.id, p_by_admin: false, p_email: user.email,
      p_full_name: b.fullName, p_phone: b.phone, p_country: b.country, p_state: b.state, p_city: b.city,
      p_address: b.address, p_postal_code: b.postalCode, p_gift_preferences: b.giftPreferences ?? "",
    });
    if (error) return dbError(error.message);
    return json({ ok: true, eventId: event.id }, 201);
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
