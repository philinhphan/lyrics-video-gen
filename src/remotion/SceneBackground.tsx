import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { AssetManifest, MotionKind, Scene, StyleSpec, Tier, Timeline } from "../types.ts";
import { ProceduralBackground } from "./ProceduralBackground.tsx";

// Picks the background source for the active tier. The lyric + reactive layers
// above never change — only this does. That seam is what makes tiers a switch.
export const SceneBackground: React.FC<{
  timeline: Timeline;
  scenes: Scene[];
  style: StyleSpec;
  tier: Tier;
  assets: AssetManifest;
}> = ({ timeline, scenes, style, tier, assets }) => {
  const { fps } = useVideoConfig();

  // Offline: one continuous, energy-reactive procedural background (absolute time).
  if (tier === "offline") {
    return <ProceduralBackground timeline={timeline} style={style} />;
  }

  // Media tiers: per-scene clip/still with Ken-Burns + crossfade.
  const CF = Math.round(0.4 * fps); // crossfade length in frames
  return (
    <AbsoluteFill style={{ background: style.palette[0] }}>
      {scenes.map((scene, i) => {
        const from = Math.round(scene.start * fps);
        const dur = Math.round((scene.end - scene.start) * fps) + (i < scenes.length - 1 ? CF : 0);
        return (
          <Sequence key={scene.id} from={from} durationInFrames={Math.max(1, dur)} layout="none">
            <SceneClip scene={scene} style={style} asset={assets[scene.id]} fadeIn={i > 0 ? CF : 0} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

const SceneClip: React.FC<{
  scene: Scene;
  style: StyleSpec;
  asset: AssetManifest[string] | undefined;
  fadeIn: number;
}> = ({ scene, style, asset, fadeIn }) => {
  const frame = useCurrentFrame(); // relative to this scene
  const { fps } = useVideoConfig();
  const durFrames = Math.round((scene.end - scene.start) * fps);

  const opacity = fadeIn > 0 ? interpolate(frame, [0, fadeIn], [0, 1], { extrapolateRight: "clamp" }) : 1;
  // AI video clips already carry camera motion -> only a gentle scale to hide
  // crossfade seams. Stills get the full Ken-Burns move.
  const p = durFrames > 0 ? frame / durFrames : 0;
  const kb =
    asset?.kind === "video" ? { scale: 1.03 + 0.03 * p, tx: 0, ty: 0 } : kenBurns(scene.motion, frame, durFrames);
  const transform = `scale(${kb.scale}) translate(${kb.tx}%, ${kb.ty}%)`;

  let media: React.ReactNode;
  if (asset?.kind === "video") {
    media = <OffthreadVideo src={staticFile(asset.src)} style={{ width: "100%", height: "100%", objectFit: "cover", transform }} muted />;
  } else if (asset?.kind === "image") {
    media = <Img src={staticFile(asset.src)} style={{ width: "100%", height: "100%", objectFit: "cover", transform }} />;
  } else {
    media = <StaticGradient style={style} transform={transform} />; // missing asset fallback
  }
  return <AbsoluteFill style={{ opacity }}>{media}</AbsoluteFill>;
};

// Static palette gradient used when a scene's AI asset is missing.
const StaticGradient: React.FC<{ style: StyleSpec; transform: string }> = ({ style, transform }) => {
  const [bg0, bg1, c2, , accent] = style.palette;
  return (
    <AbsoluteFill
      style={{
        transform,
        backgroundColor: bg1,
        backgroundImage: `radial-gradient(circle at 40% 45%, ${c2}cc 0%, transparent 55%), radial-gradient(circle at 70% 60%, ${accent}66 0%, transparent 50%), linear-gradient(160deg, ${bg1}, ${bg0})`,
      }}
    />
  );
};

function kenBurns(motion: MotionKind, frame: number, dur: number) {
  const p = dur > 0 ? frame / dur : 0; // 0..1 progress
  switch (motion) {
    case "slow-push":
      return { scale: 1.05 + p * 0.1, tx: 0, ty: 0 };
    case "pull-back":
      return { scale: 1.15 - p * 0.1, tx: 0, ty: 0 };
    case "parallax":
      return { scale: 1.12, tx: -3 + p * 6, ty: 0 };
    case "sway":
      return { scale: 1.08, tx: Math.sin(p * Math.PI) * 2, ty: 0 };
    case "drift":
    default:
      return { scale: 1.06 + p * 0.06, tx: p * 2, ty: -p * 1.5 };
  }
}
