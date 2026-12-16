import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";

const MIGRATIONS = [
	"0000_init.sql",
	"0001_small_ultragirl.sql",
	"0002_swift_namora.sql",
	"0003_lean_rictor.sql",
];

describe("migration 0004_prune_empty_chat_conversations", () => {
	it("xóa sạch các Cuộc trò chuyện chat rỗng nhưng giữ nguyên cuộc có tin nhắn, có Ván chơi hoặc chế độ live", () => {
		const sqlite = new Database(":memory:");
		for (const file of MIGRATIONS) {
			const sql = readFileSync(resolve(process.cwd(), "drizzle", file), "utf8");
			sqlite.exec(sql);
		}

		const now = Date.now();
		sqlite
			.prepare(
				"INSERT INTO conversations (id, title, mode, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.run("empty-chat-1", null, "chat", "vi", now, now);
		sqlite
			.prepare(
				"INSERT INTO conversations (id, title, mode, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.run("empty-chat-2", null, "chat", "en", now, now);
		sqlite
			.prepare(
				"INSERT INTO conversations (id, title, mode, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.run("chat-with-msg", "Chào Lan", "chat", "vi", now, now);
		sqlite
			.prepare(
				"INSERT INTO messages (id, conversation_id, role, parts, created_at) VALUES (?, ?, ?, ?, ?)",
			)
			.run("m1", "chat-with-msg", "user", "[]", now);
		sqlite
			.prepare(
				"INSERT INTO conversations (id, title, mode, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.run("chat-with-match", null, "chat", "vi", now, now);
		sqlite
			.prepare(
				"INSERT INTO matches (conversation_id, state, created_at, updated_at) VALUES (?, ?, ?, ?)",
			)
			.run("chat-with-match", "{}", now, now);
		sqlite
			.prepare(
				"INSERT INTO conversations (id, title, mode, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.run("live-empty", null, "live", "vi", now, now);

		const pruneSql = readFileSync(
			resolve(
				process.cwd(),
				"drizzle",
				"0004_prune_empty_chat_conversations.sql",
			),
			"utf8",
		);
		sqlite.exec(pruneSql);

		const remaining = sqlite
			.prepare("SELECT id FROM conversations ORDER BY id")
			.all() as Array<{ id: string }>;

		expect(remaining.map((r) => r.id)).toEqual([
			"chat-with-match",
			"chat-with-msg",
			"live-empty",
		]);
		sqlite.close();
	});
});
