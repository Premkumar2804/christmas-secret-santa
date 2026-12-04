import { audit, requireEventAdmin } from "@/lib/authz";
import { adminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";
import { MAX_FILE_BYTES, parseParticipantWorkbook, type ParticipantRow } from "@/lib/excel";
import { json } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";

async function findOrCreateUserId(email: string): Promise<string> {
  const db = adminClient();
  const created = await db.auth.admin.createUser({ email, email_confirm: true });
  if (created.data.user) return created.data.user.id;
  // Already has an account: look it up (small teams, so paging through users is fine).
  for (let page = 1; page <= 20; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 200 });
    const hit = data?.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) return hit.id;
    if (!data?.users.length || data.users.length < 200) break;
  }
  throw new Error("user_lookup_failed");
}

/** POST multipart/form-data { file }. Add ?dryRun=1 to validate without importing. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    const id = idSchema.safeParse(params.id);
    if (!id.success) return json({ error: "Not found." }, 404);
    const user = await requireEventAdmin(id.data);
    if (!rateLimit(`import:${user.id}`, 20, 10 * 60_000).ok) return json({ error: "Too many imports. Try again later." }, 429);

    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > MAX_FILE_BYTES + 10_000) return json({ error: "File is larger than 2 MB." }, 413);
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) return json({ error: "Attach an .xlsx file." }, 400);

    const parsed = parseParticipantWorkbook(Buffer.from(await file.arrayBuffer()));
    if (parsed.fatal) return json({ error: parsed.fatal }, 400);
    if (new URL(req.url).searchParams.get("dryRun") === "1") {
      return json({ dryRun: true, valid: parsed.valid.length, errors: parsed.errors });
    }

    const db = adminClient();
    let imported = 0;
    const duplicates: string[] = [];
    const errors = [...parsed.errors];
    for (const r of parsed.valid as ParticipantRow[]) {
      try {
        const uid = await findOrCreateUserId(r.email);
        const { error } = await db.rpc("register_participant", {
          p_user_id: uid, p_event: id.data, p_by_admin: true, p_email: r.email, p_full_name: r.fullName,
          p_phone: r.phone, p_country: r.country, p_state: r.state, p_city: r.city, p_address: r.address,
          p_postal_code: r.postalCode, p_gift_preferences: r.giftPreferences ?? "",
        });
        if (!error) imported++;
        else if (error.message === "already_registered") duplicates.push(r.email);
        else if (error.message === "registration_closed") return json({ error: "The event is finalized; no more participants can be added." }, 409);
        else errors.push({ row: 0, message: `${r.email}: ${error.message === "email_in_use" ? "email belongs to another account" : "could not import"}` });
      } catch {
        errors.push({ row: 0, message: `${r.email}: could not create account` });
      }
    }
    await audit(id.data, user.id, "participants_imported", "event", id.data, { imported, duplicates: duplicates.length, errors: errors.length });
    return json({ imported, duplicates, errors });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
