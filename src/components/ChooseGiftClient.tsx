"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ArrowLeft, CheckCircle2, Gift, Volume2, VolumeX, Sparkles } from "lucide-react";
import { ChristmasScene } from "./3d/ChristmasScene";
import { ChristmasTree } from "./3d/ChristmasTree";
import { GiftBox3D } from "./3d/GiftBox3D";
import { FloatingGroupChat } from "./FloatingGroupChat";
import { playGiftSelectSound, startChristmasSong, stopChristmasSong } from "@/lib/sound";

interface GiftItem {
  number: number;
  taken: boolean;
  mine: boolean;
}

interface GiftBoardResponse {
  event: {
    id: string;
    name: string;
    celebrationDate: string;
    timezone: string;
    finalized: boolean;
    selectionOpen: boolean;
    canSelect: boolean;
  };
  myGiftNumber: number | null;
  gifts: GiftItem[];
}

function giftPosition(index: number, total: number): [number, number, number] {
  const ringCapacity = 10;
  const ring = Math.floor(index / ringCapacity);
  const idxInRing = index % ringCapacity;
  const countInRing = Math.min(ringCapacity, total - ring * ringCapacity);
  const radius = 3.2 + ring * 1.65;
  const span = Math.PI * 1.35;
  const startAngle = -span / 2;
  const angle = countInRing === 1 ? 0 : startAngle + (idxInRing / (countInRing - 1)) * span;
  return [Math.sin(angle) * radius, 0, Math.cos(angle) * radius + 0.6];
}

function CameraFocusRig({ target }: { target: [number, number, number] | null }) {
  const { camera } = useThree();
  const defaultPos = useRef(new THREE.Vector3(0, 3.8, 9.8));

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (target) {
      const desired = new THREE.Vector3(target[0] * 0.65, 1.85, target[2] + 3.1);
      camera.position.lerp(desired, dt * 3.5);
      camera.lookAt(target[0], 0.45, target[2]);
    } else {
      camera.position.lerp(defaultPos.current, dt * 2.2);
    }
  });
  return null;
}

export function ChooseGiftClient() {
  const router = useRouter();
  const [data, setData] = useState<GiftBoardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [focusedGift, setFocusedGift] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [muted, setMuted] = useState(false);

  const loadBoard = useCallback(async () => {
    try {
      const res = await fetch("/api/gifts", { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error ?? "Could not load gift boxes.");
      } else {
        setData(body);
        setError(null);
      }
    } catch {
      setError("Network error while loading gift boxes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBoard();
    const id = setInterval(loadBoard, 12000);
    return () => clearInterval(id);
  }, [loadBoard]);

  const positions = useMemo(() => {
    if (!data) return new Map<number, [number, number, number]>();
    const map = new Map<number, [number, number, number]>();
    data.gifts.forEach((g, idx) => {
      map.set(g.number, giftPosition(idx, data.gifts.length));
    });
    return map;
  }, [data]);

  const handleGiftClick = (num: number) => {
    if (!data?.event.canSelect || data.myGiftNumber !== null) return;
    playGiftSelectSound(muted);
    setFocusedGift(num);
  };

  const confirmSelection = async () => {
    if (!focusedGift || !data) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/gifts/select", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ eventId: data.event.id, giftNumber: focusedGift }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(body.error ?? "Could not claim this gift. Please choose another.");
      setFocusedGift(null);
      loadBoard();
      return;
    }
    await loadBoard();
    setFocusedGift(null);
    router.push("/dashboard");
  };

  const focusedPos = focusedGift ? positions.get(focusedGift) ?? null : null;

  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-midnight text-snow">
      {/* 3D Scene */}
      <div className="absolute inset-0 z-0">
        <ChristmasScene cameraPosition={[0, 3.8, 9.8]} fov={45} enableOrbit={!focusedGift}>
          <CameraFocusRig target={focusedPos} />
          <ChristmasTree position={[0, 0, -1.8]} scale={0.95} />
          {(data?.gifts ?? []).map((g) => {
            const pos = positions.get(g.number) ?? [0, 0, 0];
            return (
              <GiftBox3D
                key={g.number}
                number={g.number}
                position={pos}
                scale={0.78}
                taken={g.taken}
                mine={g.mine}
                selected={focusedGift === g.number}
                interactive={Boolean(data?.event.canSelect && data?.myGiftNumber === null)}
                onSelect={handleGiftClick}
              />
            );
          })}
        </ChristmasScene>
      </div>

      {/* Top HUD */}
      <header className="relative z-20 mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-midnight/80 px-4 py-1.5 text-xs font-medium text-gold backdrop-blur transition hover:bg-gold hover:text-midnight"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Dashboard
        </Link>

        <div className="text-center">
          <p className="text-[11px] uppercase tracking-[0.22em] text-gold/80">{data?.event.name ?? "Secret Santa"}</p>
          <h1 className="font-display text-lg font-semibold text-snow sm:text-xl">Choose Your Gift Box</h1>
        </div>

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
          aria-label={muted ? "Unmute sound" : "Mute sound"}
          className="rounded-full border border-gold/40 bg-midnight/80 p-2 text-gold backdrop-blur transition hover:border-gold"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </header>

      {/* Status / Error Banner */}
      <div className="relative z-20 mx-auto max-w-xl px-4 text-center">
        {loading && (
          <p className="rounded-full border border-gold/30 bg-midnight/80 px-4 py-2 text-xs text-gold backdrop-blur">
            Arranging your Christmas gift boxes...
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl border border-xred/60 bg-xred/20 px-4 py-2 text-sm text-snow backdrop-blur">
            {error}
          </p>
        )}
        {data && data.myGiftNumber !== null && (
          <div className="inline-flex items-center gap-2 rounded-full border border-gold/60 bg-midnight/90 px-5 py-2 text-sm text-gold shadow-lg backdrop-blur">
            <CheckCircle2 className="h-4 w-4" />
            You have claimed Gift #{String(data.myGiftNumber).padStart(2, "0")}.{" "}
            <Link href="/dashboard" className="underline">
              Go to Dashboard
            </Link>
          </div>
        )}
        {data && data.myGiftNumber === null && !data.event.canSelect && (
          <p className="rounded-xl border border-gold/30 bg-midnight/85 px-4 py-2 text-xs text-gold backdrop-blur">
            Gift selection is not open yet. Check back once your organizer opens selection.
          </p>
        )}
      </div>

      {/* Quick Number Bar at Bottom (accessible & mobile-friendly) */}
      {data && data.gifts.length > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-20 mx-auto max-w-4xl px-4">
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-gold/30 bg-midnight/85 p-3 backdrop-blur-md shadow-2xl">
            <span className="mr-2 hidden items-center gap-1.5 text-xs text-gold/80 sm:inline-flex">
              <Sparkles className="h-3.5 w-3.5" />
              Click a 3D box or pick a number:
            </span>
            {data.gifts.map((g) => {
              const disabled = g.taken || !data.event.canSelect || data.myGiftNumber !== null;
              return (
                <button
                  key={g.number}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleGiftClick(g.number)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    g.mine
                      ? "bg-gold text-midnight"
                      : g.taken
                        ? "cursor-not-allowed bg-white/5 text-snow/30 line-through"
                        : focusedGift === g.number
                          ? "bg-xred text-snow ring-2 ring-gold"
                          : "border border-gold/40 bg-midnight text-gold hover:bg-gold hover:text-midnight disabled:opacity-40"
                  }`}
                >
                  {String(g.number).padStart(2, "0")}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {focusedGift !== null && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-gold/50 bg-midnight p-6 text-center shadow-[0_0_50px_rgba(212,175,98,0.28)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-gold/50 bg-xred/80 text-gold">
              <Gift className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-2xl text-gold">
              Claim Gift #{String(focusedGift).padStart(2, "0")}?
            </h2>
            <p className="mt-2 text-sm text-snow/80">
              Once confirmed, this gift box is permanently yours and cannot be changed unless reset by an organizer.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => setFocusedGift(null)}
                className="flex-1 rounded-xl border border-gold/40 py-2.5 text-sm text-snow/80 transition hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={confirmSelection}
                className="flex-1 rounded-xl bg-xred py-2.5 text-sm font-semibold text-snow shadow-lg transition hover:bg-[#b5213b] disabled:opacity-50"
              >
                {busy ? "Claiming..." : "Confirm Gift"}
              </button>
            </div>
          </div>
        </div>
      )}
      {data && <FloatingGroupChat eventId={data.event.id} />}
    </main>
  );
}
