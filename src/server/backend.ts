import {
	convertToModelMessages,
	isStepCount,
	type LanguageModel,
	streamText,
	toUIMessageStream,
	type UIMessageChunk,
} from "ai";
import { asc, eq, sql } from "drizzle-orm";
import { anna } from "#/character/anna";
import type { Db } from "#/db";
import { conversations, messages } from "#/db/schema";
import { type AnnaUIMessage, createAnnaTools } from "./anna-tools";

export interface BackendDeps {
	model: LanguageModel;
	db: Db;
	/** Randomness for tools such as `roll_dice`, in [0, 1) like `Math.random`. */
	random: () => number;
}

/** Most model calls in one turn: tool calls plus the final answer. Stops a model that never stops calling tools. */
export const MAX_STEPS_PER_TURN = 5;

export type ConversationSummary = typeof conversations.$inferSelect;

export interface Conversation extends ConversationSummary {
	/** Every message, oldest first, as AI SDK UI messages with all their parts (text, tool calls…). */
	messages: AnnaUIMessage[];
}

/** What the player typed. `id` is the client's message id, reused when a failed reply is resent. */
export interface PlayerMessage {
	id: string;
	text: string;
}

export class ConversationNotFoundError extends Error {
	constructor(id: string) {
		super(`Không tìm thấy Cuộc trò chuyện ${id}`);
		this.name = "ConversationNotFoundError";
	}
}

/**
 * Backend: all server-side logic. Routes and server functions are thin shells around it; the
 * composition root builds it with the real model and database.
 */
export function createBackend({ model, db, random }: BackendDeps) {
	const tools = createAnnaTools({ random });

	async function getConversation(id: string): Promise<Conversation | null> {
		const conversation = await db.query.conversations.findFirst({
			where: eq(conversations.id, id),
		});
		if (!conversation) return null;

		const rows = await db
			.select()
			.from(messages)
			.where(eq(messages.conversationId, id))
			// Messages saved within the same millisecond keep their insertion order.
			.orderBy(asc(messages.createdAt), asc(sql`rowid`));

		return {
			...conversation,
			messages: rows.map((row) => ({
				id: row.id,
				role: row.role,
				parts: row.parts as AnnaUIMessage["parts"],
			})),
		};
	}

	async function saveMessage(conversationId: string, message: AnnaUIMessage) {
		const now = new Date();
		await db
			.insert(messages)
			.values({
				id: message.id,
				conversationId,
				role: message.role,
				parts: message.parts,
				createdAt: now,
			})
			// Resending after a failed reply reuses the client's message id: keep the first copy.
			.onConflictDoNothing();
		await db
			.update(conversations)
			.set({ updatedAt: now })
			.where(eq(conversations.id, conversationId));
	}

	return {
		getConversation,

		async createConversation(): Promise<ConversationSummary> {
			const now = new Date();
			const conversation = {
				id: crypto.randomUUID(),
				title: null,
				createdAt: now,
				updatedAt: now,
			};
			await db.insert(conversations).values(conversation);
			return conversation;
		},

		/**
		 * Saves the player's message, then streams Anna's reply as an AI SDK UI message stream. The
		 * whole Conversation goes to the model every turn. The reply is saved only once it completes,
		 * so a failed or cut-off reply never reaches the database.
		 */
		async sendMessage(
			conversationId: string,
			message: PlayerMessage,
		): Promise<ReadableStream<UIMessageChunk>> {
			const conversation = await getConversation(conversationId);
			if (!conversation) throw new ConversationNotFoundError(conversationId);

			await saveMessage(conversationId, {
				id: message.id,
				role: "user",
				parts: [{ type: "text", text: message.text }],
			});
			const history = (await getConversation(conversationId))?.messages ?? [];

			const result = streamText({
				model,
				system: anna.persona,
				messages: await convertToModelMessages(history, { tools }),
				tools,
				stopWhen: isStepCount(MAX_STEPS_PER_TURN),
				// No silent retries: the player decides whether to resend (spec).
				maxRetries: 0,
				onError: ({ error }) => console.error("LLM call failed:", error),
			});

			return toUIMessageStream({
				stream: result.stream,
				originalMessages: history,
				generateMessageId: () => crypto.randomUUID(),
				// The client shows its own error state; don't leak provider details to it.
				onError: () => "Anna không trả lời được lúc này.",
				onEnd: async ({ outcome, finishReason, responseMessage }) => {
					// An LLM error mid-reply still ends the stream "completed", with an error finish.
					const replyIsWhole =
						outcome.status === "completed" &&
						finishReason !== undefined &&
						finishReason !== "error" &&
						finishReason !== "interrupted";
					if (!replyIsWhole) return;
					await saveMessage(conversationId, responseMessage);
				},
			});
		},
	};
}

export type Backend = ReturnType<typeof createBackend>;
