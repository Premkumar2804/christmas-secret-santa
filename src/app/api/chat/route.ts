import { z } from "zod";
import { requireUser } from "@/lib/authz";
import { getActiveParticipation } from "@/lib/participant-event";
import { adminClient } from "@/lib/supabase/admin";
import { rateLimit } from "@/lib/rate-limit";
import { json } from "@/lib/errors";

export const dynamic = "force-dynamic";

const ALIAS_ADJ = ["Jolly", "Frosty", "Merry", "Snowy", "Sparkly", "Cozy", "Golden", "Jingle", "Twinkle", "Peppermint"];
const ALIAS_NOUN = ["Elf", "Reindeer", "Snowman", "Cookie", "Star", "Bell", "Penguin", "Robin", "Sleigh", "Pinecone"];

function defaultAliasForUser(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  const adj = ALIAS_ADJ[hash % ALIAS_ADJ.length];
  const noun = ALIAS_NOUN[(hash >> 4) % ALIAS_NOUN.length];
  const num = String((hash % 90) + 10);
  return `${adj} ${noun} #${num}`;
}

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    const url = new URL(req.url);
    const part = await getActiveParticipation(user.id, url.searchParams.get("event"));
    if (!part) return json({ error: "Only registered participants can access the group chat." }, 403);

    const db = adminClient();
    const [{ data: profile }, { data: rows, error }] = await Promise.all([
      db.from("profiles").select("avatar_url, chat_alias").eq("id", user.id).maybeSingle(),
      db
        .from("event_chat_messages")
        .select("id, sender_user_id, alias_name, avatar_url, message, created_at")
        .eq("event_id", part.eventId)
        .order("created_at", { ascending: true })
        .limit(150),
    ]);

    if (error) return json({ error: "Could not load chat." }, 500);

    const myAlias = profile?.chat_alias || defaultAliasForUser(user.id);
    return json({
      eventId: part.eventId,
      myUserId: user.id,
      myAlias,
      myAvatarUrl: profile?.avatar_url ?? null,
      messages: (rows ?? []).map((r) => ({
        id: r.id,
        aliasName: r.alias_name,
        avatarUrl: r.avatar_url,
        message: r.message,
        createdAt: r.created_at,
        isMine: r.sender_user_id === user.id,
      })),
    });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}

const postSchema = z.object({
  eventId: z.string().uuid().optional(),
  message: z.string().trim().min(1, "Type a message.").max(1000),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const rl = rateLimit(`chat:${user.id}`, 30, 60_000);
    if (!rl.ok) {
      return json({ error: "Slow down a bit!" }, 429, { "retry-after": String(rl.retryAfterSec) });
    }

    const parsed = postSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid message." }, 400);

    const part = await getActiveParticipation(user.id, parsed.data.eventId);
    if (!part) return json({ error: "Only registered participants can chat." }, 403);

    const db = adminClient();
    const { data: profile } = await db
      .from("profiles")
      .select("avatar_url, chat_alias")
      .eq("id", user.id)
      .maybeSingle();

    const aliasName = profile?.chat_alias || defaultAliasForUser(user.id);

    const { data: inserted, error } = await db
      .from("event_chat_messages")
      .insert({
        event_id: part.eventId,
        sender_user_id: user.id,
        alias_name: aliasName,
        avatar_url: profile?.avatar_url ?? null,
        message: parsed.data.message,
      })
      .select("id, alias_name, avatar_url, message, created_at")
      .single();

    if (error || !inserted) return json({ error: "Could not send message." }, 500);

    return json({
      ok: true,
      message: {
        id: inserted.id,
        aliasName: inserted.alias_name,
        avatarUrl: inserted.avatar_url,
        message: inserted.message,
        createdAt: inserted.created_at,
        isMine: true,
      },
    });
  } catch (e) {
    if (e instanceof Response) return e;
    return json({ error: "Something went wrong." }, 500);
  }
}
