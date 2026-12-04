import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { json } from "@/lib/errors";

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(6, "Password must be at least 6 characters.").max(128),
});

/**
 * Creates a first-time user account with email+password (confirmed immediately).
 * Never overwrites existing accounts: if the email already exists, returns 409 so they sign in on /login.
 */
export async function POST(req: Request) {
  try {
    const ip = clientIp(req);
    const rl = rateLimit(`signup:${ip}`, 10, 60_000);
    if (!rl.ok) {
      return json({ error: "Too many attempts. Please wait a minute." }, 429, {
        "retry-after": String(rl.retryAfterSec),
      });
    }

    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return json({ error: parsed.error.issues[0]?.message ?? "Invalid email or password." }, 400);
    }

    const { email, password } = parsed.data;
    const db = adminClient();

    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (error) {
      if (/already|registered|exists/i.test(error.message)) {
        return json({ error: "An account with this email already exists. Please sign in on the Login page." }, 409);
      }
      return json({ error: error.message }, 400);
    }

    return json({ ok: true, userId: data.user?.id }, 201);
  } catch {
    return json({ error: "Something went wrong." }, 500);
  }
}
