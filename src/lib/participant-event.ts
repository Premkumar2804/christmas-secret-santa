import "server-only";
import { adminClient } from "@/lib/supabase/admin";

export interface ActiveParticipation {
  participantId: string;
  eventId: string;
  status: string;
  registeredAt: string;
  event: {
    id: string;
    name: string;
    description: string | null;
    celebration_date: string;
    timezone: string;
    registration_open: boolean;
    selection_open: boolean;
    selection_opens_at: string | null;
    selection_closes_at: string | null;
    profile_lock_at: string | null;
    finalized_at: string | null;
    delivery_reminder_message: string | null;
    delivery_reminder_sent_at: string | null;
  };
}

/**
 * Finds the signed-in user's participation record (for ?event=<id> if provided,
 * otherwise their most recently registered active event).
 */
export async function getActiveParticipation(
  userId: string,
  eventId?: string | null,
): Promise<ActiveParticipation | null> {
  const db = adminClient();
  let q = db
    .from("event_participants")
    .select(
      "id, event_id, status, registered_at, events!inner(id, name, description, celebration_date, timezone, registration_open, selection_open, selection_opens_at, selection_closes_at, profile_lock_at, finalized_at, delivery_reminder_message, delivery_reminder_sent_at)",
    )
    .eq("user_id", userId)
    .eq("status", "registered");

  if (eventId) {
    q = q.eq("event_id", eventId);
  } else {
    q = q.order("registered_at", { ascending: false }).limit(1);
  }

  const { data } = await q.maybeSingle();
  if (!data) return null;
  const ev = Array.isArray(data.events) ? data.events[0] : data.events;
  if (!ev) return null;

  return {
    participantId: data.id,
    eventId: data.event_id,
    status: data.status,
    registeredAt: data.registered_at,
    event: ev,
  };
}
