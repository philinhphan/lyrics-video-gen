import type { StyleSpec } from "../types.ts";

// ============================================================================
// LEARNING CHECKPOINT #1 — the aesthetic soul of the video.
// ----------------------------------------------------------------------------
// moodToPalette() maps a song's mood/genre/key into the *look*: color palette,
// grain, vignette, typography, and how energetically things move. There is no
// single right answer here — it is taste. The baseline below is deliberately
// simple and easy to rewrite. Swap the LOOKS, change the scoring, or special-
// case your favorite genres. Everything downstream (backgrounds, lyric layer,
// reactive layer) reads StyleSpec, so this one function re-skins the whole video.
// ============================================================================

// A "look" = a named visual identity. palette goes darkest-bg -> brightest-accent.
interface Look {
  keywords: string[]; // mood/genre words that vote for this look
  palette: string[];
  grain: number;
  vignette: number;
  typography: StyleSpec["typography"];
  motionFeel: StyleSpec["motionFeel"];
}

const LOOKS: Record<string, Look> = {
  gritty_urban: {
    keywords: ["gritty", "intense", "urban", "hip hop", "trap", "resilient", "bouncy", "rap"],
    palette: ["#0a0a0c", "#1c1a1f", "#4a3b2e", "#b5742f", "#ffb347"],
    grain: 0.85,
    vignette: 0.8,
    typography: { family: "Anton, sans-serif", weight: 800, case: "upper" },
    motionFeel: "punchy",
  },
  neon_pop: {
    keywords: ["assertive", "energetic", "sassy", "confident", "rhythmic", "pop", "electro", "dance"],
    palette: ["#08060d", "#190a2e", "#7a1fa2", "#e0218a", "#23d5e0"],
    grain: 0.25,
    vignette: 0.55,
    typography: { family: "Archivo, sans-serif", weight: 900, case: "upper" },
    motionFeel: "frenetic",
  },
  dreamy_indie: {
    keywords: ["dreamy", "melancholic", "nostalgic", "atmospheric", "reflective", "indie", "ambient", "soft"],
    palette: ["#070b16", "#122036", "#28507a", "#7aa6d6", "#f3c9d6"],
    grain: 0.45,
    vignette: 0.5,
    typography: { family: "Fraunces, serif", weight: 500, case: "title" },
    motionFeel: "drift",
  },
};

const DEFAULT_LOOK: Look = {
  keywords: [],
  palette: ["#0b0b0f", "#1a1a24", "#3a3a55", "#8a7ad6", "#f0e9ff"],
  grain: 0.4,
  vignette: 0.6,
  typography: { family: "Inter, sans-serif", weight: 800, case: "upper" },
  motionFeel: "drift",
};

// Shift a palette's perceived value/contrast based on musical mode.
// minor -> crush the shadows & cool the accents; major -> lift & warm.
function applyScale(palette: string[], scale: string): string[] {
  const minor = scale.toLowerCase().includes("min");
  const factor = minor ? 0.85 : 1.12;
  return palette.map((hex, i) => {
    // leave the brightest accent mostly intact so text/highlights stay legible
    const f = i === palette.length - 1 ? (minor ? 0.95 : 1.05) : factor;
    return scaleHex(hex, f);
  });
}

function scaleHex(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.max(0, Math.min(255, Math.round(c * f)))
  );
  return "#" + ch.map((c) => c.toString(16).padStart(2, "0")).join("");
}

export function moodToPalette(
  moods: string[],
  key: string,
  scale: string,
  genre: string
): StyleSpec {
  // Score each look by how many of its keywords appear in the song's mood/genre.
  const haystack = [...moods, genre].join(" ").toLowerCase();
  let best = DEFAULT_LOOK;
  let bestScore = 0;
  for (const look of Object.values(LOOKS)) {
    const score = look.keywords.reduce((s, k) => (haystack.includes(k) ? s + 1 : s), 0);
    if (score > bestScore) {
      bestScore = score;
      best = look;
    }
  }
  return {
    palette: applyScale(best.palette, scale),
    grain: best.grain,
    vignette: best.vignette,
    typography: best.typography,
    motionFeel: best.motionFeel,
  };
}
