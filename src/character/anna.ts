import type { Character } from "./character";

/**
 * Anna, the only Character for the MVP.
 * Uses Live2D's official sample model (Hiyori) for development. `bun install` fetches it into
 * `public/live2d/` (scripts/fetch-live2d.ts). To use a custom model, put it under `public/` and
 * change the URL here.
 */
export const anna: Character = {
	name: "Anna",
	live2dModelUrl: "/live2d/models/hiyori/Hiyori.model3.json",
};
