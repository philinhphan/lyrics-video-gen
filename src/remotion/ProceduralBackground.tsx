import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import type { StyleSpec, Timeline } from "../types.ts";
import { beatEnvelope, sampleIntensity } from "./audioReactive.ts";
import { useMemo } from "react";

// Offline / no-fal background: animated aurora gradient that drifts continuously
// and breathes with the energy envelope, with a slow beat-driven scale bump.
// This is the "free tier" look and the verification path for the whole pipeline.
export const ProceduralBackground: React.FC<{ timeline: Timeline; style: StyleSpec }> = ({
  timeline,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const [bg0, bg1, c2, c3, accent] = style.palette;

  const strongBeats = useMemo(() => timeline.beats.filter((b) => b.strong), [timeline]);
  const inten = sampleIntensity(timeline, t);
  const punch = beatEnvelope(strongBeats, frame, fps);

  // slow drift for three blobs (different speeds/phases)
  const drift = (speed: number, phase: number, amp: number) =>
    Math.sin(t * speed + phase) * amp;

  const x1 = 32 + drift(0.18, 0, 14);
  const y1 = 40 + drift(0.13, 1.1, 12);
  const x2 = 68 + drift(0.15, 2.0, 16);
  const y2 = 58 + drift(0.21, 0.4, 12);
  const x3 = 50 + drift(0.11, 3.3, 20);
  const y3 = 35 + drift(0.17, 1.7, 14);

  // blob radii swell with energy + percussiveness; global scale bumps on beats
  const r1 = 34 + inten.energy * 26 + punch * 6;
  const r2 = 30 + inten.rms * 30;
  const r3 = 28 + inten.percussiveness * 24;
  const scale = 1.04 + inten.energy * 0.05 + punch * 0.03;
  const brightness = 0.8 + inten.energy * 0.45;

  const a = (hex: string, alpha: number) =>
    hex + Math.round(alpha * 255).toString(16).padStart(2, "0");

  return (
    <AbsoluteFill style={{ background: bg0, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          transform: `scale(${scale})`,
          filter: `brightness(${brightness})`,
          backgroundColor: bg1,
          backgroundImage: [
            `radial-gradient(circle at ${x1}% ${y1}%, ${a(c2, 0.85)} 0%, transparent ${r1}%)`,
            `radial-gradient(circle at ${x2}% ${y2}%, ${a(accent, 0.55)} 0%, transparent ${r2}%)`,
            `radial-gradient(circle at ${x3}% ${y3}%, ${a(c3, 0.7)} 0%, transparent ${r3}%)`,
            `linear-gradient(160deg, ${a(bg1, 0.9)} 0%, ${a(bg0, 1)} 100%)`,
          ].join(","),
        }}
      />
    </AbsoluteFill>
  );
};
