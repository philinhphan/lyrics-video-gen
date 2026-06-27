import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTimeline, loadRawSong } from "./ingest.ts";

const SONG = "lyric_video_songs_and_data/song_666407.json";

test("ingest normalizes beats from ms to seconds", () => {
  const tl = buildTimeline(loadRawSong(SONG));
  // Raw first beat is 20 (ms). After normalization it must be 0.02s, not 20s.
  assert.ok(tl.beats[0].t < 1, `first beat should be <1s, got ${tl.beats[0].t}`);
  assert.ok(tl.beats.every((b) => b.t <= tl.meta.durationSec + 1));
});

test("beat spacing matches the reported BPM", () => {
  const tl = buildTimeline(loadRawSong(SONG));
  const expected = 60 / tl.meta.bpm; // 100 BPM -> 0.6s
  const gaps = tl.beats.slice(1).map((b, i) => b.t - tl.beats[i].t);
  gaps.sort((a, b) => a - b);
  const median = gaps[Math.floor(gaps.length / 2)];
  assert.ok(
    Math.abs(median - expected) < 0.05,
    `median beat gap ${median.toFixed(3)}s should ~= ${expected.toFixed(3)}s`
  );
});

test("intensity envelope has ~one frame per interval over the duration", () => {
  const tl = buildTimeline(loadRawSong(SONG));
  const expected = tl.meta.durationSec / tl.intensity.interval;
  assert.ok(Math.abs(tl.intensity.frames.length - expected) < 5);
});

test("segments are clamped to the real duration", () => {
  const tl = buildTimeline(loadRawSong(SONG));
  // Raw outro ends at 147 but audio is ~136.9s; it must be clamped.
  assert.ok(tl.segments.every((s) => s.end <= tl.meta.durationSec + 1e-6));
});

test("word spans are monotonic after the guard", () => {
  const tl = buildTimeline(loadRawSong(SONG));
  for (const line of tl.lines) {
    for (const w of line.words) assert.ok(w.end >= w.start);
  }
});

test("strong beats are a meaningful minority", () => {
  const tl = buildTimeline(loadRawSong(SONG));
  const strong = tl.beats.filter((b) => b.strong).length;
  assert.ok(strong > 0 && strong < tl.beats.length, `strong=${strong}/${tl.beats.length}`);
});
