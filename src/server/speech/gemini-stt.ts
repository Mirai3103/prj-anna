import { type SpeechToText, SpeechToTextError } from "./speech-to-text";

const GEMINI_API_URL =
	"https://generativelanguage.googleapis.com/v1beta/models";

export interface GeminiSpeechToTextOptions {
	apiKey: string;
	/** The Gemini transcribe model, e.g. `gemini-3.5-transcribe` (`GEMINI_STT_MODEL`). */
	modelId: string;
	/** Injected so tests never call the real API. */
	fetch: typeof globalThis.fetch;
}

/**
 * What Gemini is told the recording is. WebM and Ogg go through as recorded. Safari/iOS records
 * MP4 (AAC), which Gemini lists as `audio/m4a`, not `audio/mp4`.
 */
const MIME_TYPES: Record<string, string> = {
	"audio/webm": "audio/webm",
	"audio/ogg": "audio/ogg",
	"audio/mp4": "audio/m4a",
};

/** SpeechToText through the Gemini API (`generateContent` on a transcribe model, SMART mode). */
export function createGeminiSpeechToText({
	apiKey,
	modelId,
	fetch,
}: GeminiSpeechToTextOptions): SpeechToText {
	return {
		async transcribe(audio, { language }) {
			const mimeType = resolveMimeType(audio);
			const response = await fetch(
				`${GEMINI_API_URL}/${encodeURIComponent(modelId)}:generateContent`,
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"x-goog-api-key": apiKey,
					},
					body: JSON.stringify({
						contents: [
							{
								role: "user",
								parts: [
									{
										inlineData: {
											mimeType,
											data: Buffer.from(await audio.arrayBuffer()).toString(
												"base64",
											),
										},
									},
								],
							},
						],
						generationConfig: {
							audioTranscriptionConfig: {
								languageCodes: [language],
								mode: "SMART",
							},
						},
					}),
				},
			);
			if (!response.ok) {
				const reason = await errorReason(response);
				throw new SpeechToTextError(
					`Gemini STT lỗi HTTP ${response.status}${reason ? `: ${reason}` : ""}`,
				);
			}
			const body: unknown = await response.json().catch(() => undefined);
			if (!isRecord(body)) {
				throw new SpeechToTextError("Gemini STT trả về response không hợp lệ");
			}
			return transcriptOf(body);
		},
	};
}

/** The MIME type Gemini knows `audio` by; a `SpeechToTextError` when it is not a format we send. */
function resolveMimeType(audio: Blob): string {
	const mimeType = audio.type.split(";")[0]?.trim().toLowerCase() ?? "";
	const known = MIME_TYPES[mimeType];
	if (!known) {
		throw new SpeechToTextError(
			`Gemini STT không đọc được định dạng "${audio.type || "không rõ"}"`,
		);
	}
	return known;
}

/**
 * The transcript in a `generateContent` response. A transcribe model answers each part as
 * `audioTranscription.text`; plain `text` parts are accepted too. Empty when nothing was recognised.
 */
function transcriptOf(body: Record<string, unknown>): string {
	const [candidate] = Array.isArray(body.candidates) ? body.candidates : [];
	if (!isRecord(candidate) || !isRecord(candidate.content)) return "";
	const parts = Array.isArray(candidate.content.parts)
		? candidate.content.parts
		: [];
	return parts.map(partText).filter(Boolean).join(" ");
}

function partText(part: unknown): string {
	if (!isRecord(part)) return "";
	const text = isRecord(part.audioTranscription)
		? part.audioTranscription.text
		: part.text;
	return typeof text === "string" ? text.trim() : "";
}

/** Gemini explains errors as `{ error: { message } }`; anything else is dropped. */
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
