import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useMemo } from "react";
import type { Line, StyleSpec, Timeline, Word } from "../types.ts";
import { activeLine, beatEnvelope, clamp01 } from "./audioReactive.ts";
import { resolveFont } from "./fonts.ts";

const PRE_ROLL = 0.35; // line fades in this long before its first word
const POST_HOLD = 0.4; // and lingers this long after its last word

export const LyricLayer: React.FC<{ timeline: Timeline; style: StyleSpec }> = ({
  timeline,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const strongBeats = useMemo(() => timeline.beats.filter((b) => b.strong), [timeline]);
  const line = activeLine(timeline.lines, t, PRE_ROLL, POST_HOLD);
  if (!line) return null;

  // line container entrance/exit (independent of word timing => robust)
  const inOp = interpolate(t, [line.start - PRE_ROLL, line.start - PRE_ROLL + 0.3], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const outOp = interpolate(t, [line.end + POST_HOLD - 0.35, line.end + POST_HOLD], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const opacity = Math.min(inOp, outOp);
  const rise = interpolate(t, [line.start - PRE_ROLL, line.start + 0.1], [34, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const beatScale = 1 + beatEnvelope(strongBeats, frame, fps) * 0.02;
  const accent = style.palette[4];

  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center" }}>
      {/* scrim: darken the lower third so lyrics stay legible over any imagery */}
      <AbsoluteFill
        style={{
          opacity,
          background:
            "linear-gradient(to top, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.3) 16%, transparent 40%)",
        }}
      />
      <div
        style={{
          opacity,
          transform: `translateY(${rise}px) scale(${beatScale})`,
          fontFamily: resolveFont(style.typography.family),
          fontWeight: style.typography.weight,
          fontSize: lineFontSize(line.text),
          lineHeight: 1.08,
          textAlign: "center",
          maxWidth: "84%",
          padding: "0 8% 10%",
          letterSpacing: style.typography.case === "upper" ? "0.015em" : "0",
          color: "#fff",
        }}
      >
        {line.words.length > 0 ? (
          line.words.map((w, i) => (
            <KaraokeWord key={i} word={w} t={t} accent={accent} caseMode={style.typography.case} />
          ))
        ) : (
          <PlainWord text={line.text} accent={accent} caseMode={style.typography.case} />
        )}
      </div>
    </AbsoluteFill>
  );
};

// Karaoke wipe via the robust two-copy technique: a dim base word always shows
// (legible), and a bright overlay copy is revealed left-to-right by clipping its
// width to the sung progress. Both are solid colors -- no background-clip:text,
// which renders transparent in headless Chromium.
const KaraokeWord: React.FC<{
  word: Word;
  t: number;
  accent: string;
  caseMode: StyleSpec["typography"]["case"];
}> = ({ word, t, accent, caseMode }) => {
  const span = word.end - word.start;
  const prog = span > 0.02 ? clamp01((t - word.start) / span) : t >= word.start ? 1 : 0;
  const isCurrent = t >= word.start && t < word.end;
  const glow = isCurrent ? 1 : prog >= 1 ? 0.4 : 0;
  const baseShadow = "0 4px 22px rgba(0,0,0,0.92), 0 2px 4px rgba(0,0,0,0.95)";
  const overlayShadow =
    glow > 0 ? `${baseShadow}, 0 0 ${22 * glow}px ${hexA(accent, 0.9 * glow)}` : baseShadow;
  const text = applyCase(word.text, caseMode);

  // A hidden in-flow copy sizes the box; the dim base and the bright (clipped)
  // overlay are BOTH absolutely positioned at the same origin, so they align
  // pixel-for-pixel (no ghost) and render identical text (no casing mismatch).
  return (
    <span
      style={{
        position: "relative",
        display: "inline-block",
        marginRight: "0.28em",
        transform: isCurrent ? "scale(1.06)" : "none",
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ visibility: "hidden" }}>{text}</span>
      <span style={{ position: "absolute", left: 0, top: 0, color: "rgba(255,255,255,0.6)", textShadow: baseShadow }}>
        {text}
      </span>
      <span
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: `${prog * 100}%`,
          overflow: "hidden",
          whiteSpace: "nowrap",
          color: "#fff",
          textShadow: overlayShadow,
        }}
      >
        {text}
      </span>
    </span>
  );
};

// Fallback when a line has no usable word timings.
const PlainWord: React.FC<{ text: string; accent: string; caseMode: StyleSpec["typography"]["case"] }> = ({
  text,
  accent,
  caseMode,
}) => (
  <span style={{ textShadow: `0 4px 22px rgba(0,0,0,0.92), 0 0 18px ${hexA(accent, 0.4)}` }}>
    {applyCase(text, caseMode)}
  </span>
);

function lineFontSize(text: string): number {
  const n = text.length;
  if (n > 60) return 48;
  if (n > 40) return 60;
  if (n > 24) return 72;
  return 86;
}

// Apply case in JS (not CSS text-transform) so the two stacked karaoke copies
// render byte-identical text. CSS text-transform:capitalize was applied to the
// in-flow base but NOT the absolutely-positioned overlay, so sung words showed
// lowercase (overlay) while unsung showed Capitalized (base) — the doubling bug.
function applyCase(s: string, mode: StyleSpec["typography"]["case"]): string {
  if (mode === "upper") return s.toUpperCase();
  if (mode === "title") return s.replace(/\b([a-z])/g, (_, c: string) => c.toUpperCase());
  return s;
}

function hexA(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
