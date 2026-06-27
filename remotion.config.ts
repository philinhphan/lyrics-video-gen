import { Config } from "@remotion/cli/config";

// Used by `remotion studio` and `remotion render` CLI. The programmatic
// orchestrator (src/cli/make.ts) sets codec/output itself via renderMedia().
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer("angle"); // smoother WebGL/canvas-ish gradients headless
