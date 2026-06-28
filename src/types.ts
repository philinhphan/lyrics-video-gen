// Shared data contracts for the pipeline.
// Stages communicate ONLY through these shapes (serialized as JSON files),
// so each stage can be built, tested, and edited independently.

// ---------- Stage [0] INGEST output: the normalized Timeline ----------

export interface Word {
  text: string;
  start: number; // seconds
  end: number; // seconds
}

export interface Line {
  start: number; // seconds
  end: number; // seconds
  text: string;
  words: Word[];
}

export interface Segment {
  label: string; // intro | verse | chorus | bridge | outro | instrumental | ...
  start: number; // seconds
  end: number; // seconds (clamped to durationSec)
}

export interface Beat {
  t: number; // seconds
  strength: number; // 0..1
  strong: boolean; // strength >= STRONG_BEAT_THRESHOLD
}

export interface Onset {
  t: number; // seconds
  strength: number; // 0..1
}

// 10 Hz envelope, one frame every `interval` seconds. All features are 0..1.
export interface IntensityFrame {
  t: number;
  energy: number;
  rms: number;
  flux: number;
  brightness: number;
  harmonicity: number;
  percussiveness: number;
  dynamicRange: number;
}

export interface TimelineMeta {
  audioId: number;
  durationSec: number;
  fps: number;
  width: number;
  height: number;
  bpm: number;
  key: string;
  scale: string;
  moods: string[];
  genres: string[];
  singerGender: string | null;
  songDescription: string;
  videoIdea: string;
}

export interface Timeline {
  meta: TimelineMeta;
  segments: Segment[];
  lines: Line[];
  beats: Beat[];
  onsets: Onset[];
  intensity: { interval: number; frames: IntensityFrame[] };
}

// ---------- Stage [1] DIRECTOR output: the Storyboard ----------

export interface StyleSpec {
  palette: string[]; // hex colors, [0]=darkest bg ... [n]=brightest accent
  grain: number; // 0..1 film-grain strength
  vignette: number; // 0..1 vignette strength
  typography: { family: string; weight: number; case: "upper" | "title" | "as-is" };
  motionFeel: "calm" | "drift" | "punchy" | "frenetic"; // global animation energy
}

export type TransitionKind = "crossfade" | "cut" | "flash";
export type MotionKind = "slow-push" | "drift" | "parallax" | "pull-back" | "sway";
// Where the LYRIC text sits; the AI subject is composed in the opposite third.
export type TextAnchor = "left" | "center" | "right";

export interface Scene {
  id: string;
  start: number; // seconds
  end: number; // seconds
  segmentLabel: string;
  imagePrompt: string; // for the still (first frame)
  videoPrompt: string; // for image-to-video motion
  motion: MotionKind;
  transition: TransitionKind;
  textAnchor: TextAnchor; // where lyrics sit; subject composed in the opposite third
  seed: number;
}

export interface Storyboard {
  audioId: number;
  style: StyleSpec;
  scenes: Scene[];
}

// ---------- Render input props (passed to the Remotion composition) ----------

export type Tier = "offline" | "stills" | "video";

export interface AssetManifest {
  // scene.id -> staticFile-relative path under public/ (e.g. "assets/<hash>.mp4")
  [sceneId: string]: { kind: "video" | "image"; src: string };
}

export interface RenderProps {
  timeline: Timeline;
  storyboard: Storyboard;
  tier: Tier;
  audioSrc: string; // staticFile-relative path, e.g. "audio/song_666407.mp3"
  assets: AssetManifest; // empty in offline tier
  title?: string; // optional opening title card (song data has no title field)
}
