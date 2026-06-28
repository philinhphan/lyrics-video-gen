import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useMemo } from "react";
import type { StyleSpec, Timeline } from "../types.ts";
import { resolveFont } from "./fonts.ts";

// A clean opening title card shown over the intro, before the first sung word,
// then faded out as the lyrics begin. The song data carries no title, so the text
// is passed in explicitly (CLI --title). Renders nothing once lyrics start.
export const TitleCard: React.FC<{ title?: string; timeline: Timeline; style: StyleSpec }> = ({
  title,
  timeline,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const t = frame / fps;

  // First sung word — the card holds the screen until just before it lands.
  const firstLyric = useMemo(() => {
    for (const l of timeline.lines) for (const w of l.words) return w.start;
    return 2;
  }, [timeline]);

  if (!title || t > firstLyric) return null;

  const outStart = Math.max(0.7, firstLyric - 0.5);
  const op = Math.min(
    interpolate(t, [0.2, 0.7], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
    interpolate(t, [outStart, firstLyric], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
  );
  const rise = interpolate(t, [0.2, 0.9], [16, 0], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const accent = style.palette[4];
  // Fit the title to ~84% of the frame width; cap so short titles aren't huge.
  const fontSize = Math.round(Math.min(132, (width * 0.84) / Math.max(6, title.length * 0.6)) * (width / 1920));

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      {/* soft scrim so the title reads over the intro footage */}
      <AbsoluteFill
        style={{
          opacity: op * 0.9,
          background:
            "radial-gradient(ellipse 72% 40% at 50% 50%, rgba(0,0,0,0.86) 0%, rgba(0,0,0,0.5) 46%, transparent 72%)",
        }}
      />
      <div
        style={{
          opacity: op,
          transform: `translateY(${rise}px)`,
          textAlign: "center",
          maxWidth: "88%",
          fontFamily: resolveFont(style.typography.family),
          fontWeight: style.typography.weight,
          fontSize,
          lineHeight: 1.05,
          letterSpacing: "0.06em",
          color: "#fff",
          WebkitTextStroke: "3px rgba(0,0,0,0.72)",
          paintOrder: "stroke",
          textShadow: "0 4px 24px rgba(0,0,0,0.9), 0 2px 5px rgba(0,0,0,0.95)",
        }}
      >
        {title.toUpperCase()}
        {/* thin accent rule under the title for a title-card feel */}
        <div
          style={{
            margin: "0.28em auto 0",
            width: "42%",
            height: Math.max(2, Math.round(0.004 * width)),
            background: accent,
            WebkitTextStroke: "0",
            boxShadow: `0 0 18px ${accent}`,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
