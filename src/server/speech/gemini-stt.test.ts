import { describe, expect, it } from "vitest";
import { createGeminiSpeechToText } from "./gemini-stt";
import { SpeechToTextError } from "./speech-to-text";

const AUDIO_BYTES = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);
const AUDIO_BASE64 = "GkXfow==";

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
	const stt = createGeminiSpeechToText({
		apiKey: "AIza-test",
		modelId: "gemini-3.5-transcribe",
		fetch,
	});
	return { stt, requests };
}

const recording = (type = "audio/webm") => new Blob([AUDIO_BYTES], { type });

const transcriptResponse =
	(...texts: string[]) =>
	() =>
		Response.json({
			candidates: [
				{
					content: {
						parts: texts.map((text) => ({ audioTranscription: { text } })),
					},
					finishReason: "STOP",
				},
			],
		});

async function bodyOf(request: Request) {
	return (await request.json()) as {
		contents: { parts: { inlineData: { mimeType: string; data: string } }[] }[];
		generationConfig: {
			audioTranscriptionConfig: { languageCodes: string[]; mode: string };
		};
	};
}

describe("Gemini Speech-to-Text", () => {
	it("gửi audio inline tới generateContent của model, SMART, ngôn ngữ đã chọn và API key đã cấu hình", async () => {
		const { stt, requests } = setup(transcriptResponse("Chào Lan"));

		await stt.transcribe(recording("audio/webm"), { language: "vi" });

		expect(requests).toHaveLength(1);
		const request = requests[0] as Request;
		expect(request.method).toBe("POST");
		expect(request.url).toBe(
			"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-transcribe:generateContent",
		);
		expect(request.headers.get("x-goog-api-key")).toBe("AIza-test");
		expect(await request.json()).toEqual({
			contents: [
				{
					role: "user",
					parts: [
						{ inlineData: { mimeType: "audio/webm", data: AUDIO_BASE64 } },
					],
				},
			],
			generationConfig: {
				audioTranscriptionConfig: { languageCodes: ["vi"], mode: "SMART" },
			},
		});
	});

	it("trả về lời nói đã nhận ra", async () => {
		const { stt } = setup(transcriptResponse("Đổ xúc xắc giúp mình nha."));

		const text = await stt.transcribe(recording(), { language: "vi" });

		expect(text).toBe("Đổ xúc xắc giúp mình nha.");
	});

	it("nối các phần trả về thành một câu, chấp nhận cả part dạng text thường", async () => {
		const { stt } = setup(() =>
			Response.json({
				candidates: [
					{
						content: {
							parts: [
								{ audioTranscription: { text: "Đổ xúc xắc" } },
								{ text: "giúp mình nha" },
							],
						},
					},
				],
			}),
		);

		const text = await stt.transcribe(recording(), { language: "vi" });

		expect(text).toBe("Đổ xúc xắc giúp mình nha");
	});

	it("không nhận ra gì thì trả chuỗi rỗng", async () => {
		const { stt } = setup(() => Response.json({}));

		const text = await stt.transcribe(recording(), { language: "vi" });

		expect(text).toBe("");
	});

	it("ghi Ogg Opus thì giữ audio/ogg, bỏ phần codecs", async () => {
		const { stt, requests } = setup(transcriptResponse("ok"));

		await stt.transcribe(recording("audio/ogg;codecs=opus"), {
			language: "vi",
		});

		const body = await bodyOf(requests[0] as Request);
		expect(body.contents[0]?.parts[0]?.inlineData.mimeType).toBe("audio/ogg");
	});

	it("iOS ghi audio/mp4 thì gửi dưới nhãn audio/m4a mà Gemini biết", async () => {
		const { stt, requests } = setup(transcriptResponse("ok"));

		await stt.transcribe(recording("audio/mp4"), { language: "vi" });

		const body = await bodyOf(requests[0] as Request);
		expect(body.contents[0]?.parts[0]?.inlineData.mimeType).toBe("audio/m4a");
	});

	it("định dạng lạ thì là SpeechToTextError, không gọi Gemini", async () => {
		const { stt, requests } = setup(transcriptResponse("ok"));

		const failure = stt.transcribe(recording("video/x-msvideo"), {
			language: "vi",
		});

		await expect(failure).rejects.toThrow(SpeechToTextError);
		await expect(failure).rejects.toThrow(/video\/x-msvideo/);
		expect(requests).toHaveLength(0);
	});

	it("mã ngôn ngữ được truyền nguyên vào languageCodes", async () => {
		const { stt, requests } = setup(transcriptResponse("ok"));

		await stt.transcribe(recording(), { language: "en" });

		const body = await bodyOf(requests[0] as Request);
		expect(
			body.generationConfig.audioTranscriptionConfig.languageCodes,
		).toEqual(["en"]);
	});

	it("lỗi HTTP thành SpeechToTextError nêu mã lỗi và lời giải thích của Gemini", async () => {
		const { stt } = setup(() =>
			Response.json(
				{
					error: {
						code: 400,
						status: "INVALID_ARGUMENT",
						message: "API key not valid",
					},
				},
				{ status: 400 },
			),
		);

		const failure = stt.transcribe(recording(), { language: "vi" });

		await expect(failure).rejects.toThrow(SpeechToTextError);
		await expect(failure).rejects.toThrow(/400.*API key not valid/);
		await expect(failure).rejects.not.toThrow(/AIza-test/);
	});

	it("lỗi HTTP không có body JSON vẫn nêu mã lỗi", async () => {
		const { stt } = setup(
			() => new Response("upstream timeout", { status: 504 }),
		);

		await expect(
			stt.transcribe(recording(), { language: "vi" }),
		).rejects.toThrow(/504/);
	});

	it("response không phải JSON hợp lệ thì là SpeechToTextError", async () => {
		const { stt } = setup(() => new Response("<html>", { status: 200 }));

		await expect(
			stt.transcribe(recording(), { language: "vi" }),
		).rejects.toThrow(SpeechToTextError);
	});
});
