// Orchestrator: song.json (+ mp3) -> out/<id>.mp4
//   tsx src/cli/make.ts --song <json> [--audio <mp3>] [--tier offline|stills|video] [--out out]
//
// Runs the whole pipeline. For tier=offline it never touches fal, which is how
// the pipeline is verified end-to-end without spending budget.

import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildTimeline, loadRawSong } from "../ingest.ts";
import { buildStoryboard } from "../director/index.ts";
import { loadEnv } from "../env.ts";
import type { AssetManifest, RenderProps, Tier } from "../types.ts";

loadEnv();

function parseArgs(argv: string[]) {
  const a: Record<string, string> = {};
  for (let i = 2; i < argv.length; i++) {
    if (argv[i].startsWith("--")) a[argv[i].slice(2)] = argv[i + 1];
  }
  return a;
}

async function main() {
  const args = parseArgs(process.argv);
  const songPath = args.song;
  if (!songPath) {
    console.error("usage: tsx src/cli/make.ts --song <json> [--audio <mp3>] [--tier offline|stills|video] [--out out]");
    process.exit(1);
  }
  const tier = (args.tier ?? "offline") as Tier;
  const outDir = args.out ?? "out";
  const id = basename(songPath).replace(/\.json$/, "");
  const audioPath = args.audio ?? songPath.replace(/\.json$/, ".mp3");

  // [0] ingest + [1] director (always recomputed so edits to the code take effect)
  console.log(`[make] ${id}: ingest + director...`);
  const timeline = buildTimeline(loadRawSong(songPath));
  const storyboard = buildStoryboard(timeline);
  mkdirSync("data", { recursive: true });
  writeFileSync(`data/${id}.timeline.json`, JSON.stringify(timeline, null, 2));
  writeFileSync(`data/${id}.storyboard.json`, JSON.stringify(storyboard, null, 2));

  // stage audio into public/ so Remotion's staticFile() can resolve it
  mkdirSync("public/audio", { recursive: true });
  copyFileSync(audioPath, `public/audio/${id}.mp3`);
  const audioSrc = `audio/${id}.mp3`;

  // [2] assets (only for AI tiers; dynamic import keeps fal out of offline runs).
  // generateAssets is cheap when clips already exist (per-scene hash cache), so we
  // always call it — it fills any missing scenes and writes a complete manifest.
  let assets: AssetManifest = {};
  if (tier !== "offline") {
    const { generateAssets } = await import("../assets/generate.ts");
    const limit = args.limit ? parseInt(args.limit, 10) : undefined;
    assets = await generateAssets(storyboard, tier, id, limit);
  }

  const inputProps: RenderProps = { timeline, storyboard, tier, audioSrc, assets, title: args.title };

  // [3] render
  console.log(`[make] bundling Remotion project...`);
  const entry = resolve(fileURLToPath(new URL("../remotion/index.ts", import.meta.url)));
  const serveUrl = await bundle({ entryPoint: entry, publicDir: resolve("public") });

  const composition = await selectComposition({ serveUrl, id: "lyric-video", inputProps });
  mkdirSync(outDir, { recursive: true });

  // --seconds N renders only the first N seconds (fast preview of the look).
  const seconds = args.seconds ? parseInt(args.seconds, 10) : undefined;
  const frameRange: [number, number] | undefined = seconds
    ? [0, Math.min(composition.durationInFrames - 1, Math.round(seconds * composition.fps))]
    : undefined;
  const outputLocation = `${outDir}/${id}${seconds ? "_preview" : ""}.mp4`;
  console.log(
    `[make] rendering ${frameRange ? frameRange[1] + 1 : composition.durationInFrames} frames @ ${composition.fps}fps (${tier})...`
  );

  let lastPct = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    outputLocation,
    inputProps,
    audioCodec: "aac",
    frameRange,
    // Crossfade frames decode two OffthreadVideo clips at once. Under high
    // concurrency that contends and intermittently hangs, so for the video tier
    // we cap concurrency and give slow frames generous headroom.
    timeoutInMilliseconds: 180000,
    concurrency: tier === "video" ? 3 : null,
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 100);
      if (pct !== lastPct && pct % 5 === 0) {
        lastPct = pct;
        console.log(`[make] ${pct}%`);
      }
    },
  });
  console.log(`\n[make] done -> ${outputLocation}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
