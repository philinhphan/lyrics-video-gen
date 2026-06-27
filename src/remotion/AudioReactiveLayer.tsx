import { AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { useMemo } from "react";
import type { StyleSpec, Timeline } from "../types.ts";
import { beatEnvelope, clamp01, recentOnsetStrength, sampleIntensity } from "./audioReactive.ts";

// Overlays that sit ABOVE the background and BELOW the lyrics: vignette, film
// grain, and a white flash on strong beats. All driven by the precomputed
// analysis so the reaction is perfectly locked to the music.
export const AudioReactiveLayer: React.FC<{ timeline: Timeline; style: StyleSpec }> = ({
  timeline,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const strongBeats = useMemo(() => timeline.beats.filter((b) => b.strong), [timeline]);
  const inten = sampleIntensity(timeline, t);
  const punch = beatEnvelope(strongBeats, frame, fps);
  const onset = recentOnsetStrength(timeline.onsets, t, 0.08);

  // vignette tightens with energy; flash spikes on strong beats; grain pulses on onsets
  const vig = clamp01(style.vignette * (0.85 + inten.energy * 0.4));
  const flash = clamp01(punch * 0.14 + onset * 0.04);
  const grainOpacity = clamp01(style.grain * (0.1 + inten.percussiveness * 0.08));

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {/* vignette */}
      <AbsoluteFill
        style={{
          backgroundImage: `radial-gradient(ellipse at center, transparent 38%, rgba(0,0,0,${vig}) 100%)`,
        }}
      />
      {/* animated film grain: a tiled noise texture jittered each frame (cheap
          vs. per-frame feTurbulence, which dominates render time) */}
      <AbsoluteFill
        style={{
          opacity: grainOpacity,
          mixBlendMode: "overlay",
          backgroundImage: `url(${staticFile("noise.png")})`,
          backgroundRepeat: "repeat",
          backgroundSize: "220px 220px",
          backgroundPosition: `${hashJitter(frame * 1.1) * 256}px ${hashJitter(frame * 2.3 + 9) * 256}px`,
        }}
      />
      {/* strong-beat flash, tinted toward the brightest accent */}
      <AbsoluteFill style={{ backgroundColor: style.palette[4], opacity: flash, mixBlendMode: "screen" }} />
    </AbsoluteFill>
  );
};

// deterministic per-frame jitter in [0,1) so the grain shimmers without scrolling
function hashJitter(s: number): number {
  const x = Math.sin(s) * 43758.5453;
  return x - Math.floor(x);
}
