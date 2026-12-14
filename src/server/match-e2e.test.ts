import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { anna } from "#/character/anna";
import { blocksOf } from "#/components/chat/tool-cards";
import { createSentenceReader } from "#/components/stage/spoken-sentences";
import {
	readAll,
	rollDiceCall,
	sequence,
	setupBackend,
	textStream,
	toolCallStream,
} from "./test-helpers";

/** Đồng hồ kiểm soát chính xác theo mili-giây để kiểm chứng thời lượng Ván chơi không bị trôi. */
function controllableClock(initialMs = Date.UTC(2026, 5, 1, 9, 0, 0)) {
	let currentMs = initialMs;
	return {
		now: () => new Date(currentMs),
		advance(deltaMs: number) {
			currentMs += deltaMs;
		},
		current: () => currentMs,
	};
}

/**
 * Kiểm chứng bất biến tiền tố prompt-caching (ADR-0005):
 * 1. Mọi lượt gọi LLM đều nhận đúng `anna.persona` tĩnh nguyên bản ở phần tử đầu tiên.
 * 2. Tiền tố tin nhắn + lời gọi/kết quả tool của mọi lượt trước giữ bất biến từng byte ở lượt sau.
 */
function assertPromptCachingInvariance(model: MockLanguageModelV4) {
	expect(model.doStreamCalls.length).toBeGreaterThan(1);

	let previousSerializedPrefix: string | null = null;
	let previousLength = 0;

	for (const [index, call] of model.doStreamCalls.entries()) {
		const prompt = call.prompt;
		expect(
			prompt[0],
			`Lượt gọi LLM #${index} phải dùng system prompt tĩnh nguyên bản`,
		).toEqual({
			role: "system",
			content: anna.persona,
		});
		expect(prompt[0]?.role).toBe("system");
		if (prompt[0]?.role === "system") {
			expect(prompt[0].content).toBe(anna.persona);
		}

		if (previousSerializedPrefix !== null) {
			expect(
				prompt.length,
				`Lượt gọi LLM #${index} phải nối tiếp lịch sử chứ không cắt bớt tiền tố`,
			).toBeGreaterThanOrEqual(previousLength);
			const currentPrefix = JSON.stringify(prompt.slice(0, previousLength));
			expect(
				currentPrefix,
				`Tiền tố lịch sử tại lượt gọi LLM #${index} bị thay đổi (vi phạm ADR-0005)`,
			).toBe(previousSerializedPrefix);
		}

		previousLength = prompt.length;
		previousSerializedPrefix = JSON.stringify(prompt);
	}
}

describe("kiểm chứng toàn Ván chơi nhiều lượt qua seam Backend (E2E + ADR-0005)", () => {
	it("chạy trọn vẹn một Ván chơi bàn giấy 10 lượt, giữ bất biến tiền tố prompt caching, đồng hồ và tách biệt thẻ tool khỏi TTS", async () => {
		const clock = controllableClock();
		const model = new MockLanguageModelV4({
			doStream: [
				// Lượt 1: Khởi tạo Ván chơi (Minh, Lan Anh, Hùng — mặc định 10 tỏi, 20 phút)
				{
					stream: toolCallStream("t1-start", "start_match", {
						players: ["Minh", "Lan Anh", "Hùng"],
					}),
				},
				{
					stream: textStream(
						"Ván chơi bắt đầu rồi nha! Minh, Lan Anh và Hùng mỗi bạn nhận 10 tỏi tại Ô Bắt đầu, đồng hồ 20 phút đã chạy, Minh đi trước nhé!",
					),
				},

				// Lượt 2: Tường thuật gộp thẻ giấy (di chuyển Ô 4 + trả lời đúng mức Vừa + mua nhà Ô 4)
				{
					stream: toolCallStream("t2-qa", "record_question_result", {
						player: "Minh",
						tile: 4,
						difficulty: "medium",
						question: "Cầu Cổ Lũy bắc qua cửa biển nào của Quảng Ngãi?",
						playerAnswer: "Cửa Đại sông Trà Khúc",
						correct: true,
						explanation:
							"Cầu Cổ Lũy bắc qua cửa biển Cửa Đại nơi sông Trà Khúc đổ ra biển Đông.",
					}),
				},
				{
					stream: toolCallStream("t2-buy", "trade_property", {
						player: "Minh",
						action: "buy",
						tile: 4,
					}),
				},
				{
					stream: textStream(
						"Chính xác luôn, quá đỉnh Minh ơi! Cầu Cổ Lũy bắc qua cửa biển Cửa Đại nơi sông Trà Khúc đổ ra biển Đông. Minh nhận 2 tỏi thưởng rồi chốt luôn căn nhà giá 6 tỏi, còn 6 tỏi trong túi nhé!",
					),
				},

				// Lượt 3: Lan Anh dừng vào nhà Minh (trả 2 tỏi thuê) + rút câu hỏi mẫu mức Khó + trả lời sai (mở quyền cướp)
				{
					stream: toolCallStream("t3-move", "record_move_and_tile", {
						player: "Lan Anh",
						steps: 4,
					}),
				},
				{
					stream: toolCallStream("t3-draw", "draw_question", {
						player: "Lan Anh",
						difficulty: "hard",
					}),
				},
				{
					stream: toolCallStream("t3-qa", "record_question_result", {
						player: "Lan Anh",
						difficulty: "hard",
						question: "Câu hỏi mức khó tại Cầu Cổ Lũy",
						playerAnswer: "Em chưa biết",
						correct: false,
						explanation: "Địa danh này gắn liền với vùng cửa biển xứ Quảng.",
					}),
				},
				{
					stream: textStream(
						"Lan Anh trả 2 tỏi tiền thuê cho Minh rồi nhưng câu mức khó lại chưa trúng mất tiêu! Bạn đứng im tại Cầu Cổ Lũy nhé, quyền cướp câu hỏi mở ra cho cả bàn nè.",
					),
				},

				// Lượt 4: Lan Anh sai tiếp 2 mức còn lại (Vừa + Dễ) → tự động vào Trường học (Ô 10)
				{
					stream: toolCallStream("t4-med", "record_question_result", {
						player: "Lan Anh",
						difficulty: "medium",
						question: "Câu hỏi mức vừa tại Cầu Cổ Lũy",
						playerAnswer: "Đoán đại",
						correct: false,
					}),
				},
				{
					stream: toolCallStream("t4-easy", "record_question_result", {
						player: "Lan Anh",
						difficulty: "easy",
						question: "Câu hỏi mức dễ tại Cầu Cổ Lũy",
						playerAnswer: "Vẫn chưa đúng",
						correct: false,
					}),
				},
				{
					stream: textStream(
						"Trời ơi mức cuối cùng cũng trật luôn rồi! Mời Lan Anh xách cặp vào thẳng ô Trường học ngồi bổ túc kiến thức nhé. Tới lượt của Hùng đi tiếp nào!",
					),
				},

				// Lượt 5: Hùng tới Ô 1, sai câu khớp bộ mẫu → Lan Anh cướp câu thành công (nhận 1 tỏi + ra Trường học ngay)
				{
					stream: toolCallStream("t5-qa", "record_question_result", {
						player: "Hùng",
						tile: 1,
						difficulty: "easy",
						question:
							"Biểu tượng thiên nhiên nổi tiếng gắn liền với Quảng Ngãi gồm ngọn núi nào và dòng sông nào?",
						playerAnswer: "Núi Bà Đen",
						correct: false,
					}),
				},
				{
					stream: toolCallStream("t5-steal", "resolve_steal", {
						stealer: "Lan Anh",
						correct: true,
						stealerAnswer: "Núi Thiên Ấn và sông Trà Khúc",
					}),
				},
				{
					stream: textStream(
						"Đỉnh quá Lan Anh ơi! Núi Thiên Ấn bên bờ bắc sông Trà Khúc chính là biểu tượng của đất Quảng Ngãi. Lan Anh cướp câu thành công nhận 1 tỏi và thoát khỏi Trường học ngay luôn nhé!",
					),
				},

				// Lượt 6: Minh vào Ô Trợ năng (nhận thẻ giấy) + Ô Thử thách (rút thẻ mẫu & hoàn thành chuỗi 1)
				{
					stream: toolCallStream("t6-move-sup", "record_move_and_tile", {
						player: "Minh",
						targetTile: 7,
					}),
				},
				{
					stream: toolCallStream("t6-add-card", "manage_support_card", {
						player: "Minh",
						action: "add",
						cardName: "Thẻ Miễn Tiền Thuê",
					}),
				},
				{
					stream: toolCallStream("t6-move-ch", "record_move_and_tile", {
						player: "Minh",
						targetTile: 14,
					}),
				},
				{
					stream: toolCallStream("t6-draw-ch", "resolve_challenge", {
						player: "Minh",
						action: "draw",
					}),
				},
				{
					stream: toolCallStream("t6-done-ch1", "resolve_challenge", {
						player: "Minh",
						action: "completed",
						challengeName: "Kể tên đặc sản xứ Quảng",
					}),
				},
				{
					stream: textStream(
						"Minh nhận thẻ Miễn Tiền Thuê và hoàn thành thử thách đầu tiên, bắt đầu chuỗi một rồi nhé!",
					),
				},

				// Lượt 7: Minh dùng thẻ Hỗ trợ + hoàn thành thêm 4 Thử thách liên tiếp (đủ chuỗi 5 → thưởng 3 tỏi & reset chuỗi về 0)
				{
					stream: toolCallStream("t7-use-card", "manage_support_card", {
						player: "Minh",
						action: "use",
						cardName: "Thẻ Miễn Tiền Thuê",
					}),
				},
				{
					stream: toolCallStream("t7-ch2", "resolve_challenge", {
						player: "Minh",
						action: "completed",
					}),
				},
				{
					stream: toolCallStream("t7-ch3", "resolve_challenge", {
						player: "Minh",
						action: "completed",
					}),
				},
				{
					stream: toolCallStream("t7-ch4", "resolve_challenge", {
						player: "Minh",
						action: "completed",
					}),
				},
				{
					stream: toolCallStream("t7-ch5", "resolve_challenge", {
						player: "Minh",
						action: "completed",
					}),
				},
				{
					stream: textStream(
						"Tới công chuyện luôn Minh ơi! Dùng thẻ gọn gàng rồi hoàn thành đủ năm thử thách liên tiếp nhận ngay 3 tỏi thưởng, chuỗi đặt lại về không nha!",
					),
				},

				// Lượt 8 (7 tool calls + 1 text = đúng 8 bước MAX_STEPS_PER_TURN):
				// Hùng mua/bán nhà, vay 9 tỏi mua Ô 39 & Ô 12 (về 0 tiền mặt, nợ 9); Lan Anh vay rồi trả nợ 2 tỏi
				{
					stream: toolCallStream("t8-buy-1", "trade_property", {
						player: "Hùng",
						action: "buy",
						tile: 1,
					}),
				},
				{
					stream: toolCallStream("t8-sell-1", "trade_property", {
						player: "Hùng",
						action: "sell",
						tile: 1,
					}),
				},
				{
					stream: toolCallStream("t8-borrow-h", "manage_debt", {
						player: "Hùng",
						action: "borrow",
						amount: 9,
					}),
				},
				{
					stream: toolCallStream("t8-buy-39", "trade_property", {
						player: "Hùng",
						action: "buy",
						tile: 39,
					}),
				},
				{
					stream: toolCallStream("t8-buy-12", "trade_property", {
						player: "Hùng",
						action: "buy",
						tile: 12,
					}),
				},
				{
					stream: toolCallStream("t8-borrow-la", "manage_debt", {
						player: "Lan Anh",
						action: "borrow",
						amount: 2,
					}),
				},
				{
					stream: toolCallStream("t8-repay-la", "manage_debt", {
						player: "Lan Anh",
						action: "repay",
						amount: 2,
					}),
				},
				{
					stream: textStream(
						"Hùng đã xoay vốn vay 9 tỏi và chốt hai căn nhà ở Lý Sơn với Cổng Tò Vò, còn Lan Anh vay xong trả đủ nợ luôn rồi nhé!",
					),
				},

				// Lượt 9: Minh đi vòng qua Ô 0 (14 → 2) → Lan Anh trả 1 tỏi, Hùng hết tiền mặt nên tự nợ thêm 1 thành 10 tỏi → phá sản & thu hồi Ô 12, 39
				{
					stream: toolCallStream("t9-pass-start", "record_move_and_tile", {
						player: "Minh",
						targetTile: 2,
					}),
				},
				{
					stream: textStream(
						"Minh vòng qua Ô Bắt đầu thu về 2 tỏi nha! Tiếc quá Hùng hết tiền mặt phải ghi nợ vượt 9 tỏi nên phá sản và trả hai căn nhà về Ngân hàng mất rồi.",
					),
				},

				// Lượt 10: Sửa tay vị trí do STT nghe nhầm + tra cứu chỉ đọc + chốt kết thúc xếp hạng
				{
					stream: toolCallStream("t10-adjust", "adjust_game_state", {
						reason: "STT nghe nhầm ô 11 thành ô 10",
						playerAdjustments: [{ player: "Lan Anh", tile: 11 }],
					}),
				},
				{
					stream: toolCallStream("t10-read", "get_game_state", {}),
				},
				{
					stream: toolCallStream("t10-end", "end_match", {
						reason: "operator_request",
					}),
				},
				{
					stream: textStream(
						"Mình đã chỉnh Lan Anh sang ô 11 và chốt kết thúc Ván chơi nhé! Chúc mừng Minh giành quán quân với một căn nhà và 19 tỏi tổng tài sản ròng, Lan Anh về nhì với 8 tỏi nha!",
					),
				},
			],
		});

		const { backend } = setupBackend(model, {
			now: clock.now,
			random: sequence(0, 0),
		});
		const conversation = await backend.createConversation();

		// Thực thi lần lượt 10 lượt tường thuật của Người điều phối
		await readAll(
			await backend.sendMessage(conversation.id, {
				id: "u1",
				text: "Bắt đầu Ván chơi mới gồm Minh, Lan Anh và Hùng nhé Lan.",
			}),
		);

		clock.advance(60_000);
		await readAll(
			await backend.sendMessage(conversation.id, {
				id: "u2",
				text: "Minh tới ô 4 Cầu Cổ Lũy, gặp câu hỏi mức vừa trên thẻ giấy, trả lời đúng rồi mua nhà luôn.",
			}),
		);

		clock.advance(60_000);
		await readAll(
			await backend.sendMessage(conversation.id, {
				id: "u3",
				text: "Lan Anh đi 4 bước vào ô 4 của Minh, trả tiền thuê rồi rút câu mức khó nhưng trả lời sai.",
			}),
		);

		clock.advance(60_000);
		await readAll(
			await backend.sendMessage(conversation.id, {
				id: "u4",
				text: "Lan Anh thử tiếp mức vừa rồi mức dễ trên thẻ đó mà vẫn sai cả hai.",
			}),
		);

		clock.advance(60_000);
		await readAll(
			await backend.sendMessage(conversation.id, {
				id: "u5",
				text: "Hùng tới ô 1 trả lời sai mức dễ, Lan Anh từ Trường học cướp câu trả lời đúng luôn!",
			}),
		);

		clock.advance(60_000);
		await readAll(
			await backend.sendMessage(conversation.id, {
				id: "u6",
				text: "Minh tới ô 7 nhận thẻ giấy Miễn Tiền Thuê rồi tới ô 14 rút và hoàn thành thử thách đầu tiên.",
			}),
		);

		clock.advance(60_000);
		await readAll(
			await backend.sendMessage(conversation.id, {
				id: "u7",
				text: "Minh dùng thẻ Miễn Tiền Thuê và hoàn thành thêm 4 thử thách liên tiếp nữa!",
			}),
		);

		// Nghỉ giữa hiệp 5 phút: tạm dừng đồng hồ → thời gian nghỉ không được cộng dồn
		const paused = await backend.pauseMatchTimer(conversation.id);
		expect(paused?.timerRunning).toBe(false);
		expect(paused?.elapsedMs).toBe(6 * 60_000);

		clock.advance(5 * 60_000);
		const resumed = await backend.resumeMatchTimer(conversation.id);
		expect(resumed?.timerRunning).toBe(true);
		expect(resumed?.elapsedMs).toBe(6 * 60_000);

		clock.advance(2 * 60_000);
		await readAll(
			await backend.sendMessage(conversation.id, {
				id: "u8",
				text: "Hùng mua rồi bán nhà ô 1, vay 9 tỏi mua ô 39 và ô 12; Lan Anh vay 2 tỏi rồi trả lại ngay.",
			}),
		);

		clock.advance(60_000);
		const turn9Chunks = await readAll(
			await backend.sendMessage(conversation.id, {
				id: "u9",
				text: "Minh đi vòng qua Ô Bắt đầu tới ô 2 Thành cổ Quảng Ngãi luôn nhé!",
			}),
		);
		const passStartOutput = turn9Chunks.find(
			(chunk) =>
				chunk.type === "tool-output-available" &&
				chunk.toolCallId === "t9-pass-start",
		);
		expect(passStartOutput).toMatchObject({
			output: {
				ok: true,
				passedStart: true,
				startPayout: {
					totalCollected: 2,
					payments: [
						{
							payer: "Lan Anh",
							paidCash: 1,
							addedDebt: 0,
							bankrupted: false,
							returnedTiles: [],
						},
						{
							payer: "Hùng",
							paidCash: 0,
							addedDebt: 1,
							bankrupted: true,
							returnedTiles: [12, 39],
						},
					],
				},
			},
		});

		clock.advance(60_000);
		const turn10Chunks = await readAll(
			await backend.sendMessage(conversation.id, {
				id: "u10",
				text: "Chỉnh Lan Anh sang ô 11 do nghe nhầm, xem trạng thái rồi kết thúc Ván chơi giúp mình.",
			}),
		);
		const readStateOutput = turn10Chunks.find(
			(chunk) =>
				chunk.type === "tool-output-available" &&
				chunk.toolCallId === "t10-read",
		);
		expect(readStateOutput).toMatchObject({
			output: {
				ok: true,
				hasMatch: true,
				match: {
					elapsedMs: 10 * 60_000,
					remainingMs: 10 * 60_000,
					ownedHouseCount: 1,
					ownedProperties: [{ tile: 4, owner: "Minh" }],
				},
			},
		});

		// 1. Kiểm chứng toàn bộ trạng thái Ván chơi lưu bền vững trong SQLite
		const finalConversation = await backend.getConversation(conversation.id);
		expect(finalConversation).not.toBeNull();
		expect(finalConversation?.messages).toHaveLength(20);

		const match = finalConversation?.match;
		expect(match).toMatchObject({
			status: "finished",
			startingCash: 10,
			durationMinutes: 20,
			elapsedMs: 10 * 60_000,
			timerRunning: false,
			timerStartedAt: null,
			properties: { "4": "Minh" },
			activeSteal: {
				status: "resolved",
				originalPlayer: "Hùng",
				stealer: "Lan Anh",
				tile: 1,
				difficulty: "easy",
				reward: 1,
			},
		});
		expect(match?.players).toEqual([
			{
				name: "Minh",
				tile: 2,
				cash: 13,
				debt: 0,
				bankrupt: false,
				inSchool: false,
				challengeStreak: 0,
				supportCards: [],
				stuckCard: null,
			},
			{
				name: "Lan Anh",
				tile: 11,
				cash: 8,
				debt: 0,
				bankrupt: false,
				inSchool: false,
				challengeStreak: 0,
				supportCards: [],
				stuckCard: null,
			},
			{
				name: "Hùng",
				tile: 1,
				cash: 0,
				debt: 10,
				bankrupt: true,
				inSchool: false,
				challengeStreak: 0,
				supportCards: [],
				stuckCard: null,
			},
		]);
		expect(match?.qaHistory).toHaveLength(5);
		expect(match?.qaHistory[0]).toMatchObject({
			player: "Minh",
			tile: 4,
			difficulty: "medium",
			correct: true,
			stealer: null,
		});
		expect(match?.qaHistory[4]).toMatchObject({
			player: "Hùng",
			tile: 1,
			difficulty: "easy",
			correct: false,
			stealer: "Lan Anh",
		});
		expect(match?.rankings).toEqual([
			{
				rank: 1,
				name: "Minh",
				houses: 1,
				cash: 13,
				propertyValue: 6,
				debt: 0,
				netWorth: 19,
				bankrupt: false,
			},
			{
				rank: 2,
				name: "Lan Anh",
				houses: 0,
				cash: 8,
				propertyValue: 0,
				debt: 0,
				netWorth: 8,
				bankrupt: false,
			},
			{
				rank: 3,
				name: "Hùng",
				houses: 0,
				cash: 0,
				propertyValue: 0,
				debt: 10,
				netWorth: -10,
				bankrupt: true,
			},
		]);

		// 2. Kiểm chứng bất biến tuyệt đối tiền tố prompt-caching (ADR-0005) qua toàn bộ 41 lượt gọi LLM
		expect(model.doStreamCalls).toHaveLength(41);
		assertPromptCachingInvariance(model);

		// 3. Kiểm chứng mọi tin nhắn của Quản trò đều sinh thẻ tóm tắt tool hợp lệ và TTS chỉ đọc phần lời thoại
		const assistantMessages =
			finalConversation?.messages.filter((m) => m.role === "assistant") ?? [];
		expect(assistantMessages).toHaveLength(10);

		let totalToolCards = 0;
		for (const msg of assistantMessages) {
			const blocks = blocksOf(msg);
			const toolBlocks = blocks.filter((b) => b.kind === "tool");
			const textBlocks = blocks.filter((b) => b.kind === "text");
			expect(toolBlocks.length).toBeGreaterThan(0);
			expect(textBlocks).toHaveLength(1);
			for (const block of toolBlocks) {
				expect(block.card.pending).toBe(false);
				expect(block.card.label.length).toBeGreaterThan(0);
			}
			totalToolCards += toolBlocks.length;

			// Bộ đọc câu TTS chỉ lấy phần text, hoàn toàn bỏ qua dữ liệu tool call / snapshot.
			const spoken = createSentenceReader().read(msg.parts, { ended: true });
			expect(spoken.length).toBeGreaterThan(0);
			const joinedSpoken = spoken.join(" ");
			expect(joinedSpoken).toBe(textBlocks[0]?.text);
			expect(joinedSpoken).not.toMatch(
				/start_match|record_|trade_|manage_|end_match|snapshot/,
			);
		}
		expect(totalToolCards).toBe(31);
	});

	it("hỗ trợ đổ xúc xắc, cảnh báo mềm khi đang ở Trường học, 3 cách ra Trường học và giữ Cuộc trò chuyện thường hoàn toàn độc lập", async () => {
		const clock = controllableClock();
		const model = new MockLanguageModelV4({
			doStream: [
				// Cuộc trò chuyện thường (không có Ván chơi): trò chuyện + roll_dice
				{
					stream: textStream("Chào bạn nha, hôm nay muốn chơi một ván không?"),
				},
				{ stream: rollDiceCall("c-casual-dice") },
				{ stream: textStream("Xúc xắc ra ba với bốn, tổng là bảy nhé!") },

				// Cuộc trò chuyện có Ván chơi: khởi tạo + đưa Bình vào Trường học + cảnh báo mềm khi di chuyển
				{
					stream: toolCallStream("m-start", "start_match", {
						players: ["An", "Bình"],
						startingCash: 12,
					}),
				},
				{
					stream: toolCallStream("m-detain", "adjust_game_state", {
						reason: "Thiết lập Bình đang bị phạt ở Trường học",
						playerAdjustments: [{ player: "Bình", tile: 10, inSchool: true }],
					}),
				},
				{
					stream: toolCallStream("m-soft-warn", "record_move_and_tile", {
						player: "Bình",
						steps: 2,
					}),
				},
				{
					stream: textStream(
						"Khoan đã nè, theo sổ thì Bình vẫn đang bị phạt ở Trường học đó, báo mình nếu Bình đã ra trường trước đó nhé!",
					),
				},

				// Chỉnh Bình về lại Ô 10 rồi thử 3 cách ra Trường học: đôi 6, đóng 5 tỏi học phí, dùng thẻ Hỗ trợ
				{
					stream: toolCallStream("m-back-school", "adjust_game_state", {
						reason: "Đưa Bình về lại Ô 10 để chọn cách ra trường",
						playerAdjustments: [{ player: "Bình", tile: 10, inSchool: true }],
					}),
				},
				{
					stream: toolCallStream("m-escape-dice", "resolve_school_escape", {
						player: "Bình",
						method: "dice",
						dice: [6, 6],
					}),
				},
				{
					stream: textStream(
						"Trời ơi đôi sáu luôn kìa Bình! Bạn ra khỏi Trường học và tiến thẳng tới Bãi biển Sa Huỳnh nha!",
					),
				},

				// Lượt tiếp: An bị phạt Trường học rồi đóng 5 tỏi học phí; Bình vào lại Trường học rồi dùng thẻ Ra Trường Miễn Phí
				{
					stream: toolCallStream("m-detain-both", "adjust_game_state", {
						reason:
							"Đặt An và Bình vào Trường học để kiểm chứng học phí và thẻ",
						playerAdjustments: [
							{ player: "An", tile: 10, inSchool: true },
							{
								player: "Bình",
								tile: 10,
								inSchool: true,
								addSupportCards: ["Thẻ Ra Trường Miễn Phí"],
							},
						],
					}),
				},
				{
					stream: toolCallStream("m-escape-tuition", "resolve_school_escape", {
						player: "An",
						method: "tuition",
					}),
				},
				{
					stream: toolCallStream("m-escape-card", "resolve_school_escape", {
						player: "Bình",
						method: "support_card",
					}),
				},
				{
					stream: textStream(
						"An đã đóng 5 tỏi học phí còn Bình dùng thẻ ra Trường học miễn phí, cả hai đều tự do rồi nhé!",
					),
				},
			],
		});

		const { backend } = setupBackend(model, {
			now: clock.now,
			// roll_dice: 3 và 4 (Math.floor(0.4 * 6) + 1 = 3, Math.floor(0.6 * 6) + 1 = 4)
			random: sequence(0.4, 0.6),
		});

		const casual = await backend.createConversation();
		const matchConv = await backend.createConversation();

		// 1. Cuộc trò chuyện thường không bị ảnh hưởng
		await readAll(
			await backend.sendMessage(casual.id, { id: "c1", text: "Chào Lan" }),
		);
		await readAll(
			await backend.sendMessage(casual.id, {
				id: "c2",
				text: "Đổ giúp mình xúc xắc nhé",
			}),
		);

		const casualLoaded = await backend.getConversation(casual.id);
		expect(casualLoaded?.match).toBeNull();
		expect(casualLoaded?.messages).toHaveLength(4);

		// 2. Cuộc trò chuyện Ván chơi nhận cảnh báo mềm (ADR-0004) thay vì chặn cứng
		const softWarnChunks = await readAll(
			await backend.sendMessage(matchConv.id, {
				id: "m1",
				text: "Tạo ván An và Bình, Bình đang ở Trường học nhưng báo đi 2 bước",
			}),
		);
		const softWarnOutput = softWarnChunks.find(
			(chunk) =>
				chunk.type === "tool-output-available" &&
				chunk.toolCallId === "m-soft-warn",
		);
		expect(softWarnOutput).toMatchObject({
			output: {
				ok: true,
				toTile: 12,
				warnings: [expect.stringContaining("Trường học")],
			},
		});

		// 3. Ra Trường học bằng đôi 6 (10 + 12 = 22)
		await readAll(
			await backend.sendMessage(matchConv.id, {
				id: "m2",
				text: "Đưa Bình về ô 10 rồi tung ra đôi 6 để thoát Trường học",
			}),
		);
		const afterDiceEscape = await backend.getConversation(matchConv.id);
		expect(afterDiceEscape?.match?.players[1]).toMatchObject({
			name: "Bình",
			tile: 22,
			inSchool: false,
		});

		// 4. Ra Trường học bằng đóng 5 tỏi học phí và dùng thẻ Hỗ trợ
		await readAll(
			await backend.sendMessage(matchConv.id, {
				id: "m3",
				text: "An đóng 5 tỏi học phí còn Bình dùng thẻ ra Trường học miễn phí",
			}),
		);

		const finalMatch = (await backend.getConversation(matchConv.id))?.match;
		expect(finalMatch?.players).toEqual([
			expect.objectContaining({
				name: "An",
				tile: 10,
				cash: 7,
				inSchool: false,
			}),
			expect.objectContaining({
				name: "Bình",
				tile: 10,
				cash: 12,
				inSchool: false,
				supportCards: [],
			}),
		]);

		// Cuộc trò chuyện thường vẫn giữ match === null, không bị rò rỉ dữ liệu
		expect((await backend.getConversation(casual.id))?.match).toBeNull();

		// Cả hai Cuộc trò chuyện đều luôn gửi đúng system prompt tĩnh nguyên bản
		for (const call of model.doStreamCalls) {
			expect(call.prompt[0]).toEqual({ role: "system", content: anna.persona });
		}
	});
});
