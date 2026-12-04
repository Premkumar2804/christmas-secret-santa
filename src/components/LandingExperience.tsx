"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Gift, Sparkles, LogIn, ShieldCheck, Music, VolumeX } from "lucide-react";
import { ChristmasScene } from "./3d/ChristmasScene";
import { ChristmasTree } from "./3d/ChristmasTree";
import { GiftBox3D } from "./3d/GiftBox3D";
import { CountdownTimer } from "./CountdownTimer";
import { startChristmasSong, stopChristmasSong, toggleChristmasSong } from "@/lib/sound";

interface LandingExperienceProps {
  eventName: string | null;
  celebrationIso: string;
}

const SHOWCASE_GIFTS: { pos: [number, number, number]; rot: number; theme: "red" | "green" | "gold"; scale: number; num: number }[] = [
  { pos: [-2.4, 0, 1.5], rot: 0.4, theme: "red", scale: 0.85, num: 1 },
  { pos: [-1.2, 0, 2.3], rot: -0.2, theme: "green", scale: 0.72, num: 2 },
  { pos: [1.3, 0, 2.2], rot: 0.25, theme: "gold", scale: 0.78, num: 3 },
  { pos: [2.5, 0, 1.3], rot: -0.5, theme: "red", scale: 0.82, num: 4 },
  { pos: [-1.9, 0, -0.8], rot: 0.7, theme: "green", scale: 0.76, num: 5 },
  { pos: [2.0, 0, -0.9], rot: -0.6, theme: "green", scale: 0.74, num: 6 },
];

export function LandingExperience({ eventName, celebrationIso }: LandingExperienceProps) {
  const [musicOn, setMusicOn] = useState(false);

  useEffect(() => {
    const startOnce = (e?: Event) => {
      if (e && (e.target as HTMLElement | null)?.closest("[data-music-toggle]")) return;
      startChristmasSong();
      setMusicOn(true);
    };
    // Attempt immediate autoplay (works after in-app navigation or if browser permits)
    startChristmasSong();
    window.addEventListener("pointerdown", startOnce, { once: true });
    window.addEventListener("keydown", startOnce, { once: true });
    return () => {
      window.removeEventListener("pointerdown", startOnce);
      window.removeEventListener("keydown", startOnce);
      stopChristmasSong();
    };
  }, []);

  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-midnight text-snow">
      {/* Full-Screen 3D Christmas Environment */}
      <div className="absolute inset-0 z-0">
        <ChristmasScene cameraPosition={[0, 3.0, 9.2]} fov={42} enableOrbit>
          <ChristmasTree position={[0, 0, -0.4]} scale={1.05} />
          {SHOWCASE_GIFTS.map((g) => (
            <GiftBox3D
              key={g.num}
              number={g.num}
              position={g.pos}
              rotationY={g.rot}
              scale={g.scale}
              theme={g.theme}
              interactive
            />
          ))}
        </ChristmasScene>
      </div>

      {/* Subtle Radial Vignette for Text Legibility */}
      <div className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(circle_at_center,_rgba(16,27,25,0.22)_0%,_rgba(16,27,25,0.78)_80%)]" />

      {/* Top Navigation */}
      <header className="relative z-20 mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/50 bg-xred/80 text-gold shadow-lg">
            <Gift className="h-4 w-4" />
          </span>
          <span className="font-display text-sm tracking-[0.2em] text-gold">SECRET SANTA</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-music-toggle
            onClick={() => setMusicOn(toggleChristmasSong())}
            className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-midnight/75 px-3.5 py-1.5 text-xs font-medium text-gold backdrop-blur transition hover:border-gold"
          >
            {musicOn ? <Music className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            {musicOn ? "Music On" : "Play Music"}
          </button>
          <Link
            href="/admin/events"
            className="hidden items-center gap-1.5 rounded-full border border-gold/30 bg-midnight/70 px-3.5 py-1.5 text-xs text-snow/80 backdrop-blur transition hover:border-gold hover:text-gold sm:inline-flex"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-gold" />
            Organizer
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-full border border-gold/50 bg-midnight/75 px-4 py-1.5 text-xs font-medium text-gold backdrop-blur transition hover:bg-gold hover:text-midnight"
          >
            <LogIn className="h-3.5 w-3.5" />
            Login
          </Link>
        </div>
      </header>

      {/* Hero Content */}
      <section className="relative z-20 mx-auto flex min-h-[calc(100vh-88px)] max-w-4xl flex-col items-center justify-between px-6 pb-12 pt-4 text-center">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="mt-2 space-y-4"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-midnight/75 px-4 py-1 text-xs uppercase tracking-[0.22em] text-gold backdrop-blur">
            <Sparkles className="h-3.5 w-3.5" />
            {eventName ?? "Office Christmas Celebration"}
          </div>

          <h1 className="font-display text-4xl font-bold tracking-[0.14em] text-gold drop-shadow-[0_4px_24px_rgba(212,175,98,0.45)] sm:text-6xl">
            CHRISTMAS SECRET SANTA
          </h1>

          <p className="mx-auto max-w-xl text-base text-snow/85 sm:text-lg">
            One Team. One Gift. One Beautiful Surprise.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.85, delay: 0.25, ease: "easeOut" }}
          className="flex w-full max-w-lg flex-col items-center gap-6"
        >
          <div className="w-full rounded-2xl border border-gold/30 bg-midnight/70 p-4 backdrop-blur-md shadow-2xl">
            <CountdownTimer targetIso={celebrationIso} label="Countdown to Celebration" />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/register"
              className="group inline-flex items-center gap-2 rounded-full bg-xred px-7 py-3.5 text-sm font-semibold tracking-wide text-snow shadow-[0_0_28px_rgba(158,27,50,0.6)] transition hover:scale-[1.03] hover:bg-[#b5213b]"
            >
              <Gift className="h-4 w-4 text-gold transition group-hover:rotate-12" />
              Join the Celebration
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-full border border-gold/70 bg-midnight/80 px-7 py-3.5 text-sm font-semibold tracking-wide text-gold backdrop-blur transition hover:scale-[1.03] hover:bg-gold hover:text-midnight"
            >
              <LogIn className="h-4 w-4" />
              Participant Login
            </Link>
          </div>
          <p className="text-xs text-snow/55">Drag to orbit the 3D Christmas tree • Hover over the gifts</p>
        </motion.div>
      </section>
    </main>
  );
}
