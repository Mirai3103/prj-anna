import { describe, expect, it } from "vitest";
import { createDb } from "#/db";
import { createAnnaTools } from "#/server/anna-tools";
import { anna, personaForLanguage } from "./anna";

describe("persona tĩnh của Nhân vật Lan (Quản trò)", () => {
	it("giữ system prompt hoàn toàn tĩnh và liệt kê khớp 100% toàn bộ công cụ Quản trò", () => {
		expect(anna.name).toBe("Lan");
		expect(typeof anna.persona).toBe("string");
		expect(anna.persona.trim().length).toBeGreaterThan(200);
		// Không chứa placeholder nội suy trạng thái động (ADR-0005).
		expect(anna.persona).not.toMatch(/\{\{.*\}\}|\$\{.*\}/);

		const tools = createAnnaTools({
			conversationId: "contract-check",
			db: createDb(":memory:"),
			random: () => 0.5,
			now: () => new Date(Date.UTC(2026, 0, 1)),
		});
		const toolNames = Object.keys(tools);
		expect(toolNames).toHaveLength(14);

		for (const toolName of toolNames) {
			expect(
				anna.persona,
				`persona phải hướng dẫn rõ công cụ "${toolName}"`,
			).toContain(toolName);
		}
	});

	it("hỗ trợ đủ hai chế độ chơi bàn giấy ngoài đời và rút từ bộ dữ liệu, cảnh báo mềm và chỉnh tay", () => {
		// Chế độ thẻ giấy ngoài đời (không ép rút từ bộ dữ liệu)
		expect(anna.persona).toMatch(/thẻ giấy/i);
		// Chế độ rút từ bộ dữ liệu
		expect(anna.persona).toMatch(/rút.*câu hỏi|bộ dữ liệu/i);
		// Xử lý cảnh báo mềm theo ADR-0004
		expect(anna.persona).toMatch(/cảnh báo mềm/i);
		expect(anna.persona).toMatch(/xác nhận/i);
		// Chỉnh tay khi Người điều phối báo nhầm / STT sai
		expect(anna.persona).toMatch(/adjust_game_state/);
		// Tra cứu trạng thái chỉ đọc
		expect(anna.persona).toMatch(/get_game_state/);
		// Nhắc tín hiệu kết thúc Ván chơi
		expect(anna.persona).toMatch(/end_match/);
	});

	it("quy định rõ giới hạn độ dài cho lượt thường, lượt chấm đáp án có giải thích và chuẩn định dạng TTS", () => {
		// Lượt thường: 2–4 câu, ~60 chữ
		expect(anna.persona).toMatch(/2.*4 câu/);
		expect(anna.persona).toMatch(/60 chữ/);
		// Lượt chấm đáp án: 3–5 câu, ~80–110 chữ kèm giải thích 1–2 câu về Quảng Ngãi
		expect(anna.persona).toMatch(/3.*5 câu/);
		expect(anna.persona).toMatch(/80.*110 chữ/);
		expect(anna.persona).toMatch(/giải thích/i);
		// Quy tắc TTS nghiêm ngặt
		expect(anna.persona).toMatch(/Markdown/i);
		expect(anna.persona).toMatch(/emoji/i);
		expect(anna.persona).toMatch(/tiếng Anh/i);
		// Chính system prompt cũng không dùng ký pháp Markdown để tránh LLM bắt chước định dạng
		expect(anna.persona).not.toMatch(/^\s*#{1,6}\s/m);
		expect(anna.persona).not.toMatch(/\*\*|`/);
		expect(anna.persona).not.toMatch(/^\s*[-*]\s/m);
	});

	it("tuân thủ từ vựng miền trong GLOSSARY.md và không dùng từ cần tránh", () => {
		expect(anna.persona).toContain("Quản trò");
		expect(anna.persona).toContain("Ván chơi");
		expect(anna.persona).toContain("Người chơi");
		expect(anna.persona).toContain("Người điều phối");

		// Không dùng các từ bị loại trong GLOSSARY.md
		expect(anna.persona).not.toContain("Quản Trò");
		expect(anna.persona).not.toMatch(/\bMC\b/);
		expect(anna.persona).not.toMatch(/ván đấu|trận đấu|bàn chơi/i);
		expect(anna.persona).not.toMatch(/thí sinh|trọng tài|thư ký/i);
		expect(anna.persona).not.toMatch(/\b(?:dealer|avatar|bot)\b/i);
	});

	it("trả đúng system prompt tĩnh theo ngôn ngữ vi hoặc en đã khóa cho Cuộc trò chuyện", () => {
		expect(personaForLanguage("vi")).toBe(anna.persona);
		const enPersona = personaForLanguage("en");
		expect(enPersona).toContain(anna.persona);
		expect(enPersona).toContain(
			"MANDATORY LANGUAGE FOR THIS CONVERSATION: ENGLISH",
		);
		expect(enPersona).toBe(personaForLanguage("en"));
	});
});
