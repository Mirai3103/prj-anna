/**
 * Nhân vật: the AI identity the player talks with. It pairs a persona with the Live2D model that
 * shows it on the Sân khấu.
 */
export interface Character {
	name: string;
	/** System prompt for the LLM: who the Character is and how it talks. */
	persona: string;
	/** URL of the model's `.model3.json`, served from `public/`. */
	live2dModelUrl: string;
}
