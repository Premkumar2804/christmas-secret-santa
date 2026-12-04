"use client";

let ctx: AudioContext | null = null;
let songTimer: ReturnType<typeof setTimeout> | null = null;
let songPlaying = false;
let noteIndex = 0;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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

function playTone(freq: number, duration: number, startOffset = 0, gainPeak = 0.14, type: OscillatorType = "sine") {
  const c = getCtx();
  if (!c || freq <= 0) return;
  const now = c.currentTime + startOffset;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

/** Subtle magical chime when clicking a 3D gift box. */
export function playGiftSelectSound(muted = false) {
  if (muted) return;
  void ensureRunning().then(() => {
    playTone(659.25, 0.28, 0, 0.1, "triangle");
    playTone(880.0, 0.36, 0.07, 0.1, "sine");
    playTone(1318.5, 0.48, 0.14, 0.08, "sine");
  });
}

/** Warm festive arpeggio for the 3D gift-opening reveal. */
export function playRevealFanfare(muted = false) {
  if (muted) return;
  void ensureRunning().then(() => {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, idx) => {
      playTone(f, 0.55, idx * 0.09, 0.11, idx % 2 === 0 ? "triangle" : "sine");
    });
  });
}

// Full "Jingle Bells" Chorus + Verse melody [melodyFreq, bassFreq, durationMs]
const JINGLE_BELLS: [number, number, number][] = [
  // Jingle bells, jingle bells, jingle all the way!
  [659.25, 261.63, 280], [659.25, 0, 280], [659.25, 261.63, 560],
  [659.25, 261.63, 280], [659.25, 0, 280], [659.25, 261.63, 560],
  [659.25, 261.63, 280], [783.99, 0, 280], [523.25, 261.63, 380], [587.33, 0, 180], [659.25, 261.63, 840],
  // Oh what fun it is to ride in a one-horse open sleigh!
  [698.46, 349.23, 280], [698.46, 0, 280], [698.46, 349.23, 380], [698.46, 0, 180],
  [698.46, 261.63, 280], [659.25, 0, 280], [659.25, 261.63, 280], [659.25, 0, 140], [659.25, 0, 140],
  [659.25, 293.66, 280], [587.33, 0, 280], [587.33, 196.0, 280], [659.25, 0, 280], [587.33, 196.0, 560], [783.99, 196.0, 560],
  // Jingle bells, jingle bells, jingle all the way!
  [659.25, 261.63, 280], [659.25, 0, 280], [659.25, 261.63, 560],
  [659.25, 261.63, 280], [659.25, 0, 280], [659.25, 261.63, 560],
  [659.25, 261.63, 280], [783.99, 0, 280], [523.25, 261.63, 380], [587.33, 0, 180], [659.25, 261.63, 840],
  // Oh what fun it is to ride in a one-horse open sleigh, hey!
  [698.46, 349.23, 280], [698.46, 0, 280], [698.46, 349.23, 380], [698.46, 0, 180],
  [698.46, 261.63, 280], [659.25, 0, 280], [659.25, 261.63, 280], [659.25, 0, 140], [659.25, 0, 140],
  [783.99, 196.0, 280], [783.99, 0, 280], [698.46, 196.0, 280], [587.33, 0, 280], [523.25, 261.63, 980],
];

function scheduleNextNote() {
  if (!songPlaying) return;
  const [mel, bass, ms] = JINGLE_BELLS[noteIndex % JINGLE_BELLS.length];
  const sec = ms / 1000;
  // Warm music-box bell + octave shimmer + bass accompaniment
  playTone(mel, sec * 0.92, 0, 0.14, "triangle");
  playTone(mel * 2, sec * 0.45, 0, 0.035, "sine");
  if (bass > 0) playTone(bass, sec * 0.95, 0, 0.07, "sine");
  noteIndex += 1;
  songTimer = setTimeout(scheduleNextNote, ms);
}

export function startChristmasSong() {
  if (songPlaying) return;
  songPlaying = true;
  void ensureRunning().then((c) => {
    if (c && songPlaying && !songTimer) scheduleNextNote();
  });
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
