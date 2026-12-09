import { type SpeechToText, SpeechToTextError } from "./speech-to-text";

const GOOGLE_STT_URL = "https://speech.googleapis.com/v1/speech:recognize";

export interface GoogleSpeechToTextOptions {
	apiKey: string;
	/** The Cloud Speech-to-Text model, e.g. `default` (`GOOGLE_STT_MODEL`). */
	modelId: string;
	/** Injected so tests never call the real API. */
	fetch: typeof globalThis.fetch;
}

/** The ISO 639-1 codes the player can speak, as the BCP-47 tags Google wants. Others pass through. */
const LANGUAGE_TAGS: Record<string, string> = {
	vi: "vi-VN",
	en: "en-US",
};

/**
 * What Google reads of the browser's recording. v1 has no MP4/AAC, so iOS Safari (`audio/mp4`) is
 * turned away with a clear error rather than sent to fail.
 */
const ENCODINGS: Record<string, GoogleEncoding> = {
	"audio/webm": "WEBM_OPUS",
	"audio/ogg": "OGG_OPUS",
};

type GoogleEncoding = "WEBM_OPUS" | "OGG_OPUS";

/**
 * v1 requires `sampleRateHertz` for every format but FLAC and WAV, and for Opus it must be one of
 * 8000/12000/16000/24000/48000. Opus recordings from browsers are 48 kHz.
 */
const OPUS_SAMPLE_RATE_HZ = 48000;

/** SpeechToText through Google Cloud Speech-to-Text v1. */
export function createGoogleSpeechToText({
	apiKey,
	modelId,
	fetch,
}: GoogleSpeechToTextOptions): SpeechToText {
	return {
		async transcribe(audio, { language }) {
			const encoding = resolveEncoding(audio);
			const response = await fetch(GOOGLE_STT_URL, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-Goog-Api-Key": apiKey,
				},
				body: JSON.stringify({
					config: {
						encoding,
						sampleRateHertz: OPUS_SAMPLE_RATE_HZ,
						languageCode: LANGUAGE_TAGS[language] ?? language,
						enableAutomaticPunctuation: true,
						model: modelId,
					},
					audio: {
						content: Buffer.from(await audio.arrayBuffer()).toString("base64"),
					},
				}),
			});
			if (!response.ok) {
				const reason = await errorReason(response);
				throw new SpeechToTextError(
					`Google STT lỗi HTTP ${response.status}${reason ? `: ${reason}` : ""}`,
				);
			}
			const body: unknown = await response.json().catch(() => undefined);
			if (!isRecord(body)) {
				throw new SpeechToTextError("Google STT trả về response không hợp lệ");
			}
			// Google leaves `results` out when nothing was recognised.
			const results = Array.isArray(body.results) ? body.results : [];
			return results.map(bestTranscript).filter(Boolean).join(" ");
		},
	};
}

/** The Google encoding for `audio`; a `SpeechToTextError` when Google cannot read its format. */
function resolveEncoding(audio: Blob): GoogleEncoding {
	const mimeType = audio.type.split(";")[0]?.trim().toLowerCase() ?? "";
	const encoding = ENCODINGS[mimeType];
	if (!encoding) {
		throw new SpeechToTextError(
			`Google STT không đọc được định dạng "${audio.type || "không rõ"}"`,
		);
	}
	return encoding;
}

/** The most likely wording of one recognised stretch; empty if the result has none. */
function bestTranscript(result: unknown): string {
	if (!isRecord(result) || !Array.isArray(result.alternatives)) return "";
	const [best] = result.alternatives;
	return isRecord(best) && typeof best.transcript === "string"
		? best.transcript.trim()
		: "";
}

/** Google explains errors as `{ error: { message } }`; anything else is dropped. */
async function errorReason(response: Response): Promise<string | undefined> {
	const body: unknown = await response.json().catch(() => undefined);
	if (!isRecord(body) || !isRecord(body.error)) return undefined;
	return typeof body.error.message === "string"
		? body.error.message
		: undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}
