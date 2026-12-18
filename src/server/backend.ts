import {
	convertToModelMessages,
	isStepCount,
	type LanguageModel,
	streamText,
	toUIMessageStream,
	type UIMessageChunk,
} from "ai";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { personaForLanguage } from "#/character/anna";
import type { Db } from "#/db";
import { conversations, messages } from "#/db/schema";
import type { MatchState } from "#/game/types";
import {
	type ConversationLanguage,
	DEFAULT_CONVERSATION_LANGUAGE,
	normalizeConversationLanguage,
} from "#/lib/conversation-language";
import { titleFrom } from "#/lib/conversation-title";
import { speakableText } from "#/lib/speakable-text";
import { type AnnaUIMessage, createAnnaTools } from "./anna-tools";
import { expireSteal } from "./match-engine";
import { loadMatch } from "./match-store";
import { pauseMatchTimer, resumeMatchTimer } from "./match-timer";
import type { SpeechServices } from "./speech/speech-services";
import type { SpeechToText } from "./speech/speech-to-text";
import type { TextToSpeech } from "./speech/text-to-speech";
import { buildStealExpiredAnnouncement } from "./steal-announcement";

export interface BackendDeps {
	model: LanguageModel;
	/** Hears what the player says by push-to-talk. */
	stt: SpeechServices<SpeechToText>;
	/** Reads Lan's replies aloud. */
	tts: SpeechServices<TextToSpeech>;
	db: Db;
	/** Randomness for tools such as `roll_dice`, in [0, 1) like `Math.random`. */
	random: () => number;
	/** The current time, stamped on saved Conversations and messages. */
	now: () => Date;
}

/** Most model calls in one turn: tool calls plus the final answer. Stops a model that never stops calling tools. */
export const MAX_STEPS_PER_TURN = 8;

export type ConversationSummary = typeof conversations.$inferSelect;

export interface Conversation extends ConversationSummary {
	/** Every message, oldest first, as AI SDK UI messages with all their parts (text, tool calls…). */
	messages: AnnaUIMessage[];
	/** The Match attached to this Conversation, or `null` if no Match has started. */
	match: MatchState | null;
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

export class ConversationLanguageLockedError extends Error {
	constructor() {
		super("Không thể đổi ngôn ngữ sau khi đã bắt đầu Cuộc trò chuyện.");
		this.name = "ConversationLanguageLockedError";
	}
}

/**
 * Backend: all server-side logic. Routes and server functions are thin shells around it; the
 * composition root builds it with the real model and database.
 */
export function createBackend({
	model,
	stt,
	tts,
	db,
	random,
	now,
}: BackendDeps) {
	async function getConversation(id: string): Promise<Conversation | null> {
		const conversation = await db.query.conversations.findFirst({
			where: eq(conversations.id, id),
		});
		if (!conversation) return null;

		const [rows, match] = await Promise.all([
			db
				.select()
				.from(messages)
				.where(eq(messages.conversationId, id))
				// Messages saved within the same millisecond keep their insertion order.
				.orderBy(asc(messages.createdAt), asc(sql`rowid`)),
			loadMatch(db, id),
		]);

		return {
			...conversation,
			messages: rows.map((row) => ({
				id: row.id,
				role: row.role,
				parts: row.parts as AnnaUIMessage["parts"],
			})),
			match,
		};
	}

	async function saveMessage(conversationId: string, message: AnnaUIMessage) {
		const savedAt = now();
		await db
			.insert(messages)
			.values({
				id: message.id,
				conversationId,
				role: message.role,
				parts: message.parts,
				createdAt: savedAt,
			})
			// Resending after a failed reply reuses the client's message id: keep the first copy.
			.onConflictDoNothing();
		await db
			.update(conversations)
			.set({ updatedAt: savedAt })
			.where(eq(conversations.id, conversationId));
	}

	/** The player's first message names the Conversation; later ones never rename it. */
	async function nameIfUntitled(conversationId: string, text: string) {
		await db
			.update(conversations)
			.set({ title: titleFrom(text) })
			.where(
				and(eq(conversations.id, conversationId), isNull(conversations.title)),
			);
	}

	return {
		getConversation,

		/** Every Conversation without its messages, the most recently updated first. */
		listConversations(): Promise<ConversationSummary[]> {
			return db
				.select()
				.from(conversations)
				.where(eq(conversations.mode, "chat"))
				.orderBy(desc(conversations.updatedAt), desc(sql`rowid`));
		},

		async createConversation(
			language: ConversationLanguage = DEFAULT_CONVERSATION_LANGUAGE,
		): Promise<ConversationSummary> {
			const createdAt = now();
			const conversation = {
				id: crypto.randomUUID(),
				title: null,
				mode: "chat" as const,
				language: normalizeConversationLanguage(language),
				createdAt,
				updatedAt: createdAt,
			};
			await db.insert(conversations).values(conversation);
			return conversation;
		},

		/**
		 * Đặt ngôn ngữ cho Cuộc trò chuyện trước tin nhắn đầu tiên.
		 * Từ chối nếu Cuộc trò chuyện đã có tin nhắn và ngôn ngữ mới khác ngôn ngữ đã khóa.
		 */
		async setConversationLanguage(
			conversationId: string,
			language: ConversationLanguage,
		): Promise<ConversationSummary> {
			const conversation = await db.query.conversations.findFirst({
				where: eq(conversations.id, conversationId),
			});
			if (!conversation) throw new ConversationNotFoundError(conversationId);

			const nextLanguage = normalizeConversationLanguage(language);
			if (conversation.language === nextLanguage) return conversation;

			const firstMessage = await db
				.select({ id: messages.id })
				.from(messages)
				.where(eq(messages.conversationId, conversationId))
				.limit(1);
			if (firstMessage.length > 0) {
				throw new ConversationLanguageLockedError();
			}

			const updatedAt = now();
			await db
				.update(conversations)
				.set({ language: nextLanguage, updatedAt })
				.where(eq(conversations.id, conversationId));
			return { ...conversation, language: nextLanguage, updatedAt };
		},

		/**
		 * Saves the player's message, then streams Lan's reply as an AI SDK UI message stream. The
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
			await nameIfUntitled(conversationId, message.text);
			const history = (await getConversation(conversationId))?.messages ?? [];
			const tools = createAnnaTools({ conversationId, db, random, now });

			const result = streamText({
				model,
				system: personaForLanguage(conversation.language),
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
				onError: () => "Lan không trả lời được lúc này.",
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

		/**
		 * A sentence of Lan's reply read aloud, as encoded audio. Markdown is stripped so it is
		 * never read out; `null` when nothing is left to say, and the TTS service is not called.
		 * `provider` is the player's pick; the default one reads when it is missing or unusable.
		 */
		async speak(
			text: string,
			provider?: string | null,
			language?: ConversationLanguage | null,
		): Promise<Blob | null> {
			const spoken = speakableText(text);
			if (!spoken) return null;
			return tts.pick(provider).synthesize(spoken, {
				language: normalizeConversationLanguage(language),
			});
		},

		/**
		 * What the player said in a push-to-talk recording, trimmed. An empty string when nothing was
		 * recognised: the client decides what to do about it. `provider` is the player's pick; the
		 * default one listens when it is missing or unusable.
		 */
		async transcribe(
			audio: Blob,
			provider?: string | null,
			language?: ConversationLanguage | null,
		): Promise<string> {
			const text = await stt.pick(provider).transcribe(audio, {
				language: normalizeConversationLanguage(language),
			});
			return text.trim();
		},

		/** The speech providers the player can pick between, and which is the default. */
		speechSettings() {
			return {
				stt: { options: stt.options, defaultId: stt.defaultId },
				tts: { options: tts.options, defaultId: tts.defaultId },
			};
		},

		/** Tạm dừng đồng hồ Ván chơi đang chạy và lưu thời gian đã trôi qua vào cơ sở dữ liệu. */
		pauseMatchTimer(conversationId: string): Promise<MatchState | null> {
			return pauseMatchTimer(db, conversationId, now());
		},

		/** Tiếp tục chạy đồng hồ Ván chơi đang tạm dừng tính từ mốc thời gian hiện tại. */
		resumeMatchTimer(conversationId: string): Promise<MatchState | null> {
			return resumeMatchTimer(db, conversationId, now());
		},

		/**
		 * Đóng cơ hội cướp câu hỏi khi hết 5 giây (hoặc bỏ qua), lưu tin nhắn công bố đáp án của Lan
		 * vào lịch sử để các lượt sau vẫn giữ ngữ cảnh.
		 */
		async expireSteal(
			conversationId: string,
			stealId?: string,
		): Promise<
			| { closed: false; match: MatchState | null; message: null }
			| {
					closed: true;
					match: MatchState;
					message: AnnaUIMessage;
					announcement: string;
			  }
		> {
			const result = await expireSteal(db, conversationId, { stealId }, now());
			if (!result.closed) {
				return { closed: false, match: result.match, message: null };
			}
			const conversation = await db.query.conversations.findFirst({
				where: eq(conversations.id, conversationId),
				columns: { language: true },
			});
			const language = normalizeConversationLanguage(conversation?.language);
			const announcement = buildStealExpiredAnnouncement({
				answer: result.answer,
				explanation: result.explanation,
				language,
				random,
			});
			const message: AnnaUIMessage = {
				id: crypto.randomUUID(),
				role: "assistant",
				parts: [{ type: "text", text: announcement }],
			};
			if (conversation) {
				await saveMessage(conversationId, message);
			}
			return {
				closed: true,
				match: result.match,
				message,
				announcement,
			};
		},
	};
}

export type Backend = ReturnType<typeof createBackend>;
