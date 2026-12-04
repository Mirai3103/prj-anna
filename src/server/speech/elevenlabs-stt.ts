import {
	ELEVENLABS_API_BASE_URL,
	elevenLabsErrorReason,
	isRecord,
} from "./elevenlabs-api";
import { type SpeechToText, SpeechToTextError } from "./speech-to-text";

export interface ElevenLabsSpeechToTextOptions {
	apiKey: string;
	/** The ElevenLabs Scribe model, e.g. `scribe_v1` (`ELEVENLABS_STT_MODEL`). */
	modelId: string;
	/** Injected so tests never call the real API. */
	fetch: typeof globalThis.fetch;
}

/** SpeechToText through ElevenLabs Scribe. */
export function createElevenLabsSpeechToText({
	apiKey,
	modelId,
	fetch,
}: ElevenLabsSpeechToTextOptions): SpeechToText {
	return {
		async transcribe(audio, { language }) {
			const form = new FormData();
			form.append("model_id", modelId);
			form.append("language_code", language);
			form.append("file", audio, "speech");
			const response = await fetch(
				`${ELEVENLABS_API_BASE_URL}/speech-to-text`,
				{ method: "POST", headers: { "xi-api-key": apiKey }, body: form },
			);
			if (!response.ok) {
				const reason = await elevenLabsErrorReason(response);
				throw new SpeechToTextError(
					`ElevenLabs STT lỗi HTTP ${response.status}${reason ? `: ${reason}` : ""}`,
				);
			}
			const body: unknown = await response.json().catch(() => undefined);
			if (!isRecord(body) || typeof body.text !== "string") {
				throw new SpeechToTextError(
					"ElevenLabs STT trả về response không có text",
				);
			}
			return body.text;
		},
	};
}
