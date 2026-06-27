// Orchestrator: song.json (+ mp3) -> out/<id>.mp4
//   tsx src/cli/make.ts --song <json> [--audio <mp3>] [--tier offline|stills|video] [--out out]
//
// Runs the whole pipeline. For tier=offline it never touches fal, which is how
// the pipeline is verified end-to-end without spending budget.

import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { copyFileSync, mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildTimeline, loadRawSong } from "../ingest.ts";
import { buildStoryboard } from "../director/index.ts";
import type { AssetManifest, RenderProps, Tier } from "../types.ts";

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

  // [2] assets (only for AI tiers; dynamic import keeps fal out of offline runs)
  let assets: AssetManifest = {};
  if (tier !== "offline") {
    const manifestPath = `data/${id}.assets.json`;
    if (!existsSync(manifestPath)) {
      const { generateAssets } = await import("../assets/generate.ts");
      assets = await generateAssets(storyboard, tier, id);
    } else {
      assets = JSON.parse(readFileSync(manifestPath, "utf-8"));
      console.log(`[make] reusing cached asset manifest ${manifestPath} (${Object.keys(assets).length} scenes)`);
    }
  }

  const inputProps: RenderProps = { timeline, storyboard, tier, audioSrc, assets };

  // [3] render
  console.log(`[make] bundling Remotion project...`);
  const entry = resolve(fileURLToPath(new URL("../remotion/index.ts", import.meta.url)));
  const serveUrl = await bundle({ entryPoint: entry, publicDir: resolve("public") });

  const composition = await selectComposition({ serveUrl, id: "lyric-video", inputProps });
  mkdirSync(outDir, { recursive: true });
  const outputLocation = `${outDir}/${id}.mp4`;
  console.log(`[make] rendering ${composition.durationInFrames} frames @ ${composition.fps}fps (${tier})...`);

  let lastPct = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    outputLocation,
    inputProps,
    audioCodec: "aac",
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
