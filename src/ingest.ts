// Stage [0] INGEST: raw song.json -> normalized Timeline.
//
// The raw analysis mixes units (beats/onsets in milliseconds, lyrics in seconds)
// and nests everything under audio_analysis. We flatten it ONCE here so no
// downstream stage ever has to remember "is this ms or seconds?".

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { basename } from "node:path";
import { STRONG_BEAT_THRESHOLD, VIDEO } from "./config.ts";
import type { Beat, IntensityFrame, Line, Onset, Segment, Timeline, Word } from "./types.ts";

// Loose view of the provided dataset shape (only the fields we consume).
interface RawSong {
  lyrics_json: Array<{
    start: number;
    end: number;
    text: string;
    words: Array<{ text?: string; word?: string; start: number; end: number }>;
  }>;
  audio_analysis: {
    audio_id: number;
    bpm: number;
    duration: number;
    key: string;
    scale: string;
    moods: string[];
    genres: string[];
    singer_gender?: string | null;
    song_description: string;
    video_idea: string;
    segment_data: Array<{ label: string; start: number; end: number }>;
    beat_data: {
      beat_positions: number[]; // ms
      beat_strengths: number[];
      onset_positions: number[]; // ms
      onset_strengths: number[];
    };
    intensity_sections: {
      interval: number;
      data: Array<Record<string, number>>;
    };
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function buildTimeline(raw: RawSong): Timeline {
  const aa = raw.audio_analysis;
  const durationSec = aa.duration;

  const segments: Segment[] = aa.segment_data.map((s) => ({
    label: s.label,
    start: clamp(s.start, 0, durationSec),
    end: clamp(s.end, 0, durationSec),
  }));

  const lines: Line[] = raw.lyrics_json.map((l) => {
    const words: Word[] = l.words.map((w) => {
      const start = w.start;
      // Guard against the occasional non-monotonic span in the alignment data.
      const end = Math.max(w.end, start);
      return { text: w.text ?? w.word ?? "", start, end };
    });
    return { start: l.start, end: l.end, text: l.text, words };
  });

  const bp = aa.beat_data.beat_positions;
  const bs = aa.beat_data.beat_strengths;
  const beats: Beat[] = bp.map((ms, i) => {
    const strength = bs[i] ?? 0;
    return { t: ms / 1000, strength, strong: strength >= STRONG_BEAT_THRESHOLD };
  });

  const op = aa.beat_data.onset_positions;
  const os = aa.beat_data.onset_strengths;
  const onsets: Onset[] = op.map((ms, i) => ({ t: ms / 1000, strength: os[i] ?? 0 }));

  const frames: IntensityFrame[] = aa.intensity_sections.data.map((d) => ({
    t: d.time_s,
    energy: d.energy_score,
    rms: d.rms_volume,
    flux: d.spectral_flux,
    brightness: d.brightness,
    harmonicity: d.harmonicity,
    percussiveness: d.percussiveness,
    dynamicRange: d.dynamic_range,
  }));

  return {
    meta: {
      audioId: aa.audio_id,
      durationSec,
      fps: VIDEO.fps,
      width: VIDEO.width,
      height: VIDEO.height,
      bpm: aa.bpm,
      key: aa.key,
      scale: aa.scale,
      moods: aa.moods,
      genres: aa.genres,
      singerGender: aa.singer_gender ?? null,
      songDescription: aa.song_description,
      videoIdea: aa.video_idea,
    },
    segments,
    lines,
    beats,
    onsets,
    intensity: { interval: aa.intensity_sections.interval, frames },
  };
}

export function loadRawSong(jsonPath: string): RawSong {
  return JSON.parse(readFileSync(jsonPath, "utf-8")) as RawSong;
}

// CLI: `tsx src/ingest.ts <song.json> [outDir=data]`
function main() {
  const [, , jsonPath, outDir = "data"] = process.argv;
  if (!jsonPath) {
    console.error("usage: tsx src/ingest.ts <song.json> [outDir]");
    process.exit(1);
  }
  const timeline = buildTimeline(loadRawSong(jsonPath));
  mkdirSync(outDir, { recursive: true });
  const id = basename(jsonPath).replace(/\.json$/, "");
  const out = `${outDir}/${id}.timeline.json`;
  writeFileSync(out, JSON.stringify(timeline, null, 2));
  console.log(
    `[ingest] ${id}: ${timeline.meta.durationSec.toFixed(1)}s, ` +
      `${timeline.lines.length} lines, ${timeline.beats.length} beats ` +
      `(${timeline.beats.filter((b) => b.strong).length} strong), ` +
      `${timeline.intensity.frames.length} intensity frames -> ${out}`
  );
}

// Run main() only when invoked directly, not when imported by a test.
if (import.meta.url === `file://${process.argv[1]}`) main();
