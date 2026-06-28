// Stage [1] DIRECTOR: Timeline -> Storyboard.
// Decides the look (palette.ts), the cut plan (scenePlan.ts), and writes a
// concrete image + video prompt for every scene, aligned to the lyrics playing
// in that window and anchored to the song's overall video_idea.

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { basename } from "node:path";
import type { MotionKind, Scene, Storyboard, TextAnchor, Timeline, TransitionKind } from "../types.ts";
import { moodToPalette } from "./palette.ts";
import { scenePlan } from "./scenePlan.ts";

// Photographic/aesthetic suffix appended to every image prompt to keep a
// consistent visual identity across all of a song's scenes.
function promptStyleFor(moods: string[], genre: string): string {
  const h = [...moods, genre].join(" ").toLowerCase();
  // Check dreamy BEFORE pop: "indie pop" contains "pop" but should read dreamy.
  if (/(gritty|trap|hip hop|rap|urban|intense)/.test(h))
    return "gritty cinematic urban photography, moody low-key lighting, heavy film grain, shallow depth of field, desaturated with warm amber highlights, anamorphic, photorealistic";
  if (/(dreamy|melancholic|nostalgic|atmospheric|reflective|indie|ambient)/.test(h))
    return "dreamy nostalgic cinematography, soft-focus bokeh, rain-soaked neon reflections, pastel tones, 35mm film grain, ethereal, photorealistic";
  if (/(sassy|assertive|electro|pop|confident|energetic|dance)/.test(h))
    return "high-contrast neon-lit editorial photography, magenta and cyan rim lighting, glossy reflective surfaces, bold fashion styling, crisp, photorealistic";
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

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

// Composition clauses. `textAnchor` names where the TEXT sits, so the SUBJECT is
// simply placed off to the OPPOSITE side (rule-of-thirds). Keep it SIMPLE: it must
// stay ONE natural, coherent, full-frame cinematic shot — the same scene continuing
// across the whole frame. Do NOT describe the text side, ask for bokeh/haze, or an
// "empty"/"negative space" — that makes FLUX paint a separate blurry panel and the
// frame looks split. Front-loaded so the models obey.
const FLUX_COMPOSE: Record<TextAnchor, string> = {
  // text left -> subject right
  left: "the main subject placed off to the right side of the frame using rule-of-thirds composition, one single natural coherent cinematic scene filling the whole frame edge to edge",
  // text right -> subject left
  right: "the main subject placed off to the left side of the frame using rule-of-thirds composition, one single natural coherent cinematic scene filling the whole frame edge to edge",
  center: "balanced centered composition, one single natural coherent cinematic scene filling the whole frame",
};
const KLING_COMPOSE: Record<TextAnchor, string> = {
  left: "the subject stays off to the right, the camera holds a steady framing of the single continuous scene",
  right: "the subject stays off to the left, the camera holds a steady framing of the single continuous scene",
  center: "balanced framing held steady through the camera move",
};

// Decide where the lyric sits per scene. Center is the DEFAULT; off-center is the
// exception, reserved for clearly single-subject narrative shots that have room for
// it. Hooks, close-ups/details, symmetric/subjectless establishers and breakdowns
// stay centered so the asymmetry stays special. Off-center scenes strictly alternate
// sides (no two adjacent on the same side) with a centered "breather" every 4th —
// fully index-deterministic so re-renders are stable. `offCounter` is a 1-element
// box so the closure can mutate the running off-center index across scenes.
function textAnchorFor(label: string, subject: string, offCounter: { n: number }): TextAnchor {
  if (/chorus|hook|drop/.test(label)) return "center"; // emotional peak reads best symmetric
  if (/(extreme )?close-?up|portrait|\bface\b|eyes|lips|\bhand\b|macro|detail/i.test(subject)) return "center";
  if (/no people|deserted|looking down|cityscape|puddle|empty (train|platform|street)|reflections? of/i.test(subject))
    return "center";
  if (/breakdown/.test(label)) return "center";
  const k = offCounter.n++;
  if (k % 4 === 3) return "center"; // breather caps long off-center runs
  return k % 2 === 0 ? "right" : "left"; // start 'right' (subject left) = natural left->right read
}

// Rotating cinematic shot types give scene-to-scene visual variety without
// depicting specific lyrics (which trip content filters and look literal).
const SHOTS = [
  "wide establishing shot",
  "intimate close-up",
  "low-angle hero shot",
  "over-the-shoulder framing",
  "reflection in glass and water",
  "backlit silhouette",
  "slow sweeping aerial view",
  "shallow-focus detail shot",
];

// Hand-authored bank of SINGLE-SUBJECT cinematic shots per provided song. One
// per scene (cycled) -> coherent images + intentional variety, no diptychs.
// Unknown songs fall back to a sanitized version of their video_idea.
const SCENE_BANK: Record<number, string[]> = {
  666407: [
    "a weary young man walking alone down a rain-soaked neon city street at night, wet asphalt mirror reflections, cinematic",
    "a dim cramped apartment interior, one wooden table covered with scattered unpaid paperwork and a single cold mug, moody low light",
    "extreme close-up of a tired young man's face half-lit by flickering neon through a rain-streaked window",
    "a lone silhouette waiting under a single sodium streetlight on an empty wet sidewalk at night",
    "looking down a deserted wet city avenue at night, glowing neon signs reflected in puddles, no people",
    "a young man sitting slumped on the edge of a bed in a dark room, faint blue city glow through window blinds",
    "rain streaming down a parked car windshield at night, soft blurred neon bokeh beyond the glass",
    "a single hand resting on a thick stack of bills on a table, warm desk lamp, shallow focus",
  ],
  667778: [
    "a striking woman in a sleek glossy monochrome outfit standing alone in a vast empty concrete bunker, one hard magenta neon strip light",
    "low-angle shot of a confident woman mid-pose in an underground concrete room, bold cyan and magenta neon, sharp geometric shadows",
    "rows of synchronized dancer silhouettes against a glowing neon wall in a dark industrial space",
    "extreme close-up of a woman's face with crisp neon rim light, intense confident stare, glossy black background",
    "a single neon strip light buzzing on a raw concrete wall, volumetric haze, high contrast",
    "a woman's silhouette walking toward camera down a narrow neon-lit concrete corridor",
    "overhead shot of a lone figure standing in the center of a circular pool of neon light on a concrete floor",
    "reflections of magenta and cyan neon on a wet polished concrete floor, bold geometric shapes",
  ],
  667784: [
    "a lone figure standing in a quiet neon-lit city square at night in gentle rain, glowing puddle reflections, dreamy haze",
    "a soft-focus close-up of rain-streaked window glass with blurred pastel neon bokeh beyond",
    "a still puddle on a city street reflecting surreal distorted neon lights, ripples spreading",
    "a lone figure walking away down a misty neon street at night, soft glowing halos around the lights",
    "a dreamy empty train platform at night washed in soft teal and pink light, light fog",
    "close-up of raindrops falling through the glow of a single warm streetlamp, deep bokeh",
    "a hazy nostalgic cityscape at night reflected upside-down in a calm rain puddle",
    "a solitary silhouette under an umbrella on a glistening neon-lit bridge, soft melancholic mist",
  ],
};

// Soften prompts so they pass content moderation and read as cinematic imagery
// rather than literal violence/medical depictions.
const RISKY: [RegExp, string][] = [
  [/\b(car )?(crash(ed|ing)?|collision|wreck(ed|age)?|accident)\b/gi, "rain-slicked street at night"],
  [/\b(blood(y|ied)?|gore|gory)\b/gi, "crimson light"],
  [/\b(wound(ed|s)?|injur(y|ed|ies)|bandaged?|bleeding|bruised?)\b/gi, "weary"],
  [/\b(fire|flames?|burning|ablaze|on fire)\b/gi, "warm glow"],
  [/\b(gun|knife|weapon|blade|shoot(ing)?|stabb?(ing)?)\b/gi, ""],
  [/\b(dead|death|dying|kill(ed|ing)?|corpse|suicide)\b/gi, "fading"],
  [/\b(drugs?|cocaine|heroin|needle|overdose)\b/gi, ""],
  [/\bglass on (my|his|her) shirt\b/gi, "shards of light"],
  [/\b(naked|nude|nsfw|sexy|seductive)\b/gi, "stylish"],
];
function sanitize(s: string): string {
  let out = s;
  for (const [re, rep] of RISKY) out = out.replace(re, rep);
  return out.replace(/\s+/g, " ").replace(/\s+([.,])/g, "$1").replace(/\.{2,}/g, ".").trim();
}

// Turn a documentary-style video_idea into image-prompt language.
function cinematicWorld(videoIdea: string): string {
  return sanitize(
    videoIdea
      .replace(/^the music video (follows|features|opens with|shows|depicts|captures)\s*/i, "")
      .replace(/\bit features\b/gi, "featuring")
      .replace(/\bthe (music )?video\b/gi, "the scene")
  );
}

export function buildStoryboard(tl: Timeline): Storyboard {
  const { meta } = tl;
  const genre = meta.genres[0] ?? "";
  const style = moodToPalette(meta.moods, meta.key, meta.scale, genre);
  const suffix = promptStyleFor(meta.moods, genre);
  const strongBeats = tl.beats.filter((b) => b.strong).map((b) => b.t);
  const windows = scenePlan(tl.segments, tl.lines, strongBeats);
  const baseSeed = meta.audioId % 100000;
  const bank = SCENE_BANK[meta.audioId];
  const fallbackWorld = sanitize(cinematicWorld(meta.videoIdea));

  const offCounter = { n: 0 };
  let prevLabel: string | null = null;
  const scenes: Scene[] = windows.map((w, i) => {
    // One coherent single-subject shot per scene. The synced karaoke layer
    // carries the actual words; the imagery carries the mood.
    const subject = bank ? bank[i % bank.length] : `${fallbackWorld}, ${SHOTS[i % SHOTS.length]}`;
    const textAnchor = textAnchorFor(w.segmentLabel, subject, offCounter);

    const imagePrompt = sanitize(
      clean(
        `${subject}. ${FLUX_COMPOSE[textAnchor]}. ${suffix}. cinematic film still, single coherent shot, no split screen, no text, no watermark.`
      )
    );
    // Off-center shots: avoid reframing camera moves that would drag the subject
    // into the text space; hold a gentle push instead.
    let motion = pickMotion(w.segmentLabel, style.motionFeel);
    if (textAnchor !== "center" && (motion === "parallax" || motion === "pull-back")) motion = "slow-push";
    const videoPrompt = sanitize(
      clean(
        `${subject}. ${motionDescription(motion)}, ${energyWord(style.motionFeel)} energy, smooth cinematic camera motion, ${KLING_COMPOSE[textAnchor]}, no text, no split screen.`
      )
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
      textAnchor,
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
