// Central tunables + fal model registry. Nothing downstream hardcodes a model id.

export const VIDEO = {
  fps: 30,
  width: 1920,
  height: 1080,
} as const;

// Beat strength >= this counts as a "strong" beat (downbeat-ish). The dataset's
// beat_strengths cluster near ~1.0 (downbeats) and ~0.015 (weak), so the exact
// threshold is forgiving; 0.5 cleanly separates them.
export const STRONG_BEAT_THRESHOLD = 0.5;

// Director scene planning.
export const SCENE = {
  maxClipSec: 5, // i2v models cap clip length; long segments get split
  minClipSec: 2.5, // avoid micro-clips that cost a generation for ~1s on screen
  beatSnapWindowSec: 0.4, // snap a split point to a strong beat within this window
} as const;

// fal model registry. Verified June 2026 — confirm exact slugs at fal.ai/models,
// they version frequently. Prices are approximate, used only for the cost estimate.
export const MODELS = {
  still: { id: "fal-ai/flux-2", pricePerMP: 0.012 }, // FLUX.2 [dev]
  stillDraft: { id: "fal-ai/flux-1/schnell", pricePerMP: 0.003 },
  // image-to-video options. `pricePerSec` drives the dry-run estimate.
  i2v: {
    default: { id: "fal-ai/kling-video/v3/pro/image-to-video", pricePerSec: 0.07 },
    budget: { id: "fal-ai/wan-2.5/image-to-video", pricePerSec: 0.05 },
    alts: [
      "fal-ai/minimax/hailuo-02/standard/image-to-video",
      "fal-ai/veo2/image-to-video",
      "bytedance/seedance-2.0/image-to-video",
    ],
  },
} as const;

// Which i2v tier to use by default for `--tier video`.
export const ACTIVE_I2V = MODELS.i2v.default;

// Still resolution for FLUX (megapixels affects price). 16:9 ~1MP.
export const STILL_MP = 1.0;
