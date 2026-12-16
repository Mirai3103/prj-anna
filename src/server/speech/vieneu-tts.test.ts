import { describe, expect, it } from "vitest";
import { TextToSpeechError } from "./text-to-speech";
import { createVieNeuTextToSpeech } from "./vieneu-tts";

const WAV_BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46]);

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
	const tts = createVieNeuTextToSpeech({
		apiKey: "vn_sk_test",
		voiceId: "nho-ngot-ngao",
		fetch,
	});
	return { tts, requests };
}

const audioResponse = () =>
	new Response(WAV_BYTES, {
		headers: { "Content-Type": "application/octet-stream" },
	});

describe("VieNeu TTS", () => {
	it("gửi text tới endpoint speech tương thích OpenAI, với voice, engine v4 và API key", async () => {
		const { tts, requests } = setup(audioResponse);

		await tts.synthesize("Chào bạn nha!");

		expect(requests).toHaveLength(1);
		const request = requests[0] as Request;
		expect(request.method).toBe("POST");
		expect(request.url).toBe("https://api.vieneu.io/api/v1/audio/speech");
		expect(request.headers.get("authorization")).toBe("Bearer vn_sk_test");
		expect(await request.json()).toMatchObject({
			model: "vieneu-v4",
			input: "Chào bạn nha!",
			voice: "nho-ngot-ngao",
			response_format: "wav",
		});
	});

	it("dùng giọng tiếng Anh mặc định là emily khi ngôn ngữ là en, và cho phép cấu hình giọng Anh riêng", async () => {
		const { tts, requests } = setup(audioResponse);

		await tts.synthesize("Hello players!", { language: "en" });
		expect(await (requests[0] as Request).json()).toMatchObject({
			voice: "emily",
			input: "Hello players!",
		});

		const custom = fakeFetch(audioResponse);
		const customTts = createVieNeuTextToSpeech({
			apiKey: "vn_sk_test",
			voiceId: "nho-ngot-ngao",
			englishVoiceId: "aria",
			fetch: custom.fetch,
		});
		await customTts.synthesize("Welcome!", { language: "en" });
		await customTts.synthesize("Xin chào!", { language: "vi" });

		expect(await (custom.requests[0] as Request).json()).toMatchObject({
			voice: "aria",
		});
		expect(await (custom.requests[1] as Request).json()).toMatchObject({
			voice: "nho-ngot-ngao",
		});
	});

	it("trả về audio nhận được, gắn loại audio/wav", async () => {
		const { tts } = setup(audioResponse);

		const audio = await tts.synthesize("Chào bạn nha!");

		expect(audio.type).toBe("audio/wav");
		expect(new Uint8Array(await audio.arrayBuffer())).toEqual(WAV_BYTES);
	});

	it("lỗi HTTP thành TextToSpeechError nêu mã lỗi và lời giải thích của VieNeu", async () => {
		const { tts } = setup(() =>
			Response.json(
				{
					error: {
						message: "Invalid API key",
						type: "authentication_error",
					},
				},
				{ status: 401 },
			),
		);

		const failure = tts.synthesize("Chào bạn nha!");

		await expect(failure).rejects.toThrow(TextToSpeechError);
		await expect(failure).rejects.toThrow(/401.*Invalid API key/);
		await expect(failure).rejects.not.toThrow(/vn_sk_test/);
	});

	it("lỗi HTTP không có body JSON vẫn nêu mã lỗi", async () => {
		const { tts } = setup(
			() => new Response("upstream timeout", { status: 504 }),
		);

		await expect(tts.synthesize("Chào")).rejects.toThrow(/504/);
	});
});
