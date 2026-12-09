import { type SpeechToText, SpeechToTextError } from "./speech-to-text";

const OPENAI_TRANSCRIPTIONS_URL =
	"https://api.openai.com/v1/audio/transcriptions";

/**
 * Not configurable: `languages` below exists only on `gpt-transcribe` (the older
 * `gpt-4o-transcribe`/`whisper-1` take `language` and shut down on 2027-02-26).
 */
const MODEL = "gpt-transcribe";

export interface OpenAISpeechToTextOptions {
	apiKey: string;
	/** Injected so tests never call the real API. */
	fetch: typeof globalThis.fetch;
}

/**
 * The file name OpenAI is given for each recording type; it reads the container from the
 * extension. Safari/iOS records MP4 (AAC).
 */
const FILE_NAMES: Record<string, string> = {
	"audio/webm": "speech.webm",
	"audio/ogg": "speech.ogg",
	"audio/mp4": "speech.mp4",
};

/** SpeechToText through OpenAI `gpt-transcribe` (`/v1/audio/transcriptions`). */
export function createOpenAISpeechToText({
	apiKey,
	fetch,
}: OpenAISpeechToTextOptions): SpeechToText {
	return {
		async transcribe(audio, { language }) {
			const fileName = resolveFileName(audio);
			const form = new FormData();
			form.append("model", MODEL);
			form.append("languages[]", language);
			form.append("file", audio, fileName);
			const response = await fetch(OPENAI_TRANSCRIPTIONS_URL, {
				method: "POST",
				headers: { Authorization: `Bearer ${apiKey}` },
				body: form,
			});
			if (!response.ok) {
				const reason = await errorReason(response);
				throw new SpeechToTextError(
					`OpenAI STT lỗi HTTP ${response.status}${reason ? `: ${reason}` : ""}`,
				);
			}
			const body: unknown = await response.json().catch(() => undefined);
			if (!isRecord(body) || typeof body.text !== "string") {
				throw new SpeechToTextError("OpenAI STT trả về response không có text");
			}
			return body.text.trim();
		},
	};
}

/** The file name for `audio`; a `SpeechToTextError` when it is not a format we send. */
function resolveFileName(audio: Blob): string {
	const mimeType = audio.type.split(";")[0]?.trim().toLowerCase() ?? "";
	const name = FILE_NAMES[mimeType];
	if (!name) {
		throw new SpeechToTextError(
			`OpenAI STT không đọc được định dạng "${audio.type || "không rõ"}"`,
		);
	}
	return name;
}

/** OpenAI explains errors as `{ error: { message } }`; anything else is dropped. */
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
