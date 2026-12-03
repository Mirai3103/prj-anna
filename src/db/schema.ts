import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** Cuộc trò chuyện. `title` stays null until the first user message (titles come in a later ticket). */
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
