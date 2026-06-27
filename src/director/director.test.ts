import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTimeline, loadRawSong } from "../ingest.ts";
import { buildStoryboard } from "./index.ts";
import { scenePlan } from "./scenePlan.ts";
import { SCENE } from "../config.ts";

const tl = (id: string) => buildTimeline(loadRawSong(`lyric_video_songs_and_data/song_${id}.json`));

test("storyboard has a full 5-colour palette and scenes", () => {
  const sb = buildStoryboard(tl("666407"));
  assert.equal(sb.style.palette.length, 5);
  assert.ok(sb.scenes.length > 0);
});

test("scenes tile the timeline contiguously with no gaps/overlaps", () => {
  const sb = buildStoryboard(tl("667778"));
  for (let i = 1; i < sb.scenes.length; i++) {
    assert.ok(Math.abs(sb.scenes[i].start - sb.scenes[i - 1].end) < 1e-6, "scenes must be contiguous");
    assert.ok(sb.scenes[i].end > sb.scenes[i].start, "scene must have positive length");
  }
});

test("clip windows respect the max length (allowing a merged sliver)", () => {
  const t = tl("666407");
  const strong = t.beats.filter((b) => b.strong).map((b) => b.t);
  const windows = scenePlan(t.segments, t.lines, strong);
  const bound = SCENE.maxClipSec + SCENE.minClipSec + 1e-6;
  for (const w of windows) assert.ok(w.end - w.start <= bound, `window ${w.end - w.start}s exceeds ${bound}s`);
});

test("instrumental windows are flagged on the sparse song (667784)", () => {
  const t = tl("667784");
  const strong = t.beats.filter((b) => b.strong).map((b) => b.t);
  const windows = scenePlan(t.segments, t.lines, strong);
  // its 21s intro and 23s mid break have no lyrics
  assert.ok(windows.some((w) => !w.hasLyrics), "expected at least one lyric-free window");
  assert.ok(windows.some((w) => w.hasLyrics), "expected at least one window with lyrics");
});
