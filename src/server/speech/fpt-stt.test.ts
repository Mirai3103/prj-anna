import { describe, expect, it } from "vitest";
import type { AudioTranscoder } from "./ffmpeg-audio";
import { createFptSpeechToText } from "./fpt-stt";
import { SpeechToTextError } from "./speech-to-text";

const AUDIO_BYTES = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);
const OGG_BYTES = new Uint8Array([0x4f, 0x67, 0x67, 0x53]);
const WAV_BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46]);

/** A transcoder that records what it was given and answers with fixed bytes. */
function fakeTranscoder() {
	const calls: string[] = [];
	const transcoder: AudioTranscoder = {
		async webmToOgg() {
			calls.push("webmToOgg");
			return new Blob([OGG_BYTES], { type: "audio/ogg" });
		},
		async mp4ToWav() {
			calls.push("mp4ToWav");
			return new Blob([WAV_BYTES], { type: "audio/wav" });
		},
	};
	return { transcoder, calls };
}

function setup(response: () => Response, transcoder?: AudioTranscoder) {
	const requests: Request[] = [];
	const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
		requests.push(new Request(input, init));
		return response();
	};
	const fake = fakeTranscoder();
	const stt = createFptSpeechToText({
		apiKey: "sk-test",
		fetch,
		transcoder: transcoder ?? fake.transcoder,
	});
	return { stt, requests, calls: fake.calls };
}

const recording = (type = "audio/ogg") => new Blob([AUDIO_BYTES], { type });

const transcriptResponse = (text: string) => () =>
	Response.json({ text, usage: null, duration: 3.04, language: "vi" });

describe("FPT Speech-to-Text", () => {
	it("gửi multipart tới /audio/transcriptions với model MAI-Transcribe-1.5, language và API key", async () => {
		const { stt, requests } = setup(transcriptResponse("Chào Lan"));

		await stt.transcribe(recording("audio/ogg"), { language: "vi" });

		expect(requests).toHaveLength(1);
		const request = requests[0] as Request;
		expect(request.method).toBe("POST");
		expect(request.url).toBe(
			"https://aiportalapi.stu-platform.live/jpe/audio/transcriptions",
		);
		expect(request.headers.get("authorization")).toBe("Bearer sk-test");
		const form = await request.formData();
		expect(form.get("model")).toBe("MAI-Transcribe-1.5");
		expect(form.get("language")).toBe("vi");
		expect([...form.keys()].sort()).toEqual(["file", "language", "model"]);
		const file = form.get("file") as File;
		expect(file.name).toBe("speech.ogg");
		expect(new Uint8Array(await file.arrayBuffer())).toEqual(AUDIO_BYTES);
	});

	it("trả về text của response, đã cắt khoảng trắng", async () => {
		const { stt } = setup(transcriptResponse("  Chào Lan \n"));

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

	it("gửi thẳng Ogg, không qua ffmpeg", async () => {
		const { stt, calls } = setup(transcriptResponse("ok"));

		await stt.transcribe(recording("audio/ogg;codecs=opus"), {
			language: "vi",
		});

		expect(calls).toEqual([]);
	});

	it("đổi WebM sang Ogg trước khi gửi", async () => {
		const { stt, requests, calls } = setup(transcriptResponse("ok"));

		await stt.transcribe(recording("audio/webm;codecs=opus"), {
			language: "vi",
		});

		expect(calls).toEqual(["webmToOgg"]);
		const file = (await (requests[0] as Request).formData()).get(
			"file",
		) as File;
		expect(file.name).toBe("speech.ogg");
		expect(new Uint8Array(await file.arrayBuffer())).toEqual(OGG_BYTES);
	});

	it("đổi MP4 của Safari sang WAV trước khi gửi", async () => {
		const { stt, requests, calls } = setup(transcriptResponse("ok"));

		await stt.transcribe(recording("Audio/MP4;codecs=mp4a.40.2"), {
			language: "vi",
		});

		expect(calls).toEqual(["mp4ToWav"]);
		const file = (await (requests[0] as Request).formData()).get(
			"file",
		) as File;
		expect(file.name).toBe("speech.wav");
		expect(new Uint8Array(await file.arrayBuffer())).toEqual(WAV_BYTES);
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

	it("không gọi API khi ffmpeg lỗi", async () => {
		const failing: AudioTranscoder = {
			async webmToOgg() {
				throw new SpeechToTextError("Server chưa cài ffmpeg");
			},
			async mp4ToWav() {
				throw new SpeechToTextError("Server chưa cài ffmpeg");
			},
		};
		const { stt, requests } = setup(transcriptResponse("ok"), failing);

		await expect(
			stt.transcribe(recording("audio/webm"), { language: "vi" }),
		).rejects.toThrow("Server chưa cài ffmpeg");
		expect(requests).toHaveLength(0);
	});

	it("ném SpeechToTextError kèm mã HTTP và message của gateway khi API từ chối", async () => {
		const { stt } = setup(() =>
			Response.json(
				{
					error: {
						message: "Authentication Error, Invalid proxy server token",
					},
				},
				{ status: 401 },
			),
		);

		const error = await stt
			.transcribe(recording(), { language: "vi" })
			.catch((e: unknown) => e);

		expect(error).toBeInstanceOf(SpeechToTextError);
		expect((error as Error).message).toBe(
			"FPT STT lỗi HTTP 401: Authentication Error, Invalid proxy server token",
		);
	});

	it("vẫn báo mã HTTP khi body lỗi không đọc được", async () => {
		const { stt } = setup(() => new Response("oops", { status: 502 }));

		await expect(
			stt.transcribe(recording(), { language: "vi" }),
		).rejects.toThrow("FPT STT lỗi HTTP 502");
	});

	it("ném SpeechToTextError khi response không có text", async () => {
		const { stt } = setup(() => Response.json({ duration: 1 }));

		await expect(
			stt.transcribe(recording(), { language: "vi" }),
		).rejects.toThrow(SpeechToTextError);
	});
});
