import { describe, expect, it } from "vitest";
import { createElevenLabsSpeechToText } from "./elevenlabs-stt";
import { SpeechToTextError } from "./speech-to-text";

const WEBM_BYTES = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);

/** A `fetch` that records each request and answers with `response`. */
function fakeFetch(response: () => Response) {
	const requests: Request[] = [];
	const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
		requests.push(new Request(input, init));
		return response();
	};
	return { fetch, requests };
}

function setup(response: () => Response) {
	const { fetch, requests } = fakeFetch(response);
	const stt = createElevenLabsSpeechToText({
		apiKey: "sk-test",
		modelId: "scribe_v1",
		fetch,
	});
	return { stt, requests };
}

const recording = () => new Blob([WEBM_BYTES], { type: "audio/webm" });

const transcriptResponse = (text: string) => () =>
	Response.json({ language_code: "vie", text, words: [] });

describe("ElevenLabs Scribe STT", () => {
	it("gửi audio tới endpoint speech-to-text, với model, tiếng Việt và API key đã cấu hình", async () => {
		const { stt, requests } = setup(transcriptResponse("Chào Anna"));

		await stt.transcribe(recording(), { language: "vi" });

		expect(requests).toHaveLength(1);
		const request = requests[0] as Request;
		expect(request.method).toBe("POST");
		expect(request.url).toBe("https://api.elevenlabs.io/v1/speech-to-text");
		expect(request.headers.get("xi-api-key")).toBe("sk-test");
		const form = await request.formData();
		expect(form.get("model_id")).toBe("scribe_v1");
		expect(form.get("language_code")).toBe("vi");
		const file = form.get("file");
		expect(file).toBeInstanceOf(Blob);
		expect(new Uint8Array(await (file as Blob).arrayBuffer())).toEqual(
			WEBM_BYTES,
		);
	});

	it("trả về lời nói đã nhận ra", async () => {
		const { stt } = setup(transcriptResponse("Đổ xúc xắc giúp mình nha"));

		const text = await stt.transcribe(recording(), { language: "vi" });

		expect(text).toBe("Đổ xúc xắc giúp mình nha");
	});

	it("lỗi HTTP thành SpeechToTextError nêu mã lỗi và lời giải thích của ElevenLabs", async () => {
		const { stt } = setup(() =>
			Response.json(
				{ detail: { status: "invalid_api_key", message: "Invalid API key" } },
				{ status: 401 },
			),
		);

		const failure = stt.transcribe(recording(), { language: "vi" });

		await expect(failure).rejects.toThrow(SpeechToTextError);
		await expect(failure).rejects.toThrow(/401.*Invalid API key/);
		await expect(failure).rejects.not.toThrow(/sk-test/);
	});

	it("lỗi HTTP không có body JSON vẫn nêu mã lỗi", async () => {
		const { stt } = setup(
			() => new Response("upstream timeout", { status: 504 }),
		);

		await expect(
			stt.transcribe(recording(), { language: "vi" }),
		).rejects.toThrow(/504/);
	});

	it("response không có text thì là SpeechToTextError", async () => {
		const { stt } = setup(() => Response.json({ language_code: "vie" }));

		await expect(
			stt.transcribe(recording(), { language: "vi" }),
		).rejects.toThrow(SpeechToTextError);
	});
});
