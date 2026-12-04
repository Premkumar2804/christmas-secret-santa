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
  return ctx;
}

async function ensureRunning(): Promise<AudioContext | null> {
  const c = getCtx();
  if (!c) return null;
  if (c.state === "suspended") {
    await c.resume().catch(() => {});
  }
  return c;
}

async function playTone(freq: number, duration: number, startOffset = 0, gainPeak = 0.09, type: OscillatorType = "sine") {
  const c = await ensureRunning();
  if (!c || c.state !== "running") return;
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
  void playTone(659.25, 0.28, 0, 0.08, "triangle");
  void playTone(880.0, 0.36, 0.07, 0.08, "sine");
  void playTone(1318.5, 0.48, 0.14, 0.07, "sine");
}

/** Warm festive arpeggio for the 3D gift-opening reveal. */
export function playRevealFanfare(muted = false) {
  if (muted) return;
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  notes.forEach((f, idx) => {
    void playTone(f, 0.55, idx * 0.09, 0.09, idx % 2 === 0 ? "triangle" : "sine");
  });
}

// Music-box melody ("Jingle Bells" chorus)
const MELODY: [number, number][] = [
  [659.25, 300], [659.25, 300], [659.25, 580],
  [659.25, 300], [659.25, 300], [659.25, 580],
  [659.25, 300], [783.99, 300], [523.25, 400], [587.33, 220], [659.25, 760],
  [698.46, 300], [698.46, 300], [698.46, 400], [698.46, 220],
  [698.46, 300], [659.25, 300], [659.25, 300], [659.25, 300],
  [659.25, 300], [587.33, 300], [587.33, 300], [659.25, 300], [587.33, 480], [783.99, 580],
];

async function scheduleNextNote() {
  if (!songPlaying) return;
  const [freq, ms] = MELODY[noteIndex % MELODY.length];
  await playTone(freq, (ms / 1000) * 0.9, 0, 0.09, "triangle");
  void playTone(freq * 0.5, (ms / 1000) * 0.9, 0, 0.04, "sine");
  noteIndex += 1;
  if (songPlaying) {
    songTimer = setTimeout(() => void scheduleNextNote(), ms);
  }
}

export function startChristmasSong() {
  if (songPlaying) return;
  songPlaying = true;
  void scheduleNextNote();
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
