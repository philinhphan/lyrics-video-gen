import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useMemo } from "react";
import type { StyleSpec, Timeline, Word } from "../types.ts";
import { beatEnvelope } from "./audioReactive.ts";
import { resolveFont } from "./fonts.ts";
import { activePhrase, buildPhrases, segmentLabelAt } from "./phrasing.ts";

const PRE_ROLL = 0.3;
const POST_HOLD = 0.32;

// Big, centered, kinetic lyric typography. One short phrase at a time, punched
// in on the vocal, words lighting up as sung. A radial "spotlight" scrim keeps
// it legible over busy AI footage without a caption bar.
export const LyricLayer: React.FC<{ timeline: Timeline; style: StyleSpec }> = ({ timeline, style }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const t = frame / fps;

  const phrases = useMemo(() => buildPhrases(timeline.lines), [timeline]);
  const strongBeats = useMemo(() => timeline.beats.filter((b) => b.strong), [timeline]);
  const phrase = activePhrase(phrases, t, PRE_ROLL, POST_HOLD);
  if (!phrase) return null;

  const isHook = /chorus|hook|drop/.test(segmentLabelAt(timeline.segments, phrase.start));
  const accent = style.palette[4];

  // entrance punch + exit
  const appear = interpolate(t, [phrase.start - PRE_ROLL, phrase.start - 0.04], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const exit = interpolate(t, [phrase.end + 0.04, phrase.end + POST_HOLD], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const op = Math.min(appear, exit);
  const enter = interpolate(t, [phrase.start - PRE_ROLL, phrase.start + 0.06], [0.84, 1], {
    easing: Easing.out(Easing.cubic),
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const blur = interpolate(t, [phrase.start - PRE_ROLL, phrase.start - 0.02], [10, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const scale = enter * (1 + beatEnvelope(strongBeats, frame, fps) * 0.022);

  const fontSize = phraseFontSize(phrase.text, isHook, width);
  const caseMode = style.typography.case;

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      {/* radial spotlight scrim behind the text */}
      <AbsoluteFill
        style={{
          opacity: op * 0.95,
          background:
            "radial-gradient(ellipse 68% 44% at 50% 51%, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.62) 42%, rgba(0,0,0,0.12) 66%, transparent 76%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: "51%",
          transform: `translateY(-50%) scale(${scale})`,
          opacity: op,
          filter: blur > 0.2 ? `blur(${blur}px)` : "none",
          fontFamily: resolveFont(style.typography.family),
          fontWeight: style.typography.weight,
          fontSize,
          lineHeight: 1.04,
          textAlign: "center",
          maxWidth: "88%",
          letterSpacing: caseMode === "upper" ? "0.012em" : "0",
          color: "#fff",
        }}
      >
        {phrase.words.length > 0 ? (
          phrase.words.map((w, i) => <BigWord key={i} word={w} t={t} accent={accent} caseMode={caseMode} />)
        ) : (
          <span
            style={{
              WebkitTextStroke: "3px rgba(0,0,0,0.72)",
              paintOrder: "stroke",
              textShadow: `0 4px 24px rgba(0,0,0,0.9), 0 0 24px ${hexA(accent, 0.35)}`,
            }}
          >
            {applyCase(phrase.text, caseMode)}
          </span>
        )}
      </div>
    </AbsoluteFill>
  );
};

// One word: dim until sung, brightening to white, with a frame-driven pop +
// accent glow on its onset. Single span => robust (no two-copy casing issues).
const BigWord: React.FC<{ word: Word; t: number; accent: string; caseMode: StyleSpec["typography"]["case"] }> = ({
  word,
  t,
  accent,
  caseMode,
}) => {
  const lit = interpolate(t, [word.start - 0.04, word.start + 0.1], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const emph = interpolate(t, [word.start - 0.05, word.start + 0.06, word.start + 0.4], [0, 1, 0.25], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const alpha = 0.72 + lit * 0.28;
  const scale = 1 + emph * 0.08;
  const glowA = 0.18 * lit + 0.72 * emph;
  return (
    <span
      style={{
        display: "inline-block",
        margin: "0 0.16em",
        color: `rgba(255,255,255,${alpha})`,
        transform: `scale(${scale})`,
        // dark outline painted BEHIND the fill keeps white text crisp on any scene
        WebkitTextStroke: "3px rgba(0,0,0,0.72)",
        paintOrder: "stroke",
        textShadow: `0 4px 24px rgba(0,0,0,0.9), 0 2px 5px rgba(0,0,0,0.95), 0 0 ${34 * glowA}px ${hexA(
          accent,
          Math.min(0.85, glowA)
        )}`,
      }}
    >
      {applyCase(word.text, caseMode)}
    </span>
  );
};

// Phrases are short, so font can be large. Hooks render even bigger.
function phraseFontSize(text: string, isHook: boolean, width: number): number {
  const n = text.length;
  let s = n <= 7 ? 170 : n <= 12 ? 136 : n <= 18 ? 106 : 86;
  if (isHook) s = Math.round(s * 1.12);
  return Math.round(s * (width / 1920));
}

// Apply case in JS so styling never diverges between elements.
function applyCase(s: string, mode: StyleSpec["typography"]["case"]): string {
  if (mode === "upper") return s.toUpperCase();
  if (mode === "title") return s.replace(/\b([a-z])/g, (_, c: string) => c.toUpperCase());
  return s;
}

function hexA(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
