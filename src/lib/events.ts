import "server-only";
import { unstable_noStore as noStore } from "next/cache";
import { adminClient } from "@/lib/supabase/admin";

export interface PublicEvent {
  id: string; name: string; description: string | null; celebration_date: string; timezone: string;
  registration_open: boolean; registration_opens_at: string | null; registration_closes_at: string | null;
  profile_lock_at: string | null; finalized_at: string | null;
}
const COLS = "id,name,description,celebration_date,timezone,registration_open,registration_opens_at,registration_closes_at,profile_lock_at,finalized_at";

/** The event behind the shared /register link: ?event=<id>, otherwise the newest event with registration open. */
export async function resolveRegistrationEvent(eventId?: string | null): Promise<PublicEvent | null> {
  noStore();
  const db = adminClient();
  if (eventId) {
    const { data } = await db.from("events").select(COLS).eq("id", eventId).maybeSingle();
    return (data as PublicEvent | null) ?? null;
  }
  const { data } = await db.from("events").select(COLS).eq("registration_open", true)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  return (data as PublicEvent | null) ?? null;
}
