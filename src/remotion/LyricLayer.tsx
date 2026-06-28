import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { useMemo } from "react";
import type { Scene, StyleSpec, TextAnchor, Timeline, Word } from "../types.ts";
import { beatEnvelope } from "./audioReactive.ts";
import { resolveFont } from "./fonts.ts";
import { activePhrase, buildPhrases, segmentLabelAt } from "./phrasing.ts";

const PRE_ROLL = 0.3;
const POST_HOLD = 0.32;

// Per-anchor placement. Off-center columns are 46% wide pinned to a 6% gutter
// (so they span 6%->52% or 48%->94%, always clear of the far bezel), the scrim
// ellipse hugs only the text column, and transformOrigin sits at the outer edge so
// the entrance/beat scale grows INWARD and never pushes past the frame.
const GEO: Record<
  TextAnchor,
  {
    posKey: "left" | "right";
    posVal: string;
    tx: string;
    textAlign: "left" | "center" | "right";
    maxWidthPct: number;
    origin: string;
    fontMul: number;
    lh: number;
    scrim: string;
  }
> = {
  center: {
    posKey: "left", posVal: "50%", tx: "-50%", textAlign: "center", maxWidthPct: 88, origin: "center center", fontMul: 1.0, lh: 1.04,
    scrim: "radial-gradient(ellipse 68% 44% at 50% 51%, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.62) 42%, rgba(0,0,0,0.12) 66%, transparent 76%)",
  },
  left: {
    posKey: "left", posVal: "6%", tx: "0", textAlign: "left", maxWidthPct: 46, origin: "left center", fontMul: 0.84, lh: 1.08,
    scrim: "radial-gradient(ellipse 56% 50% at 30% 51%, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.6) 44%, rgba(0,0,0,0.12) 68%, transparent 78%)",
  },
  right: {
    posKey: "right", posVal: "6%", tx: "0", textAlign: "right", maxWidthPct: 46, origin: "right center", fontMul: 0.84, lh: 1.08,
    scrim: "radial-gradient(ellipse 56% 50% at 70% 51%, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.6) 44%, rgba(0,0,0,0.12) 68%, transparent 78%)",
  },
};

// Big, centered, kinetic lyric typography. One short phrase at a time, punched
// in on the vocal, words lighting up as sung. A radial "spotlight" scrim keeps
// it legible over busy AI footage without a caption bar.
export const LyricLayer: React.FC<{ timeline: Timeline; style: StyleSpec; scenes: Scene[] }> = ({
  timeline,
  style,
  scenes,
}) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const t = frame / fps;

  const phrases = useMemo(() => buildPhrases(timeline.lines), [timeline]);
  const strongBeats = useMemo(() => timeline.beats.filter((b) => b.strong), [timeline]);
  const phrase = activePhrase(phrases, t, PRE_ROLL, POST_HOLD);
  // Resolve the anchor ONCE per phrase. Only commit to an off-center side when the
  // WHOLE phrase lives inside a single scene — if it spans a cut (e.g. a long held
  // word), the background composition changes under it, so stay safely centered.
  // Depends only on phrase identity, not the live frame, so it never jumps mid-phrase.
  const desired = useMemo<TextAnchor>(() => {
    if (!phrase) return "center";
    const anchorAt = (tt: number) => scenes.find((s) => tt >= s.start && tt < s.end)?.textAnchor ?? "center";
    const a0 = anchorAt(phrase.start);
    return a0 === anchorAt(phrase.end) ? a0 : "center";
  }, [phrase?.start, phrase?.end, scenes]);
  if (!phrase) return null;

  // Take an off-center slot only when the phrase provably fits the narrow column;
  // long phrases fall back to the safe full-width centered layout.
  const anchor: TextAnchor = desired !== "center" && phrase.words.length > 5 ? "center" : desired;
  const g = GEO[anchor];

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

  // Base size, scaled down for narrow off-center columns, then clamped so the
  // longest single word can never overflow the column width.
  const base = phraseFontSize(phrase.text, isHook, width) * g.fontMul;
  const colPx = (g.maxWidthPct / 100) * width * 0.94; // 0.94 leaves inner padding
  const longest = Math.max(1, ...phrase.text.split(/\s+/).map((w) => w.length));
  const fitPx = colPx / (longest * 0.62); // 0.62 ~= heavy display-weight glyph advance
  const fontSize = Math.round(Math.min(base, fitPx));
  const caseMode = style.typography.case;

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      {/* radial spotlight scrim, hugging (and travelling with) the text column */}
      <AbsoluteFill style={{ opacity: op * 0.95, background: g.scrim }} />
      <div
        style={{
          position: "absolute",
          top: "51%",
          [g.posKey]: g.posVal,
          transform: `translate(${g.tx}, -50%) scale(${scale})`,
          transformOrigin: g.origin,
          opacity: op,
          filter: blur > 0.2 ? `blur(${blur}px)` : "none",
          fontFamily: resolveFont(style.typography.family),
          fontWeight: style.typography.weight,
          fontSize,
          lineHeight: g.lh,
          textAlign: g.textAlign,
          maxWidth: `${g.maxWidthPct}%`,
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

// Drop on-screen punctuation we don't want (commas/periods), then apply case in
// JS so styling never diverges between elements. Apostrophes stay (CAN'T, I'M).
function applyCase(s: string, mode: StyleSpec["typography"]["case"]): string {
  s = s.replace(/[.,]/g, "");
  if (mode === "upper") return s.toUpperCase();
  if (mode === "title") return s.replace(/\b([a-z])/g, (_, c: string) => c.toUpperCase());
  return s;
}

function hexA(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
