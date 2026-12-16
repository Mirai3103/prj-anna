import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { CHALLENGE_DECK, SUPPORT_DECK } from "#/game/catalog";
import {
	findToolOutput,
	readAll,
	sequence,
	setupBackend,
	textStream,
	toolCallStream,
} from "./test-helpers";

describe("Ô Thử thách, thẻ Trợ năng, ra Trường học và chỉnh tay trạng thái qua seam Backend", () => {
	it("resolve_challenge rút thẻ mẫu, tăng chuỗi khi hoàn thành, thưởng +3 tỏi và đặt lại chuỗi về 0 ở mốc 5", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 10,
					}),
				},
				{
					// Di chuyển Minh tới Ô 2 (Ô Thử thách)
					stream: toolCallStream("c-move", "record_move_and_tile", {
						player: "Minh",
						targetTile: 2,
					}),
				},
				{
					stream: toolCallStream("c-draw", "resolve_challenge", {
						player: "Minh",
						action: "draw",
					}),
				},
				{
					stream: toolCallStream("c-done-1", "resolve_challenge", {
						player: "Minh",
						action: "completed",
						challengeName: "Kể nhanh đặc sản xứ Quảng",
					}),
				},
				{
					stream: toolCallStream("c-done-2", "resolve_challenge", {
						player: "Minh",
						action: "completed",
					}),
				},
				{
					stream: toolCallStream("c-done-3", "resolve_challenge", {
						player: "Minh",
						action: "completed",
					}),
				},
				{
					stream: toolCallStream("c-done-4", "resolve_challenge", {
						player: "Minh",
						action: "completed",
					}),
				},
				{ stream: textStream("Minh đạt chuỗi 4 lần rồi!") },
				// Lượt thứ 2 để chạm mốc 5 (trong giới hạn MAX_STEPS_PER_TURN = 8)
				{
					stream: toolCallStream("c-done-5", "resolve_challenge", {
						player: "Minh",
						action: "completed",
						challengeName: "Thẻ giấy thử thách số 5",
					}),
				},
				{ stream: textStream("Đủ 5 lần liên tiếp, thưởng 3 tỏi nha!") },
			],
		});
		// sequence(0.25) chọn index Math.floor(0.25 * 8) = 2 trong CHALLENGE_DECK
		const { backend } = setupBackend(model, { random: sequence(0.25) });
		const { id } = await backend.createConversation();

		const turn1 = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Minh vào Ô 5 rút và làm 4 thử thách liên tiếp",
			}),
		);

		expect(findToolOutput(turn1, "c-draw")).toMatchObject({
			output: {
				ok: true,
				action: "draw",
				player: "Minh",
				card: CHALLENGE_DECK[2],
				streak: 0,
				warnings: [],
			},
		});

		expect(findToolOutput(turn1, "c-done-1")).toMatchObject({
			output: {
				ok: true,
				action: "completed",
				player: "Minh",
				previousStreak: 0,
				streak: 1,
				streakBonusAwarded: false,
				cashDelta: 0,
				playerCash: 10,
				warnings: [],
			},
		});

		expect(findToolOutput(turn1, "c-done-4")).toMatchObject({
			output: {
				ok: true,
				action: "completed",
				player: "Minh",
				previousStreak: 3,
				streak: 4,
				streakBonusAwarded: false,
				cashDelta: 0,
				playerCash: 10,
			},
		});

		const midConv = await backend.getConversation(id);
		expect(midConv?.match?.players[0]?.challengeStreak).toBe(4);
		expect(midConv?.match?.players[0]?.cash).toBe(10);

		const turn2 = await readAll(
			await backend.sendMessage(id, {
				id: "u2",
				text: "Minh hoàn thành thêm thử thách thứ 5",
			}),
		);

		expect(findToolOutput(turn2, "c-done-5")).toMatchObject({
			output: {
				ok: true,
				action: "completed",
				player: "Minh",
				challengeName: "Thẻ giấy thử thách số 5",
				previousStreak: 4,
				streak: 0,
				streakBonusAwarded: true,
				cashDelta: 3,
				playerCash: 13,
				snapshot: {
					players: [
						{ name: "Minh", cash: 13, challengeStreak: 0 },
						{ name: "Vy", cash: 10, challengeStreak: 0 },
					],
				},
			},
		});

		const finalConv = await backend.getConversation(id);
		expect(finalConv?.match?.players[0]?.challengeStreak).toBe(0);
		expect(finalConv?.match?.players[0]?.cash).toBe(13);
	});

	it("resolve_challenge khi từ chối hoặc làm sai trừ 3 tỏi, đặt lại chuỗi về 0 và báo thiếu tiền không tự vay nợ", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 5,
					}),
				},
				{
					stream: toolCallStream("c-move", "record_move_and_tile", {
						player: "Minh",
						targetTile: 14,
					}),
				},
				{
					stream: toolCallStream("c-ok-1", "resolve_challenge", {
						player: "Minh",
						action: "completed",
					}),
				},
				{
					stream: toolCallStream("c-ok-2", "resolve_challenge", {
						player: "Minh",
						action: "completed",
					}),
				},
				{
					// Từ chối khi có 5 tỏi -> trừ 3 tỏi còn 2 tỏi, chuỗi 2 -> 0
					stream: toolCallStream("c-refuse", "resolve_challenge", {
						player: "Minh",
						action: "refused",
					}),
				},
				{
					// Tiếp tục làm sai khi chỉ còn 2 tỏi -> không trừ âm, không tự vay nợ, báo thiếu 1 tỏi
					stream: toolCallStream("c-fail-short", "resolve_challenge", {
						player: "Minh",
						action: "failed",
					}),
				},
				{ stream: textStream("Minh bị trừ tiền rồi thiếu 1 tỏi nha!") },
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Minh làm thử thách rồi từ chối và làm sai",
			}),
		);

		expect(findToolOutput(chunks, "c-refuse")).toMatchObject({
			output: {
				ok: true,
				action: "refused",
				player: "Minh",
				previousStreak: 2,
				streak: 0,
				penaltyAmount: 3,
				paidPenalty: true,
				shortfall: 0,
				cashDelta: -3,
				playerCash: 2,
			},
		});

		const shortOut = findToolOutput(chunks, "c-fail-short");
		expect(shortOut).toMatchObject({
			output: {
				ok: true,
				action: "failed",
				player: "Minh",
				previousStreak: 0,
				streak: 0,
				penaltyAmount: 3,
				paidPenalty: false,
				shortfall: 1,
				cashDelta: 0,
				playerCash: 2,
			},
		});
		if (shortOut?.type === "tool-output-available") {
			expect(
				(shortOut.output as { warnings: string[] }).warnings.length,
			).toBeGreaterThan(0);
		}

		const conv = await backend.getConversation(id);
		expect(conv?.match?.players[0]?.cash).toBe(2);
		expect(conv?.match?.players[0]?.debt).toBe(0);
		expect(conv?.match?.players[0]?.challengeStreak).toBe(0);
	});

	it("manage_support_card rút thẻ mẫu, thêm thẻ giấy tự do, và dùng thẻ trả về xấp bài (kể cả tự giải phóng khỏi Trường học)", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 10,
					}),
				},
				{
					// Di chuyển Minh tới Ô 8 (Ô Trợ năng)
					stream: toolCallStream("c-move", "record_move_and_tile", {
						player: "Minh",
						targetTile: 8,
					}),
				},
				{
					// Rút thẻ mẫu từ SUPPORT_DECK (random=0 -> index 0: Thẻ Ra Trường Miễn Phí)
					stream: toolCallStream("c-draw-sup", "manage_support_card", {
						player: "Minh",
						action: "draw",
					}),
				},
				{
					// Thêm thẻ giấy tự do không có trong catalog
					stream: toolCallStream("c-add-custom", "manage_support_card", {
						player: "Minh",
						action: "add",
						cardName: "Thẻ Đổi Chỗ Bất Kỳ",
					}),
				},
				{
					// Thêm thẻ Nhân đôi thưởng câu hỏi khớp catalog
					stream: toolCallStream("c-add-double", "manage_support_card", {
						player: "Minh",
						action: "add",
						cardName: "Thẻ Nhân Đôi Thưởng Câu Hỏi",
					}),
				},
				{ stream: textStream("Minh nhận đủ ba thẻ Hỗ trợ nha!") },
				// Lượt 2: đặt Minh bị phạt ở Trường học qua adjust_game_state, rồi dùng thẻ Ra Trường Miễn Phí và thẻ Nhân Đôi
				{
					stream: toolCallStream("c-detain-minh", "adjust_game_state", {
						reason: "Thiết lập tình huống Minh bị phạt ở Trường học",
						playerAdjustments: [{ player: "Minh", tile: 10, inSchool: true }],
					}),
				},
				{
					stream: toolCallStream("c-use-escape", "manage_support_card", {
						player: "Minh",
						action: "use",
						cardName: "Thẻ ra trường",
					}),
				},
				{
					stream: toolCallStream("c-use-double", "manage_support_card", {
						player: "Minh",
						action: "use",
						cardId: "sup-double",
						bonusCash: 2,
					}),
				},
				{
					stream: toolCallStream("c-use-missing", "manage_support_card", {
						player: "Minh",
						action: "use",
						cardName: "Thẻ không tồn tại",
					}),
				},
				{ stream: textStream("Minh ra Trường học và nhận thưởng thêm 2 tỏi!") },
			],
		});
		const { backend } = setupBackend(model, { random: sequence(0) });
		const { id } = await backend.createConversation();

		const turn1 = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Minh vào Ô 7 nhận thẻ Hỗ trợ",
			}),
		);

		expect(findToolOutput(turn1, "c-draw-sup")).toMatchObject({
			output: {
				ok: true,
				action: "draw",
				player: "Minh",
				card: {
					id: SUPPORT_DECK[0]?.id,
					name: SUPPORT_DECK[0]?.name,
					effect: "free_school_escape",
				},
				warnings: [],
			},
		});

		expect(findToolOutput(turn1, "c-add-custom")).toMatchObject({
			output: {
				ok: true,
				action: "add",
				player: "Minh",
				card: {
					name: "Thẻ Đổi Chỗ Bất Kỳ",
					effect: "custom",
				},
			},
		});

		const midConv = await backend.getConversation(id);
		expect(midConv?.match?.players[0]?.supportCards).toHaveLength(3);

		const turn2 = await readAll(
			await backend.sendMessage(id, {
				id: "u2",
				text: "Minh dùng thẻ ra trường miễn phí và thẻ nhân đôi thưởng",
			}),
		);

		expect(findToolOutput(turn2, "c-use-escape")).toMatchObject({
			output: {
				ok: true,
				action: "use",
				player: "Minh",
				escapedSchool: true,
				effectApplied: "free_school_escape",
				card: {
					id: "sup-escape",
					effect: "free_school_escape",
				},
				snapshot: {
					players: [
						{ name: "Minh", inSchool: false, supportCardCount: 2 },
						{ name: "Vy", inSchool: false, supportCardCount: 0 },
					],
				},
			},
		});

		expect(findToolOutput(turn2, "c-use-double")).toMatchObject({
			output: {
				ok: true,
				action: "use",
				player: "Minh",
				escapedSchool: false,
				effectApplied: "double_question_reward",
				cashDelta: 2,
				playerCash: 12,
			},
		});

		expect(findToolOutput(turn2, "c-use-missing")).toMatchObject({
			output: {
				ok: false,
			},
		});

		const finalConv = await backend.getConversation(id);
		expect(finalConv?.match?.players[0]?.inSchool).toBe(false);
		expect(finalConv?.match?.players[0]?.cash).toBe(12);
		expect(finalConv?.match?.players[0]?.supportCards).toEqual([
			expect.objectContaining({
				name: "Thẻ Đổi Chỗ Bất Kỳ",
				effect: "custom",
			}),
		]);
	});

	it("resolve_school_escape xử lý đóng 5 tỏi học phí (báo thiếu không tự vay), dùng thẻ Hỗ trợ, và phân biệt thăm bạn cũ ở Ô 10", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 3,
					}),
				},
				{
					// Vy đi bộ bình thường vào Ô 10 -> chỉ là thăm bạn cũ, không bị phạt
					stream: toolCallStream("c-visit", "record_move_and_tile", {
						player: "Vy",
						targetTile: 10,
					}),
				},
				{
					// Vy không bị phạt nên gọi resolve_school_escape phải báo lỗi sạch và không trừ tiền
					stream: toolCallStream("c-visit-escape", "resolve_school_escape", {
						player: "Vy",
						method: "tuition",
					}),
				},
				{ stream: textStream("Vy chỉ ghé thăm bạn cũ ở Ô 10 thôi!") },
				// Lượt 2: đặt cả hai bị phạt ở Ô 10 và cấp thẻ cho Vy; Minh đóng học phí báo thiếu 2 tỏi, vay 2 tỏi rồi đóng thành công
				{
					stream: toolCallStream("c-setup-school", "adjust_game_state", {
						reason: "Thiết lập tình huống bị phạt ở Trường học",
						playerAdjustments: [
							{ player: "Minh", tile: 10, inSchool: true },
							{
								player: "Vy",
								inSchool: true,
								supportCards: ["Thẻ Ra Trường Miễn Phí"],
							},
						],
					}),
				},
				{
					stream: toolCallStream("c-tuition-short", "resolve_school_escape", {
						player: "Minh",
						method: "tuition",
					}),
				},
				{
					stream: toolCallStream("c-borrow", "manage_debt", {
						player: "Minh",
						action: "borrow",
						amount: 2,
					}),
				},
				{
					stream: toolCallStream("c-tuition-ok", "resolve_school_escape", {
						player: "Minh",
						method: "tuition",
					}),
				},
				// Vy bị phạt và dùng thẻ Hỗ trợ ra trường miễn phí
				{
					stream: toolCallStream("c-card-escape", "resolve_school_escape", {
						player: "Vy",
						method: "support_card",
					}),
				},
				{ stream: textStream("Cả Minh và Vy đều ra Trường học rồi!") },
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const turn1 = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Vy đi bộ tới Ô 10",
			}),
		);

		expect(findToolOutput(turn1, "c-visit-escape")).toMatchObject({
			output: { ok: false },
		});

		const afterVisit = await backend.getConversation(id);
		expect(afterVisit?.match?.players[1]?.tile).toBe(10);
		expect(afterVisit?.match?.players[1]?.inSchool).toBe(false);
		expect(afterVisit?.match?.players[1]?.cash).toBe(3);

		const turn2 = await readAll(
			await backend.sendMessage(id, {
				id: "u2",
				text: "Minh đóng học phí và Vy dùng thẻ ra trường",
			}),
		);

		expect(findToolOutput(turn2, "c-tuition-short")).toMatchObject({
			output: {
				ok: false,
				shortfall: 2,
			},
		});

		expect(findToolOutput(turn2, "c-tuition-ok")).toMatchObject({
			output: {
				ok: true,
				method: "tuition",
				player: "Minh",
				escaped: true,
				tuitionPaid: 5,
				playerCash: 0,
			},
		});

		expect(findToolOutput(turn2, "c-card-escape")).toMatchObject({
			output: {
				ok: true,
				method: "support_card",
				player: "Vy",
				escaped: true,
				tuitionPaid: 0,
				usedCard: {
					id: "sup-escape",
					effect: "free_school_escape",
				},
			},
		});

		const finalConv = await backend.getConversation(id);
		expect(finalConv?.match?.players[0]?.inSchool).toBe(false);
		expect(finalConv?.match?.players[0]?.cash).toBe(0);
		expect(finalConv?.match?.players[0]?.debt).toBe(2);
		expect(finalConv?.match?.players[1]?.inSchool).toBe(false);
		expect(finalConv?.match?.players[1]?.supportCards).toEqual([]);
	});

	it("resolve_school_escape tung 2 xúc xắc: trật (kể cả đôi 3) ở lại trường; ra đôi 1 hoặc đôi 6 thì ra trường và đi đúng số bước kèm trả tiền thuê", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 10,
					}),
				},
				{ stream: textStream("Bắt đầu ván nha.") },
				// Lượt 2: đặt cả hai bị phạt ở Ô 10 và Ô 12 thuộc Vy; Minh tung đôi 3 -> ở lại trường; tung đôi 1 -> ra trường & đi 2 bước tới Ô 12 (trả thuê 2 tỏi cho Vy)
				{
					stream: toolCallStream("c-setup-dice", "adjust_game_state", {
						reason: "Thiết lập tình huống tung xúc xắc ra Trường học",
						playerAdjustments: [
							{ player: "Minh", tile: 10, inSchool: true },
							{ player: "Vy", tile: 10, inSchool: true },
						],
						propertyAdjustments: [{ tile: 12, owner: "Vy" }],
					}),
				},
				{
					stream: toolCallStream("c-roll-double3", "resolve_school_escape", {
						player: "Minh",
						method: "dice",
					}),
				},
				{
					stream: toolCallStream("c-roll-double1", "resolve_school_escape", {
						player: "Minh",
						method: "dice",
					}),
				},
				// Vy cũng bị phạt, tung xúc xắc thật ngoài đời ra đôi 6 -> ra trường & đi 12 bước tới Ô 22
				{
					stream: toolCallStream("c-roll-double6", "resolve_school_escape", {
						player: "Vy",
						method: "dice",
						dice: [6, 6],
					}),
				},
				{ stream: textStream("Đôi một và đôi sáu ra Trường học thành công!") },
			],
		});
		// random: 0.4 -> 3, 0.4 -> 3 (đôi 3 trật); 0 -> 1, 0 -> 1 (đôi 1 trúng)
		const { backend } = setupBackend(model, {
			random: sequence(0.4, 0.4, 0, 0),
		});
		const { id } = await backend.createConversation();

		await readAll(
			await backend.sendMessage(id, { id: "u1", text: "Bắt đầu ván Minh Vy" }),
		);

		const turn2 = await readAll(
			await backend.sendMessage(id, {
				id: "u2",
				text: "Minh và Vy tung xúc xắc ra Trường học",
			}),
		);

		expect(findToolOutput(turn2, "c-roll-double3")).toMatchObject({
			output: {
				ok: true,
				method: "dice",
				player: "Minh",
				escaped: false,
				dice: [3, 3],
				diceTotal: 6,
				move: null,
			},
		});

		expect(findToolOutput(turn2, "c-roll-double1")).toMatchObject({
			output: {
				ok: true,
				method: "dice",
				player: "Minh",
				escaped: true,
				dice: [1, 1],
				diceTotal: 2,
				move: {
					fromTile: 10,
					toTile: 12,
					rentPayment: {
						owner: "Vy",
						amount: 2,
						paid: true,
						shortfall: 0,
					},
				},
				warnings: [],
			},
		});

		expect(findToolOutput(turn2, "c-roll-double6")).toMatchObject({
			output: {
				ok: true,
				method: "dice",
				player: "Vy",
				escaped: true,
				dice: [6, 6],
				diceTotal: 12,
				move: {
					fromTile: 10,
					toTile: 22,
				},
			},
		});

		const finalConv = await backend.getConversation(id);
		expect(finalConv?.match?.players[0]?.inSchool).toBe(false);
		expect(finalConv?.match?.players[0]?.tile).toBe(12);
		expect(finalConv?.match?.players[0]?.cash).toBe(8);
		expect(finalConv?.match?.players[1]?.inSchool).toBe(false);
		expect(finalConv?.match?.players[1]?.tile).toBe(22);
		expect(finalConv?.match?.players[1]?.cash).toBe(12);
	});

	it("adjust_game_state chỉnh tay vị trí, tiền, nợ, Trường học, chuỗi thử thách, thẻ Hỗ trợ, chủ nhà và lịch sử hỏi–đáp kèm snapshot mới nhất", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 10,
					}),
				},
				{
					// Giả lập STT nghe nhầm Minh ở Ô 4 trả lời sai câu hỏi
					stream: toolCallStream("c-qa", "record_question_result", {
						player: "Minh",
						tile: 4,
						difficulty: "easy",
						question: "Câu hỏi bị nghe nhầm?",
						playerAnswer: "Đáp án nhầm",
						correct: false,
					}),
				},
				{
					// Người điều phối sửa nhanh mọi trường sai trong một lệnh adjust_game_state
					stream: toolCallStream("c-adjust", "adjust_game_state", {
						reason: "Nhận diện giọng nói nhầm ô 14 thành ô 4 và nhầm kết quả",
						playerAdjustments: [
							{
								player: "Minh",
								tile: 14,
								cashDelta: 2,
								debt: 3,
								inSchool: true,
								challengeStreak: 4,
								supportCards: [
									"Thẻ Ra Trường Miễn Phí",
									"Thẻ Ngoại Lệ Bàn Giấy",
								],
								clearStuckCard: true,
							},
						],
						propertyAdjustments: [
							{ tile: 4, owner: "Vy" },
							{ tile: 1, owner: "Minh" },
						],
						qaAdjustments: [
							{
								id: "qa-1",
								tile: 14,
								correct: true,
								playerAnswer: "Đáp án đúng",
								explanation: "Đã chỉnh đúng theo bàn thật.",
							},
						],
						clearActiveSteal: true,
					}),
				},
				{
					// Gỡ nhà Ô 1 về Ngân hàng và xóa bản ghi hỏi–đáp qa-1
					stream: toolCallStream("c-adjust-2", "adjust_game_state", {
						reason: "Trả Ô 1 về Ngân hàng và xóa bản ghi hỏi–đáp nhầm",
						playerAdjustments: [
							{
								player: "Minh",
								inSchool: false,
								removeSupportCards: ["Thẻ Ngoại Lệ Bàn Giấy"],
							},
						],
						propertyAdjustments: [{ tile: 1, owner: null }],
						qaAdjustments: [{ id: "qa-1", remove: true }],
					}),
				},
				{
					stream: textStream(
						"Lan đã cập nhật lại trạng thái theo bàn thật rồi nha!",
					),
				},
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Sửa lại vị trí, nhà và bản ghi hỏi đáp cho Minh",
			}),
		);

		const adjustOut = findToolOutput(chunks, "c-adjust");
		expect(adjustOut).toMatchObject({
			output: {
				ok: true,
				reason: "Nhận diện giọng nói nhầm ô 14 thành ô 4 và nhầm kết quả",
				snapshot: {
					ownedHouseCount: 2,
					activeSteal: null,
					players: [
						{
							name: "Minh",
							tile: 14,
							cash: 12,
							debt: 3,
							houses: 1,
							inSchool: true,
							challengeStreak: 4,
							supportCardCount: 2,
							stuckFailedDifficulties: [],
						},
						{
							name: "Vy",
							tile: 0,
							cash: 10,
							debt: 0,
							houses: 1,
						},
					],
				},
			},
		});

		const finalConv = await backend.getConversation(id);
		expect(finalConv?.match?.players[0]).toMatchObject({
			name: "Minh",
			tile: 14,
			cash: 12,
			debt: 3,
			inSchool: false,
			challengeStreak: 4,
			stuckCard: null,
		});
		expect(finalConv?.match?.players[0]?.supportCards).toEqual([
			{
				id: "sup-escape",
				name: "Thẻ Ra Trường Miễn Phí",
				effect: "free_school_escape",
			},
		]);
		expect(finalConv?.match?.properties).toEqual({ "4": "Vy" });
		expect(finalConv?.match?.activeSteal).toBeNull();
		expect(finalConv?.match?.qaHistory).toEqual([]);
	});

	it("adjust_game_state tự kiểm tra phá sản khi nâng nợ vượt 9 tỏi, giữ nguyên trạng thái nếu lô sửa có lỗi, và mọi tool mới từ chối khi Ván chơi đã kết thúc", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
						startingCash: 10,
					}),
				},
				{
					stream: toolCallStream("c-buy", "trade_property", {
						player: "Minh",
						action: "buy",
						tile: 1,
					}),
				},
				{
					// Lô sửa lỗi: sửa tiền của Minh nhưng gắn chủ cho Ô 2 (Ô Thử thách, không phải Đất câu hỏi) -> phải hủy cả lô
					stream: toolCallStream("c-invalid-batch", "adjust_game_state", {
						reason: "Thử sửa lỗi",
						playerAdjustments: [{ player: "Minh", cash: 99 }],
						propertyAdjustments: [{ tile: 2, owner: "Minh" }],
					}),
				},
				{
					// Nâng nợ Minh lên 10 tỏi -> tự phá sản, thu hồi Ô 1, báo tín hiệu one_survivor
					stream: toolCallStream("c-debt-bankrupt", "adjust_game_state", {
						reason: "Cập nhật nợ thực tế trên bàn",
						playerAdjustments: [{ player: "Minh", debt: 10 }],
					}),
				},
				{
					stream: toolCallStream("c-end", "end_match", {}),
				},
				{ stream: textStream("Ván chơi đã kết thúc với Vy chiến thắng!") },
				// Lượt 2: Ván chơi đã kết thúc -> cả 4 tool mới đều từ chối sạch
				{
					stream: toolCallStream("c-fin-ch", "resolve_challenge", {
						player: "Vy",
						action: "completed",
					}),
				},
				{
					stream: toolCallStream("c-fin-sup", "manage_support_card", {
						player: "Vy",
						action: "draw",
					}),
				},
				{
					stream: toolCallStream("c-fin-esc", "resolve_school_escape", {
						player: "Vy",
						method: "tuition",
					}),
				},
				{
					stream: toolCallStream("c-fin-adj", "adjust_game_state", {
						reason: "Thử sửa sau khi kết thúc",
						playerAdjustments: [{ player: "Vy", cash: 50 }],
					}),
				},
				{ stream: textStream("Ván đã chốt rồi nên không sửa nữa nha.") },
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const turn1 = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Kiểm tra điều chỉnh và kết thúc ván",
			}),
		);

		expect(findToolOutput(turn1, "c-invalid-batch")).toMatchObject({
			output: { ok: false },
		});

		expect(findToolOutput(turn1, "c-debt-bankrupt")).toMatchObject({
			output: {
				ok: true,
				endGameSignals: [{ reason: "one_survivor", survivor: "Vy" }],
				snapshot: {
					ownedHouseCount: 0,
					players: [
						{ name: "Minh", cash: 5, debt: 10, bankrupt: true, houses: 0 },
						{ name: "Vy", cash: 10, debt: 0, bankrupt: false, houses: 0 },
					],
				},
			},
		});

		const turn2 = await readAll(
			await backend.sendMessage(id, {
				id: "u2",
				text: "Thử gọi lại các tool sau khi kết thúc",
			}),
		);

		for (const callId of ["c-fin-ch", "c-fin-sup", "c-fin-esc", "c-fin-adj"]) {
			expect(findToolOutput(turn2, callId)).toMatchObject({
				output: { ok: false },
			});
		}

		const finalConv = await backend.getConversation(id);
		expect(finalConv?.match?.status).toBe("finished");
		expect(finalConv?.match?.players[1]?.cash).toBe(10);
	});

	it("sinh mã bản ghi hỏi–đáp tăng đơn điệu (qa-3) và không trùng qa-2 sau khi xóa qa-1 bằng adjust_game_state", async () => {
		const model = new MockLanguageModelV4({
			doStream: [
				{
					stream: toolCallStream("c-start", "start_match", {
						players: ["Minh", "Vy"],
					}),
				},
				{
					stream: toolCallStream("c-qa-1", "record_question_result", {
						player: "Minh",
						tile: 1,
						difficulty: "easy",
						question: "Câu hỏi 1?",
						playerAnswer: "Đáp án 1",
						correct: true,
					}),
				},
				{
					stream: toolCallStream("c-qa-2", "record_question_result", {
						player: "Vy",
						tile: 2,
						difficulty: "medium",
						question: "Câu hỏi 2?",
						playerAnswer: "Đáp án 2",
						correct: true,
					}),
				},
				{
					stream: toolCallStream("c-del-1", "adjust_game_state", {
						reason: "Xóa bản ghi qa-1 ghi nhầm",
						qaAdjustments: [{ id: "qa-1", remove: true }],
					}),
				},
				{
					stream: toolCallStream("c-qa-3", "record_question_result", {
						player: "Minh",
						tile: 3,
						difficulty: "hard",
						question: "Câu hỏi 3?",
						playerAnswer: "Đáp án 3",
						correct: true,
					}),
				},
				{ stream: textStream("Đã ghi nhận câu hỏi thứ ba với mã riêng biệt.") },
			],
		});
		const { backend } = setupBackend(model);
		const { id } = await backend.createConversation();

		const chunks = await readAll(
			await backend.sendMessage(id, {
				id: "u1",
				text: "Ghi 2 câu, xóa câu 1 rồi ghi câu 3",
			}),
		);

		expect(findToolOutput(chunks, "c-qa-1")).toMatchObject({
			output: { ok: true, qaEntry: { id: "qa-1" } },
		});
		expect(findToolOutput(chunks, "c-qa-2")).toMatchObject({
			output: { ok: true, qaEntry: { id: "qa-2" } },
		});
		expect(findToolOutput(chunks, "c-del-1")).toMatchObject({
			output: { ok: true },
		});
		expect(findToolOutput(chunks, "c-qa-3")).toMatchObject({
			output: { ok: true, qaEntry: { id: "qa-3" } },
		});

		const conv = await backend.getConversation(id);
		expect(conv?.match?.qaHistory.map((entry) => entry.id)).toEqual([
			"qa-2",
			"qa-3",
		]);
	});
});
