// Self-hosted Google Fonts, loaded at module init so Remotion waits for them
// before rendering. We load ONLY the single weight + latin subset each font
// actually uses — loading all weights/subsets fires 100+ network requests PER
// render worker and dominates render time.
import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { loadFont as loadArchivo } from "@remotion/google-fonts/Archivo";
import { loadFont as loadFraunces } from "@remotion/google-fonts/Fraunces";
import { loadFont as loadInter } from "@remotion/google-fonts/Inter";

const opts = (weights: string[]) =>
  ({ weights, subsets: ["latin"], ignoreTooManyRequestsWarning: true } as const);

const FONT_FAMILY: Record<string, string> = {
  Anton: loadAnton("normal", opts(["400"])).fontFamily, // Anton ships a single weight
  Archivo: loadArchivo("normal", opts(["900"])).fontFamily,
  Fraunces: loadFraunces("normal", opts(["500"])).fontFamily,
  Inter: loadInter("normal", opts(["800"])).fontFamily,
};

// Accepts "Anton" or "Anton, sans-serif"; returns the loaded family (+fallback).
export function resolveFont(name: string): string {
  const key = name.split(",")[0].trim();
  const family = FONT_FAMILY[key];
  return family ? `${family}, ${name.includes("serif") && !name.includes("sans") ? "serif" : "sans-serif"}` : name;
}
