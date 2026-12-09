import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import type { UIMessage } from "ai";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { describe, expect, it } from "vitest";
import { anna } from "#/character/anna";
import { createDb } from "#/db";
import {
	ConversationNotFoundError,
	createBackend,
	MAX_STEPS_PER_TURN,
} from "./backend";
import { createSpeechServices } from "./speech/speech-services";
import type { SpeechToText } from "./speech/speech-to-text";
import type { TextToSpeech } from "./speech/text-to-speech";

/** A Backend on a fresh in-memory database, with a model that streams `replies` in turn. */
function setup(...replies: string[]) {
	return setupWithModel(
		new MockLanguageModelV4({
			doStream: replies.map((reply) => ({ stream: textStream(reply) })),
		}),
	);
}

function setupWithModel(
	model: MockLanguageModelV4,
	random: () => number = Math.random,
) {
	const tts = fakeTextToSpeech();
	const stt = fakeSpeechToText();
	const backend = createBackend({
		model,
		stt: createSpeechServices({
			defaultId: "fake",
			providers: [{ id: "fake", label: "Fake", service: stt }],
		}),
		tts: createSpeechServices({
			defaultId: "fake",
			providers: [{ id: "fake", label: "Fake", service: tts }],
		}),
		db: createDb(":memory:"),
		random,
		now: tickingClock(),
	});
	return { backend, model, stt, tts };
}

/** A TextToSpeech that records what it was asked to read and answers with a fixed clip. */
function fakeTextToSpeech() {
	const spoken: string[] = [];
	const tts: TextToSpeech & { spoken: string[] } = {
		spoken,
		async synthesize(text) {
			spoken.push(text);
			return new Blob([`audio of ${text}`], { type: "audio/mpeg" });
		},
	};
	return tts;
}

/**
 * A SpeechToText that hears `heard` in whatever it is given, and records the language it was
 * asked to listen for.
 */
function fakeSpeechToText() {
	const stt: SpeechToText & { heard: string; languages: string[] } = {
		heard: "",
		languages: [],
		async transcribe(_audio, { language }) {
			stt.languages.push(language);
			return stt.heard;
		},
	};
	return stt;
}

/** A clock that moves forward one second on every reading, so saves never share a timestamp. */
function tickingClock() {
	let time = Date.UTC(2026, 0, 1);
	return () => {
		time += 1000;
		return new Date(time);
	};
}

/** A random source that returns `values` in turn. */
function sequence(...values: number[]) {
	let next = 0;
	return () => {
		const value = values[next++];
		if (value === undefined) throw new Error("random source ran out");
		return value;
	};
}

/** Token usage for every mock model response; the tests never look at it. */
const mockUsage = {
	inputTokens: {
		total: 1,
		noCache: 1,
		cacheRead: undefined,
		cacheWrite: undefined,
	},
	outputTokens: { total: 1, text: 1, reasoning: undefined },
};

/** A model response that streams `text` in two chunks. */
function textStream(text: string) {
	const half = Math.ceil(text.length / 2);
	return simulateReadableStream<LanguageModelV4StreamPart>({
		chunks: [
			{ type: "text-start", id: "t" },
			{ type: "text-delta", id: "t", delta: text.slice(0, half) },
			{ type: "text-delta", id: "t", delta: text.slice(half) },
			{ type: "text-end", id: "t" },
			{
				type: "finish",
				finishReason: { unified: "stop", raw: "stop" },
				usage: mockUsage,
			},
		],
	});
}

/** A model response that only calls `roll_dice`. */
function rollDiceCall(toolCallId: string) {
	return simulateReadableStream<LanguageModelV4StreamPart>({
		chunks: [
			{ type: "tool-call", toolCallId, toolName: "roll_dice", input: "{}" },
			{
				type: "finish",
				finishReason: { unified: "tool-calls", raw: "tool_calls" },
				usage: mockUsage,
			},
		],
	});
}

async function readAll<T>(stream: ReadableStream<T>): Promise<T[]> {
	const chunks: T[] = [];
	for await (const chunk of stream) chunks.push(chunk);
	return chunks;
}

function textOf(message: UIMessage) {
	return message.parts
		.map((part) => (part.type === "text" ? part.text : ""))
		.join("");
}

describe("Cuộc trò chuyện", () => {
	it("tạo mới thì rỗng và lấy lại được theo id", async () => {
		const { backend } = setup();

		const created = await backend.createConversation();
		const loaded = await backend.getConversation(created.id);

		expect(loaded).toMatchObject({ id: created.id, messages: [] });
	});

	it("không tồn tại thì trả về null", async () => {
		const { backend } = setup();

		expect(await backend.getConversation("khong-co")).toBeNull();
	});
});

describe("listConversations", () => {
	it("cuộc được cập nhật gần nhất lên đầu", async () => {
		const { backend } = setup("Chào bạn!");
		const first = await backend.createConversation();
		const second = await backend.createConversation();
		const third = await backend.createConversation();

		await readAll(
			await backend.sendMessage(first.id, { id: "u1", text: "Chào Lan" }),
		);

		const list = await backend.listConversations();
		expect(list.map((c) => c.id)).toEqual([first.id, third.id, second.id]);
	});
});

describe("tiêu đề Cuộc trò chuyện", () => {
	it("chưa có tin nào thì chưa có tiêu đề", async () => {
		const { backend } = setup();
		await backend.createConversation();

		const [conversation] = await backend.listConversations();
		expect(conversation?.title).toBeNull();
	});

	it("lấy từ tin đầu tiên của người chơi", async () => {
		const { backend } = setup("Chào bạn!");
		const { id } = await backend.createConversation();

		await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Chào Lan" }),
		);

		const [conversation] = await backend.listConversations();
		expect(conversation?.title).toBe("Chào Lan");
	});

	it("tin dài thì cắt ngắn trong 50 ký tự, gộp xuống dòng thành khoảng trắng", async () => {
		const { backend } = setup("Ừ!");
		const { id } = await backend.createConversation();

		await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Lan ơi,\nhôm nay mình muốn chơi Cờ Tỷ Phú với cả nhà, bạn làm quản trò nhé",
			}),
		);

		const [conversation] = await backend.listConversations();
		expect(conversation?.title).toBe(
			"Lan ơi, hôm nay mình muốn chơi Cờ Tỷ Phú với cả n…",
		);
	});

	it("tin thứ hai không đổi tiêu đề", async () => {
		const { backend } = setup("Chào bạn!", "Có chứ!");
		const { id } = await backend.createConversation();

		await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Chào Lan" }),
		);
		await readAll(
			await backend.sendMessage(id, { id: "u2", text: "Chơi cờ không?" }),
		);

		const [conversation] = await backend.listConversations();
		expect(conversation?.title).toBe("Chào Lan");
	});
});

describe("sendMessage", () => {
	it("stream câu trả lời của Lan và lưu cả tin người dùng lẫn câu trả lời", async () => {
		const { backend } = setup("Chào bạn nha!");
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Chào Lan" }),
		);

		const streamed = chunks
			.map((chunk) => (chunk.type === "text-delta" ? chunk.delta : ""))
			.join("");
		expect(streamed).toBe("Chào bạn nha!");

		const conversation = await backend.getConversation(id);
		expect(
			conversation?.messages.map((m) => ({ role: m.role, text: textOf(m) })),
		).toEqual([
			{ role: "user", text: "Chào Lan" },
			{ role: "assistant", text: "Chào bạn nha!" },
		]);
		expect(conversation?.messages[0]?.id).toBe("u1");
	});

	it("lượt sau gửi persona của Lan và toàn bộ lịch sử cho model", async () => {
		const { backend, model } = setup("Chào Minh!", "Bạn tên Minh mà.");
		const { id } = await backend.createConversation();

		await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Mình tên Minh" }),
		);
		await readAll(
			await backend.sendMessage(id, { id: "u2", text: "Mình tên gì?" }),
		);

		const prompt = model.doStreamCalls[1]?.prompt.map((message) => ({
			role: message.role,
			text:
				typeof message.content === "string"
					? message.content
					: message.content
							.map((part) => (part.type === "text" ? part.text : ""))
							.join(""),
		}));
		expect(prompt).toEqual([
			{ role: "system", text: anna.persona },
			{ role: "user", text: "Mình tên Minh" },
			{ role: "assistant", text: "Chào Minh!" },
			{ role: "user", text: "Mình tên gì?" },
		]);
	});

	it("LLM lỗi giữa chừng thì báo lỗi và không lưu câu trả lời hỏng", async () => {
		const model = new MockLanguageModelV4({
			doStream: {
				stream: simulateReadableStream<LanguageModelV4StreamPart>({
					chunks: [
						{ type: "text-start", id: "t" },
						{ type: "text-delta", id: "t", delta: "Để mình" },
						{ type: "error", error: new Error("provider sập") },
					],
				}),
			},
		});
		const { backend } = setupWithModel(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Chào Lan" }),
		);

		expect(chunks.some((chunk) => chunk.type === "error")).toBe(true);
		const conversation = await backend.getConversation(id);
		expect(conversation?.messages.map((m) => m.role)).toEqual(["user"]);
	});

	it("gửi lại sau lỗi thì không nhân đôi tin người dùng", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: simulateReadableStream<LanguageModelV4StreamPart>({
						chunks: [{ type: "error", error: new Error("timeout") }],
					}),
				},
				{ stream: textStream("Chào bạn!") },
			],
		});
		const { backend } = setupWithModel(model);
		const { id } = await backend.createConversation();

		await readAll(await backend.sendMessage(id, { id: "u1", text: "Chào" }));
		await readAll(await backend.sendMessage(id, { id: "u1", text: "Chào" }));

		const conversation = await backend.getConversation(id);
		expect(
			conversation?.messages.map((m) => ({ role: m.role, text: textOf(m) })),
		).toEqual([
			{ role: "user", text: "Chào" },
			{ role: "assistant", text: "Chào bạn!" },
		]);
	});

	it("Cuộc trò chuyện không tồn tại thì báo lỗi", async () => {
		const { backend } = setup("x");

		await expect(
			backend.sendMessage("khong-co", { id: "u1", text: "Chào" }),
		).rejects.toThrow(ConversationNotFoundError);
	});
});

describe("roll_dice", () => {
	it("model gọi roll_dice thì tool đổ 2 viên bằng nguồn ngẫu nhiên inject, kết quả được lưu", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{ stream: rollDiceCall("c1") },
				{ stream: textStream("Ra 1 với 6, tổng 7 nha!") },
			],
		});
		// 0 → mặt 1, 0.99 → mặt 6.
		const { backend } = setupWithModel(model, sequence(0, 0.99));
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Đổ xúc xắc giùm" }),
		);

		expect(chunks).toContainEqual(
			expect.objectContaining({
				type: "tool-output-available",
				toolCallId: "c1",
				output: { dice: [1, 6], total: 7 },
			}),
		);

		const reply = (await backend.getConversation(id))?.messages[1];
		expect(reply?.role).toBe("assistant");
		expect(reply?.parts).toContainEqual(
			expect.objectContaining({
				type: "tool-roll_dice",
				toolCallId: "c1",
				state: "output-available",
				output: { dice: [1, 6], total: 7 },
			}),
		);
		expect(reply && textOf(reply)).toBe("Ra 1 với 6, tổng 7 nha!");
	});

	it("lượt sau model vẫn thấy lần đổ cũ trong lịch sử", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{ stream: rollDiceCall("c1") },
				{ stream: textStream("Ra 3 với 4, tổng 7!") },
				{ stream: textStream("Lúc nãy bạn được 7.") },
			],
		});
		// 0.4 → mặt 3, 0.5 → mặt 4.
		const { backend } = setupWithModel(model, sequence(0.4, 0.5));
		const { id } = await backend.createConversation();

		await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Đổ xúc xắc giùm" }),
		);
		await readAll(
			await backend.sendMessage(id, {
				id: "u2",
				text: "Lúc nãy tôi đổ được mấy?",
			}),
		);

		const prompt = model.doStreamCalls[2]?.prompt ?? [];
		const parts: unknown[] = prompt.flatMap((message) =>
			typeof message.content === "string" ? [] : [...message.content],
		);
		expect(parts).toContainEqual(
			expect.objectContaining({
				type: "tool-call",
				toolCallId: "c1",
				toolName: "roll_dice",
			}),
		);
		expect(parts).toContainEqual(
			expect.objectContaining({
				type: "tool-result",
				toolCallId: "c1",
				output: { type: "json", value: { dice: [3, 4], total: 7 } },
			}),
		);
	});

	it("model cứ gọi tool mãi thì lượt dừng ở giới hạn bước và vẫn lưu", async () => {
		let call = 0;
		const model = new MockLanguageModelV4({
			doStream: async () => ({ stream: rollDiceCall(`c${++call}`) }),
		});
		const { backend } = setupWithModel(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Đổ xúc xắc giùm" }),
		);

		expect(model.doStreamCalls).toHaveLength(MAX_STEPS_PER_TURN);
		expect(chunks.at(-1)?.type).toBe("finish");
		const reply = (await backend.getConversation(id))?.messages[1];
		expect(
			reply?.parts.filter((part) => part.type === "tool-roll_dice"),
		).toHaveLength(MAX_STEPS_PER_TURN);
	});
});

describe("speak", () => {
	it("đưa câu trả lời cho TTS và trả về audio của nó", async () => {
		const { backend, tts } = setup();

		const audio = await backend.speak("Chào bạn nha!");

		expect(tts.spoken).toEqual(["Chào bạn nha!"]);
		expect(audio?.type).toBe("audio/mpeg");
		expect(await audio?.text()).toBe("audio of Chào bạn nha!");
	});

	it.each([
		[
			"in đậm, in nghiêng",
			"**Chào** bạn _nha_, *vui* __lắm__!",
			"Chào bạn nha, vui lắm!",
		],
		[
			"tiêu đề",
			"## Luật chơi\nAi đổ cao nhất đi trước.",
			"Luật chơi\nAi đổ cao nhất đi trước.",
		],
		[
			"gạch đầu dòng",
			"Cần có:\n- bàn cờ\n* xúc xắc\n+ tiền",
			"Cần có:\nbàn cờ\nxúc xắc\ntiền",
		],
		[
			"liên kết và ảnh",
			"Xem [luật](https://luat.vn) và ![bàn cờ](a.png) nhé",
			"Xem luật và bàn cờ nhé",
		],
		[
			"code",
			"Gõ `đổ` là được.\n```\nroll_dice()\n```",
			"Gõ đổ là được.\nroll_dice()",
		],
		["trích dẫn, kẻ ngang", "> Câu cũ\n\n---\n\nCâu mới", "Câu cũ\nCâu mới"],
		[
			"chữ gạch ngang thì bỏ luôn, không đọc",
			"Tổng là ~~6~~ 7 nha",
			"Tổng là 7 nha",
		],
		[
			"dấu * trong phép nhân không phải in nghiêng",
			"Ra 2*3 nè, *thật* đó",
			"Ra 2*3 nè, thật đó",
		],
		// Replies are read one sentence at a time, so a styled run can be cut in two.
		["đầu in đậm bị cắt rời", "**Câu một.", "Câu một."],
		["cuối in đậm bị cắt rời", "Câu hai.**", "Câu hai."],
		["dấu in nghiêng, code lẻ", "_Nhẹ thôi, `đổ", "Nhẹ thôi, đổ"],
		["dấu _ trong tên vẫn giữ", "Gọi roll_dice nhé", "Gọi roll_dice nhé"],
		["dấu lẻ trước dấu câu", "Câu hai**.", "Câu hai."],
		["dấu lẻ sau dấu mở ngoặc", "(_ừ đó)", "(ừ đó)"],
	])("lọc markdown (%s) trước khi đưa cho TTS", async (_, reply, spoken) => {
		const { backend, tts } = setup();

		await backend.speak(reply);

		expect(tts.spoken).toEqual([spoken]);
	});

	it("không còn chữ nào để đọc thì không gọi TTS và trả về null", async () => {
		const { backend, tts } = setup();

		const audio = await backend.speak("  \n---\n**  **\n");

		expect(audio).toBeNull();
		expect(tts.spoken).toEqual([]);
	});
});

describe("transcribe", () => {
	const recording = () => new Blob(["webm"], { type: "audio/webm" });

	it("trả về lời người chơi nói, đã trim, nghe bằng tiếng Việt", async () => {
		const { backend, stt } = setup();
		stt.heard = "  Chào Lan, đổ xúc xắc nha \n";

		const text = await backend.transcribe(recording());

		expect(text).toBe("Chào Lan, đổ xúc xắc nha");
		expect(stt.languages).toEqual(["vi"]);
	});

	it("trả về chuỗi rỗng khi không nghe được lời nào", async () => {
		const { backend, stt } = setup();
		stt.heard = " ";

		expect(await backend.transcribe(recording())).toBe("");
	});
});

describe("chọn provider giọng nói", () => {
	/** Hai provider cho mỗi loại; `second` là cái người chơi chọn thay mặc định. */
	function setupTwoProviders() {
		const heardBy: string[] = [];
		const spokenBy: string[] = [];
		const sttOf = (id: string): SpeechToText => ({
			async transcribe() {
				heardBy.push(id);
				return id;
			},
		});
		const ttsOf = (id: string): TextToSpeech => ({
			async synthesize() {
				spokenBy.push(id);
				return new Blob([id], { type: "audio/mpeg" });
			},
		});
		const backend = createBackend({
			model: new MockLanguageModelV4({ doStream: [] }),
			stt: createSpeechServices({
				defaultId: "first",
				providers: [
					{ id: "first", label: "First", service: sttOf("first") },
					{ id: "second", label: "Second", service: sttOf("second") },
					{ id: "third", label: "Third", service: null },
				],
			}),
			tts: createSpeechServices({
				defaultId: "first",
				providers: [
					{ id: "first", label: "First", service: ttsOf("first") },
					{ id: "second", label: "Second", service: ttsOf("second") },
				],
			}),
			db: createDb(":memory:"),
			random: Math.random,
			now: tickingClock(),
		});
		return { backend, heardBy, spokenBy };
	}

	const recording = () => new Blob(["webm"], { type: "audio/webm" });

	it("nghe bằng provider người chơi chọn, không chọn thì dùng mặc định", async () => {
		const { backend, heardBy } = setupTwoProviders();

		await backend.transcribe(recording(), "second");
		await backend.transcribe(recording());

		expect(heardBy).toEqual(["second", "first"]);
	});

	it("đọc bằng provider người chơi chọn", async () => {
		const { backend, spokenBy } = setupTwoProviders();

		await backend.speak("Chào bạn", "second");
		await backend.speak("Chào bạn");

		expect(spokenBy).toEqual(["second", "first"]);
	});

	it("provider lạ hoặc chưa cấu hình thì dùng mặc định", async () => {
		const { backend, heardBy, spokenBy } = setupTwoProviders();

		await backend.transcribe(recording(), "third");
		await backend.transcribe(recording(), "nope");
		await backend.speak("Chào bạn", "nope");

		expect(heardBy).toEqual(["first", "first"]);
		expect(spokenBy).toEqual(["first"]);
	});

	it("báo cho giao diện các provider có thể chọn và cái mặc định", () => {
		const { backend } = setupTwoProviders();

		expect(backend.speechSettings()).toEqual({
			stt: {
				defaultId: "first",
				options: [
					{ id: "first", label: "First", available: true },
					{ id: "second", label: "Second", available: true },
					{ id: "third", label: "Third", available: false },
				],
			},
			tts: {
				defaultId: "first",
				options: [
					{ id: "first", label: "First", available: true },
					{ id: "second", label: "Second", available: true },
				],
			},
		});
	});
});
