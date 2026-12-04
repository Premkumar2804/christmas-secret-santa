import { z } from "zod";
import { audit, requireUser } from "@/lib/authz";
import { getActiveParticipation } from "@/lib/participant-event";
import { evaluateReveal, type EventSettingsRow } from "@/lib/reveal";
import { adminClient } from "@/lib/supabase/admin";
import { json } from "@/lib/errors";

const taskSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("send_task"),
    eventId: z.string().uuid().optional(),
    description: z.string().trim().min(3, "Enter a task description (min 3 chars).").max(1000),
    url: z
      .string()
      .trim()
      .max(500)
      .refine((v) => !v || /^https?:\/\//i.test(v), "URL must start with http:// or https://")
      .optional()
      .or(z.literal("")),
  }),
  z.object({
    action: z.literal("complete_task"),
    eventId: z.string().uuid().optional(),
  }),
]);

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const parsed = taskSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return json({ error: parsed.error.issues[0]?.message ?? "Invalid task request." }, 400);
    }

    const part = await getActiveParticipation(user.id, parsed.data.eventId);
    if (!part) return json({ error: "Not a participant." }, 403);

    const db = adminClient();
    const { data: settings } = await db
      .from("event_settings")
      .select("*")
      .eq("event_id", part.eventId)
      .maybeSingle();

    const reveal = evaluateReveal((settings as EventSettingsRow | null) ?? null, Date.now());
    const nowIso = new Date().toISOString();

    if (parsed.data.action === "send_task") {
      if (!reveal.nameRevealed) {
        return json({ error: "You can send a task once your recipient is revealed." }, 403);
      }
      const { data: updated, error } = await db
        .from("gift_selections")
        .update({
          task_description: parsed.data.description,
          task_url: parsed.data.url ? parsed.data.url : null,
          task_sent_at: nowIso,
        })
        .eq("event_id", part.eventId)
        .eq("giver_participant_id", part.participantId)
        .select("id, task_description, task_url, task_sent_at")
        .maybeSingle();

      if (error || !updated) return json({ error: "Could not save task. Select a gift first." }, 400);

      await audit(part.eventId, user.id, "secret_task_sent", "gift_selection", updated.id, {
        hasUrl: Boolean(updated.task_url),
      });
      return json({ ok: true, task: updated });
    }

    // Recipient marks their incoming task as completed
    if (!reveal.taskRevealed) {
      return json({ error: "Task reveal is not open yet." }, 403);
    }

    const { data: incomingAssign } = await db
      .from("gift_assignments")
      .select("gift_id")
      .eq("event_id", part.eventId)
      .eq("recipient_participant_id", part.participantId)
      .maybeSingle();

    if (!incomingAssign) return json({ error: "No task found." }, 404);

    const { data: completed, error } = await db
      .from("gift_selections")
      .update({ task_completed_at: nowIso })
      .eq("event_id", part.eventId)
      .eq("gift_id", incomingAssign.gift_id)
      .not("task_description", "is", null)
      .select("id, task_completed_at")
      .maybeSingle();

    if (error || !completed) return json({ error: "No active task to complete." }, 404);

    await audit(part.eventId, user.id, "secret_task_completed", "gift_selection", completed.id);
    return json({ ok: true, completedAt: completed.task_completed_at });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
