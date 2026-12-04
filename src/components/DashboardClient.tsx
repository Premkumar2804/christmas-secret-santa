"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Gift, Lock, MapPin, Phone, RotateCcw, Sparkles, User, Volume2, VolumeX, LogOut, Send, CheckCircle2, ExternalLink, Camera } from "lucide-react";
import { ChristmasScene } from "./3d/ChristmasScene";
import { GiftBox3D, type RevealStage } from "./3d/GiftBox3D";
import { CountdownTimer } from "./CountdownTimer";
import { ConfettiBurst } from "./ConfettiBurst";
import { FloatingGroupChat } from "./FloatingGroupChat";
import { playRevealFanfare, startChristmasSong, stopChristmasSong } from "@/lib/sound";
import { browserClient } from "@/lib/supabase/browser";

interface DashboardData {
  serverNow: string;
  profile: {
    full_name: string;
    email: string;
    city: string;
    state: string;
    avatar_url?: string | null;
  } | null;
  participation: {
    participantId: string;
    status: string;
    registeredAt: string;
    event: {
      id: string;
      name: string;
      description: string | null;
      celebrationDate: string;
      timezone: string;
      finalized: boolean;
      selectionOpen: boolean;
      deliveryReminderMessage: string | null;
      deliveryReminderSentAt: string | null;
    };
    selection: {
      giftNumber: number | null;
      selectedAt: string;
      nameFirstViewedAt: string | null;
      deliveryStatus: "pending" | "shipped" | "delivered";
      deliveryNote: string | null;
      deliveryUpdatedAt: string | null;
      taskDescription: string | null;
      taskUrl: string | null;
      taskSentAt: string | null;
      taskCompletedAt: string | null;
    } | null;
    incomingTask?: {
      hasTask: boolean;
      locked: boolean;
      description: string | null;
      url: string | null;
      sentAt: string | null;
      completedAt: string | null;
    };
    mySanta?: {
      revealed: boolean;
      name: string | null;
      giftNumber: number | null;
    };
    schedule: {
      nameRevealMode: string;
      nameRevealAt: string | null;
      nameRevoked: boolean;
      addressRevealMode: string;
      addressRevealAt: string | null;
      addressRevoked: boolean;
      phoneRevealMode: string;
      phoneRevealAt: string | null;
      phoneRevoked: boolean;
      santaRevealMode?: string;
      santaRevealAt?: string | null;
      santaRevoked?: boolean;
    };
    reveal: {
      nameRevealed: boolean;
      addressRevealed: boolean;
      phoneRevealed: boolean;
      taskRevealed?: boolean;
      santaRevealed?: boolean;
    };
    recipient: {
      name: string | null;
      giftPreferences: string | null;
      phone: string | null;
      address: string | null;
      city: string | null;
      state: string | null;
      country: string | null;
      postalCode: string | null;
    } | null;
  } | null;
}

export function DashboardClient() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [revealStage, setRevealStage] = useState<RevealStage>("closed");
  const [showConfetti, setShowConfetti] = useState(false);
  const [muted, setMuted] = useState(false);
  const [deliveryNote, setDeliveryNote] = useState("");
  const [deliveryBusy, setDeliveryBusy] = useState(false);
  const [deliveryMsg, setDeliveryMsg] = useState<string | null>(null);
  const [taskDesc, setTaskDesc] = useState("");
  const [taskUrl, setTaskUrl] = useState("");
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskMsg, setTaskMsg] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        const body: DashboardData = await res.json();
        setData(body);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const poll = setInterval(loadDashboard, 15000);
    return () => clearInterval(poll);
  }, [loadDashboard]);

  // Supabase Realtime listener on event_settings for instant reveal updates
  const eventId = data?.participation?.event.id;
  useEffect(() => {
    if (!eventId) return;
    const sb = browserClient();
    const channel = sb
      .channel(`event-settings-${eventId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "event_settings", filter: `event_id=eq.${eventId}` },
        () => {
          loadDashboard();
        },
      )
      .subscribe();
    return () => {
      sb.removeChannel(channel);
    };
  }, [eventId, loadDashboard]);

  const triggerRevealSequence = useCallback(async () => {
    if (!data?.participation?.reveal.nameRevealed) return;
    setRevealStage("opening");
    playRevealFanfare(muted);
    setTimeout(() => {
      setRevealStage("opened");
      setShowConfetti(true);
      setTimeout(() => setShowConfetti(false), 2600);
    }, 850);

    await fetch("/api/dashboard/reveal-viewed", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ eventId: data.participation.event.id }),
    }).catch(() => {});
  }, [data, muted]);

  const replayReveal = () => {
    setRevealStage("closed");
    setTimeout(() => {
      triggerRevealSequence();
    }, 350);
  };

  async function signOut() {
    await browserClient().auth.signOut();
    location.assign("/");
  }

  async function updateDeliveryStatus(status: "pending" | "shipped" | "delivered") {
    if (!data?.participation?.event.id) return;
    setDeliveryBusy(true);
    setDeliveryMsg(null);
    const res = await fetch("/api/dashboard/delivery-status", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        eventId: data.participation.event.id,
        status,
        note: deliveryNote.trim() || data.participation.selection?.deliveryNote || undefined,
      }),
    });
    setDeliveryBusy(false);
    if (res.ok) {
      setDeliveryMsg(`Delivery status updated to "${status}".`);
      await loadDashboard();
    } else {
      const err = await res.json().catch(() => ({}));
      setDeliveryMsg(err.error ?? "Could not update delivery status.");
    }
  }

  async function sendSecretTask(e: React.FormEvent) {
    e.preventDefault();
    if (!data?.participation?.event.id) return;
    setTaskBusy(true);
    setTaskMsg(null);
    const res = await fetch("/api/dashboard/task", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "send_task",
        eventId: data.participation.event.id,
        description: taskDesc.trim() || data.participation.selection?.taskDescription || "",
        url: taskUrl.trim(),
      }),
    });
    const body = await res.json().catch(() => ({}));
    setTaskBusy(false);
    if (res.ok) {
      setTaskMsg("Secret task sent to your recipient!");
      await loadDashboard();
    } else {
      setTaskMsg(body.error ?? "Could not send secret task.");
    }
  }

  async function completeIncomingTask() {
    if (!data?.participation?.event.id) return;
    setTaskBusy(true);
    const res = await fetch("/api/dashboard/task", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "complete_task", eventId: data.participation.event.id }),
    });
    setTaskBusy(false);
    if (res.ok) await loadDashboard();
  }

  const part = data?.participation;
  const sel = part?.selection;
  const reveal = part?.reveal;
  const rec = part?.recipient;

  return (
    <main className="min-h-screen bg-midnight text-snow">
      <ConfettiBurst active={showConfetti} />

      {/* Header */}
      <header className="border-b border-gold/20 bg-midnight/90 px-4 py-4 backdrop-blur sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/50 bg-xred text-gold">
              <Gift className="h-4 w-4" />
            </span>
            <div>
              <p className="font-display text-sm tracking-[0.18em] text-gold">SECRET SANTA</p>
              <p className="text-xs text-snow/60">{part?.event.name ?? "Participant Dashboard"}</p>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setMuted((m) => {
                  const next = !m;
                  if (next) stopChristmasSong();
                  else startChristmasSong();
                  return next;
                });
              }}
              className="rounded-full border border-gold/30 p-2 text-gold hover:border-gold"
              aria-label="Toggle sound"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 px-3.5 py-1.5 text-xs text-gold hover:bg-gold hover:text-midnight"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="mx-auto max-w-4xl p-12 text-center text-gold">Loading your Christmas dashboard...</div>
      ) : !part ? (
        <div className="mx-auto max-w-xl p-10 text-center">
          <h1 className="font-display text-3xl text-gold">Welcome{data?.profile ? `, ${data.profile.full_name}` : ""}!</h1>
          <p className="mt-3 text-snow/80">You are not registered for an active Secret Santa event yet.</p>
          <Link
            href="/register"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-xred px-6 py-3 text-sm font-semibold text-snow"
          >
            <Gift className="h-4 w-4 text-gold" />
            Register for Event
          </Link>
        </div>
      ) : (
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 px-4 py-8 lg:grid-cols-12 sm:px-8">
          {/* Left Column: Primary 3D Gift Box Visual */}
          <section className="lg:col-span-7">
            <div className="relative h-[440px] w-full overflow-hidden rounded-3xl border border-gold/30 bg-[#0C1513] shadow-2xl sm:h-[520px]">
              <ChristmasScene
                cameraPosition={[0, 1.9, 4.1]}
                fov={42}
                dimmed={revealStage !== "closed"}
                enableOrbit
              >
                <GiftBox3D
                  number={sel?.giftNumber ?? undefined}
                  position={[0, -0.1, 0]}
                  scale={1.18}
                  theme={sel ? "gold" : "red"}
                  mine={Boolean(sel)}
                  interactive={Boolean(reveal?.nameRevealed && sel)}
                  revealStage={revealStage}
                  recipientName={reveal?.nameRevealed ? rec?.name ?? null : null}
                  onSelect={() => {
                    if (reveal?.nameRevealed && revealStage === "closed") triggerRevealSequence();
                  }}
                />
              </ChristmasScene>

              {/* Overlay Controls on 3D Box */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center justify-end bg-gradient-to-t from-midnight via-midnight/70 to-transparent p-6 text-center">
                {!sel ? (
                  <div className="pointer-events-auto space-y-3">
                    <p className="font-display text-xl text-gold">You haven&apos;t picked a gift box yet!</p>
                    <Link
                      href="/choose-gift"
                      className="inline-flex items-center gap-2 rounded-full bg-xred px-6 py-2.5 text-sm font-semibold text-snow shadow-lg transition hover:bg-[#b5213b]"
                    >
                      <Sparkles className="h-4 w-4 text-gold" />
                      Choose Your Gift Box
                    </Link>
                  </div>
                ) : !reveal?.nameRevealed ? (
                  <div className="space-y-1">
                    <p className="font-display text-xl text-gold">Your Christmas Secret Is Waiting!</p>
                    <p className="text-sm text-snow/75">Someone special is waiting for your gift...</p>
                  </div>
                ) : revealStage === "closed" ? (
                  <button
                    type="button"
                    onClick={triggerRevealSequence}
                    className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-gold px-7 py-3 text-sm font-bold text-midnight shadow-[0_0_30px_rgba(212,175,98,0.55)] transition hover:scale-105"
                  >
                    <Sparkles className="h-4 w-4" />
                    Open My Gift #{String(sel.giftNumber).padStart(2, "0")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={replayReveal}
                    className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-gold/60 bg-midnight/85 px-5 py-2 text-xs font-semibold text-gold backdrop-blur transition hover:bg-gold hover:text-midnight"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Open My Gift Again
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Right Column: Status, Countdowns, Recipient & Address Details */}
          <section className="space-y-5 lg:col-span-5">
            {/* Welcome & Status Card */}
            <div className="rounded-2xl border border-gold/30 bg-midnight/80 p-5 backdrop-blur">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <label className="group relative cursor-pointer" title="Update profile photo only">
                    {data?.profile?.avatar_url ? (
                      <img
                        src={data.profile.avatar_url}
                        alt={data.profile.full_name}
                        className="h-12 w-12 rounded-full border border-gold/60 object-cover"
                      />
                    ) : (
                      <span className="flex h-12 w-12 items-center justify-center rounded-full border border-gold/40 bg-white/5 text-gold">
                        <User className="h-5 w-5" />
                      </span>
                    )}
                    <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-gold text-midnight shadow">
                      <Camera className="h-3 w-3" />
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const bmp = await createImageBitmap(file);
                        const c = document.createElement("canvas");
                        c.width = 128;
                        c.height = 128;
                        const ctx = c.getContext("2d");
                        if (!ctx) return;
                        const m = Math.min(bmp.width, bmp.height);
                        ctx.drawImage(bmp, (bmp.width - m) / 2, (bmp.height - m) / 2, m, m, 0, 0, 128, 128);
                        const avatarUrl = c.toDataURL("image/jpeg", 0.82);
                        const res = await fetch("/api/profile/avatar", {
                          method: "POST",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({ avatarUrl }),
                        });
                        if (res.ok) loadDashboard();
                      }}
                    />
                  </label>
                  <div>
                    <p className="text-xs uppercase tracking-[0.2em] text-gold/80">Welcome Back</p>
                    <h1 className="mt-0.5 font-display text-2xl text-snow">{data?.profile?.full_name ?? "Participant"}</h1>
                  </div>
                </div>
                <span className="rounded-full border border-gold/40 bg-xgreen px-3 py-1 text-xs font-medium text-gold">
                  {part.status === "registered" ? "Registered" : part.status}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <p className="text-snow/55">Selected Gift</p>
                  <p className="mt-1 font-display text-lg text-gold">
                    {sel?.giftNumber ? `Gift #${String(sel.giftNumber).padStart(2, "0")}` : "Not selected"}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <p className="text-snow/55">Celebration Date</p>
                  <p className="mt-1 font-display text-lg text-snow">{part.event.celebrationDate}</p>
                </div>
              </div>

              {part.event.description && (
                <p className="mt-3 rounded-xl border border-gold/15 bg-white/5 p-3 text-xs text-snow/75">
                  {part.event.description}
                </p>
              )}
            </div>

            {/* Name Reveal Status / Countdown */}
            <div className="rounded-2xl border border-gold/30 bg-midnight/80 p-5 backdrop-blur">
              <div className="flex items-center gap-2 text-sm font-semibold text-gold">
                <User className="h-4 w-4" />
                Recipient Name Reveal
              </div>

              {reveal?.nameRevealed && rec?.name ? (
                <div className="mt-3 space-y-4">
                  <div className="rounded-xl border border-gold/40 bg-xgreen/40 p-4">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-gold/80">Your Secret Santa Recipient</p>
                    <p className="mt-1 font-display text-2xl font-bold text-snow">{rec.name}</p>
                    {rec.giftPreferences && (
                      <p className="mt-2 text-xs text-snow/80">
                        <span className="font-semibold text-gold">Gift Preferences:</span> {rec.giftPreferences}
                      </p>
                    )}
                  </div>

                  {/* Give a Secret Task to Recipient */}
                  {sel && (
                    <form onSubmit={sendSecretTask} className="space-y-2.5 rounded-xl border border-gold/25 bg-white/5 p-4 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-gold">Give a Secret Task to {rec.name}</span>
                        {sel.taskCompletedAt && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> Completed
                          </span>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        required
                        minLength={3}
                        maxLength={1000}
                        placeholder={sel.taskDescription || "Write a fun Christmas challenge or message..."}
                        value={taskDesc}
                        onChange={(e) => setTaskDesc(e.target.value)}
                        className="w-full rounded-lg border border-gold/30 bg-midnight px-3 py-2 text-xs text-snow outline-none focus:border-gold"
                      />
                      <input
                        type="url"
                        placeholder={sel.taskUrl || "Optional URL (https://...)"}
                        value={taskUrl}
                        onChange={(e) => setTaskUrl(e.target.value)}
                        className="w-full rounded-lg border border-gold/30 bg-midnight px-3 py-1.5 text-xs text-snow outline-none focus:border-gold"
                      />
                      <button
                        type="submit"
                        disabled={taskBusy}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-xred py-2 text-xs font-semibold text-snow transition hover:bg-[#b5213b] disabled:opacity-50"
                      >
                        <Send className="h-3.5 w-3.5 text-gold" />
                        {sel.taskSentAt ? "Update Secret Task" : "Send Secret Task"}
                      </button>
                      {sel.taskSentAt && (
                        <p className="text-[11px] text-snow/60">
                          Current task: <span className="text-snow/90">{sel.taskDescription}</span>
                        </p>
                      )}
                      {taskMsg && <p className="text-[11px] text-gold">{taskMsg}</p>}
                    </form>
                  )}
                </div>
              ) : part.schedule.nameRevealAt && !part.schedule.nameRevoked && part.schedule.nameRevealMode === "auto" ? (
                <div className="mt-3">
                  <CountdownTimer
                    targetIso={part.schedule.nameRevealAt}
                    label="Reveals in"
                    onReached={loadDashboard}
                  />
                </div>
              ) : (
                <p className="mt-2 text-xs text-snow/70">
                  Your organizer will release your recipient&apos;s name soon.
                </p>
              )}
            </div>

            {/* Incoming Secret Task from Your Secret Santa */}
            {part.incomingTask?.hasTask && (
              <div className="rounded-2xl border border-gold/30 bg-midnight/80 p-5 backdrop-blur">
                <div className="flex items-center justify-between gap-2 text-sm font-semibold text-gold">
                  <span className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4" />
                    Your Secret Santa Task
                  </span>
                  {part.incomingTask.completedAt && (
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                      Completed
                    </span>
                  )}
                </div>
                {part.incomingTask.locked ? (
                  <div className="mt-3 flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                    <div>
                      <p className="text-sm font-medium text-snow">Task Locked</p>
                      <p className="mt-0.5 text-xs text-snow/65">
                        Your organizer will unlock your Secret Santa task soon.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-3 rounded-xl border border-gold/30 bg-white/5 p-4 text-sm">
                    <p className="text-snow/95">{part.incomingTask.description}</p>
                    {part.incomingTask.url && (
                      <a
                        href={part.incomingTask.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-gold underline"
                      >
                        Open Task Link <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {!part.incomingTask.completedAt && (
                      <button
                        type="button"
                        disabled={taskBusy}
                        onClick={completeIncomingTask}
                        className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-xgreen py-2 text-xs font-semibold text-snow transition hover:opacity-90 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-gold" />
                        Mark Task Completed
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Who Is Your Secret Santa? (Gifted Santa Reveal) */}
            <div className="rounded-2xl border border-gold/30 bg-midnight/80 p-5 backdrop-blur">
              <div className="flex items-center gap-2 text-sm font-semibold text-gold">
                <Gift className="h-4 w-4" />
                Your Secret Santa (Who Gifted You)
              </div>

              {part.mySanta?.revealed && part.mySanta.name ? (
                <div className="mt-3 rounded-xl border border-gold/40 bg-xred/20 p-4">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-gold/80">Your Secret Santa Was</p>
                  <p className="mt-1 font-display text-2xl font-bold text-snow">{part.mySanta.name}</p>
                  {part.mySanta.giftNumber && (
                    <p className="mt-1 text-xs text-gold/85">
                      They chose Gift #{String(part.mySanta.giftNumber).padStart(2, "0")} for you!
                    </p>
                  )}
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                    <div>
                      <p className="text-sm font-medium text-snow">Your Secret Santa Is Still A Mystery!</p>
                      <p className="mt-0.5 text-xs text-snow/65">
                        Your organizer will reveal who sent your gift &amp; task later.
                      </p>
                    </div>
                  </div>
                  {part.schedule.santaRevealAt && !part.schedule.santaRevoked && part.schedule.santaRevealMode === "auto" && (
                    <CountdownTimer
                      targetIso={part.schedule.santaRevealAt}
                      label="Secret Santa reveals in"
                      onReached={loadDashboard}
                    />
                  )}
                </div>
              )}
            </div>

            {/* Delivery Address & Phone Reveal (Separate Authorization) */}
            <div className="rounded-2xl border border-gold/30 bg-midnight/80 p-5 backdrop-blur">
              <div className="flex items-center gap-2 text-sm font-semibold text-gold">
                <MapPin className="h-4 w-4" />
                Delivery Details
              </div>

              {!reveal?.addressRevealed ? (
                <div className="mt-3 space-y-3">
                  <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
                    <div>
                      <p className="text-sm font-medium text-snow">Delivery Details Locked</p>
                      <p className="mt-0.5 text-xs text-snow/65">
                        Your organizer will unlock the delivery details soon.
                      </p>
                    </div>
                  </div>
                  {part.schedule.addressRevealAt && !part.schedule.addressRevoked && part.schedule.addressRevealMode === "auto" && (
                    <CountdownTimer
                      targetIso={part.schedule.addressRevealAt}
                      label="Address unlocks in"
                      onReached={loadDashboard}
                    />
                  )}
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="space-y-2 rounded-xl border border-gold/30 bg-white/5 p-4 text-sm">
                    {rec?.name && <p className="font-semibold text-gold">{rec.name}</p>}
                    <p className="text-snow/90">{rec?.address}</p>
                    <p className="text-snow/80">
                      {rec?.city}, {rec?.state} — {rec?.postalCode}
                    </p>
                    <p className="text-snow/70">{rec?.country}</p>
                    <div className="mt-2 flex items-center gap-2 border-t border-white/10 pt-2 text-xs">
                      <Phone className="h-3.5 w-3.5 text-gold" />
                      {reveal.phoneRevealed && rec?.phone ? (
                        <span className="text-snow">{rec.phone}</span>
                      ) : (
                        <span className="text-snow/55">Phone number locked by organizer</span>
                      )}
                    </div>
                  </div>

                  {/* Delivery Reminder Banner */}
                  {sel && sel.deliveryStatus !== "delivered" && (
                    <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3.5 text-xs text-amber-100">
                      <p className="font-semibold text-gold">Delivery Reminder</p>
                      <p className="mt-1 text-snow/85">
                        {part.event.deliveryReminderMessage ??
                          `Please ship or hand-deliver your Secret Santa gift before ${part.event.celebrationDate} and update your status below.`}
                      </p>
                    </div>
                  )}

                  {/* Delivery Status Tracker */}
                  {sel && (
                    <div className="space-y-2.5 rounded-xl border border-gold/25 bg-white/5 p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-gold">Your Delivery Status</span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                            sel.deliveryStatus === "delivered"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : sel.deliveryStatus === "shipped"
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-white/10 text-snow/70"
                          }`}
                        >
                          {sel.deliveryStatus}
                        </span>
                      </div>
                      <input
                        type="text"
                        placeholder={sel.deliveryNote || "Optional tracking / courier note..."}
                        value={deliveryNote}
                        onChange={(e) => setDeliveryNote(e.target.value)}
                        className="w-full rounded-lg border border-gold/30 bg-midnight px-3 py-1.5 text-xs text-snow outline-none focus:border-gold"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        {(["pending", "shipped", "delivered"] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={deliveryBusy}
                            onClick={() => updateDeliveryStatus(st)}
                            className={`rounded-lg py-1.5 text-xs font-medium capitalize transition disabled:opacity-50 ${
                              sel.deliveryStatus === st
                                ? "bg-gold text-midnight font-semibold"
                                : "border border-gold/30 text-snow/80 hover:border-gold hover:text-gold"
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                      {deliveryMsg && <p className="text-[11px] text-gold">{deliveryMsg}</p>}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
      {part && <FloatingGroupChat eventId={part.event.id} />}
    </main>
  );
}
