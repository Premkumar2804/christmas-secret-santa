import { requireUser } from "@/lib/authz";
import { sessionClient } from "@/lib/supabase/server";
import { profileUpdateSchema } from "@/lib/validation";
import { json } from "@/lib/errors";

/** Participants edit their own details. The RLS policy on `profiles` enforces the event's lock date. */
export async function PATCH(req: Request) {
  try {
    const user = await requireUser();
    const parsed = profileUpdateSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Please check the form." }, 400);
    const p = parsed.data;
    const patch = {
      ...(p.fullName !== undefined && { full_name: p.fullName }),
      ...(p.phone !== undefined && { phone: p.phone }),
      ...(p.country !== undefined && { country: p.country }),
      ...(p.state !== undefined && { state: p.state }),
      ...(p.city !== undefined && { city: p.city }),
      ...(p.address !== undefined && { address: p.address }),
      ...(p.postalCode !== undefined && { postal_code: p.postalCode }),
      ...(p.giftPreferences !== undefined && { gift_preferences: p.giftPreferences || null }),
    };
    const { data, error } = await sessionClient().from("profiles").update(patch).eq("id", user.id).select("id");
    if (error) return json({ error: "Could not update your details." }, 400);
    if (!data?.length) return json({ error: "Your details are locked or your profile was not found." }, 403);
    return json({ ok: true });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
