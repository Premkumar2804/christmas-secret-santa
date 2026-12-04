import { requireUser } from "@/lib/authz";
import { getActiveParticipation } from "@/lib/participant-event";
import { evaluateReveal, type EventSettingsRow } from "@/lib/reveal";
import { adminClient } from "@/lib/supabase/admin";
import { idSchema } from "@/lib/validation";
import { json } from "@/lib/errors";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const rawEventId = url.searchParams.get("event");
    if (rawEventId && !idSchema.safeParse(rawEventId).success) {
      return json({ error: "Invalid event ID." }, 400);
    }

    const db = adminClient();
    const [{ data: profile }, part] = await Promise.all([
      db
        .from("profiles")
        .select("full_name, email, phone, country, state, city, address, postal_code, gift_preferences, avatar_url")
        .eq("id", user.id)
        .maybeSingle(),
      getActiveParticipation(user.id, rawEventId),
    ]);

    if (!part) {
      return json({
        profile: profile ?? null,
        participation: null,
      });
    }

    const ev = part.event;
    const [{ data: settings }, { data: selection }] = await Promise.all([
      db.from("event_settings").select("*").eq("event_id", ev.id).maybeSingle(),
      db
        .from("gift_selections")
        .select(
          "id, gift_id, selected_at, name_first_viewed_at, delivery_status, delivery_note, delivery_updated_at, task_description, task_url, task_sent_at, task_completed_at, gift_numbers!inner(number)",
        )
        .eq("event_id", ev.id)
        .eq("giver_participant_id", part.participantId)
        .maybeSingle(),
    ]);

    const typedSettings = (settings as EventSettingsRow | null) ?? null;
    const reveal = evaluateReveal(typedSettings, Date.now());

    const giftNumber = selection
      ? (Array.isArray(selection.gift_numbers)
          ? selection.gift_numbers[0]?.number
          : (selection.gift_numbers as { number: number })?.number) ?? null
      : null;

    // IMPORTANT: Recipient data is ONLY queried and returned when backend authorization passes.
    let recipient: {
      name: string | null;
      giftPreferences: string | null;
      phone: string | null;
      address: string | null;
      city: string | null;
      state: string | null;
      country: string | null;
      postalCode: string | null;
    } | null = null;

    if (selection && (reveal.nameRevealed || reveal.addressRevealed || reveal.phoneRevealed)) {
      const { data: assign } = await db
        .from("gift_assignments")
        .select("recipient_participant_id")
        .eq("gift_id", selection.gift_id)
        .maybeSingle();

      if (assign?.recipient_participant_id) {
        const { data: recPart } = await db
          .from("event_participants")
          .select("user_id")
          .eq("id", assign.recipient_participant_id)
          .maybeSingle();

        if (recPart?.user_id) {
          const { data: recProfile } = await db
            .from("profiles")
            .select("full_name, phone, country, state, city, address, postal_code, gift_preferences")
            .eq("id", recPart.user_id)
            .maybeSingle();

          if (recProfile) {
            recipient = {
              name: reveal.nameRevealed ? recProfile.full_name : null,
              giftPreferences: reveal.nameRevealed || reveal.addressRevealed ? recProfile.gift_preferences : null,
              phone: reveal.phoneRevealed ? recProfile.phone : null,
              address: reveal.addressRevealed ? recProfile.address : null,
              city: reveal.addressRevealed ? recProfile.city : null,
              state: reveal.addressRevealed ? recProfile.state : null,
              country: reveal.addressRevealed ? recProfile.country : null,
              postalCode: reveal.addressRevealed ? recProfile.postal_code : null,
            };

            const logs: { event_id: string; viewer_user_id: string; field: "name" | "address" | "phone" }[] = [];
            if (reveal.addressRevealed) logs.push({ event_id: ev.id, viewer_user_id: user.id, field: "address" });
            if (reveal.phoneRevealed) logs.push({ event_id: ev.id, viewer_user_id: user.id, field: "phone" });
            if (logs.length > 0) {
              await db.from("address_access_logs").insert(logs);
            }
          }
        }
      }
    }

    // Incoming Secret Task + Gifted Santa (who sent to me)
    let incomingTask: {
      hasTask: boolean;
      locked: boolean;
      description: string | null;
      url: string | null;
      sentAt: string | null;
      completedAt: string | null;
    } = { hasTask: false, locked: false, description: null, url: null, sentAt: null, completedAt: null };

    let mySanta: {
      revealed: boolean;
      name: string | null;
      giftNumber: number | null;
    } = { revealed: false, name: null, giftNumber: null };

    const { data: incomingAssign } = await db
      .from("gift_assignments")
      .select("gift_id")
      .eq("event_id", ev.id)
      .eq("recipient_participant_id", part.participantId)
      .maybeSingle();

    if (incomingAssign?.gift_id) {
      const { data: incomingSel } = await db
        .from("gift_selections")
        .select("giver_participant_id, task_description, task_url, task_sent_at, task_completed_at, gift_numbers!inner(number)")
        .eq("event_id", ev.id)
        .eq("gift_id", incomingAssign.gift_id)
        .maybeSingle();

      if (incomingSel?.task_description) {
        incomingTask = reveal.taskRevealed
          ? {
              hasTask: true,
              locked: false,
              description: incomingSel.task_description,
              url: incomingSel.task_url,
              sentAt: incomingSel.task_sent_at,
              completedAt: incomingSel.task_completed_at,
            }
          : {
              hasTask: true,
              locked: true,
              description: null,
              url: null,
              sentAt: null,
              completedAt: null,
            };
      }

      if (reveal.santaRevealed && incomingSel?.giver_participant_id) {
        const { data: giverPart } = await db
          .from("event_participants")
          .select("user_id")
          .eq("id", incomingSel.giver_participant_id)
          .maybeSingle();
        if (giverPart?.user_id) {
          const { data: giverProfile } = await db
            .from("profiles")
            .select("full_name")
            .eq("id", giverPart.user_id)
            .maybeSingle();
          const santaGiftNum = Array.isArray(incomingSel.gift_numbers)
            ? incomingSel.gift_numbers[0]?.number
            : (incomingSel.gift_numbers as { number: number })?.number;
          if (giverProfile) {
            mySanta = {
              revealed: true,
              name: giverProfile.full_name,
              giftNumber: santaGiftNum ?? null,
            };
          }
        }
      }
    }

    return json({
      serverNow: new Date().toISOString(),
      profile: profile ?? null,
      participation: {
        participantId: part.participantId,
        status: part.status,
        registeredAt: part.registeredAt,
        event: {
          id: ev.id,
          name: ev.name,
          description: ev.description,
          celebrationDate: ev.celebration_date,
          timezone: ev.timezone,
          finalized: Boolean(ev.finalized_at),
          selectionOpen: ev.selection_open,
          profileLockAt: ev.profile_lock_at,
          deliveryReminderMessage: ev.delivery_reminder_message,
          deliveryReminderSentAt: ev.delivery_reminder_sent_at,
        },
        selection: selection
          ? {
              giftNumber,
              selectedAt: selection.selected_at,
              nameFirstViewedAt: selection.name_first_viewed_at,
              deliveryStatus: selection.delivery_status,
              deliveryNote: selection.delivery_note,
              deliveryUpdatedAt: selection.delivery_updated_at,
              taskDescription: selection.task_description,
              taskUrl: selection.task_url,
              taskSentAt: selection.task_sent_at,
              taskCompletedAt: selection.task_completed_at,
            }
          : null,
        incomingTask,
        mySanta,
        schedule: {
          nameRevealMode: typedSettings?.name_reveal_mode ?? "auto",
          nameRevealAt: typedSettings?.name_reveal_at ?? null,
          nameRevoked: typedSettings?.name_revoked ?? false,
          addressRevealMode: typedSettings?.address_reveal_mode ?? "auto",
          addressRevealAt: typedSettings?.address_reveal_at ?? null,
          addressRevoked: typedSettings?.address_revoked ?? false,
          phoneRevealMode: typedSettings?.phone_reveal_mode ?? "auto",
          phoneRevealAt: typedSettings?.phone_reveal_at ?? null,
          phoneRevoked: typedSettings?.phone_revoked ?? false,
          santaRevealMode: typedSettings?.santa_reveal_mode ?? "manual",
          santaRevealAt: typedSettings?.santa_reveal_at ?? null,
          santaRevoked: typedSettings?.santa_revoked ?? false,
        },
        reveal,
        recipient,
      },
    });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
