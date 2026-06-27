# 🎵 Lyric Video Generation Pipeline

Turn a song + its audio analysis into a captivating, **audioreactive lyric video** — automatically.

Input: `song.json` (lyrics with word-level timestamps + audio analysis) and the `.mp3`.
Output: a rendered `.mp4` with karaoke-timed lyrics, beat-synced motion, and AI-generated visuals.

Built on **[Remotion](https://remotion.dev)** (frame-accurate React video) + **[fal](https://fal.ai)** (FLUX.2 images → image-to-video).

---

## How it works

The pipeline is four stages that communicate through JSON files, so each stage can be run, inspected, and edited independently:

```
song.json + song.mp3
  │
  ├─[0] INGEST ──────────►  data/<id>.timeline.json
  │      normalize units (beats ms→s), flatten the analysis into one model
  │
  ├─[1] DIRECTOR ────────►  data/<id>.storyboard.json
  │      mood→palette, plan scenes (cut on strong beats), write per-scene prompts
  │
  ├─[2] ASSETS (fal) ────►  public/assets/<hash>.mp4      ← spends fal credits
  │      FLUX.2 still → image-to-video, per scene, content-hash cached
  │
  └─[3] COMPOSITOR ──────►  out/<id>.mp4
         Remotion: AI background + audioreactive overlays + kinetic lyric typography + audio
```

**Lyrics** are shown as **big, centered kinetic phrases** (not a subtitle strip): each line is chunked into ≤4-word phrases (`phrasing.ts`) so they render large, punch in on the vocal, light up word-by-word, and sit under a radial spotlight scrim with a paint-order outline — legible over bright or dark footage. Hooks render larger.

The **lyrics** and **audioreactive** layers are identical across every visual tier — only the *background source* changes. That's why the tier is a one-word switch, not three separate pipelines.

### What drives "the right thing at the right time"
| Decision | Data source |
|---|---|
| When each word lights up | `lyrics_json` word-level `start`/`end` |
| Where clips cut | `segment_data` boundaries, snapped to **strong** `beat_positions` |
| Beat-synced punch/flash | `beat_strengths` (downbeats ≈ 1.0 vs weak ≈ 0.0) |
| Continuous zoom/grain/vignette | `intensity_sections` (10 Hz × 8 features) |
| Color & typography | `moods` + `key`/`scale` + `genres` |
| What each scene depicts | `video_idea` + the lyrics in that window |

---

## Quick start

```bash
npm install

# Render with NO AI and NO fal key — proves the whole pipeline, free.
npm run make -- --song lyric_video_songs_and_data/song_666407.json --tier offline
# -> out/song_666407.mp4   (procedural audioreactive background)
```

Open the result, or scrub it frame-by-frame in the Remotion Studio:

```bash
npm run studio
```

---

## Visual tiers

| Tier | Background | Cost / song | Time (1080p, CPU) | Needs `FAL_KEY` |
|---|---|---|---|---|
| `offline` | Procedural aurora that breathes with the energy envelope | **$0** | ~8–12 min render | no |
| `stills` | One AI image per scene + programmatic motion | **< $1** | ~1 min gen + render | yes |
| `video` | Real AI **video** clip per scene (FLUX.2 → Kling/Wan) | **~$8–15** | ~15–30 min gen + render | yes |

> Render time is dominated by Remotion painting 1080p frames on CPU (~7 fps here). On [Remotion Lambda](https://remotion.dev/lambda) the same render fans out across workers and finishes in well under a minute — the natural path for a real product.

```bash
# Premium AI-video render (you run this with your own key):
export FAL_KEY=...your-fal-key...
npm run make -- --song lyric_video_songs_and_data/song_667784.json --tier video
```

**Always estimate before spending** — the dry run needs no key:

```bash
npm run generate -- --song lyric_video_songs_and_data/song_667784.json --tier video --dry-run
# [dry-run] song_667784: 31 scenes, tier=video -> est ~$11.22 (...)
```

**Preview the look in seconds** before a full render (`--seconds N` renders only the first N seconds; `--limit N` caps how many clips get generated):

```bash
npm run make -- --song lyric_video_songs_and_data/song_666407.json --tier video --seconds 6 --limit 2
```

### AI clips are normalized for rendering
Downloaded i2v clips are re-encoded to **constant 30 fps + all-intra** before compositing. AI video models emit long-GOP clips tuned for playback, but a frame-accurate compositor seeks randomly into them — which makes Remotion's `OffthreadVideo` intermittently hang. Normalizing every clip (the same reason editors transcode to ProRes/DNxHD) makes seeks single-frame and the render deterministic.

### Prompts are content-safe by design
Image/video prompts are **lyric-free and sanitized**: each scene draws one coherent shot from a per-song bank of cinematic, single-subject descriptions (`SCENE_BANK` in `src/director/index.ts`), and a `sanitize()` denylist softens violence/medical/explicit terms so calls pass model content moderation. The synced **karaoke layer carries the actual words**; the imagery carries the mood. (A song about a car crash would otherwise trip the safety filter — and literal lyric prompts look worse anyway.)

---

## Configuration — `src/config.ts`

Everything tunable lives here; no model id is hardcoded elsewhere.

- `MODELS.still` — FLUX.2 endpoint (`fal-ai/flux-2`).
- `MODELS.i2v` — image-to-video options + per-second price. Default is Kling v3 Pro; `MODELS.i2v.budget` is Wan 2.5 (~30% cheaper). Switch by editing `ACTIVE_I2V`.
- `SCENE.maxClipSec` — clip length / how often the video cuts.
- `STRONG_BEAT_THRESHOLD` — what counts as a downbeat for the reactive layer.
- `VIDEO` — fps / resolution (default 1920×1080@30; set to 1080×1920 for vertical shorts).

> fal versions models often — if a slug 404s, check [fal.ai/models](https://fal.ai/models) and update `config.ts`.

---

## Make it yours — three "learning checkpoint" functions

These three pure functions shape the *feel* more than any other code, and are written to be rewritten:

1. **`src/director/palette.ts` → `moodToPalette()`** — mood/key → colors, grain, typography, motion energy. The visual soul.
2. **`src/remotion/audioReactive.ts` → `beatPunch()`** — the response curve fired on every beat (tight & percussive vs. soft swell).
3. **`src/director/scenePlan.ts` → `scenePlan()`** — how the song is sliced into clips and how instrumental gaps are handled (cost + pacing live here).

---

## Project layout

```
src/
  ingest.ts              [0] raw song.json -> Timeline   (+ ingest.test.ts)
  director/
    index.ts             [1] Timeline -> Storyboard (prompts)
    palette.ts               moodToPalette()      ← yours to tune
    scenePlan.ts             scenePlan()          ← yours to tune
  assets/generate.ts     [2] Storyboard -> fal clips (cached)
  remotion/
    Root.tsx, index.ts       composition registration
    LyricVideo.tsx           layer stack
    SceneBackground.tsx      tier-dependent background (procedural | image | video)
    ProceduralBackground.tsx offline aurora
    AudioReactiveLayer.tsx   vignette · grain · beat flash
    LyricLayer.tsx           karaoke lyrics
    audioReactive.ts         per-frame signal helpers + beatPunch()  ← yours to tune
    fonts.ts                 self-hosted Google Fonts
  cli/make.ts              orchestrator (ingest → director → [assets] → render)
data/    timeline + storyboard JSON per song
public/  staged audio, generated assets, noise texture
out/     rendered mp4s
```

## Verify

```bash
npm test                                  # ingest unit tests (ms→s, beat grid, clamping)
npm run make -- --song lyric_video_songs_and_data/song_666407.json --tier offline
```

Then watch `out/song_666407.mp4`: words should light up exactly on the vocal, the background should swell on the drops, and nothing should overflow the frame.
