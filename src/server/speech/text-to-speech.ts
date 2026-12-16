import type { ConversationLanguage } from "#/lib/conversation-language";

/**
 * Turns text into spoken audio. One adapter per speech service; the composition root picks one
 * through `TTS_PROVIDER`.
 */
export interface TextToSpeech {
	/** Encoded audio (MP3, WAV…) of `text` read aloud, typed with its MIME type. */
	synthesize(
		text: string,
		options?: { language?: ConversationLanguage },
	): Promise<Blob>;
}

/** The speech service refused or failed a synthesis. */
export class TextToSpeechError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "TextToSpeechError";
	}
}
