import type { Line, Word } from "../types.ts";

// A short, punchy chunk of a line — the unit we actually display (big + centered).
export interface Phrase {
  start: number;
  end: number;
  words: Word[];
  text: string;
}

const PUNCT = /[.,!?;:]$/;

// Break each line into short phrases so they can be shown large and centered.
// Splits on: word/char budget, a sung pause (gap), or clause/sentence punctuation.
// This is the single biggest readability lever — tune the budgets to taste.
export function buildPhrases(
  lines: Line[],
  opts = { maxWords: 4, maxChars: 22, gapSplit: 0.5 }
): Phrase[] {
  const phrases: Phrase[] = [];

  for (const line of lines) {
    if (line.words.length === 0) {
      phrases.push({ start: line.start, end: line.end, words: [], text: line.text });
      continue;
    }
    let cur: Word[] = [];
    const flush = () => {
      if (!cur.length) return;
      phrases.push({
        start: cur[0].start,
        end: cur[cur.length - 1].end,
        words: cur,
        text: cur.map((w) => w.text).join(" "),
      });
      cur = [];
    };

    for (const w of line.words) {
      const prev = cur[cur.length - 1];
      const gap = prev ? w.start - prev.end : 0;
      const chars = cur.reduce((n, x) => n + x.text.length + 1, 0);
      if (cur.length && (cur.length >= opts.maxWords || chars + w.text.length > opts.maxChars || gap > opts.gapSplit)) {
        flush();
      }
      cur.push(w);
      if (PUNCT.test(w.text)) flush(); // break after a clause/sentence boundary
    }
    flush();
  }
  return phrases;
}

// Active phrase at time t, with a short pre-roll so it punches in just ahead of
// the first word and lingers briefly after the last.
export function activePhrase(phrases: Phrase[], t: number, preRoll = 0.3, postHold = 0.32): Phrase | null {
  let chosen: Phrase | null = null;
  for (const p of phrases) {
    if (t >= p.start - preRoll && t <= p.end + postHold) chosen = p;
  }
  return chosen;
}

// Section label active at time t (for hero/chorus treatment).
export function segmentLabelAt(segments: { label: string; start: number; end: number }[], t: number): string {
  for (const s of segments) if (t >= s.start && t < s.end) return s.label;
  return "";
}
