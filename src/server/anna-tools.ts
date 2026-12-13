import { type InferUITools, jsonSchema, tool, type UIMessage } from "ai";
import type { Db } from "#/db";
import {
	type GetGameStateResult,
	getGameState,
	type StartMatchInput,
	type StartMatchResult,
	startMatch,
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
	};
}

type AnnaTools = ReturnType<typeof createAnnaTools>;

/** A UI message in a Conversation with Lan, typed with her tools' parts. */
export type AnnaUIMessage = UIMessage<
	unknown,
	Record<string, never>,
	InferUITools<AnnaTools>
>;
