import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { loadMatch, saveMatch } from "./match-store";
import {
	controllableClock,
	findToolOutput,
	readAll,
	setupBackend,
	textStream,
	toolCallStream,
} from "./test-helpers";

describe("di chuyển, vòng qua ô 0, trả tiền thuê và hỏi–đáp qua seam Backend", () => {
	it("record_move_and_tile di chuyển theo số bước và theo ô đích, đi qua hoặc dừng Ô 0 thu 1 tỏi từ mỗi Người chơi khác", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy", "Hùng"],
						startingCash: 10,
					}),
				},
				{
					stream: toolCallStream("c-move-1", "record_move_and_tile", {
						player: "Minh",
						steps: 5,
					}),
				},
				{
					stream: toolCallStream("c-move-2", "record_move_and_tile", {
						player: "Minh",
						targetTile: 38,
					}),
				},
				{
					stream: toolCallStream("c-move-3", "record_move_and_tile", {
						player: "Minh",
						steps: 5,
					}),
				},
				{ stream: textStream("Minh đi qua Ô Bắt đầu và thu tiền rồi nha!") },
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Bắt đầu ván rồi cho Minh đi",
			}),
		);

		expect(findToolOutput(chunks, "c-move-1")).toMatchObject({
			output: {
				ok: true,
				player: "Minh",
				fromTile: 0,
				toTile: 5,
				passedStart: false,
				tile: {
					index: 5,
					kind: "property",
					name: "Tỏi cô đơn Lý Sơn",
					price: 10,
					rent: 5,
					resale: 6,
				},
				startPayout: null,
				rentPayment: null,
				warnings: [],
			},
		});

		expect(findToolOutput(chunks, "c-move-2")).toMatchObject({
			output: {
				ok: true,
				fromTile: 5,
				toTile: 38,
				passedStart: false,
			},
		});

		expect(findToolOutput(chunks, "c-move-3")).toMatchObject({
			output: {
				ok: true,
				fromTile: 38,
				toTile: 3,
				passedStart: true,
				startPayout: {
					totalCollected: 2,
					payments: [
						{ payer: "Vy", paidCash: 1, addedDebt: 0, bankrupted: false },
						{ payer: "Hùng", paidCash: 1, addedDebt: 0, bankrupted: false },
					],
				},
				endGameSignals: [],
			},
		});

		const loaded = await backend.getConversation(id);
		expect(loaded?.match?.players).toMatchObject([
			{ name: "Minh", tile: 3, cash: 12, debt: 0, bankrupt: false },
			{ name: "Vy", tile: 0, cash: 9, debt: 0, bankrupt: false },
			{ name: "Hùng", tile: 0, cash: 9, debt: 0, bankrupt: false },
		]);
	});

	it("dừng đúng Ô 0 tự động tăng nợ cho Người chơi hết tiền mặt và phá sản thu hồi nhà khi nợ vượt 9 tỏi", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 0,
					}),
				},
				{ stream: textStream("Ván bắt đầu!") },
				{
					stream: toolCallStream("c-move-zero", "record_move_and_tile", {
						player: "Minh",
						targetTile: 0,
					}),
				},
				{ stream: textStream("Minh về đúng Ô Bắt đầu, Vy phá sản rồi!") },
			],
		});
		const { backend, db } = setupBackend(model);
		const { id } = await backend.createConversation();

		await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Khởi tạo" }),
		);

		// Seed Minh near Tile 0 and Vy at 9 tỏi debt owning tiles 1 & 4 (trade/debt tools come in #12).
		const seeded = await loadMatch(db, id);
		expect(seeded).not.toBeNull();
		if (seeded) {
			seeded.players[0].tile = 36;
			seeded.players[1].debt = 9;
			seeded.properties = { "1": "Vy", "4": "Vy" };
			await saveMatch(db, id, seeded, new Date(Date.UTC(2026, 0, 1, 0, 1, 0)));
		}

		const chunks = await readAll(
			await backend.sendMessage(id, { id: "u2", text: "Minh về ô 0" }),
		);

		expect(findToolOutput(chunks, "c-move-zero")).toMatchObject({
			output: {
				ok: true,
				fromTile: 36,
				toTile: 0,
				passedStart: true,
				startPayout: {
					totalCollected: 1,
					payments: [
						{
							payer: "Vy",
							paidCash: 0,
							addedDebt: 1,
							bankrupted: true,
							returnedTiles: [1, 4],
						},
					],
				},
				endGameSignals: [{ reason: "one_survivor", survivor: "Minh" }],
			},
		});

		const loaded = await backend.getConversation(id);
		expect(loaded?.match?.players).toMatchObject([
			{ name: "Minh", tile: 0, cash: 1, debt: 0, bankrupt: false },
			{
				name: "Vy",
				cash: 0,
				debt: 10,
				bankrupt: true,
				inSchool: false,
				stuckCard: null,
			},
		]);
		expect(loaded?.match?.properties).toEqual({});
	});

	it("dừng trên ô Đất câu hỏi đã có chủ trừ đúng tiền thuê hoặc báo thiếu tiền mà không tự vay nợ", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 4,
					}),
				},
				{ stream: textStream("Bắt đầu!") },
				{
					stream: toolCallStream("c-rent-ok", "record_move_and_tile", {
						player: "Minh",
						targetTile: 4,
					}),
				},
				{
					stream: toolCallStream("c-rent-short", "record_move_and_tile", {
						player: "Minh",
						targetTile: 20,
					}),
				},
				{ stream: textStream("Minh cần xoay thêm tiền để trả thuê nhé!") },
			],
		});
		const { backend, db } = setupBackend(model);
		const { id } = await backend.createConversation();

		await readAll(await backend.sendMessage(id, { id: "u1", text: "Bắt đầu" }));

		const seeded = await loadMatch(db, id);
		if (seeded) {
			// Tile 4 (price 7 → rent 2), Tile 20 (price 10 → rent 5) owned by Vy.
			seeded.properties = { "4": "Vy", "20": "Vy" };
			await saveMatch(db, id, seeded, new Date(Date.UTC(2026, 0, 1, 0, 1, 0)));
		}

		const chunks = await readAll(
			await backend.sendMessage(id, { id: "u2", text: "Minh đi hai ô" }),
		);

		// First move: Minh has 4 tỏi, Tile 4 rent is 2 → pays 2 (cash becomes 2, Vy becomes 6).
		expect(findToolOutput(chunks, "c-rent-ok")).toMatchObject({
			output: {
				ok: true,
				toTile: 4,
				rentPayment: {
					owner: "Vy",
					amount: 2,
					paid: true,
					shortfall: 0,
				},
			},
		});

		// Second move: Minh has 2 tỏi, Tile 20 rent is 5 → insufficient cash, shortfall 3, NO auto-debt!
		expect(findToolOutput(chunks, "c-rent-short")).toMatchObject({
			output: {
				ok: true,
				toTile: 20,
				rentPayment: {
					owner: "Vy",
					amount: 5,
					paid: false,
					shortfall: 3,
				},
			},
		});
		const shortOut = findToolOutput(chunks, "c-rent-short") as
			| { output?: { warnings?: string[] } }
			| undefined;
		expect(shortOut?.output?.warnings?.length).toBeGreaterThan(0);

		const loaded = await backend.getConversation(id);
		expect(loaded?.match?.players).toMatchObject([
			{ name: "Minh", tile: 20, cash: 2, debt: 0 },
			{ name: "Vy", tile: 0, cash: 6, debt: 0 },
		]);
	});

	it("đi vào Ô 10 bình thường chỉ là thăm Trường học; di chuyển khi đang bị phạt ở Trường học trả cảnh báo mềm thay vì chặn cứng (ADR-0004)", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
					}),
				},
				{
					stream: toolCallStream("c-visit", "record_move_and_tile", {
						player: "Minh",
						targetTile: 10,
					}),
				},
				{ stream: textStream("Minh chỉ ghé thăm Trường học thôi!") },
				{
					stream: toolCallStream("c-detained-move", "record_move_and_tile", {
						player: "Vy",
						targetTile: 15,
					}),
				},
				{ stream: textStream("Vy đang ở Trường học, xác nhận giúp Lan nha!") },
			],
		});
		const { backend, db } = setupBackend(model);
		const { id } = await backend.createConversation();

		const chunks1 = await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Minh tới ô 10" }),
		);
		expect(findToolOutput(chunks1, "c-visit")).toMatchObject({
			output: {
				ok: true,
				toTile: 10,
				tile: { index: 10, kind: "school", name: "Trường học" },
				warnings: [],
			},
		});

		const afterVisit = await backend.getConversation(id);
		expect(afterVisit?.match?.players[0]?.inSchool).toBe(false);

		const seeded = await loadMatch(db, id);
		if (seeded) {
			seeded.players[1].tile = 10;
			seeded.players[1].inSchool = true;
			await saveMatch(db, id, seeded, new Date(Date.UTC(2026, 0, 1, 0, 2, 0)));
		}

		const chunks2 = await readAll(
			await backend.sendMessage(id, { id: "u2", text: "Vy đi tới ô 15" }),
		);
		const detainedOut = findToolOutput(chunks2, "c-detained-move") as
			| { output?: { ok: boolean; toTile: number; warnings: string[] } }
			| undefined;
		expect(detainedOut?.output?.ok).toBe(true);
		expect(detainedOut?.output?.toTile).toBe(15);
		expect(detainedOut?.output?.warnings.length).toBeGreaterThan(0);
		expect(detainedOut?.output?.warnings[0]).toMatch(/Trường học/i);

		const afterMove = await backend.getConversation(id);
		expect(afterMove?.match?.players[1]?.tile).toBe(15);
	});

	it("draw_question rút câu hỏi đúng chủ đề ô và độ khó, đồng thời tránh lặp lại các mức đã sai của thẻ đang kẹt", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
					}),
				},
				{ stream: textStream("Sẵn sàng!") },
				{
					stream: toolCallStream("c-draw-theme", "draw_question", {
						player: "Minh",
						tile: 21,
						difficulty: "easy",
					}),
				},
				{
					stream: toolCallStream("c-draw-blocked", "draw_question", {
						player: "Vy",
						difficulty: "easy",
					}),
				},
				{
					stream: toolCallStream("c-draw-auto", "draw_question", {
						player: "Vy",
					}),
				},
				{
					stream: toolCallStream("c-draw-nonprop", "draw_question", {
						tile: 2,
						difficulty: "medium",
					}),
				},
				{ stream: textStream("Lan đã rút câu hỏi xong rồi nha!") },
			],
		});
		const { backend, db } = setupBackend(model, {
			random: () => 0,
		});
		const { id } = await backend.createConversation();

		await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Khởi tạo" }),
		);

		// Seed Vy stuck on Tile 4 ("Chùa Thiên Ấn", "Di tích") having failed easy & medium — only hard remains.
		const seeded = await loadMatch(db, id);
		if (seeded) {
			seeded.players[1].tile = 4;
			seeded.players[1].stuckCard = {
				tile: 4,
				failedDifficulties: ["easy", "medium"],
			};
			await saveMatch(db, id, seeded, new Date(Date.UTC(2026, 0, 1, 0, 1, 0)));
		}

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u2",
				text: "Rút câu hỏi giúp tụi mình",
			}),
		);

		// Tile 21 is "Cổng Tò Vò" (topic: "Cổng Tò Vò"), easy question in catalog is dt-cong-to-vo-easy.
		expect(findToolOutput(chunks, "c-draw-theme")).toMatchObject({
			output: {
				ok: true,
				tile: 21,
				tileName: "Cổng Tò Vò",
				theme: "Di tích",
				themeMatched: true,
				difficulty: "easy",
				reward: 1,
				questionId: "dt-cong-to-vo-easy",
				warnings: [],
			},
		});

		// Vy already failed easy & medium on Tile 4 → requesting easy is rejected with remainingDifficulties: ["hard"].
		expect(findToolOutput(chunks, "c-draw-blocked")).toMatchObject({
			output: {
				ok: false,
				failedDifficulties: ["easy", "medium"],
				remainingDifficulties: ["hard"],
			},
		});

		// Omitting difficulty for stuck Vy auto-picks the only remaining difficulty ("hard") on "Chùa Thiên Ấn" ("Di tích").
		expect(findToolOutput(chunks, "c-draw-auto")).toMatchObject({
			output: {
				ok: true,
				tile: 4,
				theme: "Di tích",
				themeMatched: true,
				difficulty: "hard",
				reward: 3,
				remainingDifficulties: ["hard"],
			},
		});

		// Drawing on non-property tile (Tile 2 Challenge) succeeds with a soft warning (ADR-0004).
		const nonPropOut = findToolOutput(chunks, "c-draw-nonprop") as
			| { output?: { ok: boolean; difficulty: string; warnings: string[] } }
			| undefined;
		expect(nonPropOut?.output?.ok).toBe(true);
		expect(nonPropOut?.output?.difficulty).toBe("medium");
		expect(nonPropOut?.output?.warnings.length).toBeGreaterThan(0);
	});

	it("record_question_result ghi gộp di chuyển + hỏi–đáp, đối chiếu bộ câu hỏi mẫu lẫn thẻ giấy tự do, cộng đúng thưởng 1/2/3 tỏi và báo khả năng mua nhà", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 4,
					}),
				},
				{
					// Combined move (0 -> 4) + catalog-matched Hard question (+3 tỏi -> 7 tỏi, just enough for Tile 4 price 7).
					stream: toolCallStream("c-qa-catalog", "record_question_result", {
						player: "Minh",
						tile: 4,
						difficulty: "hard",
						question:
							"vao thoi chua nguyen o dang trong vi chua nao da ban bien ngach sac tu thien an tu cho ngoi chua",
						playerAnswer: "Chúa Nguyễn Phúc Chu",
						correct: true,
					}),
				},
				{
					// Free-form physical card NOT in catalog on Tile 20 (price 10), Easy (+1 tỏi -> 8 tỏi, shortfall 2 to buy).
					stream: toolCallStream("c-qa-freeform", "record_question_result", {
						player: "Minh",
						tile: 20,
						difficulty: "easy",
						question: "Thẻ giấy tự do: Gốm Mỹ Thiện nổi tiếng ở huyện nào?",
						playerAnswer: "Bình Sơn",
						correct: true,
						explanation:
							"Làng gốm Mỹ Thiện nằm ở thị trấn Châu Ổ, huyện Bình Sơn.",
					}),
				},
				{
					// Combined move passing Tile 0 (20 -> 9, +1 tỏi from Vy) + Medium (+2 tỏi -> 11 tỏi) on Tile 9 (price 5).
					stream: toolCallStream("c-qa-wrap", "record_question_result", {
						player: "Minh",
						tile: 9,
						difficulty: "medium",
						question:
							"Thẻ giấy: Thành cổ Quảng Ngãi được xây dựng từ triều đại nào?",
						playerAnswer: "Triều Nguyễn",
						correct: true,
						explanation:
							"Thành cổ Quảng Ngãi xây từ thời vua Gia Long nhà Nguyễn.",
					}),
				},
				{ stream: textStream("Minh trả lời xuất sắc cả ba câu luôn!") },
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Minh đi ô 4, ô 20 rồi vòng qua ô 9 trả lời câu hỏi",
			}),
		);

		expect(findToolOutput(chunks, "c-qa-catalog")).toMatchObject({
			output: {
				ok: true,
				player: "Minh",
				tile: 4,
				tileName: "Chùa Thiên Ấn",
				difficulty: "hard",
				correct: true,
				reward: 3,
				move: {
					fromTile: 0,
					toTile: 4,
					passedStart: false,
				},
				catalogMatch: {
					id: "dt-chua-thien-an-hard",
					answer: "Chúa Nguyễn Phúc Chu.",
				},
				purchaseOption: {
					tile: 4,
					price: 7,
					unowned: true,
					affordable: true,
					shortfall: 0,
				},
				sentToSchool: false,
				stealOpened: false,
			},
		});

		expect(findToolOutput(chunks, "c-qa-freeform")).toMatchObject({
			output: {
				ok: true,
				tile: 20,
				difficulty: "easy",
				correct: true,
				reward: 1,
				catalogMatch: null,
				purchaseOption: {
					tile: 20,
					price: 10,
					unowned: true,
					affordable: false,
					shortfall: 2,
				},
			},
		});

		expect(findToolOutput(chunks, "c-qa-wrap")).toMatchObject({
			output: {
				ok: true,
				tile: 9,
				difficulty: "medium",
				correct: true,
				reward: 2,
				move: {
					fromTile: 20,
					toTile: 9,
					passedStart: true,
					startPayout: { totalCollected: 1 },
				},
				purchaseOption: {
					tile: 9,
					price: 5,
					unowned: true,
					affordable: true,
					shortfall: 0,
				},
			},
		});

		const loaded = await backend.getConversation(id);
		// Cash: 4 + 3 (hard) + 1 (easy) + 1 (Tile 0) + 2 (medium) = 11; Vy: 4 - 1 = 3.
		expect(loaded?.match?.players).toMatchObject([
			{ name: "Minh", tile: 9, cash: 11, stuckCard: null },
			{ name: "Vy", tile: 0, cash: 3 },
		]);
		expect(loaded?.match?.qaHistory).toHaveLength(3);
		expect(loaded?.match?.qaHistory[0]).toMatchObject({
			player: "Minh",
			tile: 4,
			difficulty: "hard",
			playerAnswer: "Chúa Nguyễn Phúc Chu",
			correct: true,
			stealer: null,
		});
		expect(loaded?.match?.qaHistory[0]?.explanation).toContain("Sắc tứ");
		expect(loaded?.match?.qaHistory[1]).toMatchObject({
			player: "Minh",
			tile: 20,
			difficulty: "easy",
			playerAnswer: "Bình Sơn",
			correct: true,
			explanation: "Làng gốm Mỹ Thiện nằm ở thị trấn Châu Ổ, huyện Bình Sơn.",
			stealer: null,
		});
	});

	it("trả lời sai mở quyền cướp câu hỏi, ghi nhận mức đã thử trên thẻ kẹt và tự động phạt vào Trường học (Ô 10) sau 2 câu sai mà không thu tiền Ô 0", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 10,
					}),
				},
				{
					stream: toolCallStream("c-move", "record_move_and_tile", {
						player: "Minh",
						targetTile: 19,
					}),
				},
				{
					stream: toolCallStream("c-miss-1", "record_question_result", {
						player: "Minh",
						difficulty: "easy",
						question: "Câu dễ ô 19?",
						playerAnswer: "Không biết",
						correct: false,
						explanation: "Đáp án là Xôi măng cá nục.",
					}),
				},
				{
					stream: toolCallStream("c-miss-2", "record_question_result", {
						player: "Minh",
						tile: 19,
						difficulty: "medium",
						question: "Câu vừa ô 19?",
						playerAnswer: "Sai nữa",
						correct: false,
						explanation: "Giải thích câu vừa.",
					}),
				},
				{
					stream: textStream(
						"Minh sai đủ hai câu rồi, vào Trường học Ô 10 nhé!",
					),
				},
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Minh đến ô 18 và sai hai câu",
			}),
		);

		expect(findToolOutput(chunks, "c-miss-1")).toMatchObject({
			output: {
				ok: true,
				correct: false,
				reward: 0,
				stealOpened: true,
				sentToSchool: false,
				remainingDifficulties: ["medium", "hard"],
			},
		});

		expect(findToolOutput(chunks, "c-miss-2")).toMatchObject({
			output: {
				ok: true,
				correct: false,
				move: null,
				stealOpened: true,
				sentToSchool: true,
				remainingDifficulties: [],
			},
		});

		const loaded = await backend.getConversation(id);
		// Minh was at Tile 19 -> sent straight to Tile 10 (detained), NO Tile 0 payout (both still have 10 cash).
		expect(loaded?.match?.players).toMatchObject([
			{
				name: "Minh",
				tile: 10,
				cash: 10,
				inSchool: true,
				stuckCard: null,
			},
			{
				name: "Vy",
				tile: 0,
				cash: 10,
				inSchool: false,
			},
		]);
		// Steal window remains open for the 2nd missed Medium question.
		expect(loaded?.match?.activeSteal).toEqual({
			id: "qa-2",
			tile: 19,
			difficulty: "medium",
			question: "Câu vừa ô 19?",
			originalPlayer: "Minh",
			reward: 2,
			status: "open",
			stealer: null,
			attempt: 1,
			answer: null,
			explanation: "Giải thích câu vừa.",
		});
		expect(loaded?.match?.qaHistory).toHaveLength(2);
	});

	it("resolve_steal cộng đúng thưởng cho người cướp, ghi vào lịch sử hỏi–đáp, giải phóng khỏi Trường học và giữ nguyên thẻ kẹt của người trả lời sai", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy", "Hùng"],
						startingCash: 10,
					}),
				},
				{ stream: textStream("Bắt đầu!") },
				{
					stream: toolCallStream("c-miss", "record_question_result", {
						player: "Minh",
						tile: 4,
						difficulty: "medium",
						question: "Hải đội Hoàng Sa xuất phát từ huyện đảo nào?",
						playerAnswer: "Phú Quốc",
						correct: false,
						explanation: "Hải đội Hoàng Sa xuất phát từ huyện đảo Lý Sơn.",
					}),
				},
				{
					// Self-steal should be rejected.
					stream: toolCallStream("c-self-steal", "resolve_steal", {
						stealer: "Minh",
					}),
				},
				{
					// Failed steal keeps steal open and awards 0.
					stream: toolCallStream("c-wrong-steal", "resolve_steal", {
						stealer: "Hùng",
						correct: false,
					}),
				},
				{
					// Vy (currently detained in School) steals correctly -> +2 tỏi & escapes School immediately!
					stream: toolCallStream("c-win-steal", "resolve_steal", {
						stealer: "Vy",
						correct: true,
					}),
				},
				{
					// Stealing again after already resolved should return ok: false.
					stream: toolCallStream("c-late-steal", "resolve_steal", {
						stealer: "Hùng",
					}),
				},
				{
					stream: textStream(
						"Vy cướp câu thành công, nhận 2 tỏi và ra khỏi Trường học luôn!",
					),
				},
			],
		});
		const { backend, db } = setupBackend(model);
		const { id } = await backend.createConversation();

		await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Khởi tạo" }),
		);

		// Seed Vy detained at School (Tile 10).
		const seeded = await loadMatch(db, id);
		if (seeded) {
			seeded.players[1].tile = 10;
			seeded.players[1].inSchool = true;
			await saveMatch(db, id, seeded, new Date(Date.UTC(2026, 0, 1, 0, 1, 0)));
		}

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u2",
				text: "Minh sai câu vừa ở ô 4, Vy cướp câu đúng",
			}),
		);

		expect(findToolOutput(chunks, "c-self-steal")).toMatchObject({
			output: { ok: false },
		});

		expect(findToolOutput(chunks, "c-wrong-steal")).toMatchObject({
			output: {
				ok: true,
				stealer: "Hùng",
				correct: false,
				reward: 0,
				escapedSchool: false,
			},
		});

		expect(findToolOutput(chunks, "c-win-steal")).toMatchObject({
			output: {
				ok: true,
				stealer: "Vy",
				originalPlayer: "Minh",
				tile: 4,
				difficulty: "medium",
				correct: true,
				reward: 2,
				escapedSchool: true,
				warnings: [],
			},
		});

		expect(findToolOutput(chunks, "c-late-steal")).toMatchObject({
			output: { ok: false },
		});

		const loaded = await backend.getConversation(id);
		expect(loaded?.match?.players).toMatchObject([
			{
				name: "Minh",
				tile: 4,
				cash: 10,
				stuckCard: { tile: 4, failedDifficulties: ["medium"] },
			},
			{
				name: "Vy",
				tile: 10,
				cash: 12,
				inSchool: false,
			},
			{
				name: "Hùng",
				tile: 0,
				cash: 10,
			},
		]);
		expect(loaded?.match?.activeSteal).toMatchObject({
			status: "resolved",
			stealer: "Vy",
		});
		expect(loaded?.match?.qaHistory[0]).toMatchObject({
			player: "Minh",
			tile: 4,
			difficulty: "medium",
			correct: false,
			stealer: "Vy",
		});
	});

	it("giữ đúng biên nợ 9 tỏi chưa phá sản, bỏ qua người đã phá sản khi qua Ô 0, kết hợp trả thuê + hỏi–đáp và không lặp câu đã hỏi", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy", "Hùng"],
						startingCash: 5,
					}),
				},
				{ stream: textStream("Sẵn sàng!") },
				{
					// Minh passes Tile 0 (37 -> 2): Vy (0 cash, 8 debt) -> debt 9 (NOT bankrupt yet); Hùng (already bankrupt) -> skipped.
					stream: toolCallStream("c-lap", "record_move_and_tile", {
						player: "Minh",
						steps: 5,
					}),
				},
				{
					// Combined move (2 -> 4 owned by Vy, rent 2) + Easy question (+1 tỏi) on Tile 4 ("Chùa Thiên Ấn"): net -1 tỏi.
					stream: toolCallStream("c-move-rent-qa", "record_question_result", {
						player: "Minh",
						tile: 4,
						difficulty: "easy",
						question:
							"Vụ thảm sát Sơn Mỹ xảy ra tại xã nào của tỉnh Quảng Ngãi?",
						playerAnswer: "Xã Tịnh Khê",
						correct: true,
					}),
				},
				{
					// Draw easy question on Tile 1 ("Khu chứng tích Sơn Mỹ") — dt-son-my-easy was already asked above, so it must pick another unused easy question!
					stream: toolCallStream("c-draw-next", "draw_question", {
						player: "Minh",
						tile: 1,
						difficulty: "easy",
					}),
				},
				{ stream: textStream("Xong lượt rồi nha!") },
			],
		});
		const { backend, db } = setupBackend(model, {
			random: () => 0,
		});
		const { id } = await backend.createConversation();

		await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Khởi tạo" }),
		);

		const seeded = await loadMatch(db, id);
		if (seeded) {
			seeded.players[0].tile = 37;
			seeded.players[1].cash = 0;
			seeded.players[1].debt = 8;
			seeded.players[2].bankrupt = true;
			seeded.properties = { "4": "Vy" };
			await saveMatch(db, id, seeded, new Date(Date.UTC(2026, 0, 1, 0, 1, 0)));
		}

		const chunks = await readAll(
			await backend.sendMessage(id, { id: "u2", text: "Chạy tiếp lượt" }),
		);

		expect(findToolOutput(chunks, "c-lap")).toMatchObject({
			output: {
				ok: true,
				toTile: 2,
				passedStart: true,
				startPayout: {
					totalCollected: 1,
					payments: [
						{
							payer: "Vy",
							paidCash: 0,
							addedDebt: 1,
							bankrupted: false,
							returnedTiles: [],
						},
					],
				},
				endGameSignals: [],
			},
		});

		expect(findToolOutput(chunks, "c-move-rent-qa")).toMatchObject({
			output: {
				ok: true,
				tile: 4,
				reward: 1,
				move: {
					fromTile: 2,
					toTile: 4,
					rentPayment: {
						owner: "Vy",
						amount: 2,
						paid: true,
						shortfall: 0,
					},
				},
				catalogMatch: { id: "dt-son-my-easy" },
				purchaseOption: {
					tile: 4,
					unowned: false,
					owner: "Vy",
					affordable: false,
				},
			},
		});

		const drawNext = findToolOutput(chunks, "c-draw-next") as
			| { output?: { ok: boolean; questionId: string } }
			| undefined;
		expect(drawNext?.output?.ok).toBe(true);
		expect(drawNext?.output?.questionId).not.toBe("dt-son-my-easy");

		const loaded = await backend.getConversation(id);
		// Minh: 5 + 1 (Tile 0) - 2 (rent) + 1 (easy) = 5; Vy: 0 + 2 (rent) = 2, debt = 9 (still active!).
		expect(loaded?.match?.players).toMatchObject([
			{ name: "Minh", tile: 4, cash: 5, debt: 0, bankrupt: false },
			{ name: "Vy", tile: 0, cash: 2, debt: 9, bankrupt: false },
			{ name: "Hùng", bankrupt: true },
		]);
	});

	it("resolve_steal trả về endGameSignals (kể cả time_expired khi đồng hồ đã hết giờ)", async () => {
		const clock = controllableClock();
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						durationMinutes: 15,
					}),
				},
				{
					stream: toolCallStream("c-miss", "record_question_result", {
						player: "Minh",
						tile: 1,
						difficulty: "easy",
						question: "Câu hỏi thử hết giờ?",
						playerAnswer: "Sai",
						correct: false,
					}),
				},
				{ stream: textStream("Mở quyền cướp câu hỏi!") },
				{
					stream: toolCallStream("c-steal-expired", "resolve_steal", {
						stealer: "Vy",
						correct: true,
					}),
				},
				{ stream: textStream("Vy cướp câu thành công nhưng đã hết giờ!") },
			],
		});
		const { backend } = setupBackend(model, { now: clock.now });
		const { id } = await backend.createConversation();

		await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Bắt đầu và Minh sai" }),
		);

		// Tua đồng hồ vượt quá 15 phút trước khi Vy cướp câu
		clock.advance(16 * 60_000);

		const chunks = await readAll(
			await backend.sendMessage(id, { id: "u2", text: "Vy cướp câu" }),
		);

		expect(findToolOutput(chunks, "c-steal-expired")).toMatchObject({
			output: {
				ok: true,
				stealer: "Vy",
				correct: true,
				reward: 1,
				endGameSignals: [{ reason: "time_expired" }],
			},
		});
	});

	it("draw_question từ chối Người chơi đã phá sản và từ chối sau khi Ván chơi đã kết thúc", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy", "Hùng"],
					}),
				},
				{
					stream: toolCallStream("c-bankrupt", "manage_debt", {
						player: "Hùng",
						action: "borrow",
						amount: 10,
					}),
				},
				{
					stream: toolCallStream("c-draw-bankrupt", "draw_question", {
						player: "Hùng",
						tile: 1,
						difficulty: "easy",
					}),
				},
				{
					stream: toolCallStream("c-end", "end_match", {
						reason: "operator_request",
					}),
				},
				{
					stream: toolCallStream("c-draw-finished-player", "draw_question", {
						player: "Minh",
						tile: 1,
						difficulty: "easy",
					}),
				},
				{
					stream: toolCallStream("c-draw-finished-anon", "draw_question", {
						tile: 1,
						difficulty: "easy",
					}),
				},
				{
					stream: textStream(
						"Không thể rút câu hỏi cho người đã phá sản hoặc khi Ván chơi đã kết thúc.",
					),
				},
			],
		});
		const { backend } = setupBackend(model, { random: () => 0 });
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Kiểm tra chặn rút câu hỏi khi phá sản và sau khi kết thúc",
			}),
		);

		expect(findToolOutput(chunks, "c-draw-bankrupt")).toMatchObject({
			output: { ok: false },
		});
		expect(findToolOutput(chunks, "c-draw-finished-player")).toMatchObject({
			output: { ok: false },
		});
		expect(findToolOutput(chunks, "c-draw-finished-anon")).toMatchObject({
			output: { ok: false },
		});
	});

	it("record_question_result từ chối ghi nhận khi playerAnswer rỗng để tránh chấm sai oan khi Người chơi chưa trả lời", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
					}),
				},
				{
					stream: toolCallStream("c-empty-answer", "record_question_result", {
						player: "Minh",
						tile: 4,
						difficulty: "medium",
						question:
							"Lực lượng quân đội nước nào đã gây ra vụ thảm sát Sơn Mỹ?",
						playerAnswer: "   ",
						correct: false,
					}),
				},
				{ stream: textStream("Mình đọc câu hỏi để Minh trả lời nhé!") },
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Minh đi 4 ô, chọn câu vừa",
			}),
		);

		expect(findToolOutput(chunks, "c-empty-answer")).toMatchObject({
			output: { ok: false },
		});

		const loaded = await backend.getConversation(id);
		expect(loaded?.match?.activeSteal).toBeNull();
		expect(loaded?.match?.qaHistory).toHaveLength(0);
		expect(loaded?.match?.players[0]?.stuckCard).toBeNull();
	});

	it("ẩn đáp án khi mở quyền cướp, tăng attempt khi cướp sai và công bố đáp án lũy đẳng khi hết giờ", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
					}),
				},
				{
					stream: toolCallStream("c-miss", "record_question_result", {
						player: "Minh",
						tile: 1,
						difficulty: "easy",
						question:
							"Vụ thảm sát Sơn Mỹ xảy ra tại xã nào của tỉnh Quảng Ngãi?",
						playerAnswer: "Xã Tịnh Ấn",
						correct: false,
					}),
				},
				{
					stream: toolCallStream("c-steal-wrong", "resolve_steal", {
						stealer: "Vy",
						correct: false,
					}),
				},
				{ stream: textStream("Chưa đúng rồi, ai cướp tiếp trong 5 giây nào!") },
			],
		});
		const { backend } = setupBackend(model, { random: () => 0 });
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Minh trả lời sai, Vy cướp cũng sai",
			}),
		);

		const missOutput = findToolOutput(chunks, "c-miss") as {
			output: {
				ok: boolean;
				stealOpened: boolean;
				catalogMatch: { id: string; answer: string; explanation: string };
				qaEntry: { id: string; explanation: string };
				snapshot: { activeSteal: Record<string, unknown> };
			};
		};
		expect(missOutput.output.stealOpened).toBe(true);
		expect(missOutput.output.catalogMatch.id).toBe("dt-son-my-easy");
		expect(missOutput.output.catalogMatch.answer).toBe("");
		expect(missOutput.output.catalogMatch.explanation).toBe("");
		expect(missOutput.output.qaEntry.explanation).toBe("");
		expect(missOutput.output.snapshot.activeSteal.answer).toBeUndefined();
		expect(missOutput.output.snapshot.activeSteal.explanation).toBeUndefined();

		const wrongStealOutput = findToolOutput(chunks, "c-steal-wrong") as {
			output: {
				ok: boolean;
				correct: boolean;
				attempt: number;
				snapshot: { activeSteal: { attempt: number; answer?: string } };
			};
		};
		expect(wrongStealOutput.output).toMatchObject({
			ok: true,
			correct: false,
			attempt: 2,
		});
		expect(wrongStealOutput.output.snapshot.activeSteal.answer).toBeUndefined();

		// Stale stealId is ignored.
		const stale = await backend.expireSteal(id, "qa-999");
		expect(stale.closed).toBe(false);

		// First valid expiry closes the steal and appends Lan's announcement message.
		const expired = await backend.expireSteal(id, "qa-1");
		expect(expired.closed).toBe(true);
		if (expired.closed) {
			expect(expired.match.activeSteal?.status).toBe("expired");
			expect(expired.announcement).toContain("Xã Tịnh Khê");
			expect(expired.message.role).toBe("assistant");
		}

		// Second call is idempotent and does not append a duplicate message.
		const again = await backend.expireSteal(id, "qa-1");
		expect(again.closed).toBe(false);

		const loaded = await backend.getConversation(id);
		expect(loaded?.messages).toHaveLength(3);
		expect(loaded?.match?.qaHistory[0]?.explanation).toContain("Sơn Mỹ");
	});
});
