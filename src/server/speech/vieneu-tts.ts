import { type TextToSpeech, TextToSpeechError } from "./text-to-speech";

export const DEFAULT_VIENEU_ENGLISH_VOICE_ID = "emily";

export interface VieNeuTextToSpeechOptions {
	apiKey: string;
	/** A VieNeu v4 Vietnamese voice id from `GET /v1/voices`, e.g. `nho-ngot-ngao` (`VIENEU_VOICE_ID`). */
	voiceId: string;
	/** A VieNeu v4 English voice id (`VIENEU_ENGLISH_VOICE_ID`); defaults to `emily`. */
	englishVoiceId?: string;
	/** Injected so tests never call the real API. */
	fetch: typeof globalThis.fetch;
}

const SPEECH_URL = "https://api.vieneu.io/api/v1/audio/speech";

/** Pinned so a change of VieNeu's default engine never swaps Lan's voice; voices are per engine. */
const ENGINE_MODEL = "vieneu-v4";

/**
 * TextToSpeech through VieNeu's OpenAI-compatible speech endpoint, supporting separate Vietnamese
 * and English voices. Synchronous (no job polling); answers with WAV.
 */
export function createVieNeuTextToSpeech({
	apiKey,
	voiceId,
	englishVoiceId = DEFAULT_VIENEU_ENGLISH_VOICE_ID,
	fetch,
}: VieNeuTextToSpeechOptions): TextToSpeech {
	const trimmedEnglishVoice =
		englishVoiceId.trim() || DEFAULT_VIENEU_ENGLISH_VOICE_ID;
	return {
		async synthesize(text, options) {
			const voice = options?.language === "en" ? trimmedEnglishVoice : voiceId;
			const response = await fetch(SPEECH_URL, {
				method: "POST",
				headers: {
					Authorization: `Bearer ${apiKey}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					model: ENGINE_MODEL,
					input: text,
					voice,
					response_format: "wav",
				}),
			});
			if (!response.ok) {
				const reason = await errorReason(response);
				throw new TextToSpeechError(
					`VieNeu TTS lỗi HTTP ${response.status}${reason ? `: ${reason}` : ""}`,
				);
			}
			const audio = await response.arrayBuffer();
			return new Blob([audio], { type: "audio/wav" });
		},
	};
}

/** VieNeu explains errors the OpenAI way, as `{ error: { message } }`; anything else is dropped. */
async function errorReason(response: Response): Promise<string | undefined> {
	const body: unknown = await response.json().catch(() => undefined);
	if (!isRecord(body) || !isRecord(body.error)) return undefined;
	const { message } = body.error;
	return typeof message === "string" ? message : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}
