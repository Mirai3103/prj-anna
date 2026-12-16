import { describe, expect, it } from "vitest";
import { createSentenceReader } from "#/components/stage/spoken-sentences";
import type { AnnaUIMessage } from "#/server/anna-tools";
import { blocksOf } from "./tool-cards";

describe("ánh xạ thẻ tóm tắt tool trong khung trò chuyện", () => {
	it("hiển thị trạng thái đang chạy và hoàn tất cho roll_dice, start_match và get_game_state", () => {
		const pendingMessage: AnnaUIMessage = {
			id: "m-pending",
			role: "assistant",
			parts: [
				{
					type: "tool-roll_dice",
					toolCallId: "t1",
					state: "input-available",
					input: {},
				},
				{
					type: "tool-start_match",
					toolCallId: "t2",
					state: "input-streaming",
					input: { players: ["Minh", "Vy"] },
				},
				{
					type: "tool-get_game_state",
					toolCallId: "t3",
					state: "input-available",
					input: {},
				},
			],
		};

		expect(blocksOf(pendingMessage)).toEqual([
			{
				kind: "tool",
				key: "t1",
				card: {
					icon: "🎲",
					label: "Đang đổ xúc xắc…",
					pending: true,
				},
			},
			{
				kind: "tool",
				key: "t2",
				card: {
					icon: "🏁",
					label: "Đang khởi tạo Ván chơi…",
					pending: true,
				},
			},
			{
				kind: "tool",
				key: "t3",
				card: {
					icon: "📋",
					label: "Đang xem trạng thái Ván chơi…",
					pending: true,
				},
			},
		]);

		const completedMessage: AnnaUIMessage = {
			id: "m-done",
			role: "assistant",
			parts: [
				{
					type: "tool-roll_dice",
					toolCallId: "d1",
					state: "output-available",
					input: {},
					output: { dice: [2, 5], total: 7 },
				},
				{
					type: "tool-start_match",
					toolCallId: "d2",
					state: "output-available",
					input: {
						players: ["Minh", "Vy"],
						startingCash: 10,
						durationMinutes: 20,
					},
					output: {
						ok: true,
						players: ["Minh", "Vy"],
						startingCash: 10,
						durationMinutes: 20,
						warnings: [],
						snapshot: {
							status: "active",
							durationMinutes: 20,
							elapsedMs: 0,
							remainingMs: 20 * 60_000,
							timerRunning: true,
							ownedHouseCount: 0,
							totalHouses: 27,
							players: [],
							activeSteal: null,
						},
					},
				},
				{
					type: "tool-get_game_state",
					toolCallId: "d3",
					state: "output-available",
					input: {},
					output: {
						ok: true,
						hasMatch: true,
						match: {
							status: "active",
							startingCash: 10,
							durationMinutes: 20,
							elapsedMs: 0,
							remainingMs: 20 * 60_000,
							timerRunning: true,
							timerStartedAt: 0,
							createdAt: 0,
							finishedAt: null,
							ownedHouseCount: 3,
							totalHouses: 27,
							players: [
								{
									name: "Minh",
									tile: 0,
									tileName: "Ô Bắt đầu",
									cash: 10,
									debt: 0,
									bankrupt: false,
									inSchool: false,
									challengeStreak: 0,
									supportCards: [],
									stuckCard: null,
									houses: 2,
									ownedTiles: [1, 2],
								},
								{
									name: "Vy",
									tile: 0,
									tileName: "Ô Bắt đầu",
									cash: 10,
									debt: 0,
									bankrupt: false,
									inSchool: false,
									challengeStreak: 0,
									supportCards: [],
									stuckCard: null,
									houses: 1,
									ownedTiles: [3],
								},
							],
							ownedProperties: [],
							activeSteal: null,
							qaHistory: [],
							rankings: null,
						},
					},
				},
				{ type: "text", text: "Ván chơi sẵn sàng rồi nha!" },
			],
		};

		expect(blocksOf(completedMessage)).toEqual([
			{
				kind: "tool",
				key: "d1",
				card: {
					icon: "🎲",
					label: "Đổ xúc xắc: 2 + 5 = 7",
					pending: false,
				},
			},
			{
				kind: "tool",
				key: "d2",
				card: {
					icon: "🏁",
					label: "Bắt đầu Ván chơi (2 Người chơi)",
					detail: "Minh, Vy · 10 tỏi · 20 phút",
					pending: false,
				},
			},
			{
				kind: "tool",
				key: "d3",
				card: {
					icon: "📋",
					label: "Tra cứu trạng thái Ván chơi",
					detail: "2 Người chơi · 3/27 nhà",
					pending: false,
				},
			},
			{
				kind: "text",
				key: "t3",
				text: "Ván chơi sẵn sàng rồi nha!",
			},
		]);
	});

	it("hiển thị cảnh báo khi khởi tạo Ván chơi thất bại và không giới hạn khi durationMinutes là null", () => {
		const message: AnnaUIMessage = {
			id: "m-edge",
			role: "assistant",
			parts: [
				{
					type: "tool-start_match",
					toolCallId: "e1",
					state: "output-available",
					input: { players: ["Minh"] },
					output: {
						ok: false,
						error: "Một Ván chơi cần từ 2 đến 6 Người chơi (hiện nhận 1).",
					},
				},
				{
					type: "tool-start_match",
					toolCallId: "e2",
					state: "output-available",
					input: { players: ["Minh", "Vy"], durationMinutes: null },
					output: {
						ok: true,
						players: ["Minh", "Vy"],
						startingCash: 15,
						durationMinutes: null,
						warnings: [],
						snapshot: {
							status: "active",
							durationMinutes: null,
							elapsedMs: 0,
							remainingMs: null,
							timerRunning: true,
							ownedHouseCount: 0,
							totalHouses: 27,
							players: [],
							activeSteal: null,
						},
					},
				},
			],
		};

		expect(blocksOf(message)).toEqual([
			{
				kind: "tool",
				key: "e1",
				card: {
					icon: "⚠️",
					label: "Không thể khởi tạo Ván chơi",
					detail: "Một Ván chơi cần từ 2 đến 6 Người chơi (hiện nhận 1).",
					pending: false,
					tone: "warning",
				},
			},
			{
				kind: "tool",
				key: "e2",
				card: {
					icon: "🏁",
					label: "Bắt đầu Ván chơi (2 Người chơi)",
					detail: "Minh, Vy · 15 tỏi · Không giới hạn",
					pending: false,
				},
			},
		]);
	});

	it("giọng đọc TTS chỉ đọc phần lời của Nhân vật và bỏ qua hoàn toàn thẻ tool Ván chơi", () => {
		const reader = createSentenceReader();
		const message: AnnaUIMessage = {
			id: "m-tts",
			role: "assistant",
			parts: [
				{
					type: "tool-start_match",
					toolCallId: "s1",
					state: "output-available",
					input: { players: ["Minh", "Vy"] },
					output: {
						ok: true,
						players: ["Minh", "Vy"],
						startingCash: 10,
						durationMinutes: 20,
						warnings: [],
						snapshot: {
							status: "active",
							durationMinutes: 20,
							elapsedMs: 0,
							remainingMs: 20 * 60_000,
							timerRunning: true,
							ownedHouseCount: 0,
							totalHouses: 27,
							players: [],
							activeSteal: null,
						},
					},
				},
				{
					type: "tool-get_game_state",
					toolCallId: "s2",
					state: "output-available",
					input: {},
					output: {
						ok: true,
						hasMatch: false,
						match: null,
						message: "Cuộc trò chuyện này chưa bắt đầu Ván chơi nào.",
					},
				},
				{ type: "text", text: "Chào Minh và Vy, mình bắt đầu ván nhé!" },
			],
		};

		const sentences = reader.read(message.parts, { ended: true });
		expect(sentences).toEqual(["Chào Minh và Vy,", "mình bắt đầu ván nhé!"]);
	});

	it("hiển thị trạng thái đang chạy và hoàn tất cho các tool di chuyển, rút câu hỏi, hỏi–đáp và cướp câu hỏi", () => {
		const emptySnapshot = {
			status: "active" as const,
			durationMinutes: 20,
			elapsedMs: 0,
			remainingMs: 20 * 60_000,
			timerRunning: true,
			ownedHouseCount: 0,
			totalHouses: 27,
			players: [],
			activeSteal: null,
		};

		const pending: AnnaUIMessage = {
			id: "m-board-pending",
			role: "assistant",
			parts: [
				{
					type: "tool-record_move_and_tile",
					toolCallId: "p1",
					state: "input-available",
					input: { player: "Minh", steps: 4 },
				},
				{
					type: "tool-draw_question",
					toolCallId: "p2",
					state: "input-streaming",
					input: { tile: 12, difficulty: "easy" },
				},
				{
					type: "tool-record_question_result",
					toolCallId: "p3",
					state: "input-available",
					input: {
						player: "Minh",
						difficulty: "easy",
						question: "Câu hỏi?",
						playerAnswer: "Trả lời",
						correct: true,
					},
				},
				{
					type: "tool-resolve_steal",
					toolCallId: "p4",
					state: "input-available",
					input: { stealer: "Vy" },
				},
			],
		};

		expect(blocksOf(pending)).toEqual([
			{
				kind: "tool",
				key: "p1",
				card: { icon: "🚶", label: "Đang ghi nhận di chuyển…", pending: true },
			},
			{
				kind: "tool",
				key: "p2",
				card: { icon: "🃏", label: "Đang rút câu hỏi…", pending: true },
			},
			{
				kind: "tool",
				key: "p3",
				card: { icon: "❓", label: "Đang ghi nhận hỏi–đáp…", pending: true },
			},
			{
				kind: "tool",
				key: "p4",
				card: { icon: "⚡", label: "Đang xử lý cướp câu hỏi…", pending: true },
			},
		]);

		const completed: AnnaUIMessage = {
			id: "m-board-done",
			role: "assistant",
			parts: [
				{
					type: "tool-record_move_and_tile",
					toolCallId: "b1",
					state: "output-available",
					input: { player: "Minh", targetTile: 4 },
					output: {
						ok: true,
						player: "Minh",
						fromTile: 38,
						toTile: 4,
						passedStart: true,
						tile: {
							index: 4,
							kind: "property",
							name: "Cầu Cổ Lũy",
							theme: "Địa danh",
							price: 6,
							rent: 2,
							resale: 4,
							owner: "Vy",
						},
						startPayout: {
							totalCollected: 1,
							payments: [
								{
									payer: "Vy",
									paidCash: 1,
									addedDebt: 0,
									bankrupted: false,
									returnedTiles: [],
								},
							],
						},
						rentPayment: {
							owner: "Vy",
							amount: 2,
							paid: true,
							shortfall: 0,
						},
						warnings: [],
						endGameSignals: [],
						snapshot: emptySnapshot,
					},
				},
				{
					type: "tool-draw_question",
					toolCallId: "b2",
					state: "output-available",
					input: { tile: 12, difficulty: "easy" },
					output: {
						ok: true,
						player: "Minh",
						tile: 12,
						tileName: "Cổng Tò Vò Lý Sơn",
						theme: "Biển đảo",
						topic: "Cổng Tò Vò",
						imageUrl: "/questions/dt-cong-to-vo.jpeg",
						themeMatched: true,
						difficulty: "easy",
						reward: 1,
						questionId: "q-easy-4",
						question: "Cổng đá tự nhiên ở Lý Sơn tên là gì?",
						answer: "Cổng Tò Vò",
						explanation: "Giải thích.",
						remainingDifficulties: ["easy", "medium", "hard"],
						warnings: [],
					},
				},
				{
					type: "tool-record_question_result",
					toolCallId: "b3",
					state: "output-available",
					input: {
						player: "Minh",
						difficulty: "medium",
						question: "Câu vừa?",
						playerAnswer: "Đúng",
						correct: true,
					},
					output: {
						ok: true,
						player: "Minh",
						tile: 6,
						tileName: "Biển Mỹ Khê",
						difficulty: "medium",
						correct: true,
						reward: 2,
						move: null,
						catalogMatch: null,
						purchaseOption: {
							tile: 6,
							tileName: "Biển Mỹ Khê",
							price: 6,
							rent: 2,
							resale: 4,
							unowned: true,
							owner: null,
							affordable: true,
							shortfall: 0,
						},
						stealOpened: false,
						sentToSchool: false,
						remainingDifficulties: [],
						qaEntry: {
							id: "qa-1",
							timestamp: 0,
							player: "Minh",
							tile: 6,
							difficulty: "medium",
							question: "Câu vừa?",
							playerAnswer: "Đúng",
							correct: true,
							explanation: "",
							stealer: null,
						},
						warnings: [],
						endGameSignals: [],
						snapshot: emptySnapshot,
					},
				},
				{
					type: "tool-record_question_result",
					toolCallId: "b4",
					state: "output-available",
					input: {
						player: "Minh",
						difficulty: "hard",
						question: "Câu khó?",
						playerAnswer: "Sai",
						correct: false,
					},
					output: {
						ok: true,
						player: "Minh",
						tile: 18,
						tileName: "Biển Khe Hai",
						difficulty: "hard",
						correct: false,
						reward: 0,
						move: null,
						catalogMatch: null,
						purchaseOption: null,
						stealOpened: true,
						sentToSchool: true,
						remainingDifficulties: [],
						qaEntry: {
							id: "qa-2",
							timestamp: 0,
							player: "Minh",
							tile: 18,
							difficulty: "hard",
							question: "Câu khó?",
							playerAnswer: "Sai",
							correct: false,
							explanation: "",
							stealer: null,
						},
						warnings: [],
						endGameSignals: [],
						snapshot: emptySnapshot,
					},
				},
				{
					type: "tool-resolve_steal",
					toolCallId: "b5",
					state: "output-available",
					input: { stealer: "Vy" },
					output: {
						ok: true,
						stealer: "Vy",
						originalPlayer: "Minh",
						tile: 18,
						difficulty: "hard",
						correct: true,
						reward: 3,
						escapedSchool: true,
						warnings: [],
						endGameSignals: [],
						snapshot: emptySnapshot,
					},
				},
				{ type: "text", text: "Vy cướp câu và ra trường luôn!" },
			],
		};

		const blocks = blocksOf(completed);
		expect(blocks).toEqual([
			{
				kind: "tool",
				key: "b1",
				card: {
					icon: "🚶",
					label: "Minh → Ô 4 (Cầu Cổ Lũy)",
					detail: "Qua Ô 0 (+1 tỏi) · Trả thuê 2 tỏi cho Vy",
					pending: false,
				},
			},
			{
				kind: "tool",
				key: "b2",
				card: {
					icon: "🃏",
					label: "Rút câu hỏi mức Dễ (Biển đảo)",
					detail: "Ô 12 (Cổng Tò Vò Lý Sơn) · Thưởng 1 tỏi",
					pending: false,
				},
			},
			{
				kind: "tool",
				key: "b3",
				card: {
					icon: "✅",
					label: "Minh trả lời đúng (Vừa, +2 tỏi)",
					detail: "Ô 6 (Biển Mỹ Khê) · Đủ tiền mua nhà (6 tỏi)",
					pending: false,
				},
			},
			{
				kind: "tool",
				key: "b4",
				card: {
					icon: "❌",
					label: "Minh trả lời sai (Khó)",
					detail: "Ô 18 (Biển Khe Hai) · Sai đủ 3 mức → vào Trường học (Ô 10)",
					pending: false,
					tone: "warning",
				},
			},
			{
				kind: "tool",
				key: "b5",
				card: {
					icon: "⚡",
					label: "Vy cướp câu thành công (+3 tỏi)",
					detail: "Câu Khó của Minh · Ra khỏi Trường học",
					pending: false,
				},
			},
			{
				kind: "text",
				key: "t5",
				text: "Vy cướp câu và ra trường luôn!",
			},
		]);

		// TTS ignores all 4 new tool cards and reads only Lan's spoken text.
		const reader = createSentenceReader();
		expect(reader.read(completed.parts, { ended: true })).toEqual([
			"Vy cướp câu và ra trường luôn!",
		]);
	});

	it("hiển thị trạng thái đang chạy và hoàn tất cho các tool mua bán nhà, vay trả nợ, phá sản và kết thúc Ván chơi", () => {
		const emptySnapshot = {
			status: "active" as const,
			durationMinutes: 20,
			elapsedMs: 0,
			remainingMs: 20 * 60_000,
			timerRunning: true,
			ownedHouseCount: 0,
			totalHouses: 27,
			players: [],
			activeSteal: null,
		};

		const pending: AnnaUIMessage = {
			id: "m-econ-pending",
			role: "assistant",
			parts: [
				{
					type: "tool-trade_property",
					toolCallId: "ep1",
					state: "input-available",
					input: { player: "Minh", action: "buy", tile: 4 },
				},
				{
					type: "tool-manage_debt",
					toolCallId: "ep2",
					state: "input-streaming",
					input: { player: "Minh", action: "borrow", amount: 5 },
				},
				{
					type: "tool-end_match",
					toolCallId: "ep3",
					state: "input-available",
					input: {},
				},
			],
		};

		expect(blocksOf(pending)).toEqual([
			{
				kind: "tool",
				key: "ep1",
				card: { icon: "🏠", label: "Đang xử lý giao dịch nhà…", pending: true },
			},
			{
				kind: "tool",
				key: "ep2",
				card: { icon: "🏦", label: "Đang cập nhật vay/trả nợ…", pending: true },
			},
			{
				kind: "tool",
				key: "ep3",
				card: {
					icon: "🏆",
					label: "Đang chốt kết quả Ván chơi…",
					pending: true,
				},
			},
		]);

		const completed: AnnaUIMessage = {
			id: "m-econ-done",
			role: "assistant",
			parts: [
				{
					type: "tool-trade_property",
					toolCallId: "e1",
					state: "output-available",
					input: { player: "Minh", action: "buy", tile: 39 },
					output: {
						ok: true,
						action: "buy",
						player: "Minh",
						tile: 39,
						tileName: "Vương quốc Tỏi Lý Sơn",
						amount: 10,
						price: 10,
						rent: 5,
						resale: 6,
						playerCash: 5,
						playerHouses: 14,
						ownedHouseCount: 27,
						totalHouses: 27,
						warnings: [],
						endGameSignals: [
							{ reason: "all_houses_built", ownedHouseCount: 27 },
						],
						snapshot: { ...emptySnapshot, ownedHouseCount: 27 },
					},
				},
				{
					type: "tool-trade_property",
					toolCallId: "e2",
					state: "output-available",
					input: { player: "Vy", action: "sell", tile: 4 },
					output: {
						ok: true,
						action: "sell",
						player: "Vy",
						tile: 4,
						tileName: "Cầu Cổ Lũy",
						amount: 4,
						price: 6,
						rent: 2,
						resale: 4,
						playerCash: 9,
						playerHouses: 2,
						ownedHouseCount: 26,
						totalHouses: 27,
						warnings: [],
						endGameSignals: [],
						snapshot: { ...emptySnapshot, ownedHouseCount: 26 },
					},
				},
				{
					type: "tool-manage_debt",
					toolCallId: "e3",
					state: "output-available",
					input: { player: "Minh", action: "borrow", amount: 5 },
					output: {
						ok: true,
						action: "borrow",
						player: "Minh",
						amount: 5,
						cash: 10,
						debt: 5,
						bankrupted: false,
						returnedTiles: [],
						warnings: [],
						endGameSignals: [],
						snapshot: emptySnapshot,
					},
				},
				{
					type: "tool-manage_debt",
					toolCallId: "e4",
					state: "output-available",
					input: { player: "Minh", action: "repay", amount: 3 },
					output: {
						ok: true,
						action: "repay",
						player: "Minh",
						amount: 3,
						cash: 7,
						debt: 2,
						bankrupted: false,
						returnedTiles: [],
						warnings: [],
						endGameSignals: [],
						snapshot: emptySnapshot,
					},
				},
				{
					type: "tool-manage_debt",
					toolCallId: "e5",
					state: "output-available",
					input: { player: "Hùng", action: "borrow", amount: 4 },
					output: {
						ok: true,
						action: "borrow",
						player: "Hùng",
						amount: 4,
						cash: 4,
						debt: 10,
						bankrupted: true,
						returnedTiles: [1, 2],
						warnings: [],
						endGameSignals: [{ reason: "one_survivor", survivor: "Minh" }],
						snapshot: emptySnapshot,
					},
				},
				{
					type: "tool-end_match",
					toolCallId: "e6",
					state: "output-available",
					input: { reason: "all_houses_built" },
					output: {
						ok: true,
						reason: "all_houses_built",
						winners: ["Minh"],
						rankings: [
							{
								rank: 1,
								name: "Minh",
								houses: 14,
								cash: 5,
								debt: 0,
								propertyValue: 90,
								netWorth: 95,
								bankrupt: false,
							},
							{
								rank: 2,
								name: "Vy",
								houses: 13,
								cash: 12,
								debt: 0,
								propertyValue: 85,
								netWorth: 97,
								bankrupt: false,
							},
						],
						elapsedMs: 600_000,
						finishedAt: 600_000,
						warnings: [],
						snapshot: {
							...emptySnapshot,
							status: "finished",
							timerRunning: false,
						},
					},
				},
				{
					type: "tool-trade_property",
					toolCallId: "e7",
					state: "output-available",
					input: { player: "Vy", action: "buy", tile: 33 },
					output: {
						ok: false,
						error: "Vy không đủ tiền mặt.",
						shortfall: 4,
					},
				},
				{ type: "text", text: "Chúc mừng Minh thắng Ván chơi hôm nay nha!" },
			],
		};

		expect(blocksOf(completed)).toEqual([
			{
				kind: "tool",
				key: "e1",
				card: {
					icon: "🏠",
					label: "Minh mua nhà Ô 39 (−10 tỏi)",
					detail:
						"Vương quốc Tỏi Lý Sơn · 27/27 nhà · Phủ kín 27 nhà — đủ điều kiện kết thúc ván",
					pending: false,
				},
			},
			{
				kind: "tool",
				key: "e2",
				card: {
					icon: "💰",
					label: "Vy bán nhà Ô 4 (+4 tỏi)",
					detail: "Cầu Cổ Lũy · 26/27 nhà",
					pending: false,
				},
			},
			{
				kind: "tool",
				key: "e3",
				card: {
					icon: "🏦",
					label: "Minh vay 5 tỏi (tổng nợ 5 tỏi)",
					detail: "Tiền mặt: 10 tỏi",
					pending: false,
				},
			},
			{
				kind: "tool",
				key: "e4",
				card: {
					icon: "🏦",
					label: "Minh trả nợ 3 tỏi (còn nợ 2 tỏi)",
					detail: "Tiền mặt: 7 tỏi",
					pending: false,
				},
			},
			{
				kind: "tool",
				key: "e5",
				card: {
					icon: "💥",
					label: "Hùng phá sản (nợ 10 tỏi)",
					detail:
						"Thu hồi 2 nhà về Ngân hàng · Còn 1 Người chơi — đủ điều kiện kết thúc ván",
					pending: false,
					tone: "warning",
				},
			},
			{
				kind: "tool",
				key: "e6",
				card: {
					icon: "🏆",
					label: "Kết thúc Ván chơi — Quán quân: Minh",
					detail: "#1 Minh: 14 nhà (95 tỏi) · #2 Vy: 13 nhà (97 tỏi)",
					pending: false,
				},
			},
			{
				kind: "tool",
				key: "e7",
				card: {
					icon: "⚠️",
					label: "Không thể giao dịch nhà",
					detail: "Vy không đủ tiền mặt.",
					pending: false,
					tone: "warning",
				},
			},
			{
				kind: "text",
				key: "t7",
				text: "Chúc mừng Minh thắng Ván chơi hôm nay nha!",
			},
		]);

		const reader = createSentenceReader();
		expect(reader.read(completed.parts, { ended: true })).toEqual([
			"Chúc mừng Minh thắng Ván chơi hôm nay nha!",
		]);
	});

	it("hiển thị trạng thái đang chạy và hoàn tất cho các tool Thử thách, thẻ Hỗ trợ, ra Trường học và chỉnh tay trạng thái", () => {
		const emptySnapshot = {
			status: "active" as const,
			durationMinutes: 20,
			elapsedMs: 0,
			remainingMs: 20 * 60_000,
			timerRunning: true,
			ownedHouseCount: 0,
			totalHouses: 27,
			players: [],
			activeSteal: null,
		};

		const pending: AnnaUIMessage = {
			id: "m-special-pending",
			role: "assistant",
			parts: [
				{
					type: "tool-resolve_challenge",
					toolCallId: "sp1",
					state: "input-available",
					input: { player: "Minh", action: "completed" },
				},
				{
					type: "tool-manage_support_card",
					toolCallId: "sp2",
					state: "input-streaming",
					input: { player: "Minh", action: "draw" },
				},
				{
					type: "tool-resolve_school_escape",
					toolCallId: "sp3",
					state: "input-available",
					input: { player: "Minh", method: "dice" },
				},
				{
					type: "tool-adjust_game_state",
					toolCallId: "sp4",
					state: "input-available",
					input: { reason: "Sửa vị trí" },
				},
			],
		};

		expect(blocksOf(pending)).toEqual([
			{
				kind: "tool",
				key: "sp1",
				card: {
					icon: "🎯",
					label: "Đang xử lý Ô Thử thách…",
					pending: true,
				},
			},
			{
				kind: "tool",
				key: "sp2",
				card: {
					icon: "🎴",
					label: "Đang cập nhật thẻ Hỗ trợ…",
					pending: true,
				},
			},
			{
				kind: "tool",
				key: "sp3",
				card: {
					icon: "🏫",
					label: "Đang xử lý ra Trường học…",
					pending: true,
				},
			},
			{
				kind: "tool",
				key: "sp4",
				card: {
					icon: "🛠️",
					label: "Đang điều chỉnh trạng thái Ván chơi…",
					pending: true,
				},
			},
		]);

		const completed: AnnaUIMessage = {
			id: "m-special-done",
			role: "assistant",
			parts: [
				{
					type: "tool-resolve_challenge",
					toolCallId: "s1",
					state: "output-available",
					input: { player: "Minh", action: "completed" },
					output: {
						ok: true,
						action: "completed",
						player: "Minh",
						card: null,
						challengeName: "Kể nhanh đặc sản xứ Quảng",
						previousStreak: 4,
						streak: 0,
						streakTarget: 5,
						streakBonusAwarded: true,
						penaltyAmount: 0,
						paidPenalty: false,
						shortfall: 0,
						cashDelta: 3,
						playerCash: 13,
						warnings: [],
						endGameSignals: [],
						snapshot: emptySnapshot,
					},
				},
				{
					type: "tool-resolve_challenge",
					toolCallId: "s2",
					state: "output-available",
					input: { player: "Vy", action: "refused" },
					output: {
						ok: true,
						action: "refused",
						player: "Vy",
						card: null,
						challengeName: null,
						previousStreak: 2,
						streak: 0,
						streakTarget: 5,
						streakBonusAwarded: false,
						penaltyAmount: 3,
						paidPenalty: false,
						shortfall: 1,
						cashDelta: 0,
						playerCash: 2,
						warnings: ["Vy không đủ tiền mặt."],
						endGameSignals: [],
						snapshot: emptySnapshot,
					},
				},
				{
					type: "tool-manage_support_card",
					toolCallId: "s3",
					state: "output-available",
					input: { player: "Minh", action: "use", cardId: "sup-escape" },
					output: {
						ok: true,
						action: "use",
						player: "Minh",
						card: {
							id: "sup-escape",
							name: "Thẻ Ra Trường Miễn Phí",
							effect: "free_school_escape",
						},
						cardDescription: "Ra Trường học miễn phí.",
						escapedSchool: true,
						effectApplied: "free_school_escape",
						cashDelta: 0,
						playerCash: 13,
						remainingCards: [],
						warnings: [],
						endGameSignals: [],
						snapshot: emptySnapshot,
					},
				},
				{
					type: "tool-resolve_school_escape",
					toolCallId: "s4",
					state: "output-available",
					input: { player: "Vy", method: "dice", dice: [6, 6] },
					output: {
						ok: true,
						method: "dice",
						player: "Vy",
						escaped: true,
						tuitionPaid: 0,
						playerCash: 10,
						usedCard: null,
						dice: [6, 6],
						diceTotal: 12,
						move: {
							fromTile: 10,
							toTile: 22,
							passedStart: false,
							tile: {
								index: 22,
								kind: "property",
								name: "Bãi biển Sa Huỳnh",
								theme: "Di sản",
								price: 8,
								rent: 3,
								resale: 5,
								owner: null,
							},
							startPayout: null,
							rentPayment: null,
							warnings: [],
							endGameSignals: [],
						},
						warnings: [],
						endGameSignals: [],
						snapshot: emptySnapshot,
					},
				},
				{
					type: "tool-resolve_school_escape",
					toolCallId: "s5",
					state: "output-available",
					input: { player: "Minh", method: "dice", dice: [3, 4] },
					output: {
						ok: true,
						method: "dice",
						player: "Minh",
						escaped: false,
						tuitionPaid: 0,
						playerCash: 10,
						usedCard: null,
						dice: [3, 4],
						diceTotal: 7,
						move: null,
						warnings: [],
						endGameSignals: [],
						snapshot: emptySnapshot,
					},
				},
				{
					type: "tool-adjust_game_state",
					toolCallId: "s6",
					state: "output-available",
					input: { reason: "Sửa vị trí nhầm" },
					output: {
						ok: true,
						reason: "Sửa vị trí nhầm",
						changes: ["Minh → Ô 14", "Ô 4 → Vy"],
						warnings: [],
						endGameSignals: [],
						snapshot: emptySnapshot,
					},
				},
				{ type: "text", text: "Lan đã cập nhật xong hết rồi nha!" },
			],
		};

		expect(blocksOf(completed)).toEqual([
			{
				kind: "tool",
				key: "s1",
				card: {
					icon: "🎉",
					label: "Minh hoàn thành 5 Thử thách liên tiếp (+3 tỏi)",
					detail: "Đặt lại chuỗi về 0 · Tiền mặt: 13 tỏi",
					pending: false,
				},
			},
			{
				kind: "tool",
				key: "s2",
				card: {
					icon: "⚠️",
					label: "Vy từ chối Thử thách (thiếu 1 tỏi)",
					detail: "Đặt lại chuỗi về 0 · Cần bán nhà hoặc vay Ngân hàng",
					pending: false,
					tone: "warning",
				},
			},
			{
				kind: "tool",
				key: "s3",
				card: {
					icon: "✨",
					label: "Minh dùng thẻ: Thẻ Ra Trường Miễn Phí",
					detail: "Ra khỏi Trường học · Còn 0 thẻ",
					pending: false,
				},
			},
			{
				kind: "tool",
				key: "s4",
				card: {
					icon: "🎲",
					label: "Vy tung đôi 6 (6 + 6 = 12) ra Trường học",
					detail: "→ Ô 22 (Bãi biển Sa Huỳnh)",
					pending: false,
				},
			},
			{
				kind: "tool",
				key: "s5",
				card: {
					icon: "🏫",
					label: "Minh tung 3 + 4 = 7 — chưa ra được Trường học",
					detail: "Cần đôi 1 hoặc đôi 6 · Ở lại Ô 10",
					pending: false,
					tone: "warning",
				},
			},
			{
				kind: "tool",
				key: "s6",
				card: {
					icon: "🛠️",
					label: "Điều chỉnh trạng thái: Sửa vị trí nhầm",
					detail: "Minh → Ô 14 · Ô 4 → Vy",
					pending: false,
				},
			},
			{
				kind: "text",
				key: "t6",
				text: "Lan đã cập nhật xong hết rồi nha!",
			},
		]);

		const reader = createSentenceReader();
		expect(reader.read(completed.parts, { ended: true })).toEqual([
			"Lan đã cập nhật xong hết rồi nha!",
		]);
	});
});
