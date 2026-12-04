"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, X, Send, Camera, User } from "lucide-react";
import { browserClient } from "@/lib/supabase/browser";
import type { RealtimeChannel } from "@supabase/supabase-js";

interface ChatMessage {
  id: string;
  aliasName: string;
  avatarUrl: string | null;
  message: string;
  createdAt: string;
  isMine: boolean;
}

/** Resizes an image file to a crisp 128x128 JPEG data URL so it stores fast without a storage bucket. */
async function resizeImageToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const minSide = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - minSide) / 2;
  const sy = (bitmap.height - minSide) / 2;
  ctx.drawImage(bitmap, sx, sy, minSide, minSide, 0, 0, size, size);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export function FloatingGroupChat({ eventId }: { eventId?: string }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [myUserId, setMyUserId] = useState<string>("");
  const [myAlias, setMyAlias] = useState<string>("Santa Elf");
  const [myAvatar, setMyAvatar] = useState<string | null>(null);
  const [resolvedEventId, setResolvedEventId] = useState<string | null>(eventId ?? null);
  const [allowed, setAllowed] = useState<boolean>(true);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);
  const [typingAliases, setTypingAliases] = useState<Record<string, number>>({});
  const [showProfileEdit, setShowProfileEdit] = useState(false);
  const [aliasDraft, setAliasDraft] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastTypingSentRef = useRef<number>(0);

  const loadChat = useCallback(async () => {
    const q = eventId ? `?event=${encodeURIComponent(eventId)}` : "";
    const res = await fetch(`/api/chat${q}`, { cache: "no-store" });
    if (res.status === 403) {
      setAllowed(false);
      return;
    }
    if (!res.ok) return;
    const d = await res.json();
    setAllowed(true);
    setResolvedEventId(d.eventId);
    setMyUserId(d.myUserId);
    setMyAlias(d.myAlias);
    setAliasDraft(d.myAlias);
    setMyAvatar(d.myAvatarUrl);
    setMessages(d.messages ?? []);
  }, [eventId]);

  useEffect(() => {
    loadChat();
  }, [loadChat]);

  // Prune expired typing indicators every second
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setTypingAliases((prev) => {
        const next: Record<string, number> = {};
        let changed = false;
        for (const [alias, exp] of Object.entries(prev)) {
          if (exp > now) next[alias] = exp;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, 800);
    return () => clearInterval(timer);
  }, []);

  // WebSocket Realtime subscription (messages + typing broadcast)
  useEffect(() => {
    if (!resolvedEventId) return;
    const sb = browserClient();
    const channel = sb
      .channel(`event-chat-${resolvedEventId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "event_chat_messages",
          filter: `event_id=eq.${resolvedEventId}`,
        },
        (payload) => {
          const row = payload.new as {
            id: string;
            sender_user_id: string;
            alias_name: string;
            avatar_url: string | null;
            message: string;
            created_at: string;
          };
          setTypingAliases((prev) => {
            if (!(row.alias_name in prev)) return prev;
            const next = { ...prev };
            delete next[row.alias_name];
            return next;
          });
          setMessages((prev) => {
            if (prev.some((m) => m.id === row.id)) return prev;
            return [
              ...prev,
              {
                id: row.id,
                aliasName: row.alias_name,
                avatarUrl: row.avatar_url,
                message: row.message,
                createdAt: row.created_at,
                isMine: row.sender_user_id === myUserId,
              },
            ];
          });
          if (!open && row.sender_user_id !== myUserId) {
            setHasUnread(true);
          }
        },
      )
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const p = payload as { userId?: string; aliasName?: string } | undefined;
        if (!p?.aliasName || p.userId === myUserId) return;
        setTypingAliases((prev) => ({ ...prev, [p.aliasName!]: Date.now() + 3000 }));
      })
      .subscribe();

    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      sb.removeChannel(channel);
    };
  }, [resolvedEventId, myUserId, open]);

  useEffect(() => {
    if (open) {
      setHasUnread(false);
      setTimeout(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
      }, 60);
    }
  }, [open, messages.length]);

  if (!allowed || !resolvedEventId) return null;

  function emitTyping() {
    const now = Date.now();
    if (now - lastTypingSentRef.current < 1500) return;
    lastTypingSentRef.current = now;
    channelRef.current?.send({
      type: "broadcast",
      event: "typing",
      payload: { userId: myUserId, aliasName: myAlias },
    });
  }

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault();
    const msg = text.trim();
    if (!msg || sending) return;
    setSending(true);
    setText("");
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ eventId: resolvedEventId, message: msg }),
    });
    setSending(false);
    if (res.ok) {
      const d = await res.json();
      if (d.message) {
        setMessages((prev) => (prev.some((m) => m.id === d.message.id) ? prev : [...prev, d.message]));
      }
    }
  }

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ avatarUrl: dataUrl }),
      });
      if (res.ok) setMyAvatar(dataUrl);
    } finally {
      setPhotoBusy(false);
    }
  }

  async function saveAlias(e: React.FormEvent) {
    e.preventDefault();
    const clean = aliasDraft.trim();
    if (clean.length < 2) return;
    setPhotoBusy(true);
    const res = await fetch("/api/profile/avatar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chatAlias: clean }),
    });
    setPhotoBusy(false);
    if (res.ok) {
      setMyAlias(clean);
      setShowProfileEdit(false);
    }
  }

  const activeTypers = Object.keys(typingAliases);

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {/* Floating Chat Button with Read/Unread Dot */}
      {!open && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setHasUnread(false);
          }}
          aria-label="Open Secret Santa Group Chat"
          className="relative flex h-14 w-14 items-center justify-center rounded-full border border-gold/60 bg-xgreen text-gold shadow-[0_8px_30px_rgba(0,0,0,0.5)] transition hover:scale-105"
        >
          <MessageCircle className="h-6 w-6" />
          {hasUnread && (
            <span className="absolute right-0.5 top-0.5 flex h-3.5 w-3.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-xred opacity-80" />
              <span className="relative inline-flex h-3.5 w-3.5 rounded-full border-2 border-midnight bg-xred" />
            </span>
          )}
        </button>
      )}

      {/* WhatsApp-style Group Chat Drawer */}
      {open && (
        <div className="flex h-[480px] w-[calc(100vw-2.5rem)] max-w-[370px] flex-col overflow-hidden rounded-2xl border border-gold/40 bg-[#0D1816] text-snow shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gold/25 bg-xgreen px-4 py-3">
            <div className="flex items-center gap-2.5">
              {myAvatar ? (
                <img src={myAvatar} alt={myAlias} className="h-9 w-9 rounded-full border border-gold/60 object-cover" />
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/50 bg-midnight text-gold">
                  <User className="h-4 w-4" />
                </span>
              )}
              <div>
                <p className="text-sm font-semibold text-snow">Secret Santa Chat</p>
                <p className="text-[11px] text-gold/90">
                  {activeTypers.length > 0 ? `${activeTypers[0]} is typing...` : `You: ${myAlias}`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowProfileEdit((s) => !s)}
                title="Update Profile Photo & Alias"
                className="rounded-full p-1.5 text-gold hover:bg-white/10"
              >
                <Camera className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close chat"
                className="rounded-full p-1.5 text-snow/80 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Profile Photo & Alias Editor */}
          {showProfileEdit && (
            <form onSubmit={saveAlias} className="space-y-2 border-b border-gold/20 bg-midnight/95 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <label className="cursor-pointer rounded-lg border border-gold/40 px-2.5 py-1 text-gold hover:bg-gold hover:text-midnight">
                  {photoBusy ? "Uploading..." : "Change Profile Photo"}
                  <input type="file" accept="image/*" onChange={handlePhotoChange} className="hidden" />
                </label>
                <span className="text-[10px] text-snow/55">Photo only (address stays locked)</span>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  minLength={2}
                  maxLength={40}
                  value={aliasDraft}
                  onChange={(e) => setAliasDraft(e.target.value)}
                  placeholder="Your fun chat alias..."
                  className="flex-1 rounded-lg border border-gold/30 bg-[#0D1816] px-2.5 py-1.5 text-[16px] text-snow outline-none focus:border-gold sm:text-xs"
                />
                <button
                  type="submit"
                  disabled={photoBusy}
                  className="rounded-lg bg-gold px-3 py-1 font-semibold text-midnight"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {/* Messages */}
          <div ref={listRef} className="flex-1 space-y-2.5 overflow-y-auto bg-[radial-gradient(circle_at_top,_rgba(212,175,98,0.06),_#0B1412_70%)] p-3">
            {messages.length === 0 ? (
              <p className="py-12 text-center text-xs text-snow/55">
                No messages yet. Say hi with a funny Christmas joke! 🎄
              </p>
            ) : (
              messages.map((m) => (
                <div key={m.id} className={`flex items-end gap-2 ${m.isMine ? "justify-end" : "justify-start"}`}>
                  {!m.isMine &&
                    (m.avatarUrl ? (
                      <img src={m.avatarUrl} alt={m.aliasName} className="h-6 w-6 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold text-gold">
                        {m.aliasName.slice(0, 1)}
                      </span>
                    ))}
                  <div
                    className={`max-w-[78%] rounded-2xl px-3 py-2 text-xs shadow ${
                      m.isMine
                        ? "rounded-br-sm border border-gold/30 bg-xgreen text-snow"
                        : "rounded-bl-sm border border-white/10 bg-[#162623] text-snow"
                    }`}
                  >
                    {!m.isMine && <p className="mb-0.5 text-[10px] font-semibold text-gold">{m.aliasName}</p>}
                    <p className="whitespace-pre-wrap break-words leading-relaxed">{m.message}</p>
                    <p className="mt-1 text-right text-[9px] text-snow/45">
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              ))
            )}

            {/* WhatsApp-style Typing Bubble */}
            {activeTypers.length > 0 && (
              <div className="flex items-end gap-2 justify-start">
                <div className="rounded-2xl rounded-bl-sm border border-white/10 bg-[#162623] px-3 py-2 text-xs text-snow">
                  <p className="mb-1 text-[10px] font-semibold text-gold">{activeTypers.join(", ")}</p>
                  <div className="flex items-center gap-1 py-0.5">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold [animation-delay:-0.3s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold [animation-delay:-0.15s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gold" />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Input (16px font size on mobile prevents iOS/Android auto-zoom) */}
          <form onSubmit={sendMessage} className="flex items-center gap-2 border-t border-gold/20 bg-midnight p-2.5">
            <input
              type="text"
              maxLength={1000}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (e.target.value.trim()) emitTyping();
              }}
              placeholder="Type a funny message..."
              className="flex-1 rounded-full border border-gold/30 bg-[#0D1816] px-3.5 py-2 text-[16px] text-snow outline-none focus:border-gold sm:text-xs"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold text-midnight transition hover:opacity-90 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
