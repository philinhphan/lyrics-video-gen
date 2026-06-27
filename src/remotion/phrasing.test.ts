import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTimeline, loadRawSong } from "../ingest.ts";
import { activePhrase, buildPhrases } from "./phrasing.ts";

const tl = buildTimeline(loadRawSong("lyric_video_songs_and_data/song_666407.json"));

test("phrases are short enough to show large (<= maxWords)", () => {
  for (const p of buildPhrases(tl.lines)) {
    assert.ok(p.words.length <= 4, `phrase too long: "${p.text}" (${p.words.length} words)`);
  }
});

test("long lines are split into multiple phrases", () => {
  const ph = buildPhrases(tl.lines);
  assert.ok(ph.length > tl.lines.length, `expected more phrases (${ph.length}) than lines (${tl.lines.length})`);
});

test("phrase time windows stay within their source line", () => {
  for (const p of buildPhrases(tl.lines)) {
    assert.ok(p.end >= p.start);
    if (p.words.length) {
      assert.equal(p.start, p.words[0].start);
      assert.equal(p.end, p.words[p.words.length - 1].end);
    }
  }
});

test("activePhrase finds the phrase covering a timestamp", () => {
  const ph = buildPhrases(tl.lines);
  const p = ph[5];
  const mid = (p.start + p.end) / 2;
  const found = activePhrase(ph, mid);
  assert.ok(found, "should find a phrase at mid-time");
  assert.ok(found!.start <= mid && mid <= found!.end + 0.4);
});
