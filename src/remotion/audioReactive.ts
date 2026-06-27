// Pure helpers that turn the precomputed analysis into per-frame visual signals.
// Called from render components; cheap enough to run every frame.

import type { Beat, IntensityFrame, Line, Onset, Timeline } from "../types.ts";

// Nearest intensity sample for time t (envelope is 10 Hz, so this is exact-ish).
export function sampleIntensity(tl: Timeline, t: number): IntensityFrame {
  const { interval, frames } = tl.intensity;
  const i = Math.max(0, Math.min(frames.length - 1, Math.round(t / interval)));
  return frames[i];
}

// Latest beat at or before t (binary search on ascending beat times).
export function lastBeatBefore(beats: Beat[], t: number): Beat | null {
  let lo = 0,
    hi = beats.length - 1,
    ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (beats[mid].t <= t) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans >= 0 ? beats[ans] : null;
}

// Strength of the strongest onset within the last `windowSec` (else 0).
export function recentOnsetStrength(onsets: Onset[], t: number, windowSec: number): number {
  let best = 0;
  for (let i = onsets.length - 1; i >= 0; i--) {
    if (onsets[i].t > t) continue;
    if (t - onsets[i].t > windowSec) break;
    best = Math.max(best, onsets[i].strength);
  }
  return best;
}

// ============================================================================
// LEARNING CHECKPOINT #2 — the "feel" of the audioreactivity.
// ----------------------------------------------------------------------------
// beatPunch() is the response curve fired on every (strong) beat: it returns a
// 0..1 envelope that should spike when the beat lands and decay before the next.
// The decay shape is the entire personality of the reactivity — a short, sharp
// decay feels percussive and tight (good for trap); a longer, softer decay
// feels like a swell (good for dreamy pop). Tune `tau`, try a non-exponential
// shape, or gate weak beats out entirely. This single curve drives the beat-
// synced zoom bumps and flashes across the whole video.
//
//   framesSinceBeat: frames elapsed since the beat landed (0 = exactly on it)
//   strength:        beat_strength 0..1 (downbeats ~1.0, weak beats ~0.0)
//   fps:             so the decay is expressed in real time, not frame counts
// ============================================================================
export function beatPunch(framesSinceBeat: number, strength: number, fps: number): number {
  if (framesSinceBeat < 0) return 0;
  const tau = fps * 0.16; // ~160ms time constant
  return strength * Math.exp(-framesSinceBeat / tau);
}

// Convenience: beat envelope at a given frame, given a (pre-filtered) beat list.
export function beatEnvelope(beats: Beat[], frame: number, fps: number): number {
  const b = lastBeatBefore(beats, frame / fps);
  if (!b) return 0;
  return beatPunch(frame - Math.round(b.t * fps), b.strength, fps);
}

// Active lyric line at time t, with a small pre-roll so it fades in just ahead
// of the first word and lingers briefly after the last.
export function activeLine(lines: Line[], t: number, preRoll = 0.35, postHold = 0.4): Line | null {
  let chosen: Line | null = null;
  for (const l of lines) {
    if (t >= l.start - preRoll && t <= l.end + postHold) chosen = l;
  }
  return chosen;
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
