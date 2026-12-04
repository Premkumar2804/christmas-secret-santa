/** Maps database exception messages to safe HTTP responses. Unknown errors never leak details. */
const MAP: Record<string, [number, string]> = {
  registration_closed: [409, "Registration is closed."],
  already_registered: [409, "You are already registered for this event."],
  email_in_use: [409, "This email is already registered."],
  event_not_found: [404, "Event not found."],
  forbidden: [403, "You do not have permission for this action."],
  already_finalized: [409, "The event is already finalized."],
  close_registration_first: [409, "Close registration before finalizing."],
  need_at_least_two_participants: [409, "At least two participants are required."],
  not_finalized: [409, "The event has not been finalized yet."],
  selection_closed: [409, "Gift selection is not open."],
  not_participant: [403, "You are not a participant of this event."],
  already_selected: [409, "You have already chosen a gift."],
  gift_taken: [409, "That gift has already been chosen."],
  gift_not_found: [404, "Gift not found."],
};
export function dbError(message: string | undefined): Response {
  const hit = message ? MAP[message] : undefined;
  if (hit) return json({ error: hit[1], code: message }, hit[0]);
  return json({ error: "Something went wrong." }, 500);
}
export const json = (body: unknown, status = 200, headers?: HeadersInit) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
