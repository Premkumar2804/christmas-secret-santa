import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { sessionClient } from "@/lib/supabase/server";
import { json } from "@/lib/errors";

export interface SessionUser { id: string; email: string }

export async function getSessionUser(): Promise<SessionUser | null> {
  const { data, error } = await sessionClient().auth.getUser();   // verified with Supabase Auth, not just the cookie
  if (error || !data.user?.email) return null;
  return { id: data.user.id, email: data.user.email.toLowerCase() };
}

export async function requireUser(): Promise<SessionUser> {
  const u = await getSessionUser();
  if (!u) throw json({ error: "Please sign in." }, 401);
  return u;
}

/** Only emails listed in ORGANIZER_EMAILS may create events. */
export async function requireOrganizer(): Promise<SessionUser> {
  const u = await requireUser();
  const allowed = (process.env.ORGANIZER_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!allowed.includes(u.email)) throw json({ error: "You do not have permission for this action." }, 403);
  return u;
}

/** Checks the signed-in user is an admin of THIS event (IDOR protection for every admin route). */
export async function requireEventAdmin(eventId: string): Promise<SessionUser> {
  const u = await requireUser();
  const { data } = await adminClient().from("event_admins").select("user_id").eq("event_id", eventId).eq("user_id", u.id).maybeSingle();
  if (!data) throw json({ error: "You do not have permission for this action." }, 403);
  return u;
}

export async function audit(eventId: string | null, actorId: string, action: string, entity?: string, entityId?: string, metadata: object = {}) {
  await adminClient().from("audit_logs").insert({ event_id: eventId, actor_id: actorId, action, entity, entity_id: entityId, metadata });
}
