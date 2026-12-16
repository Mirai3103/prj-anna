import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { MatchState } from "#/game/types";

/**
 * Cuộc trò chuyện. `title` stays null until the player's first message, which names it.
 * `mode` keeps Trò chuyện trực tiếp out of the chat's Conversation list.
 */
export const conversations = sqliteTable("conversations", {
	id: text("id").primaryKey(),
	title: text("title"),
	mode: text("mode", { enum: ["chat", "live"] })
		.notNull()
		.default("chat"),
	language: text("language", { enum: ["vi", "en"] })
		.notNull()
		.default("vi"),
	createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
	updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

/**
 * One AI SDK UI message. `parts` holds the message's parts verbatim as JSON (text, tool calls and
 * results…), so a stored message round-trips back to the client unchanged.
 */
export const messages = sqliteTable(
	"messages",
	{
		id: text("id").primaryKey(),
		conversationId: text("conversation_id")
			.notNull()
			.references(() => conversations.id, { onDelete: "cascade" }),
		role: text("role", { enum: ["system", "user", "assistant"] }).notNull(),
		parts: text("parts", { mode: "json" }).notNull(),
		createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
	},
	(table) => [
		index("messages_conversation_created_idx").on(
			table.conversationId,
			table.createdAt,
		),
	],
);

/**
 * Một Phiên trực tiếp. Mỗi phiên thuộc một Cuộc trò chuyện đã tạo riêng cho nó, để giữ
 * Ván chơi và tool hoạt động trên cùng `conversationId`.
 */
export const liveSessions = sqliteTable(
	"live_sessions",
	{
		id: text("id").primaryKey(),
		conversationId: text("conversation_id")
			.notNull()
			.references(() => conversations.id, { onDelete: "cascade" }),
		/** The provider's session id, kept server-side for the sideband and debugging. */
		providerSessionId: text("provider_session_id"),
		status: text("status", {
			enum: ["starting", "active", "ended", "failed"],
		}).notNull(),
		error: text("error"),
		startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
		endedAt: integer("ended_at", { mode: "timestamp_ms" }),
	},
	(table) => [index("live_sessions_started_idx").on(table.startedAt)],
);

/**
 * Một sự kiện trong Phiên trực tiếp: transcript đã gộp thành đoạn, hoặc lời gọi/kết quả tool.
 * `id` is the cursor clients use to fetch only what they have not seen.
 */
export const liveEvents = sqliteTable(
	"live_events",
	{
		id: integer("id").primaryKey({ autoIncrement: true }),
		sessionId: text("session_id")
			.notNull()
			.references(() => liveSessions.id, { onDelete: "cascade" }),
		kind: text("kind", {
			enum: [
				"user_transcript",
				"assistant_transcript",
				"tool_call",
				"tool_result",
			],
		}).notNull(),
		/** The spoken text of a transcript segment; null on tool events. */
		text: text("text"),
		/** Tool call/result payload; null on transcript events. */
		payload: text("payload", { mode: "json" }),
		/** Session-relative timing of a transcript segment, in milliseconds. */
		startMs: integer("start_ms"),
		endMs: integer("end_ms"),
		createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
	},
	(table) => [
		index("live_events_session_id_idx").on(table.sessionId, table.id),
	],
);

/**
 * Trạng thái Ván chơi gắn với tối đa một Cuộc trò chuyện (quan hệ 1:0..1).
 * Xóa Cuộc trò chuyện sẽ tự động xóa Ván chơi đi kèm qua khóa ngoại `onDelete: "cascade"`.
 */
export const matches = sqliteTable("matches", {
	conversationId: text("conversation_id")
		.primaryKey()
		.references(() => conversations.id, { onDelete: "cascade" }),
	state: text("state", { mode: "json" }).$type<MatchState>().notNull(),
	createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
	updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
