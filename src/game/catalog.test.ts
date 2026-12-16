import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
	BOARD_SIZE,
	BOARD_TILES,
	CHALLENGE_DECK,
	drawCatalogQuestion,
	findCatalogQuestion,
	getTile,
	inferSupportCardEffect,
	isQuestionThemeMatch,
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

		expect(
			BOARD_TILES.filter((tile) => tile.kind === "challenge").map(
				(tile) => tile.index,
			),
		).toEqual([2, 6, 14, 18, 25, 29, 33, 38]);
		expect(
			BOARD_TILES.filter((tile) => tile.kind === "support").map(
				(tile) => tile.index,
			),
		).toEqual([8, 16, 37]);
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
		expect(
			BOARD_TILES.filter((tile) => tile.kind === "property").map((tile) => [
				tile.index,
				tile.price,
			]),
		).toEqual([
			[1, 10],
			[3, 7],
			[4, 7],
			[5, 10],
			[7, 7],
			[9, 5],
			[11, 6],
			[12, 5],
			[13, 6],
			[15, 6],
			[17, 5],
			[19, 5],
			[20, 10],
			[21, 7],
			[22, 5],
			[23, 9],
			[24, 8],
			[26, 9],
			[27, 8],
			[28, 9],
			[30, 8],
			[31, 6],
			[32, 9],
			[34, 9],
			[35, 8],
			[36, 9],
			[39, 9],
		]);
		expect([...seenPrices].sort((a, b) => a - b)).toEqual([5, 6, 7, 8, 9, 10]);
	});
});

describe("ngân hàng câu hỏi và bộ thẻ mẫu", () => {
	it("có đủ 81 câu hỏi thuộc 27 chủ đề (Di tích, Đặc sản, Văn hóa), mỗi chủ đề 3 mức Dễ, Vừa, Khó kèm đáp án và giải thích", () => {
		expect(QUESTION_REWARDS).toEqual({ easy: 1, medium: 2, hard: 3 });
		expect(QUESTION_BANK).toHaveLength(81);

		const ids = new Set<string>();
		const topicDifficulties = new Map<string, Set<string>>();
		const themeCounts = new Map<string, number>();

		for (const entry of QUESTION_BANK) {
			expect(entry.id.trim().length).toBeGreaterThan(0);
			expect(ids.has(entry.id)).toBe(false);
			ids.add(entry.id);
			expect(entry.theme.trim().length).toBeGreaterThan(0);
			expect(entry.topic?.trim().length).toBeGreaterThan(0);
			expect(entry.question.trim().length).toBeGreaterThan(0);
			expect(entry.answer.trim().length).toBeGreaterThan(0);
			expect(entry.explanation.trim().length).toBeGreaterThan(0);

			themeCounts.set(entry.theme, (themeCounts.get(entry.theme) ?? 0) + 1);
			const topicKey = `${entry.theme}:${entry.topic}`;
			const diffs = topicDifficulties.get(topicKey) ?? new Set<string>();
			diffs.add(entry.difficulty);
			topicDifficulties.set(topicKey, diffs);
		}

		expect(Object.fromEntries(themeCounts)).toEqual({
			"Di tích": 27,
			"Đặc sản": 27,
			"Văn hóa": 27,
		});
		expect(topicDifficulties.size).toBe(27);
		for (const diffs of topicDifficulties.values()) {
			expect(diffs).toEqual(new Set(["easy", "medium", "hard"]));
		}

		for (const difficulty of ["easy", "medium", "hard"] as const) {
			expect(
				QUESTION_BANK.filter((q) => q.difficulty === difficulty),
			).toHaveLength(27);
		}
	});

	it("mọi ô Đất câu hỏi trên bàn cờ đều khớp đúng 1-1 với một chủ đề riêng biệt trong ngân hàng câu hỏi ở cả 3 mức", () => {
		const propertyTiles = BOARD_TILES.filter(
			(tile) => tile.kind === "property",
		);
		expect(propertyTiles).toHaveLength(27);

		const themeCounts = new Map<string, number>();
		const matchedTopics = new Set<string>();
		const matchedQuestionIds = new Set<string>();

		for (const tile of propertyTiles) {
			themeCounts.set(tile.theme, (themeCounts.get(tile.theme) ?? 0) + 1);
			for (const difficulty of ["easy", "medium", "hard"] as const) {
				const drawn = drawCatalogQuestion({
					difficulty,
					theme: tile.theme,
					tileName: tile.name,
					random: () => 0,
				});
				expect(
					drawn,
					`Không rút được câu ${difficulty} cho ô ${tile.name}`,
				).not.toBeNull();
				if (!drawn) continue;
				expect(drawn.theme).toBe(tile.theme);
				expect(isQuestionThemeMatch(drawn, tile.theme, tile.name)).toBe(true);
				matchedTopics.add(drawn.topic ?? "");
				matchedQuestionIds.add(drawn.id);
			}
		}

		expect(Object.fromEntries(themeCounts)).toEqual({
			"Di tích": 9,
			"Đặc sản": 9,
			"Văn hóa": 9,
		});
		expect(matchedTopics.size).toBe(27);
		expect(matchedQuestionIds.size).toBe(81);

		// Đảm bảo hai ô dễ nhầm không trùng lặp chủ đề:
		// - Ô 15 "Văn hóa Sa Huỳnh" (Văn hóa) vs Ô 17 "Di tích văn hóa Sa Huỳnh" (Di tích)
		// - Ô 39 "Don" vs Ô 5 "Tỏi cô đơn Lý Sơn"
		const vhSaHuynh = drawCatalogQuestion({
			difficulty: "easy",
			theme: "Văn hóa",
			tileName: "Văn hóa Sa Huỳnh",
			random: () => 0,
		});
		const dtSaHuynh = drawCatalogQuestion({
			difficulty: "easy",
			theme: "Di tích",
			tileName: "Di tích văn hóa Sa Huỳnh",
			random: () => 0,
		});
		expect(vhSaHuynh?.topic).toBe(
			"Tục chôn người chết trong chum - Văn hóa Sa Huỳnh",
		);
		expect(dtSaHuynh?.topic).toBe("Di tích văn hóa Sa Huỳnh");

		const don = drawCatalogQuestion({
			difficulty: "easy",
			theme: "Đặc sản",
			tileName: "Don",
			random: () => 0,
		});
		expect(don?.topic).toBe("Don");
	});

	it("ưu tiên bốc đúng chủ đề theo tên ô bàn cờ và khớp nhóm chủ đề", () => {
		const caBong = drawCatalogQuestion({
			difficulty: "medium",
			theme: "Ẩm thực",
			tileName: "Ẩm thực Cá bống sông Trà",
			random: () => 0,
		});
		expect(caBong?.id).toBe("ds-ca-bong-song-tra-medium");
		expect(
			caBong
				? isQuestionThemeMatch(caBong, "Ẩm thực", "Ẩm thực Cá bống sông Trà")
				: false,
		).toBe(true);

		const baTo = drawCatalogQuestion({
			difficulty: "hard",
			theme: "Lịch sử",
			tileName: "Khu di tích Khởi nghĩa Ba Tơ",
			random: () => 0,
		});
		expect(baTo?.id).toBe("dt-ba-to-hard");
	});

	it("mọi đường dẫn ảnh minh họa trong ngân hàng câu hỏi đều tồn tại trong thư mục public", () => {
		const withImages = QUESTION_BANK.filter((entry) => entry.imageUrl);
		expect(withImages).toHaveLength(78);

		for (const entry of withImages) {
			const relPath = entry.imageUrl?.replace(/^\//, "");
			expect(relPath).toBeTruthy();
			const absPath = resolve(process.cwd(), "public", relPath ?? "");
			expect(existsSync(absPath), `Thiếu file ảnh: ${absPath}`).toBe(true);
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
