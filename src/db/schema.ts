import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import type { MatchState } from "#/game/types";

/** Cuộc trò chuyện. `title` stays null until the player's first message, which names it. */
export const conversations = sqliteTable("conversations", {
	id: text("id").primaryKey(),
	title: text("title"),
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
