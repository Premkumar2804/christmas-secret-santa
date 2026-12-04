import { z } from "zod";
import { requireUser } from "@/lib/authz";
import { adminClient } from "@/lib/supabase/admin";
import { json } from "@/lib/errors";

const schema = z.object({
  avatarUrl: z
    .string()
    .trim()
    .max(200_000, "Profile photo is too large (max ~150 KB).")
    .refine(
      (v) =>
        v === "" ||
        /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ||
        /^https:\/\/.+/.test(v),
      "Invalid image format.",
    )
    .optional(),
  chatAlias: z.string().trim().min(2).max(40).optional(),
});

/**
 * Allows an authenticated participant to update ONLY their profile photo (and optional chat alias),
 * even if their delivery address is locked.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return json({ error: parsed.error.issues[0]?.message ?? "Invalid profile photo." }, 400);
    }

    const patch: Record<string, unknown> = {};
    if (parsed.data.avatarUrl !== undefined) patch.avatar_url = parsed.data.avatarUrl || null;
    if (parsed.data.chatAlias !== undefined) patch.chat_alias = parsed.data.chatAlias;

    if (Object.keys(patch).length === 0) {
      return json({ error: "Nothing to update." }, 400);
    }

    const { error } = await adminClient().from("profiles").update(patch).eq("id", user.id);
    if (error) return json({ error: "Could not update profile photo." }, 500);

    return json({ ok: true });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
