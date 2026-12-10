import type { AudioTranscoder } from "./ffmpeg-audio";
import { type SpeechToText, SpeechToTextError } from "./speech-to-text";

const FPT_TRANSCRIPTIONS_URL =
	"https://aiportalapi.stu-platform.live/jpe/audio/transcriptions";

/** Not configurable: the one model this gateway is used for. */
const MODEL = "MAI-Transcribe-1.5";

export interface FptSpeechToTextOptions {
	apiKey: string;
	/** Injected so tests never call the real API. */
	fetch: typeof globalThis.fetch;
	/** Injected so tests never need the `ffmpeg` binary. */
	transcoder: AudioTranscoder;
}

/**
 * SpeechToText through FPT Software's `MAI-Transcribe-1.5` gateway (OpenAI-style
 * `/audio/transcriptions`). The gateway reads Ogg but rejects WebM and MP4 ("Format not
 * recognised"), so those are re-wrapped first: Chrome records WebM, Safari/iOS records MP4.
 */
export function createFptSpeechToText({
	apiKey,
	fetch,
	transcoder,
}: FptSpeechToTextOptions): SpeechToText {
	return {
		async transcribe(audio, { language }) {
			const { file, fileName } = await readableByGateway(audio, transcoder);
			const form = new FormData();
			form.append("model", MODEL);
			form.append("language", language);
			form.append("file", file, fileName);
			const response = await fetch(FPT_TRANSCRIPTIONS_URL, {
				method: "POST",
				headers: { Authorization: `Bearer ${apiKey}` },
				body: form,
			});
			if (!response.ok) {
				const reason = await errorReason(response);
				throw new SpeechToTextError(
					`FPT STT lỗi HTTP ${response.status}${reason ? `: ${reason}` : ""}`,
				);
			}
			const body: unknown = await response.json().catch(() => undefined);
			if (!isRecord(body) || typeof body.text !== "string") {
				throw new SpeechToTextError("FPT STT trả về response không có text");
			}
			return body.text.trim();
		},
	};
}

/** `audio` in a container the gateway reads; a `SpeechToTextError` for any other format. */
async function readableByGateway(
	audio: Blob,
	transcoder: AudioTranscoder,
): Promise<{ file: Blob; fileName: string }> {
	const mimeType = audio.type.split(";")[0]?.trim().toLowerCase() ?? "";
	switch (mimeType) {
		case "audio/ogg":
			return { file: audio, fileName: "speech.ogg" };
		case "audio/webm":
			return {
				file: await transcoder.webmToOgg(audio),
				fileName: "speech.ogg",
			};
		case "audio/mp4":
			return {
				file: await transcoder.mp4ToWav(audio),
				fileName: "speech.wav",
			};
		default:
			throw new SpeechToTextError(
				`FPT STT không đọc được định dạng "${audio.type || "không rõ"}"`,
			);
	}
}

/** The gateway explains errors as `{ error: { message } }`; anything else is dropped. */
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
