import {
	ELEVENLABS_API_BASE_URL,
	elevenLabsErrorReason,
} from "./elevenlabs-api";
import { type TextToSpeech, TextToSpeechError } from "./text-to-speech";

export interface ElevenLabsTextToSpeechOptions {
	apiKey: string;
	/** The ElevenLabs voice that reads the text (`ELEVENLABS_VOICE_ID`). */
	voiceId: string;
	/** The ElevenLabs TTS model, e.g. `eleven_flash_v2_5` (`ELEVENLABS_TTS_MODEL`). */
	modelId: string;
	/** Injected so tests never call the real API. */
	fetch: typeof globalThis.fetch;
}

/**
 * ElevenLabs models that accept an explicit `language_code` hint.
 * Older `eleven_multilingual_v2` rejects `language_code` and infers language from text instead.
 */
function supportsLanguageCode(modelId: string): boolean {
	return (
		modelId.startsWith("eleven_flash_v2_5") ||
		modelId.startsWith("eleven_turbo_v2_5")
	);
}

/** TextToSpeech through ElevenLabs' text-to-speech endpoint. Answers with MP3. */
export function createElevenLabsTextToSpeech({
	apiKey,
	voiceId,
	modelId,
	fetch,
}: ElevenLabsTextToSpeechOptions): TextToSpeech {
	return {
		async synthesize(text, options) {
			const payload: Record<string, string> = { text, model_id: modelId };
			if (options?.language && supportsLanguageCode(modelId)) {
				payload.language_code = options.language;
			}
			const response = await fetch(
				`${ELEVENLABS_API_BASE_URL}/text-to-speech/${encodeURIComponent(voiceId)}`,
				{
					method: "POST",
					headers: {
						"xi-api-key": apiKey,
						"Content-Type": "application/json",
						Accept: "audio/mpeg",
					},
					body: JSON.stringify(payload),
				},
			);
			if (!response.ok) {
				const reason = await elevenLabsErrorReason(response);
				throw new TextToSpeechError(
					`ElevenLabs TTS lỗi HTTP ${response.status}${reason ? `: ${reason}` : ""}`,
				);
			}
			return response.blob();
		},
	};
}
