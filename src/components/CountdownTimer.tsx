"use client";
import { useEffect, useState } from "react";

interface CountdownTimerProps {
  targetIso: string;
  label?: string;
  onReached?: () => void;
}

function getParts(targetMs: number, nowMs: number) {
  const diff = Math.max(0, targetMs - nowMs);
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  const seconds = Math.floor((diff % 60_000) / 1000);
  return { diff, days, hours, minutes, seconds };
}

export function CountdownTimer({ targetIso, label, onReached }: CountdownTimerProps) {
  const targetMs = Date.parse(targetIso);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [fired, setFired] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      const n = Date.now();
      setNowMs(n);
      if (n >= targetMs && !fired) {
        setFired(true);
        onReached?.();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [targetMs, fired, onReached]);

  const { days, hours, minutes, seconds } = getParts(targetMs, nowMs);
  const items = [
    { k: "Days", v: days },
    { k: "Hours", v: hours },
    { k: "Minutes", v: minutes },
    { k: "Seconds", v: seconds },
  ];

  return (
    <div className="space-y-2">
      {label && <p className="text-xs font-medium uppercase tracking-[0.2em] text-gold/80">{label}</p>}
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {items.map((item) => (
          <div
            key={item.k}
            className="flex flex-col items-center rounded-xl border border-gold/30 bg-midnight/80 px-3 py-2.5 backdrop-blur-md shadow-inner"
          >
            <span className="font-display text-2xl font-bold tabular-nums text-gold sm:text-3xl">
              {String(item.v).padStart(2, "0")}
            </span>
            <span className="mt-0.5 text-[10px] uppercase tracking-widest text-snow/65">{item.k}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
