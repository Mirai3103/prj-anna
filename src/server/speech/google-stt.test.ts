import { describe, expect, it } from "vitest";
import { createGoogleSpeechToText } from "./google-stt";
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
	const stt = createGoogleSpeechToText({
		apiKey: "AIza-test",
		modelId: "latest_short",
		fetch,
	});
	return { stt, requests };
}

const recording = (type = "audio/webm") => new Blob([AUDIO_BYTES], { type });

const transcriptResponse =
	(...transcripts: string[]) =>
	() =>
		Response.json({
			results: transcripts.map((transcript) => ({
				alternatives: [{ transcript, confidence: 0.9 }],
			})),
		});

describe("Google Speech-to-Text", () => {
	it("gửi audio tới speech:recognize v1, với model, tiếng Việt và API key đã cấu hình", async () => {
		const { stt, requests } = setup(transcriptResponse("Chào Lan"));

		await stt.transcribe(recording("audio/webm"), { language: "vi" });

		expect(requests).toHaveLength(1);
		const request = requests[0] as Request;
		expect(request.method).toBe("POST");
		expect(request.url).toBe(
			"https://speech.googleapis.com/v1/speech:recognize",
		);
		expect(request.headers.get("x-goog-api-key")).toBe("AIza-test");
		expect(await request.json()).toEqual({
			config: {
				encoding: "WEBM_OPUS",
				sampleRateHertz: 48000,
				languageCode: "vi-VN",
				enableAutomaticPunctuation: true,
				model: "latest_short",
			},
			audio: { content: AUDIO_BASE64 },
		});
	});

	it("trả về lời nói đã nhận ra", async () => {
		const { stt } = setup(transcriptResponse("Đổ xúc xắc giúp mình nha"));

		const text = await stt.transcribe(recording(), { language: "vi" });

		expect(text).toBe("Đổ xúc xắc giúp mình nha");
	});

	it("nối các đoạn đã nhận ra thành một câu", async () => {
		const { stt } = setup(transcriptResponse("Đổ xúc xắc", "giúp mình nha"));

		const text = await stt.transcribe(recording(), { language: "vi" });

		expect(text).toBe("Đổ xúc xắc giúp mình nha");
	});

	it("không nhận ra gì thì trả chuỗi rỗng", async () => {
		// Google bỏ hẳn `results` khi audio không có lời nào.
		const { stt } = setup(() => Response.json({}));

		const text = await stt.transcribe(recording(), { language: "vi" });

		expect(text).toBe("");
	});

	it("ghi Ogg Opus thì báo OGG_OPUS, cũng với sampleRateHertz (v1 bắt buộc cho mọi định dạng ngoài FLAC/WAV)", async () => {
		const { stt, requests } = setup(transcriptResponse("ok"));

		await stt.transcribe(recording("audio/ogg;codecs=opus"), {
			language: "vi",
		});

		const body = (await (requests[0] as Request).json()) as {
			config: { encoding: string; sampleRateHertz: number };
		};
		expect(body.config.encoding).toBe("OGG_OPUS");
		expect(body.config.sampleRateHertz).toBe(48000);
	});

	it("định dạng Google không đọc được (iOS ghi audio/mp4) thì là SpeechToTextError, không gọi Google", async () => {
		const { stt, requests } = setup(transcriptResponse("ok"));

		const failure = stt.transcribe(recording("audio/mp4"), { language: "vi" });

		await expect(failure).rejects.toThrow(SpeechToTextError);
		await expect(failure).rejects.toThrow(/audio\/mp4/);
		expect(requests).toHaveLength(0);
	});

	it("tiếng Anh thành en-US, mã lạ được giữ nguyên", async () => {
		const { stt, requests } = setup(transcriptResponse("ok"));

		await stt.transcribe(recording(), { language: "en" });
		await stt.transcribe(recording(), { language: "fr-FR" });

		const languages = await Promise.all(
			requests.map(
				async (request) =>
					((await request.json()) as { config: { languageCode: string } })
						.config.languageCode,
			),
		);
		expect(languages).toEqual(["en-US", "fr-FR"]);
	});

	it("lỗi HTTP thành SpeechToTextError nêu mã lỗi và lời giải thích của Google", async () => {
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
