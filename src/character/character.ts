/**
 * Nhân vật: the AI identity the player talks with. It pairs a persona with the Live2D model that
 * shows it on the Sân khấu. The persona arrives with the chat ticket.
 */
export interface Character {
	name: string;
	/** URL of the model's `.model3.json`, served from `public/`. */
	live2dModelUrl: string;
}
