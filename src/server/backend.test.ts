import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import type { UIMessage } from "ai";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { describe, expect, it } from "vitest";
import { anna } from "#/character/anna";
import { createDb } from "#/db";
import { ConversationNotFoundError, createBackend } from "./backend";

/** A Backend on a fresh in-memory database, with a model that streams `replies` in turn. */
function setup(...replies: string[]) {
	return setupWithModel(
		new MockLanguageModelV4({
			doStream: replies.map((reply) => ({ stream: textStream(reply) })),
		}),
	);
}

function setupWithModel(model: MockLanguageModelV4) {
	const backend = createBackend({ model, db: createDb(":memory:") });
	return { backend, model };
}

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
				usage: {
					inputTokens: {
						total: 1,
						noCache: 1,
						cacheRead: undefined,
						cacheWrite: undefined,
					},
					outputTokens: { total: 1, text: 1, reasoning: undefined },
				},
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

describe("sendMessage", () => {
	it("stream câu trả lời của Anna và lưu cả tin người dùng lẫn câu trả lời", async () => {
		const { backend } = setup("Chào bạn nha!");
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Chào Anna" }),
		);

		const streamed = chunks
			.map((chunk) => (chunk.type === "text-delta" ? chunk.delta : ""))
			.join("");
		expect(streamed).toBe("Chào bạn nha!");

		const conversation = await backend.getConversation(id);
		expect(
			conversation?.messages.map((m) => ({ role: m.role, text: textOf(m) })),
		).toEqual([
			{ role: "user", text: "Chào Anna" },
			{ role: "assistant", text: "Chào bạn nha!" },
		]);
		expect(conversation?.messages[0]?.id).toBe("u1");
	});

	it("lượt sau gửi persona của Anna và toàn bộ lịch sử cho model", async () => {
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
			await backend.sendMessage(id, { id: "u1", text: "Chào Anna" }),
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
