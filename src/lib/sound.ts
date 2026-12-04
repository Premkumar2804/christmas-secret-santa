"use client";

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) ctx = new AudioCtx();
  }
  if (ctx && ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function playTone(freq: number, duration: number, startOffset = 0, gainPeak = 0.08, type: OscillatorType = "sine") {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime + startOffset;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Subtle magical chime when clicking a 3D gift box. */
export function playGiftSelectSound(muted = false) {
  if (muted) return;
  playTone(659.25, 0.28, 0, 0.06, "triangle"); // E5
  playTone(880.0, 0.36, 0.07, 0.06, "sine"); // A5
  playTone(1318.5, 0.48, 0.14, 0.05, "sine"); // E6
}

/** Warm festive arpeggio for the 3D gift-opening reveal. */
export function playRevealFanfare(muted = false) {
  if (muted) return;
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]; // C5 E5 G5 C6 E6
  notes.forEach((f, idx) => {
    playTone(f, 0.55, idx * 0.09, 0.065, idx % 2 === 0 ? "triangle" : "sine");
  });
}
