import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { anna } from "#/character/anna";
import { createDb } from "#/db";
import { conversations } from "#/db/schema";
import { createBackend, MAX_STEPS_PER_TURN } from "./backend";
import { createSpeechServices } from "./speech/speech-services";
import type { SpeechToText } from "./speech/speech-to-text";
import type { TextToSpeech } from "./speech/text-to-speech";

const mockUsage = {
	inputTokens: {
		total: 1,
		noCache: 1,
		cacheRead: undefined,
		cacheWrite: undefined,
	},
	outputTokens: { total: 1, text: 1, reasoning: undefined },
};

function textStream(text: string) {
	return simulateReadableStream<LanguageModelV4StreamPart>({
		chunks: [
			{ type: "text-start", id: "t" },
			{ type: "text-delta", id: "t", delta: text },
			{ type: "text-end", id: "t" },
			{
				type: "finish",
				finishReason: { unified: "stop", raw: "stop" },
				usage: mockUsage,
			},
		],
	});
}

function toolCallStream(
	toolCallId: string,
	toolName: string,
	input: Record<string, unknown>,
) {
	return simulateReadableStream<LanguageModelV4StreamPart>({
		chunks: [
			{
				type: "tool-call",
				toolCallId,
				toolName,
				input: JSON.stringify(input),
			},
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

function setupBackend(
	model: MockLanguageModelV4,
	options: {
		random?: () => number;
		now?: () => Date;
	} = {},
) {
	let clockMs = Date.UTC(2026, 0, 1, 10, 0, 0);
	const defaultNow = () => {
		clockMs += 1_000;
		return new Date(clockMs);
	};
	const db = createDb(":memory:");
	const stt: SpeechToText = {
		async transcribe() {
			return "";
		},
	};
	const tts: TextToSpeech = {
		async synthesize(text) {
			return new Blob([text], { type: "audio/mpeg" });
		},
	};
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
		db,
		random: options.random ?? (() => 0.5),
		now: options.now ?? defaultNow,
	});
	return { backend, db, model };
}

describe("nền tảng Ván chơi qua seam Backend", () => {
	it("Cuộc trò chuyện chưa bắt đầu ván hoạt động bình thường và trả về match là null", async () => {
		const model = new MockLanguageModelV4({
			doStream: [{ stream: textStream("Chào bạn nha!") }],
		});
		const { backend } = setupBackend(model);

		const created = await backend.createConversation();
		const empty = await backend.getConversation(created.id);
		expect(empty?.match).toBeNull();

		await readAll(
			await backend.sendMessage(created.id, { id: "u1", text: "Chào Lan" }),
		);

		const loaded = await backend.getConversation(created.id);
		expect(loaded?.match).toBeNull();
		expect(loaded?.messages).toHaveLength(2);
	});

	it("start_match khởi tạo Ván chơi với giá trị mặc định và lưu bền vững trong SQLite", async () => {
		let currentTime = Date.UTC(2026, 5, 1, 9, 0, 0);
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Lan Anh", "Hùng"],
					}),
				},
				{ stream: textStream("Ván chơi bắt đầu nha mọi người!") },
			],
		});
		const { backend } = setupBackend(model, {
			now: () => {
				currentTime += 1_000;
				return new Date(currentTime);
			},
		});
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Bắt đầu ván mới gồm Minh, Lan Anh và Hùng",
			}),
		);

		const toolOutputChunk = chunks.find(
			(chunk) =>
				chunk.type === "tool-output-available" &&
				chunk.toolCallId === "c-start",
		);
		expect(toolOutputChunk).toMatchObject({
			type: "tool-output-available",
			toolCallId: "c-start",
			output: {
				ok: true,
				players: ["Minh", "Lan Anh", "Hùng"],
				startingCash: 10,
				durationMinutes: 20,
				snapshot: {
					status: "active",
					durationMinutes: 20,
					timerRunning: true,
					ownedHouseCount: 0,
					totalHouses: 27,
					players: [
						expect.objectContaining({
							name: "Minh",
							tile: 0,
							cash: 10,
							debt: 0,
							houses: 0,
						}),
						expect.objectContaining({
							name: "Lan Anh",
							tile: 0,
							cash: 10,
							debt: 0,
							houses: 0,
						}),
						expect.objectContaining({
							name: "Hùng",
							tile: 0,
							cash: 10,
							debt: 0,
							houses: 0,
						}),
					],
				},
			},
		});

		const loaded = await backend.getConversation(id);
		expect(loaded?.match).toMatchObject({
			status: "active",
			startingCash: 10,
			durationMinutes: 20,
			elapsedMs: 0,
			timerRunning: true,
			properties: {},
			activeSteal: null,
			qaHistory: [],
			rankings: null,
		});
		expect(loaded?.match?.players).toEqual([
			{
				name: "Minh",
				tile: 0,
				cash: 10,
				debt: 0,
				bankrupt: false,
				inSchool: false,
				challengeStreak: 0,
				supportCards: [],
				stuckCard: null,
			},
			{
				name: "Lan Anh",
				tile: 0,
				cash: 10,
				debt: 0,
				bankrupt: false,
				inSchool: false,
				challengeStreak: 0,
				supportCards: [],
				stuckCard: null,
			},
			{
				name: "Hùng",
				tile: 0,
				cash: 10,
				debt: 0,
				bankrupt: false,
				inSchool: false,
				challengeStreak: 0,
				supportCards: [],
				stuckCard: null,
			},
		]);
	});

	it("start_match hỗ trợ tùy chỉnh tiền ban đầu, thời lượng hoặc không giới hạn", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-custom", "start_match", {
						players: ["An", "Bình"],
						startingCash: 15,
						durationMinutes: null,
					}),
				},
				{ stream: textStream("Đã tạo ván không giới hạn thời gian!") },
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Chơi 2 người An và Bình, 15 tỏi, không giới hạn giờ",
			}),
		);

		const loaded = await backend.getConversation(id);
		expect(loaded?.match?.startingCash).toBe(15);
		expect(loaded?.match?.durationMinutes).toBeNull();
		expect(loaded?.match?.players.map((p) => p.cash)).toEqual([15, 15]);
	});

	it("start_match từ chối số người chơi sai luật, trùng tên, tham số sai, hoặc tạo trùng trên cùng Cuộc trò chuyện", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-one", "start_match", {
						players: ["Minh"],
					}),
				},
				{
					stream: toolCallStream("c-seven", "start_match", {
						players: ["A", "B", "C", "D", "E", "F", "G"],
					}),
				},
				{
					stream: toolCallStream("c-dup", "start_match", {
						players: ["Minh", "minh"],
					}),
				},
				{
					stream: toolCallStream("c-bad-cash", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: -5,
					}),
				},
				{
					stream: toolCallStream("c-bad-dur", "start_match", {
						players: ["Minh", "Vy"],
						durationMinutes: 0,
					}),
				},
				{
					stream: toolCallStream("c-ok", "start_match", {
						players: ["Minh", "Vy"],
						durationMinutes: 15,
					}),
				},
				{
					stream: toolCallStream("c-again", "start_match", {
						players: ["An", "Bình"],
					}),
				},
				{ stream: textStream("Ván hiện tại vẫn giữ nguyên nha.") },
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Thử khởi tạo" }),
		);

		const outputById = (toolCallId: string) =>
			chunks.find(
				(chunk) =>
					chunk.type === "tool-output-available" &&
					chunk.toolCallId === toolCallId,
			);

		expect(outputById("c-one")).toMatchObject({ output: { ok: false } });
		expect(outputById("c-seven")).toMatchObject({ output: { ok: false } });
		expect(outputById("c-dup")).toMatchObject({ output: { ok: false } });
		expect(outputById("c-bad-cash")).toMatchObject({ output: { ok: false } });
		expect(outputById("c-bad-dur")).toMatchObject({ output: { ok: false } });
		expect(outputById("c-ok")).toMatchObject({
			output: { ok: true, durationMinutes: 15 },
		});
		expect(outputById("c-again")).toMatchObject({
			output: {
				ok: false,
				snapshot: {
					players: [
						expect.objectContaining({ name: "Minh" }),
						expect.objectContaining({ name: "Vy" }),
					],
				},
			},
		});

		const loaded = await backend.getConversation(id);
		expect(loaded?.match?.players.map((p) => p.name)).toEqual(["Minh", "Vy"]);
	});

	it("get_game_state trả về chưa có Ván chơi trước khi khởi tạo và đủ dữ liệu sau khi khởi tạo", async () => {
		let nowMs = Date.UTC(2026, 5, 1, 12, 0, 0);
		const model = new MockLanguageModelV4({
			doStream: [
				{ stream: toolCallStream("c-read-1", "get_game_state", {}) },
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Hà", "Nam"],
						durationMinutes: 30,
					}),
				},
				{ stream: toolCallStream("c-read-2", "get_game_state", {}) },
				{ stream: textStream("Hiện cả hai đang có 10 tỏi ở Ô Bắt đầu.") },
			],
		});
		const { backend } = setupBackend(model, {
			now: () => {
				nowMs += 5_000;
				return new Date(nowMs);
			},
		});
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Xem trạng thái và bắt đầu",
			}),
		);

		const readBefore = chunks.find(
			(c) => c.type === "tool-output-available" && c.toolCallId === "c-read-1",
		);
		expect(readBefore).toMatchObject({
			output: { ok: true, hasMatch: false, match: null },
		});

		const readAfter = chunks.find(
			(c) => c.type === "tool-output-available" && c.toolCallId === "c-read-2",
		);
		expect(readAfter).toMatchObject({
			output: {
				ok: true,
				hasMatch: true,
				match: {
					status: "active",
					startingCash: 10,
					durationMinutes: 30,
					timerRunning: true,
					elapsedMs: 5_000,
					remainingMs: 30 * 60_000 - 5_000,
					ownedHouseCount: 0,
					totalHouses: 27,
					ownedProperties: [],
					activeSteal: null,
					qaHistory: [],
					players: [
						expect.objectContaining({
							name: "Hà",
							tile: 0,
							tileName: "Ô Bắt đầu",
							cash: 10,
							debt: 0,
							houses: 0,
							ownedTiles: [],
							supportCards: [],
						}),
						expect.objectContaining({
							name: "Nam",
							tile: 0,
							tileName: "Ô Bắt đầu",
							cash: 10,
							debt: 0,
							houses: 0,
							ownedTiles: [],
							supportCards: [],
						}),
					],
				},
			},
		});
	});

	it("hai Cuộc trò chuyện giữ trạng thái Ván chơi độc lập và xóa Cuộc trò chuyện sẽ xóa dây chuyền Ván chơi", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c1", "start_match", {
						players: ["Minh", "Hoa"],
					}),
				},
				{ stream: textStream("Ván 1 sẵn sàng!") },
				{
					stream: toolCallStream("c2", "start_match", {
						players: ["Tuấn", "Khánh", "Chi"],
						startingCash: 12,
					}),
				},
				{ stream: textStream("Ván 2 sẵn sàng!") },
			],
		});
		const { backend, db } = setupBackend(model);
		const first = await backend.createConversation();
		const second = await backend.createConversation();

		await readAll(
			await backend.sendMessage(first.id, { id: "u1", text: "Ván 1" }),
		);
		await readAll(
			await backend.sendMessage(second.id, { id: "u2", text: "Ván 2" }),
		);

		expect(
			(await backend.getConversation(first.id))?.match?.players.map(
				(p) => p.name,
			),
		).toEqual(["Minh", "Hoa"]);
		expect(
			(await backend.getConversation(second.id))?.match?.players.map(
				(p) => p.name,
			),
		).toEqual(["Tuấn", "Khánh", "Chi"]);

		// Deleting a Conversation cascades to its Match row via foreign key.
		await db.delete(conversations).where(eq(conversations.id, first.id));
		expect(await backend.getConversation(first.id)).toBeNull();
		const secondLoaded = await backend.getConversation(second.id);
		expect(secondLoaded?.match?.startingCash).toBe(12);
	});

	it("giới hạn bước gọi tool là 8 và system prompt cùng tiền tố lịch sử giữ bất biến qua nhiều lượt (ADR-0005)", async () => {
		expect(MAX_STEPS_PER_TURN).toBe(8);

		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Lan Anh"],
					}),
				},
				{ stream: textStream("Bắt đầu ván rồi nha!") },
				{ stream: toolCallStream("c-state", "get_game_state", {}) },
				{ stream: textStream("Cả hai bạn đều đang có 10 tỏi.") },
				{ stream: textStream("Chúc hai bạn chơi vui nhé!") },
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Tạo ván Minh và Lan Anh",
			}),
		);
		await readAll(
			await backend.sendMessage(id, {
				id: "u2",
				text: "Giờ mọi người có bao nhiêu tiền?",
			}),
		);
		await readAll(
			await backend.sendMessage(id, {
				id: "u3",
				text: "Cảm ơn Lan!",
			}),
		);

		const turn1Prompt = model.doStreamCalls[0]?.prompt ?? [];
		const turn2Prompt = model.doStreamCalls[2]?.prompt ?? [];
		const turn3Prompt = model.doStreamCalls[4]?.prompt ?? [];

		// System prompt stays 100% static across turns (never embeds live Match state).
		expect(turn1Prompt[0]).toEqual({ role: "system", content: anna.persona });
		expect(turn2Prompt[0]).toEqual({ role: "system", content: anna.persona });
		expect(turn3Prompt[0]).toEqual({ role: "system", content: anna.persona });

		// Every prior turn's prompt prefix (including tool calls and tool outputs) stays byte-for-byte identical.
		expect(turn2Prompt.slice(0, turn1Prompt.length)).toEqual(turn1Prompt);
		expect(turn3Prompt.slice(0, turn2Prompt.length)).toEqual(turn2Prompt);
	});
});
