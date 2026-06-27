import { Composition } from "remotion";
import { LyricVideo } from "./LyricVideo.tsx";
import { VIDEO } from "../config.ts";
import type { RenderProps, Storyboard, Timeline } from "../types.ts";
// Imported as Studio defaults so `npm run studio` opens on a real song.
// The programmatic renderer (src/cli/make.ts) overrides these via inputProps.
import timeline from "../../data/song_666407.timeline.json";
import storyboard from "../../data/song_666407.storyboard.json";

export const Root: React.FC = () => {
  const tl = timeline as unknown as Timeline;
  return (
    <Composition
      id="lyric-video"
      component={LyricVideo}
      durationInFrames={Math.round(tl.meta.durationSec * VIDEO.fps)}
      fps={VIDEO.fps}
      width={VIDEO.width}
      height={VIDEO.height}
      defaultProps={
        {
          timeline: tl,
          storyboard: storyboard as unknown as Storyboard,
          tier: "offline",
          audioSrc: "audio/song_666407.mp3",
          assets: {},
        } as RenderProps
      }
      // Duration/size follow whichever song's timeline is in the props.
      calculateMetadata={({ props }) => {
        const m = (props as RenderProps).timeline.meta;
        return {
          durationInFrames: Math.round(m.durationSec * m.fps),
          fps: m.fps,
          width: m.width,
          height: m.height,
        };
      }}
    />
  );
};
