import type { Line, Segment } from "../types.ts";
import { SCENE } from "../config.ts";

export interface SceneWindow {
  start: number;
  end: number;
  segmentLabel: string;
  hasLyrics: boolean; // false => instrumental/gap => lean atmospheric, lyric-independent
}

const overlaps = (aS: number, aE: number, bS: number, bE: number) => aS < bE && bS < aE;

// ============================================================================
// LEARNING CHECKPOINT #3 — what to show, and when.
// ----------------------------------------------------------------------------
// scenePlan() turns the song's section structure into a list of clip windows.
// Two judgment calls live here and they directly control cost + pacing:
//   1. How long is a clip? (Too long = static/boring; too short = $$ per second
//      of screen time, since each window is one AI generation.)
//   2. Where do cuts land? Snapping a cut to a strong beat makes the video feel
//      "on the music" instead of arbitrary.
// The baseline splits long segments evenly and snaps interior cuts to the
// nearest strong beat. Instrumental windows (no overlapping lyrics) are flagged
// so the prompt builder can go atmospheric instead of trying to illustrate words.
// ============================================================================
export function scenePlan(
  segments: Segment[],
  lines: Line[],
  strongBeatTimes: number[],
  opts = SCENE
): SceneWindow[] {
  const windows: SceneWindow[] = [];

  for (const seg of segments) {
    const dur = seg.end - seg.start;
    if (dur <= 0) continue;

    // 1) how many clips this segment needs
    const n = Math.max(1, Math.round(dur / opts.maxClipSec));

    // 2) candidate cut points, evenly spaced, then snapped to nearby strong beats
    const cuts = [seg.start];
    for (let i = 1; i < n; i++) {
      const ideal = seg.start + (dur * i) / n;
      cuts.push(snapToBeat(ideal, strongBeatTimes, opts.beatSnapWindowSec));
    }
    cuts.push(seg.end);

    // 3) emit windows, merging any sub-minClipSec sliver into its neighbor
    for (let i = 0; i < cuts.length - 1; i++) {
      let s = cuts[i];
      const e = cuts[i + 1];
      if (e - s < opts.minClipSec && windows.length && windows[windows.length - 1].segmentLabel === seg.label) {
        windows[windows.length - 1].end = e; // extend previous window
        windows[windows.length - 1].hasLyrics ||= hasLyricsIn(lines, windows[windows.length - 1].start, e);
        continue;
      }
      windows.push({ start: s, end: e, segmentLabel: seg.label, hasLyrics: hasLyricsIn(lines, s, e) });
    }
  }

  return windows;
}

function snapToBeat(t: number, beats: number[], window: number): number {
  let best = t;
  let bestDist = window;
  for (const b of beats) {
    const d = Math.abs(b - t);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

function hasLyricsIn(lines: Line[], s: number, e: number): boolean {
  return lines.some((l) => overlaps(s, e, l.start, l.end));
}
