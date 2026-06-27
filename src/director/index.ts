// Stage [1] DIRECTOR: Timeline -> Storyboard.
// Decides the look (palette.ts), the cut plan (scenePlan.ts), and writes a
// concrete image + video prompt for every scene, aligned to the lyrics playing
// in that window and anchored to the song's overall video_idea.

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { basename } from "node:path";
import type { Line, MotionKind, Scene, Storyboard, Timeline, TransitionKind } from "../types.ts";
import { moodToPalette } from "./palette.ts";
import { scenePlan } from "./scenePlan.ts";

// Photographic/aesthetic suffix appended to every image prompt to keep a
// consistent visual identity across all of a song's scenes.
function promptStyleFor(moods: string[], genre: string): string {
  const h = [...moods, genre].join(" ").toLowerCase();
  if (/(gritty|trap|hip hop|rap|urban|intense)/.test(h))
    return "gritty cinematic urban photography, moody low-key lighting, heavy film grain, shallow depth of field, desaturated with warm amber highlights, anamorphic, photorealistic";
  if (/(sassy|assertive|electro|pop|confident|energetic|dance)/.test(h))
    return "high-contrast neon-lit editorial photography, magenta and cyan rim lighting, glossy reflective surfaces, bold fashion styling, crisp, photorealistic";
  if (/(dreamy|melancholic|nostalgic|atmospheric|reflective|indie|ambient)/.test(h))
    return "dreamy nostalgic cinematography, soft-focus bokeh, rain-soaked neon reflections, pastel tones, 35mm film grain, ethereal, photorealistic";
  return "cinematic atmospheric photography, dramatic lighting, rich detail, 35mm film, photorealistic";
}

const SECTION_MOOD: Record<string, string> = {
  intro: "establishing wide shot, building anticipation",
  verse: "intimate narrative framing",
  pre_chorus: "rising tension, tightening focus",
  chorus: "climactic full-energy hero shot",
  interlude: "transitional atmospheric beat",
  breakdown: "stripped-back, stark, suspended",
  bridge: "reflective turning point, shift in perspective",
  instrumental: "immersive environmental tableau",
  outro: "resolving, slowly fading, lingering",
};

function pickMotion(label: string, feel: string): MotionKind {
  if (/intro/.test(label)) return "slow-push";
  if (/outro/.test(label)) return "pull-back";
  if (/chorus/.test(label)) return feel === "frenetic" ? "parallax" : "slow-push";
  if (/(bridge|breakdown|interlude|instrumental)/.test(label)) return "sway";
  return "drift";
}

function pickTransition(prevLabel: string | null, label: string): TransitionKind {
  if (/chorus/.test(label) && prevLabel !== label) return "flash";
  return "crossfade";
}

function lyricsInWindow(lines: Line[], s: number, e: number): string {
  return lines
    .filter((l) => l.start < e && s < l.end)
    .map((l) => l.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

export function buildStoryboard(tl: Timeline): Storyboard {
  const { meta } = tl;
  const genre = meta.genres[0] ?? "";
  const style = moodToPalette(meta.moods, meta.key, meta.scale, genre);
  const suffix = promptStyleFor(meta.moods, genre);
  const strongBeats = tl.beats.filter((b) => b.strong).map((b) => b.t);
  const windows = scenePlan(tl.segments, tl.lines, strongBeats);
  const baseSeed = meta.audioId % 100000;

  let prevLabel: string | null = null;
  const scenes: Scene[] = windows.map((w, i) => {
    const lyric = lyricsInWindow(tl.lines, w.start, w.end);
    const section = SECTION_MOOD[w.segmentLabel] ?? "cinematic moment";

    const focus = w.hasLyrics && lyric
      ? `This moment visualizes the lyric: "${lyric}".`
      : `An evocative ${w.segmentLabel} interlude with no spoken lyric — let the environment carry the emotion.`;

    const imagePrompt = clean(`${meta.videoIdea} ${focus} ${section}. ${suffix}.`);
    const motion = pickMotion(w.segmentLabel, style.motionFeel);
    const videoPrompt = clean(
      `${motionDescription(motion)}, ${energyWord(style.motionFeel)} energy, ` +
        `consistent with: ${meta.songDescription}`
    );
    const transition = pickTransition(prevLabel, w.segmentLabel);
    prevLabel = w.segmentLabel;

    return {
      id: `s${String(i).padStart(3, "0")}`,
      start: w.start,
      end: w.end,
      segmentLabel: w.segmentLabel,
      imagePrompt,
      videoPrompt,
      motion,
      transition,
      seed: baseSeed + i,
    };
  });

  return { audioId: meta.audioId, style, scenes };
}

function motionDescription(m: MotionKind): string {
  return {
    "slow-push": "slow cinematic push-in toward the subject",
    drift: "gentle floating camera drift",
    parallax: "dynamic parallax with foreground and background moving at different speeds",
    "pull-back": "slow camera pull-back revealing the wider scene",
    sway: "subtle handheld sway",
  }[m];
}

function energyWord(feel: string): string {
  return { calm: "serene", drift: "flowing", punchy: "driving", frenetic: "explosive" }[feel] ?? "flowing";
}

// CLI: `tsx src/director/index.ts <timeline.json | song.json> [outDir=data]`
function main() {
  const [, , inPath, outDir = "data"] = process.argv;
  if (!inPath) {
    console.error("usage: tsx src/director/index.ts <timeline.json> [outDir]");
    process.exit(1);
  }
  const tl: Timeline = JSON.parse(readFileSync(inPath, "utf-8"));
  const sb = buildStoryboard(tl);
  mkdirSync(outDir, { recursive: true });
  const id = basename(inPath).replace(/\.timeline\.json$|\.json$/, "");
  const out = `${outDir}/${id}.storyboard.json`;
  writeFileSync(out, JSON.stringify(sb, null, 2));
  const instrumental = sb.scenes.filter((s) => /interlude/.test(s.imagePrompt)).length;
  console.log(
    `[director] ${id}: ${sb.scenes.length} scenes, palette ${sb.style.palette.join(",")}, ` +
      `feel=${sb.style.motionFeel} -> ${out}`
  );
}

if (import.meta.url === `file://${process.argv[1]}`) main();
