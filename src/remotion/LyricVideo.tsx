import { AbsoluteFill, Audio, staticFile } from "remotion";
import type { RenderProps } from "../types.ts";
import { SceneBackground } from "./SceneBackground.tsx";
import { AudioReactiveLayer } from "./AudioReactiveLayer.tsx";
import { LyricLayer } from "./LyricLayer.tsx";
import { TitleCard } from "./TitleCard.tsx";

// The full composition: background (tier-dependent) -> reactive overlays ->
// lyrics -> the original audio. Layer order = z-order.
export const LyricVideo: React.FC<RenderProps> = ({
  timeline,
  storyboard,
  tier,
  audioSrc,
  assets,
  title,
}) => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <SceneBackground
        timeline={timeline}
        scenes={storyboard.scenes}
        style={storyboard.style}
        tier={tier}
        assets={assets}
      />
      <AudioReactiveLayer timeline={timeline} style={storyboard.style} />
      <LyricLayer timeline={timeline} style={storyboard.style} scenes={storyboard.scenes} />
      <TitleCard title={title} timeline={timeline} style={storyboard.style} />
      <Audio src={staticFile(audioSrc)} />
    </AbsoluteFill>
  );
};
