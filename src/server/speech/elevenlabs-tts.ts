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

const API_BASE_URL = "https://api.elevenlabs.io/v1";

/** TextToSpeech through ElevenLabs' text-to-speech endpoint. Answers with MP3. */
export function createElevenLabsTextToSpeech({
	apiKey,
	voiceId,
	modelId,
	fetch,
}: ElevenLabsTextToSpeechOptions): TextToSpeech {
	return {
		async synthesize(text) {
			const response = await fetch(
				`${API_BASE_URL}/text-to-speech/${encodeURIComponent(voiceId)}`,
				{
					method: "POST",
					headers: {
						"xi-api-key": apiKey,
						"Content-Type": "application/json",
						Accept: "audio/mpeg",
					},
					body: JSON.stringify({ text, model_id: modelId }),
				},
			);
			if (!response.ok) {
				const reason = await errorReason(response);
				throw new TextToSpeechError(
					`ElevenLabs TTS lỗi HTTP ${response.status}${reason ? `: ${reason}` : ""}`,
				);
			}
			return response.blob();
		},
	};
}

/** ElevenLabs explains errors as `{ detail: { message } }` or `{ detail: "…" }`; anything else is dropped. */
async function errorReason(response: Response): Promise<string | undefined> {
	const body: unknown = await response.json().catch(() => undefined);
	if (!isRecord(body)) return undefined;
	const { detail } = body;
	if (typeof detail === "string") return detail;
	if (isRecord(detail) && typeof detail.message === "string") {
		return detail.message;
	}
	return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}
