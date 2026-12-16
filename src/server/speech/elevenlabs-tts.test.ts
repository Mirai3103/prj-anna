import { describe, expect, it } from "vitest";
import { createElevenLabsTextToSpeech } from "./elevenlabs-tts";
import { TextToSpeechError } from "./text-to-speech";

const MP3_BYTES = new Uint8Array([0xff, 0xfb, 0x90, 0x44]);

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
	const tts = createElevenLabsTextToSpeech({
		apiKey: "sk-test",
		voiceId: "voice-123",
		modelId: "eleven_flash_v2_5",
		fetch,
	});
	return { tts, requests };
}

const audioResponse = () =>
	new Response(MP3_BYTES, { headers: { "Content-Type": "audio/mpeg" } });

describe("ElevenLabs TTS", () => {
	it("gửi text tới endpoint text-to-speech của voice, với model và API key đã cấu hình", async () => {
		const { tts, requests } = setup(audioResponse);

		await tts.synthesize("Chào bạn nha!");

		expect(requests).toHaveLength(1);
		const request = requests[0] as Request;
		const url = new URL(request.url);
		expect(request.method).toBe("POST");
		expect(`${url.origin}${url.pathname}`).toBe(
			"https://api.elevenlabs.io/v1/text-to-speech/voice-123",
		);
		expect(request.headers.get("xi-api-key")).toBe("sk-test");
		expect(await request.json()).toMatchObject({
			text: "Chào bạn nha!",
			model_id: "eleven_flash_v2_5",
		});
	});

	it("gửi language_code cho model flash/turbo v2.5 và bỏ qua với multilingual v2", async () => {
		const { tts, requests } = setup(audioResponse);

		await tts.synthesize("Hello players!", { language: "en" });
		expect(await (requests[0] as Request).json()).toEqual({
			text: "Hello players!",
			model_id: "eleven_flash_v2_5",
			language_code: "en",
		});

		const multi = fakeFetch(audioResponse);
		const multiTts = createElevenLabsTextToSpeech({
			apiKey: "sk-test",
			voiceId: "voice-123",
			modelId: "eleven_multilingual_v2",
			fetch: multi.fetch,
		});
		await multiTts.synthesize("Hello players!", { language: "en" });
		expect(await (multi.requests[0] as Request).json()).toEqual({
			text: "Hello players!",
			model_id: "eleven_multilingual_v2",
		});
	});

	it("trả về audio nhận được, kèm loại audio", async () => {
		const { tts } = setup(audioResponse);

		const audio = await tts.synthesize("Chào bạn nha!");

		expect(audio.type).toBe("audio/mpeg");
		expect(new Uint8Array(await audio.arrayBuffer())).toEqual(MP3_BYTES);
	});

	it("lỗi HTTP thành TextToSpeechError nêu mã lỗi và lời giải thích của ElevenLabs", async () => {
		const { tts } = setup(() =>
			Response.json(
				{ detail: { status: "invalid_api_key", message: "Invalid API key" } },
				{ status: 401 },
			),
		);

		const failure = tts.synthesize("Chào bạn nha!");

		await expect(failure).rejects.toThrow(TextToSpeechError);
		await expect(failure).rejects.toThrow(/401.*Invalid API key/);
		await expect(failure).rejects.not.toThrow(/sk-test/);
	});

	it("lỗi HTTP không có body JSON vẫn nêu mã lỗi", async () => {
		const { tts } = setup(
			() => new Response("upstream timeout", { status: 504 }),
		);

		await expect(tts.synthesize("Chào")).rejects.toThrow(/504/);
	});
});
