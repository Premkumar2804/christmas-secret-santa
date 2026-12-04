"use client";

let ctx: AudioContext | null = null;
let songTimer: ReturnType<typeof setTimeout> | null = null;
let songPlaying = false;
let noteIndex = 0;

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
  playTone(659.25, 0.28, 0, 0.06, "triangle");
  playTone(880.0, 0.36, 0.07, 0.06, "sine");
  playTone(1318.5, 0.48, 0.14, 0.05, "sine");
}

/** Warm festive arpeggio for the 3D gift-opening reveal. */
export function playRevealFanfare(muted = false) {
  if (muted) return;
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  notes.forEach((f, idx) => {
    playTone(f, 0.55, idx * 0.09, 0.065, idx % 2 === 0 ? "triangle" : "sine");
  });
}

// Gentle music-box melody ("Jingle Bells" + "We Wish You a Merry Christmas" motif)
const MELODY: [number, number][] = [
  // E5 E5 E5 | E5 E5 E5 | E5 G5 C5 D5 E5
  [659.25, 320], [659.25, 320], [659.25, 620],
  [659.25, 320], [659.25, 320], [659.25, 620],
  [659.25, 320], [783.99, 320], [523.25, 420], [587.33, 220], [659.25, 820],
  // F5 F5 F5 F5 | F5 E5 E5 E5 | E5 D5 D5 E5 D5 G5
  [698.46, 320], [698.46, 320], [698.46, 420], [698.46, 220],
  [698.46, 320], [659.25, 320], [659.25, 320], [659.25, 320],
  [659.25, 320], [587.33, 320], [587.33, 320], [659.25, 320], [587.33, 520], [783.99, 620],
];

function scheduleNextNote() {
  if (!songPlaying) return;
  const [freq, ms] = MELODY[noteIndex % MELODY.length];
  playTone(freq, ms / 1000 * 0.9, 0, 0.028, "sine");
  playTone(freq * 0.5, ms / 1000 * 0.9, 0, 0.012, "triangle");
  noteIndex += 1;
  songTimer = setTimeout(scheduleNextNote, ms);
}

export function startChristmasSong() {
  if (songPlaying) return;
  const c = getCtx();
  if (!c) return;
  songPlaying = true;
  scheduleNextNote();
}

export function stopChristmasSong() {
  songPlaying = false;
  if (songTimer) {
    clearTimeout(songTimer);
    songTimer = null;
  }
}

export function toggleChristmasSong(): boolean {
  if (songPlaying) {
    stopChristmasSong();
    return false;
  }
  startChristmasSong();
  return true;
}

export function isChristmasSongPlaying(): boolean {
  return songPlaying;
}
