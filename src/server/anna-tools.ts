import { type InferUITools, jsonSchema, tool, type UIMessage } from "ai";
import type { Db } from "#/db";
import {
	type DrawQuestionInput,
	type DrawQuestionResult,
	drawQuestion,
	type EndMatchInput,
	type EndMatchResult,
	endMatch,
	type GetGameStateResult,
	getGameState,
	type ManageDebtInput,
	type ManageDebtResult,
	manageDebt,
	type RecordMoveAndTileInput,
	type RecordMoveAndTileResult,
	type RecordQuestionResultInput,
	type RecordQuestionResultOutput,
	type ResolveStealInput,
	type ResolveStealResult,
	recordMoveAndTile,
	recordQuestionResult,
	resolveSteal,
	type StartMatchInput,
	type StartMatchResult,
	startMatch,
	type TradePropertyInput,
	type TradePropertyResult,
	tradeProperty,
} from "./match-engine";

/** Two six-sided dice and their sum, as `roll_dice` returns them. */
export interface DiceRoll {
	dice: [number, number];
	total: number;
}

export interface AnnaToolsDeps {
	conversationId: string;
	db: Db;
	/** Randomness in [0, 1) like `Math.random`, injected so tests get deterministic rolls/draws. */
	random: () => number;
	/** Current time, injected so Match timers and timestamps are deterministic in tests. */
	now: () => Date;
}

/**
 * Bộ tool của Quản trò gắn với một Cuộc trò chuyện cụ thể.
 * Mọi tool thay đổi trạng thái Ván chơi ghi trực tiếp vào SQLite và trả kèm bản tóm tắt gọn (ADR-0005).
 */
export function createAnnaTools({
	conversationId,
	db,
	random,
	now,
}: AnnaToolsDeps) {
	const rollDie = () => Math.floor(random() * 6) + 1;

	return {
		roll_dice: tool({
			description:
				"Đổ hai viên xúc xắc sáu mặt thật và trả về từng viên cùng tổng. Dùng mỗi khi có người nhờ đổ xúc xắc.",
			inputSchema: jsonSchema<Record<string, never>>({
				type: "object",
				properties: {},
				additionalProperties: false,
			}),
			execute: async (): Promise<DiceRoll> => {
				const dice: [number, number] = [rollDie(), rollDie()];
				return { dice, total: dice[0] + dice[1] };
			},
		}),

		start_match: tool({
			description:
				"Khởi tạo một Ván chơi mới cho Cuộc trò chuyện hiện tại với 2 đến 6 Người chơi (mặc định mỗi người 10 tỏi, nợ 0, xuất phát Ô 0, đồng hồ đếm ngược 20 phút). Trả về bản tóm tắt trạng thái Ván chơi vừa tạo.",
			inputSchema: jsonSchema<StartMatchInput>({
				type: "object",
				properties: {
					players: {
						type: "array",
						items: { type: "string" },
						minItems: 2,
						maxItems: 6,
						description:
							"Danh sách tên Người chơi theo thứ tự lượt (từ 2 đến 6 người, không trùng tên).",
					},
					startingCash: {
						type: "number",
						description:
							"Số tỏi ban đầu mỗi Người chơi nhận (mặc định 10 nếu không chỉ định).",
					},
					durationMinutes: {
						anyOf: [{ type: "number" }, { type: "null" }],
						description:
							"Thời lượng Ván chơi tính bằng phút (mặc định 20; thường chọn 15, 20 hoặc 30; truyền null nếu không giới hạn thời gian).",
					},
				},
				required: ["players"],
				additionalProperties: false,
			}),
			execute: async (input): Promise<StartMatchResult> =>
				startMatch(db, conversationId, input, now()),
		}),

		get_game_state: tool({
			description:
				"Đọc toàn bộ trạng thái Ván chơi hiện tại (danh sách Người chơi, vị trí ô, tiền, nợ, nhà đang sở hữu, thẻ Hỗ trợ, thẻ câu hỏi đang kẹt, cơ hội cướp câu hỏi, đồng hồ và lịch sử hỏi–đáp). Dùng mỗi khi cần tra cứu chính xác tình hình Ván chơi.",
			inputSchema: jsonSchema<Record<string, never>>({
				type: "object",
				properties: {},
				additionalProperties: false,
			}),
			execute: async (): Promise<GetGameStateResult> =>
				getGameState(db, conversationId, now()),
		}),

		record_move_and_tile: tool({
			description:
				"Ghi nhận Người chơi di chuyển đến một ô trên bàn cờ (theo ô đích 0–39 hoặc số bước). Tự động tính thưởng đi qua hoặc dừng Ô 0 (thu 1 tỏi từ mỗi Người chơi khác, tự tăng nợ nếu hết tiền và kiểm tra phá sản khi nợ vượt 9 tỏi), trừ tiền thuê nếu dừng trên ô đất đã có chủ (báo thiếu tiền nếu không đủ tiền mặt), và trả cảnh báo mềm nếu di chuyển khi đang bị phạt ở Trường học.",
			inputSchema: jsonSchema<RecordMoveAndTileInput>({
				type: "object",
				properties: {
					player: {
						type: "string",
						description: "Tên Người chơi đang di chuyển.",
					},
					targetTile: {
						type: "integer",
						minimum: 0,
						maximum: 39,
						description:
							"Chỉ số ô đích (0–39) nếu Người điều phối báo thẳng ô dừng chân.",
					},
					steps: {
						type: "integer",
						minimum: 1,
						description:
							"Số bước đi tiến lên trên bàn cờ (dùng khi không chỉ định targetTile).",
					},
					passedStart: {
						type: "boolean",
						description:
							"Ghi đè thủ công cờ đi qua/dừng Ô 0 khi cần điều chỉnh tình huống thực tế trên bàn.",
					},
				},
				required: ["player"],
				additionalProperties: false,
			}),
			execute: async (input): Promise<RecordMoveAndTileResult> =>
				recordMoveAndTile(db, conversationId, input, now()),
		}),

		draw_question: tool({
			description:
				"Rút một câu hỏi mẫu từ bộ dữ liệu theo chủ đề ô Đất câu hỏi và độ khó Dễ (easy) / Vừa (medium) / Khó (hard) khi chơi không dùng thẻ giấy. Tự tránh lặp lại các mức đã sai nếu Người chơi đang bị kẹt thẻ câu hỏi và ưu tiên câu chưa từng hỏi trong Ván chơi.",
			inputSchema: jsonSchema<DrawQuestionInput>({
				type: "object",
				properties: {
					player: {
						type: "string",
						description:
							"Tên Người chơi đang bốc câu hỏi (nên truyền để tự kiểm tra ô hiện tại và các mức đã sai của thẻ kẹt).",
					},
					tile: {
						type: "integer",
						minimum: 0,
						maximum: 39,
						description:
							"Chỉ số ô bàn cờ (0–39) để ưu tiên câu hỏi đúng chủ đề; mặc định lấy ô hiện tại của Người chơi.",
					},
					difficulty: {
						type: "string",
						enum: ["easy", "medium", "hard"],
						description:
							"Độ khó Người chơi chọn: easy (Dễ, 1 tỏi), medium (Vừa, 2 tỏi) hoặc hard (Khó, 3 tỏi). Bỏ trống sẽ tự chọn mức còn lại nếu đang kẹt thẻ.",
					},
				},
				additionalProperties: false,
			}),
			execute: async (input): Promise<DrawQuestionResult> =>
				drawQuestion(db, conversationId, input, random),
		}),

		record_question_result: tool({
			description:
				"Ghi nhận kết quả một lượt hỏi–đáp (hỗ trợ gộp luôn di chuyển tới ô + tính Ô 0 + trừ tiền thuê trong một bước nếu truyền tile khác ô hiện tại hoặc steps). Tự đối chiếu với bộ câu hỏi mẫu nếu khớp hoặc chấp nhận câu hỏi đọc từ thẻ giấy tự do, lưu lịch sử hỏi–đáp, thưởng 1/2/3 tỏi (Dễ/Vừa/Khó) kèm thông tin mua nhà nếu đúng, hoặc mở quyền cướp và tự động phạt vào Trường học (Ô 10) nếu sai đủ cả 3 mức độ.",
			inputSchema: jsonSchema<RecordQuestionResultInput>({
				type: "object",
				properties: {
					player: {
						type: "string",
						description: "Tên Người chơi trả lời câu hỏi.",
					},
					tile: {
						type: "integer",
						minimum: 0,
						maximum: 39,
						description:
							"Chỉ số ô đích (0–39). Nếu khác ô hiện tại của Người chơi, tool tự thực hiện luôn bước di chuyển, tính Ô 0 và tiền thuê trước khi ghi nhận hỏi–đáp.",
					},
					steps: {
						type: "integer",
						minimum: 1,
						description:
							"Số bước di chuyển (dùng khi tường thuật gộp đi N bước rồi trả lời câu hỏi).",
					},
					passedStart: {
						type: "boolean",
						description:
							"Ghi đè thủ công cờ đi qua/dừng Ô 0 khi thực hiện di chuyển gộp.",
					},
					difficulty: {
						type: "string",
						enum: ["easy", "medium", "hard"],
						description:
							"Độ khó câu hỏi: easy (Dễ, 1 tỏi), medium (Vừa, 2 tỏi), hard (Khó, 3 tỏi).",
					},
					question: {
						type: "string",
						description:
							"Nội dung câu hỏi (từ thẻ giấy hoặc từ draw_question).",
					},
					playerAnswer: {
						type: "string",
						description: "Câu trả lời của Người chơi.",
					},
					correct: {
						type: "boolean",
						description: "Kết quả chấm đúng (true) hay sai (false).",
					},
					explanation: {
						type: "string",
						description:
							"Giải thích ngắn gọn bằng tiếng Việt (nếu bỏ trống và câu hỏi khớp bộ mẫu sẽ tự điền từ bộ mẫu).",
					},
					cardRef: {
						type: "string",
						description: "Mã tham chiếu thẻ câu hỏi nếu có.",
					},
				},
				required: [
					"player",
					"difficulty",
					"question",
					"playerAnswer",
					"correct",
				],
				additionalProperties: false,
			}),
			execute: async (input): Promise<RecordQuestionResultOutput> =>
				recordQuestionResult(db, conversationId, input, now()),
		}),

		resolve_steal: tool({
			description:
				"Xử lý một Người chơi khác cướp câu hỏi đang mở sau khi có người trả lời sai. Nếu cướp đúng (mặc định true), tự động cộng tiền thưởng tương ứng độ khó cho người cướp, ghi nhận vào lịch sử hỏi–đáp, và giải phóng ngay khỏi Trường học nếu người cướp đang bị phạt.",
			inputSchema: jsonSchema<ResolveStealInput>({
				type: "object",
				properties: {
					stealer: {
						type: "string",
						description: "Tên Người chơi cướp câu hỏi.",
					},
					correct: {
						type: "boolean",
						description:
							"Người cướp trả lời đúng (true, mặc định) hay sai (false, vẫn giữ cơ hội cướp mở).",
					},
					stealerAnswer: {
						type: "string",
						description: "Câu trả lời của người cướp (nếu cần ghi chú).",
					},
				},
				required: ["stealer"],
				additionalProperties: false,
			}),
			execute: async (input): Promise<ResolveStealResult> =>
				resolveSteal(db, conversationId, input, now()),
		}),

		trade_property: tool({
			description:
				"Mua ô Đất câu hỏi chưa có chủ (trừ đúng giá mua 5–10 tỏi, gán quyền sở hữu, kiểm soát trần 27 nhà và báo tín hiệu kết thúc ván nếu phủ kín 27 nhà) hoặc bán lại nhà đang sở hữu về Ngân hàng (cộng đúng giá bán lại 3–6 tỏi theo bảng giá luật).",
			inputSchema: jsonSchema<TradePropertyInput>({
				type: "object",
				properties: {
					player: {
						type: "string",
						description: "Tên Người chơi thực hiện mua hoặc bán nhà.",
					},
					action: {
						type: "string",
						enum: ["buy", "sell"],
						description:
							"Hành động giao dịch: buy (mua ô Đất câu hỏi chưa có chủ) hoặc sell (bán nhà đang giữ về Ngân hàng).",
					},
					tile: {
						type: "integer",
						minimum: 0,
						maximum: 39,
						description:
							"Chỉ số ô Đất câu hỏi (0–39). Với mua nhà có thể bỏ trống để mặc định dùng ô hiện tại của Người chơi; với bán nhà cần chỉ rõ ô muốn bán.",
					},
				},
				required: ["player", "action"],
				additionalProperties: false,
			}),
			execute: async (input): Promise<TradePropertyResult> =>
				tradeProperty(db, conversationId, input, now()),
		}),

		manage_debt: tool({
			description:
				"Xử lý vay Ngân hàng (borrow: cộng tiền mặt và tăng nợ) hoặc trả nợ Ngân hàng (repay: trừ tiền mặt và giảm nợ). Ngay khi tổng nợ vượt quá 9 tỏi sẽ tự động đánh dấu Người chơi phá sản, thu hồi toàn bộ nhà về Ngân hàng và báo tín hiệu kết thúc ván nếu chỉ còn 1 Người chơi chưa phá sản.",
			inputSchema: jsonSchema<ManageDebtInput>({
				type: "object",
				properties: {
					player: {
						type: "string",
						description: "Tên Người chơi vay hoặc trả nợ.",
					},
					action: {
						type: "string",
						enum: ["borrow", "repay"],
						description:
							"Hành động: borrow (vay Ngân hàng) hoặc repay (trả nợ Ngân hàng).",
					},
					amount: {
						type: "integer",
						minimum: 1,
						description: "Số tỏi nguyên dương muốn vay hoặc trả nợ.",
					},
				},
				required: ["player", "action", "amount"],
				additionalProperties: false,
			}),
			execute: async (input): Promise<ManageDebtResult> =>
				manageDebt(db, conversationId, input, now()),
		}),

		end_match: tool({
			description:
				"Chốt kết thúc Ván chơi (khi hết giờ, xây đủ 27 nhà, chỉ còn 1 Người chơi chưa phá sản, hoặc theo yêu cầu của Người điều phối). Tự động dừng đồng hồ, chuyển trạng thái sang kết thúc và trả bảng xếp hạng chính thức (ưu tiên nhiều nhà nhất; hòa xét tài sản ròng = tiền mặt + tổng giá mua các nhà đang giữ − tiền nợ).",
			inputSchema: jsonSchema<EndMatchInput>({
				type: "object",
				properties: {
					reason: {
						type: "string",
						enum: [
							"time_expired",
							"all_houses_built",
							"one_survivor",
							"operator_request",
						],
						description:
							"Lý do kết thúc Ván chơi (bỏ trống sẽ tự nhận diện từ tình trạng hiện tại hoặc mặc định theo yêu cầu Người điều phối).",
					},
				},
				additionalProperties: false,
			}),
			execute: async (input): Promise<EndMatchResult> =>
				endMatch(db, conversationId, input, now()),
		}),
	};
}

type AnnaTools = ReturnType<typeof createAnnaTools>;

/** A UI message in a Conversation with Lan, typed with her tools' parts. */
export type AnnaUIMessage = UIMessage<
	unknown,
	Record<string, never>,
	InferUITools<AnnaTools>
>;
