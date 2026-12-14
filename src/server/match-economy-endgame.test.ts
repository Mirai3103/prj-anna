import type { UIMessageChunk } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { BOARD_TILES, PROPERTY_ECONOMICS } from "#/game/catalog";
import type { PropertyTile } from "#/game/types";
import { loadMatch, saveMatch } from "./match-engine";
import {
	readAll,
	setupBackend,
	textStream,
	toolCallStream,
} from "./test-helpers";

function findToolOutput(chunks: readonly UIMessageChunk[], toolCallId: string) {
	return chunks.find(
		(chunk) =>
			chunk.type === "tool-output-available" && chunk.toolCallId === toolCallId,
	);
}

const ALL_PROPERTY_TILES = BOARD_TILES.filter(
	(tile): tile is PropertyTile => tile.kind === "property",
);

describe("mua bán nhà, vay trả nợ, phá sản tự động và kết thúc xếp hạng qua seam Backend", () => {
	it("trade_property mua ô Đất câu hỏi chưa có chủ trừ đúng giá mua, gán sở hữu và trả snapshot gọn", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 15,
					}),
				},
				{
					stream: toolCallStream("c-move", "record_move_and_tile", {
						player: "Minh",
						targetTile: 4,
					}),
				},
				{
					// Bỏ trống tile để mặc định mua đúng ô Minh đang đứng (Ô 4 - Cầu Cổ Lũy, giá 6 tỏi)
					stream: toolCallStream("c-buy-default", "trade_property", {
						player: "Minh",
						action: "buy",
					}),
				},
				{
					// Mua ô khác ô đang đứng vẫn được chấp nhận kèm cảnh báo mềm theo ADR-0004 (Ô 1 - giá 5 tỏi)
					stream: toolCallStream("c-buy-offtile", "trade_property", {
						player: "Minh",
						action: "buy",
						tile: 1,
					}),
				},
				{ stream: textStream("Minh đã mua hai căn nhà rồi nha!") },
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Cho Minh mua ô 4 và ô 1",
			}),
		);

		expect(findToolOutput(chunks, "c-buy-default")).toMatchObject({
			output: {
				ok: true,
				action: "buy",
				player: "Minh",
				tile: 4,
				tileName: "Cầu Cổ Lũy",
				amount: 6,
				price: 6,
				rent: 2,
				resale: 4,
				playerCash: 9,
				playerHouses: 1,
				ownedHouseCount: 1,
				totalHouses: 27,
				warnings: [],
				endGameSignals: [],
				snapshot: {
					ownedHouseCount: 1,
					players: [
						{ name: "Minh", cash: 9, houses: 1 },
						{ name: "Vy", cash: 15, houses: 0 },
					],
				},
			},
		});

		const offTileOut = findToolOutput(chunks, "c-buy-offtile");
		expect(offTileOut).toMatchObject({
			output: {
				ok: true,
				action: "buy",
				player: "Minh",
				tile: 1,
				amount: 5,
				playerCash: 4,
				playerHouses: 2,
				ownedHouseCount: 2,
			},
		});
		if (offTileOut?.type === "tool-output-available") {
			const out = offTileOut.output as { warnings: string[] };
			expect(out.warnings.length).toBeGreaterThan(0);
		}

		const conv = await backend.getConversation(id);
		expect(conv?.match?.properties).toEqual({
			"4": "Minh",
			"1": "Minh",
		});
		expect(conv?.match?.players.find((p) => p.name === "Minh")?.cash).toBe(4);
	});

	it("trade_property bán lại nhà trả đúng giá bán lại theo toàn bộ bảng giá (5→3, 6→4, 7→5, 8→5, 9→6, 10→6) và gỡ quyền sở hữu", async () => {
		// Chọn 6 ô đại diện cho đủ 6 mức giá mua 5..10
		const sampleTiles: Array<{
			tile: number;
			price: 5 | 6 | 7 | 8 | 9 | 10;
			expectedResale: number;
		}> = [
			{ tile: 1, price: 5, expectedResale: 3 },
			{ tile: 4, price: 6, expectedResale: 4 },
			{ tile: 12, price: 7, expectedResale: 5 },
			{ tile: 18, price: 8, expectedResale: 5 },
			{ tile: 26, price: 9, expectedResale: 6 },
			{ tile: 33, price: 10, expectedResale: 6 },
		];

		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 0,
					}),
				},
				{ stream: textStream("Bắt đầu ván nha.") },
				...sampleTiles.map((item) => ({
					stream: toolCallStream(`c-sell-${item.tile}`, "trade_property", {
						player: "Minh",
						action: "sell",
						tile: item.tile,
					}),
				})),
				{ stream: textStream("Minh đã bán toàn bộ 6 căn nhà về Ngân hàng.") },
			],
		});
		const { backend, db } = setupBackend(model);
		const { id } = await backend.createConversation();

		await readAll(await backend.sendMessage(id, { id: "u1", text: "Bắt đầu" }));

		const match = await loadMatch(db, id);
		expect(match).not.toBeNull();
		if (match) {
			for (const item of sampleTiles) {
				match.properties[String(item.tile)] = "Minh";
			}
			await saveMatch(db, id, match, new Date("2026-01-01T00:00:10Z"));
		}

		const chunks = await readAll(
			await backend.sendMessage(id, { id: "u2", text: "Minh bán cả 6 nhà" }),
		);

		let runningCash = 0;
		for (const item of sampleTiles) {
			expect(PROPERTY_ECONOMICS[item.price].resale).toBe(item.expectedResale);
			runningCash += item.expectedResale;
			expect(findToolOutput(chunks, `c-sell-${item.tile}`)).toMatchObject({
				output: {
					ok: true,
					action: "sell",
					player: "Minh",
					tile: item.tile,
					price: item.price,
					amount: item.expectedResale,
					resale: item.expectedResale,
					playerCash: runningCash,
				},
			});
		}

		const conv = await backend.getConversation(id);
		expect(conv?.match?.properties).toEqual({});
		expect(conv?.match?.players.find((p) => p.name === "Minh")?.cash).toBe(
			3 + 4 + 5 + 5 + 6 + 6,
		);
	});

	it("trade_property từ chối khi thiếu tiền mặt, ô không phải Đất câu hỏi, ô đã có chủ, hoặc bán nhà không thuộc sở hữu", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 7,
					}),
				},
				{
					// Ô 33 giá 10 tỏi > 7 tỏi hiện có
					stream: toolCallStream("c-buy-poor", "trade_property", {
						player: "Minh",
						action: "buy",
						tile: 33,
					}),
				},
				{
					// Ô 5 là Ô Thử thách, không phải Đất câu hỏi
					stream: toolCallStream("c-buy-nonprop", "trade_property", {
						player: "Minh",
						action: "buy",
						tile: 5,
					}),
				},
				{
					// Vy mua Ô 1 (giá 5) hợp lệ
					stream: toolCallStream("c-vy-buy", "trade_property", {
						player: "Vy",
						action: "buy",
						tile: 1,
					}),
				},
				{
					// Minh cố mua lại Ô 1 đã thuộc về Vy
					stream: toolCallStream("c-buy-taken", "trade_property", {
						player: "Minh",
						action: "buy",
						tile: 1,
					}),
				},
				{
					// Minh cố bán Ô 1 thuộc về Vy
					stream: toolCallStream("c-sell-not-owned", "trade_property", {
						player: "Minh",
						action: "sell",
						tile: 1,
					}),
				},
				{
					stream: textStream(
						"Các giao dịch không hợp lệ đã bị chặn đúng luật.",
					),
				},
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Kiểm tra các trường hợp mua bán sai luật",
			}),
		);

		expect(findToolOutput(chunks, "c-buy-poor")).toMatchObject({
			output: { ok: false, shortfall: 3 },
		});
		expect(findToolOutput(chunks, "c-buy-nonprop")).toMatchObject({
			output: { ok: false },
		});
		expect(findToolOutput(chunks, "c-vy-buy")).toMatchObject({
			output: { ok: true, action: "buy", player: "Vy", tile: 1 },
		});
		expect(findToolOutput(chunks, "c-buy-taken")).toMatchObject({
			output: { ok: false },
		});
		expect(findToolOutput(chunks, "c-sell-not-owned")).toMatchObject({
			output: { ok: false },
		});

		const conv = await backend.getConversation(id);
		expect(conv?.match?.properties).toEqual({ "1": "Vy" });
		expect(conv?.match?.players.find((p) => p.name === "Minh")?.cash).toBe(7);
		expect(conv?.match?.players.find((p) => p.name === "Vy")?.cash).toBe(2);
	});

	it("trade_property phát tín hiệu all_houses_built ngay khi căn nhà thứ 27 trên bản đồ được xây", async () => {
		expect(ALL_PROPERTY_TILES).toHaveLength(27);
		const lastTile = ALL_PROPERTY_TILES[26];
		expect(lastTile).toBeDefined();
		if (!lastTile) return;

		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 20,
					}),
				},
				{ stream: textStream("Ván bắt đầu.") },
				{
					stream: toolCallStream("c-buy-27th", "trade_property", {
						player: "Minh",
						action: "buy",
						tile: lastTile.index,
					}),
				},
				{ stream: textStream("Toàn bộ 27 ngôi nhà đã phủ kín bản đồ rồi!") },
			],
		});
		const { backend, db } = setupBackend(model);
		const { id } = await backend.createConversation();

		await readAll(await backend.sendMessage(id, { id: "u1", text: "Bắt đầu" }));

		const match = await loadMatch(db, id);
		expect(match).not.toBeNull();
		if (match) {
			// Đặt sẵn 26 ô đầu thuộc sở hữu xen kẽ Minh và Vy, chỉ chừa lại ô thứ 27
			for (let i = 0; i < 26; i += 1) {
				const prop = ALL_PROPERTY_TILES[i];
				if (prop) {
					match.properties[String(prop.index)] = i % 2 === 0 ? "Minh" : "Vy";
				}
			}
			const minh = match.players.find((p) => p.name === "Minh");
			if (minh) minh.tile = lastTile.index;
			await saveMatch(db, id, match, new Date("2026-01-01T00:00:10Z"));
		}

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u2",
				text: "Minh mua căn nhà cuối cùng",
			}),
		);

		expect(findToolOutput(chunks, "c-buy-27th")).toMatchObject({
			output: {
				ok: true,
				action: "buy",
				player: "Minh",
				tile: lastTile.index,
				ownedHouseCount: 27,
				totalHouses: 27,
				endGameSignals: [{ reason: "all_houses_built", ownedHouseCount: 27 }],
				snapshot: {
					ownedHouseCount: 27,
					totalHouses: 27,
				},
			},
		});
	});

	it("manage_debt vay và trả nợ cập nhật đúng tiền mặt, tổng nợ, giữ nguyên hoạt động ở mốc 9 tỏi và chặn trả vượt tiền mặt", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 5,
					}),
				},
				{
					// Vay 9 tỏi → tiền 14, nợ 9 (chưa phá sản vì ngưỡng là > 9)
					stream: toolCallStream("c-borrow-9", "manage_debt", {
						player: "Minh",
						action: "borrow",
						amount: 9,
					}),
				},
				{
					// Trả 4 tỏi → tiền 10, nợ 5
					stream: toolCallStream("c-repay-4", "manage_debt", {
						player: "Minh",
						action: "repay",
						amount: 4,
					}),
				},
				{
					// Trả vượt tổng nợ còn lại (yêu cầu 8 khi chỉ còn nợ 5) → trừ đúng 5 tỏi kèm cảnh báo mềm
					stream: toolCallStream("c-repay-over", "manage_debt", {
						player: "Minh",
						action: "repay",
						amount: 8,
					}),
				},
				{
					// Vy vay 6 tỏi rồi thử trả khi thiếu tiền mặt (Minh không còn nợ cũng bị từ chối)
					stream: toolCallStream("c-repay-none", "manage_debt", {
						player: "Minh",
						action: "repay",
						amount: 1,
					}),
				},
				{ stream: textStream("Đã cập nhật khoản vay và trả nợ cho Minh.") },
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Minh vay 9 tỏi rồi trả dần",
			}),
		);

		expect(findToolOutput(chunks, "c-borrow-9")).toMatchObject({
			output: {
				ok: true,
				action: "borrow",
				player: "Minh",
				amount: 9,
				cash: 14,
				debt: 9,
				bankrupted: false,
				returnedTiles: [],
				endGameSignals: [],
				snapshot: {
					players: [
						{ name: "Minh", cash: 14, debt: 9, bankrupt: false },
						{ name: "Vy", cash: 5, debt: 0, bankrupt: false },
					],
				},
			},
		});

		expect(findToolOutput(chunks, "c-repay-4")).toMatchObject({
			output: {
				ok: true,
				action: "repay",
				player: "Minh",
				amount: 4,
				cash: 10,
				debt: 5,
				bankrupted: false,
				warnings: [],
			},
		});

		const overOut = findToolOutput(chunks, "c-repay-over");
		expect(overOut).toMatchObject({
			output: {
				ok: true,
				action: "repay",
				player: "Minh",
				amount: 5,
				cash: 5,
				debt: 0,
				bankrupted: false,
			},
		});
		if (overOut?.type === "tool-output-available") {
			const out = overOut.output as { warnings: string[] };
			expect(out.warnings.length).toBeGreaterThan(0);
		}

		expect(findToolOutput(chunks, "c-repay-none")).toMatchObject({
			output: { ok: false },
		});

		const conv = await backend.getConversation(id);
		const minh = conv?.match?.players.find((p) => p.name === "Minh");
		expect(minh?.cash).toBe(5);
		expect(minh?.debt).toBe(0);
		expect(minh?.bankrupt).toBe(false);
	});

	it("manage_debt từ chối trả nợ khi không đủ tiền mặt", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 2,
					}),
				},
				{ stream: textStream("Ván bắt đầu.") },
				{
					stream: toolCallStream("c-repay-short", "manage_debt", {
						player: "Minh",
						action: "repay",
						amount: 5,
					}),
				},
				{ stream: textStream("Minh chưa đủ tiền mặt để trả 5 tỏi nợ.") },
			],
		});
		const { backend, db } = setupBackend(model);
		const { id } = await backend.createConversation();

		await readAll(await backend.sendMessage(id, { id: "u1", text: "Bắt đầu" }));

		const match = await loadMatch(db, id);
		if (match) {
			const minh = match.players.find((p) => p.name === "Minh");
			if (minh) minh.debt = 6;
			await saveMatch(db, id, match, new Date("2026-01-01T00:00:10Z"));
		}

		const chunks = await readAll(
			await backend.sendMessage(id, { id: "u2", text: "Minh trả 5 tỏi nợ" }),
		);

		expect(findToolOutput(chunks, "c-repay-short")).toMatchObject({
			output: { ok: false, shortfall: 3 },
		});

		const conv = await backend.getConversation(id);
		const minh = conv?.match?.players.find((p) => p.name === "Minh");
		expect(minh?.cash).toBe(2);
		expect(minh?.debt).toBe(6);
	});

	it("manage_debt tự động đánh dấu phá sản khi tổng nợ vượt quá 9 tỏi, thu hồi toàn bộ nhà về Ngân hàng và báo one_survivor khi chỉ còn 1 người", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 20,
					}),
				},
				{
					stream: toolCallStream("c-buy-1", "trade_property", {
						player: "Minh",
						action: "buy",
						tile: 1,
					}),
				},
				{
					stream: toolCallStream("c-buy-4", "trade_property", {
						player: "Minh",
						action: "buy",
						tile: 4,
					}),
				},
				{
					stream: toolCallStream("c-buy-vy", "trade_property", {
						player: "Vy",
						action: "buy",
						tile: 6,
					}),
				},
				{
					// Minh vay 9 tỏi → vẫn còn sống
					stream: toolCallStream("c-borrow-9", "manage_debt", {
						player: "Minh",
						action: "borrow",
						amount: 9,
					}),
				},
				{
					// Minh vay thêm 1 tỏi → tổng nợ 10 > 9 → phá sản, thu hồi Ô 1 và Ô 4, còn mỗi Vy → one_survivor
					stream: toolCallStream("c-borrow-1", "manage_debt", {
						player: "Minh",
						action: "borrow",
						amount: 1,
					}),
				},
				{
					// Người đã phá sản không thể vay/trả hay giao dịch nữa
					stream: toolCallStream("c-after-bankrupt", "manage_debt", {
						player: "Minh",
						action: "borrow",
						amount: 1,
					}),
				},
				{ stream: textStream("Minh đã phá sản, chỉ còn Vy trên bàn cờ!") },
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Minh mua nhà rồi vay nợ quá ngưỡng",
			}),
		);

		expect(findToolOutput(chunks, "c-borrow-9")).toMatchObject({
			output: {
				ok: true,
				debt: 9,
				bankrupted: false,
				returnedTiles: [],
				endGameSignals: [],
			},
		});

		expect(findToolOutput(chunks, "c-borrow-1")).toMatchObject({
			output: {
				ok: true,
				action: "borrow",
				player: "Minh",
				amount: 1,
				debt: 10,
				bankrupted: true,
				returnedTiles: [1, 4],
				endGameSignals: [{ reason: "one_survivor", survivor: "Vy" }],
				snapshot: {
					ownedHouseCount: 1,
					players: [
						{ name: "Minh", debt: 10, houses: 0, bankrupt: true },
						{ name: "Vy", houses: 1, bankrupt: false },
					],
				},
			},
		});

		expect(findToolOutput(chunks, "c-after-bankrupt")).toMatchObject({
			output: { ok: false },
		});

		const conv = await backend.getConversation(id);
		expect(conv?.match?.properties).toEqual({ "6": "Vy" });
		const minh = conv?.match?.players.find((p) => p.name === "Minh");
		expect(minh?.bankrupt).toBe(true);
		expect(minh?.inSchool).toBe(false);
		expect(minh?.stuckCard).toBeNull();
	});

	it("end_match dừng đồng hồ, chốt trạng thái kết thúc và tính bảng xếp hạng theo số nhà nhiều nhất rồi mới đến tài sản ròng", async () => {
		// Kịch bản 4 Người chơi kiểm tra toàn bộ tiêu chí xếp hạng:
		// - An: 3 nhà (Ô 1 giá 5, Ô 2 giá 5, Ô 3 giá 5 → tổng giá mua 15), tiền 2, nợ 8 → tài sản ròng = 2 + 15 - 8 = 9 (Hạng 1 vì nhiều nhà nhất dù tài sản ròng thấp hơn Bình)
		// - Bình: 2 nhà (Ô 33 giá 10, Ô 36 giá 10 → tổng giá mua 20), tiền 12, nợ 2 → tài sản ròng = 12 + 20 - 2 = 30 (Hạng 2)
		// - Chi: 2 nhà (Ô 4 giá 6, Ô 6 giá 6 → tổng giá mua 12), tiền 10, nợ 0 → tài sản ròng = 10 + 12 - 0 = 22 (Hạng 3 vì hòa 2 nhà với Bình nhưng tài sản ròng 22 < 30)
		// - Dũng: phá sản (0 nhà, tiền 3, nợ 10 → tài sản ròng -7) (Hạng 4 — luôn xếp sau người chưa phá sản)
		let currentMs = Date.UTC(2026, 0, 1, 10, 0, 0);
		const now = () => {
			currentMs += 1000;
			return new Date(currentMs);
		};

		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["An", "Bình", "Chi", "Dũng"],
						startingCash: 10,
						durationMinutes: 20,
					}),
				},
				{ stream: textStream("Ván chơi 4 người đã sẵn sàng.") },
				{
					stream: toolCallStream("c-end", "end_match", {
						reason: "operator_request",
					}),
				},
				{
					// Gọi lại end_match lần 2 hoặc giao dịch sau khi đã kết thúc đều bị từ chối sạch
					stream: toolCallStream("c-end-again", "end_match", {}),
				},
				{
					stream: toolCallStream("c-buy-after-end", "trade_property", {
						player: "An",
						action: "buy",
						tile: 8,
					}),
				},
				{
					stream: toolCallStream("c-debt-after-end", "manage_debt", {
						player: "An",
						action: "borrow",
						amount: 2,
					}),
				},
				{ stream: textStream("Ván chơi kết thúc, An giành quán quân!") },
				{
					stream: toolCallStream("c-move-after-end", "record_move_and_tile", {
						player: "An",
						steps: 3,
					}),
				},
				{
					stream: toolCallStream("c-qa-after-end", "record_question_result", {
						player: "An",
						difficulty: "easy",
						question: "Câu hỏi sau khi hết ván?",
						playerAnswer: "Đáp án",
						correct: true,
					}),
				},
				{
					stream: toolCallStream("c-steal-after-end", "resolve_steal", {
						stealer: "Bình",
					}),
				},
				{ stream: textStream("Ván chơi đã khép lại rồi nha.") },
			],
		});
		const { backend, db } = setupBackend(model, { now });
		const { id } = await backend.createConversation();

		await readAll(await backend.sendMessage(id, { id: "u1", text: "Bắt đầu" }));

		const match = await loadMatch(db, id);
		expect(match).not.toBeNull();
		const startedAt = match?.timerStartedAt ?? 0;
		if (match) {
			const an = match.players.find((p) => p.name === "An");
			const binh = match.players.find((p) => p.name === "Bình");
			const chi = match.players.find((p) => p.name === "Chi");
			const dung = match.players.find((p) => p.name === "Dũng");
			if (an) {
				an.cash = 2;
				an.debt = 8;
			}
			if (binh) {
				binh.cash = 12;
				binh.debt = 2;
			}
			if (chi) {
				chi.cash = 10;
				chi.debt = 0;
			}
			if (dung) {
				dung.cash = 3;
				dung.debt = 10;
				dung.bankrupt = true;
			}
			match.properties = {
				"1": "An",
				"2": "An",
				"3": "An",
				"33": "Bình",
				"36": "Bình",
				"4": "Chi",
				"6": "Chi",
			};
			match.activeSteal = {
				tile: 4,
				difficulty: "easy",
				question: "Câu đang mở?",
				originalPlayer: "Chi",
				reward: 1,
				status: "open",
				stealer: null,
			};
			await saveMatch(db, id, match, new Date(startedAt + 5_000));
		}

		// Tua đồng hồ thêm 5 phút trước khi chốt kết thúc ván
		currentMs = startedAt + 5 * 60_000;

		const chunks = await readAll(
			await backend.sendMessage(id, { id: "u2", text: "Kết thúc ván chơi đi" }),
		);

		const endOut = findToolOutput(chunks, "c-end");
		expect(endOut).toMatchObject({
			output: {
				ok: true,
				reason: "operator_request",
				winners: ["An"],
				rankings: [
					{
						rank: 1,
						name: "An",
						houses: 3,
						cash: 2,
						debt: 8,
						propertyValue: 15,
						netWorth: 9,
						bankrupt: false,
					},
					{
						rank: 2,
						name: "Bình",
						houses: 2,
						cash: 12,
						debt: 2,
						propertyValue: 20,
						netWorth: 30,
						bankrupt: false,
					},
					{
						rank: 3,
						name: "Chi",
						houses: 2,
						cash: 10,
						debt: 0,
						propertyValue: 12,
						netWorth: 22,
						bankrupt: false,
					},
					{
						rank: 4,
						name: "Dũng",
						houses: 0,
						cash: 3,
						debt: 10,
						propertyValue: 0,
						netWorth: -7,
						bankrupt: true,
					},
				],
				snapshot: {
					status: "finished",
					timerRunning: false,
					activeSteal: null,
				},
			},
		});

		expect(findToolOutput(chunks, "c-end-again")).toMatchObject({
			output: { ok: false },
		});
		expect(findToolOutput(chunks, "c-buy-after-end")).toMatchObject({
			output: { ok: false },
		});
		expect(findToolOutput(chunks, "c-debt-after-end")).toMatchObject({
			output: { ok: false },
		});

		const postFinishChunks = await readAll(
			await backend.sendMessage(id, {
				id: "u3",
				text: "Thử di chuyển, trả lời và cướp câu sau khi đã kết thúc",
			}),
		);
		expect(findToolOutput(postFinishChunks, "c-move-after-end")).toMatchObject({
			output: { ok: false },
		});
		expect(findToolOutput(postFinishChunks, "c-qa-after-end")).toMatchObject({
			output: { ok: false },
		});
		expect(findToolOutput(postFinishChunks, "c-steal-after-end")).toMatchObject(
			{
				output: { ok: false },
			},
		);

		const conv = await backend.getConversation(id);
		expect(conv?.match?.status).toBe("finished");
		expect(conv?.match?.timerRunning).toBe(false);
		expect(conv?.match?.timerStartedAt).toBeNull();
		expect(conv?.match?.finishedAt).not.toBeNull();
		expect(conv?.match?.elapsedMs).toBeGreaterThanOrEqual(5 * 60_000);
		expect(conv?.match?.activeSteal).toBeNull();
		expect(conv?.match?.qaHistory).toHaveLength(0);
		expect(conv?.match?.players.find((p) => p.name === "An")?.tile).toBe(0);
		expect(conv?.match?.rankings?.map((r) => [r.rank, r.name])).toEqual([
			[1, "An"],
			[2, "Bình"],
			[3, "Chi"],
			[4, "Dũng"],
		]);
	});

	it("end_match xử lý đồng hạng khi bằng cả số nhà lẫn tài sản ròng và tự nhận diện lý do hết giờ (time_expired)", async () => {
		let currentMs = Date.UTC(2026, 0, 1, 10, 0, 0);
		const now = () => {
			currentMs += 1000;
			return new Date(currentMs);
		};

		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy", "Hùng"],
						startingCash: 10,
						durationMinutes: 15,
					}),
				},
				{ stream: textStream("Ván 15 phút bắt đầu.") },
				{
					// Khi đồng hồ đã vượt 15 phút, cả di chuyển lẫn giao dịch đều báo tín hiệu time_expired
					stream: toolCallStream("c-move-late", "record_move_and_tile", {
						player: "Hùng",
						targetTile: 1,
					}),
				},
				{
					stream: toolCallStream("c-buy-late", "trade_property", {
						player: "Hùng",
						action: "buy",
						tile: 1,
					}),
				},
				{
					// Bỏ trống reason → tự nhận diện time_expired
					stream: toolCallStream("c-end-auto", "end_match", {}),
				},
				{ stream: textStream("Hết giờ rồi, Minh và Vy đồng hạng nhất!") },
			],
		});
		const { backend, db } = setupBackend(model, { now });
		const { id } = await backend.createConversation();

		await readAll(await backend.sendMessage(id, { id: "u1", text: "Bắt đầu" }));

		const match = await loadMatch(db, id);
		const startedAt = match?.timerStartedAt ?? 0;
		if (match) {
			// Minh: 1 nhà Ô 4 (giá 6), tiền 10, nợ 0 → tài sản ròng 16
			// Vy:   1 nhà Ô 6 (giá 6), tiền 12, nợ 2 → tài sản ròng 16 (đồng hạng nhất với Minh!)
			// Hùng: sau khi mua Ô 1 (giá 5) còn tiền 5, nợ 0 → 1 nhà, tài sản ròng 10 (hạng 3, không phải hạng 2)
			const vy = match.players.find((p) => p.name === "Vy");
			if (vy) {
				vy.cash = 12;
				vy.debt = 2;
			}
			const hung = match.players.find((p) => p.name === "Hùng");
			if (hung) {
				hung.tile = 1;
			}
			match.properties = {
				"4": "Minh",
				"6": "Vy",
			};
			await saveMatch(db, id, match, new Date(startedAt + 1000));
		}

		// Tua qua mốc 15 phút
		currentMs = startedAt + 16 * 60_000;

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u2",
				text: "Hùng mua nốt ô 1 rồi kết thúc vì hết giờ",
			}),
		);

		expect(findToolOutput(chunks, "c-move-late")).toMatchObject({
			output: {
				ok: true,
				endGameSignals: [{ reason: "time_expired" }],
			},
		});

		expect(findToolOutput(chunks, "c-buy-late")).toMatchObject({
			output: {
				ok: true,
				endGameSignals: [{ reason: "time_expired" }],
			},
		});

		expect(findToolOutput(chunks, "c-end-auto")).toMatchObject({
			output: {
				ok: true,
				reason: "time_expired",
				winners: ["Minh", "Vy"],
				rankings: [
					{ rank: 1, name: "Minh", houses: 1, netWorth: 16, bankrupt: false },
					{ rank: 1, name: "Vy", houses: 1, netWorth: 16, bankrupt: false },
					{ rank: 3, name: "Hùng", houses: 1, netWorth: 10, bankrupt: false },
				],
			},
		});
	});
});
