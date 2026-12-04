import { z } from "zod";
import { audit, requireEventAdmin } from "@/lib/authz";
import { adminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";
import { json } from "@/lib/errors";

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(6, "Password must be at least 6 characters.").max(128),
});

/**
 * Admin-only endpoint to create a new login (email + password) or update an existing user's password.
 * Never logs or returns the plaintext password.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    const adminUser = await requireEventAdmin(id.data);

    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return json({ error: parsed.error.issues[0]?.message ?? "Invalid email or password." }, 400);
    }

    const { email, password } = parsed.data;
    const db = adminClient();

    const { data: created, error: createErr } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    let targetUserId = created.user?.id;
    let mode: "created" | "updated" = "created";

    if (createErr) {
      if (!/already|registered|exists/i.test(createErr.message)) {
        return json({ error: createErr.message }, 400);
      }
      // Look up existing user by email in profiles or auth listUsers
      const { data: prof } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
      targetUserId = prof?.id;
      if (!targetUserId) {
        const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
        targetUserId = list?.users.find((u) => u.email?.toLowerCase() === email)?.id;
      }
      if (!targetUserId) return json({ error: "Could not locate existing user." }, 404);

      const { error: updErr } = await db.auth.admin.updateUserById(targetUserId, {
        password,
        email_confirm: true,
      });
      if (updErr) return json({ error: updErr.message }, 400);
      mode = "updated";
    }

    await audit(id.data, adminUser.id, "admin_set_user_password", "user", targetUserId, { email, mode });
    return json({ ok: true, mode, email });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
