import { describe, expect, it } from "vitest";
import {
	BOARD_SIZE,
	BOARD_TILES,
	CHALLENGE_DECK,
	drawCatalogQuestion,
	findCatalogQuestion,
	getTile,
	inferSupportCardEffect,
	PROPERTY_ECONOMICS,
	QUESTION_BANK,
	QUESTION_REWARDS,
	SCHOOL_TILE,
	START_TILE,
	SUPPORT_DECK,
	TOTAL_PROPERTY_TILES,
} from "./catalog";

describe("bộ dữ liệu bản đồ 40 ô", () => {
	it("có đúng 40 ô liên tục từ 0 đến 39 với đúng phân loại theo luật", () => {
		expect(BOARD_TILES).toHaveLength(BOARD_SIZE);
		expect(BOARD_TILES.map((tile) => tile.index)).toEqual(
			Array.from({ length: 40 }, (_, i) => i),
		);

		expect(getTile(START_TILE)?.kind).toBe("start");
		expect(getTile(SCHOOL_TILE)?.kind).toBe("school");

		const counts = {
			start: 0,
			school: 0,
			property: 0,
			challenge: 0,
			support: 0,
		};
		for (const tile of BOARD_TILES) {
			counts[tile.kind] += 1;
		}
		expect(counts).toEqual({
			start: 1,
			school: 1,
			property: TOTAL_PROPERTY_TILES,
			challenge: 8,
			support: 3,
		});
	});

	it("27 ô Đất câu hỏi có giá mua 5–10 tỏi và tiền thuê / bán lại khớp bảng giá chính thức", () => {
		const expectedTable: Record<number, { rent: number; resale: number }> = {
			5: { rent: 1, resale: 3 },
			6: { rent: 2, resale: 4 },
			7: { rent: 2, resale: 5 },
			8: { rent: 3, resale: 5 },
			9: { rent: 4, resale: 6 },
			10: { rent: 5, resale: 6 },
		};
		expect(PROPERTY_ECONOMICS).toEqual(expectedTable);

		const propertyTiles = BOARD_TILES.filter(
			(tile) => tile.kind === "property",
		);
		expect(propertyTiles).toHaveLength(27);

		const seenPrices = new Set<number>();
		for (const tile of propertyTiles) {
			seenPrices.add(tile.price);
			expect(tile.name.trim().length).toBeGreaterThan(0);
			expect(tile.theme.trim().length).toBeGreaterThan(0);
			expect({ rent: tile.rent, resale: tile.resale }).toEqual(
				expectedTable[tile.price],
			);
		}
		expect([...seenPrices].sort((a, b) => a - b)).toEqual([5, 6, 7, 8, 9, 10]);
	});
});

describe("ngân hàng câu hỏi và bộ thẻ mẫu", () => {
	it("có câu hỏi mẫu đủ 3 mức Dễ, Vừa, Khó kèm đáp án và giải thích ngắn", () => {
		expect(QUESTION_REWARDS).toEqual({ easy: 1, medium: 2, hard: 3 });

		for (const difficulty of ["easy", "medium", "hard"] as const) {
			const entries = QUESTION_BANK.filter((q) => q.difficulty === difficulty);
			expect(entries.length).toBeGreaterThanOrEqual(6);
			for (const entry of entries) {
				expect(entry.question.trim().length).toBeGreaterThan(0);
				expect(entry.answer.trim().length).toBeGreaterThan(0);
				expect(entry.explanation.trim().length).toBeGreaterThan(0);
			}
		}
	});

	it("tìm được câu hỏi trong catalog kể cả khi thiếu dấu tiếng Việt hoặc khác hoa thường", () => {
		const sample = QUESTION_BANK[0];
		expect(sample).toBeDefined();
		if (!sample) return;

		// Strip accents and uppercase to simulate STT or quick typing of a physical card.
		const unaccented = sample.question
			.normalize("NFD")
			.replace(/[\u0300-\u036f]/g, "")
			.replace(/đ/g, "d")
			.replace(/Đ/g, "D")
			.toUpperCase();

		const matched = findCatalogQuestion(unaccented, sample.difficulty);
		expect(matched?.id).toBe(sample.id);
		expect(
			findCatalogQuestion("câu hỏi hoàn toàn không có trên thẻ mẫu"),
		).toBeNull();
	});

	it("bốc được câu hỏi theo chủ đề và độ khó, ưu tiên câu chưa dùng", () => {
		const first = drawCatalogQuestion({
			difficulty: "easy",
			theme: "Di sản",
			random: () => 0,
		});
		expect(first?.difficulty).toBe("easy");

		const second = drawCatalogQuestion({
			difficulty: "easy",
			theme: "Di sản",
			excludeQuestions: first ? [first.question] : [],
			random: () => 0,
		});
		expect(second?.difficulty).toBe("easy");
		if (first) expect(second?.id).not.toBe(first.id);
	});

	it("có bộ thẻ Thử thách và Hỗ trợ mẫu, bao gồm thẻ ra trường miễn phí", () => {
		expect(CHALLENGE_DECK.length).toBeGreaterThanOrEqual(8);
		expect(SUPPORT_DECK.length).toBeGreaterThanOrEqual(4);
		expect(
			SUPPORT_DECK.some((card) => card.effect === "free_school_escape"),
		).toBe(true);
		expect(inferSupportCardEffect("Thẻ ra trường miễn phí")).toBe(
			"free_school_escape",
		);
		expect(inferSupportCardEffect("Thẻ đặc biệt ngoài đời")).toBe("custom");
	});
});
