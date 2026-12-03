/*
 * URLs of the Live2D files that `bun install` fetches into `public/live2d/` (scripts/fetch-live2d.ts).
 * The model URL lives with the Character instead: see `src/character/anna.ts`.
 */

/** Cubism Core 5 runtime. pixi-live2d-display needs it on `window` before it is imported. */
export const CUBISM_CORE_URL = "/live2d/cubism-core/live2dcubismcore.min.js";

/** A short spoken clip from Live2D's samples, used by the "Phát thử" button. */
export const SAMPLE_VOICE_URL = "/live2d/samples/voice.wav";
