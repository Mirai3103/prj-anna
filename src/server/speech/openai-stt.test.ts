import { describe, expect, it } from "vitest";
import { createOpenAISpeechToText } from "./openai-stt";
import { SpeechToTextError } from "./speech-to-text";

const AUDIO_BYTES = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);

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
	const stt = createOpenAISpeechToText({ apiKey: "sk-test", fetch });
	return { stt, requests };
}

const recording = (type = "audio/webm") => new Blob([AUDIO_BYTES], { type });

const transcriptResponse = (text: string) => () =>
	Response.json({ text, languages: [{ code: "vi" }] });

describe("OpenAI Speech-to-Text", () => {
	it("gửi multipart tới /audio/transcriptions với model gpt-transcribe, languages và API key", async () => {
		const { stt, requests } = setup(transcriptResponse("Chào Lan"));

		await stt.transcribe(recording("audio/webm"), { language: "vi" });

		expect(requests).toHaveLength(1);
		const request = requests[0] as Request;
		expect(request.method).toBe("POST");
		expect(request.url).toBe("https://api.openai.com/v1/audio/transcriptions");
		expect(request.headers.get("authorization")).toBe("Bearer sk-test");
		const form = await request.formData();
		expect(form.get("model")).toBe("gpt-transcribe");
		expect(form.getAll("languages[]")).toEqual(["vi"]);
		expect([...form.keys()].sort()).toEqual(["file", "languages[]", "model"]);
		const file = form.get("file") as File;
		expect(file.name).toBe("speech.webm");
		expect(new Uint8Array(await file.arrayBuffer())).toEqual(AUDIO_BYTES);
	});

	it("trả về text của response", async () => {
		const { stt } = setup(transcriptResponse("Chào Lan"));

		await expect(stt.transcribe(recording(), { language: "vi" })).resolves.toBe(
			"Chào Lan",
		);
	});

	it("trả chuỗi rỗng khi không nhận ra gì", async () => {
		const { stt } = setup(transcriptResponse(""));

		await expect(stt.transcribe(recording(), { language: "vi" })).resolves.toBe(
			"",
		);
	});

	it.each([
		["audio/webm", "speech.webm"],
		["audio/webm;codecs=opus", "speech.webm"],
		["audio/ogg;codecs=opus", "speech.ogg"],
		["audio/mp4", "speech.mp4"],
		["Audio/MP4;codecs=mp4a.40.2", "speech.mp4"],
	])("đặt tên file theo định dạng %s thành %s", async (type, name) => {
		const { stt, requests } = setup(transcriptResponse("ok"));

		await stt.transcribe(recording(type), { language: "vi" });

		const form = await (requests[0] as Request).formData();
		expect((form.get("file") as File).name).toBe(name);
	});

	it.each([
		"audio/wav",
		"",
	])('ném SpeechToTextError mà không gọi API khi định dạng là "%s"', async (type) => {
		const { stt, requests } = setup(transcriptResponse("ok"));

		await expect(
			stt.transcribe(recording(type), { language: "vi" }),
		).rejects.toThrow(SpeechToTextError);
		expect(requests).toHaveLength(0);
	});

	it("ném SpeechToTextError kèm mã HTTP và message của OpenAI khi API từ chối", async () => {
		const { stt } = setup(() =>
			Response.json(
				{ error: { message: "Incorrect API key provided" } },
				{ status: 401 },
			),
		);

		const error = await stt
			.transcribe(recording(), { language: "vi" })
			.catch((e: unknown) => e);

		expect(error).toBeInstanceOf(SpeechToTextError);
		expect((error as Error).message).toBe(
			"OpenAI STT lỗi HTTP 401: Incorrect API key provided",
		);
	});

	it("vẫn báo mã HTTP khi body lỗi không đọc được", async () => {
		const { stt } = setup(() => new Response("oops", { status: 502 }));

		await expect(
			stt.transcribe(recording(), { language: "vi" }),
		).rejects.toThrow("OpenAI STT lỗi HTTP 502");
	});

	it("ném SpeechToTextError khi response không có text", async () => {
		const { stt } = setup(() => Response.json({ languages: [] }));

		await expect(
			stt.transcribe(recording(), { language: "vi" }),
		).rejects.toThrow(SpeechToTextError);
	});
});
