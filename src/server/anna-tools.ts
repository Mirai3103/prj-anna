import { type InferUITools, jsonSchema, tool, type UIMessage } from "ai";
import type { Db } from "#/db";
import { BOARD_TILES, getTile, normalizeVietnamese } from "#/game/catalog";
import type { BoardTile } from "#/game/types";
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
import {
	type AdjustGameStateInput,
	type AdjustGameStateResult,
	adjustGameState,
	type ManageSupportCardInput,
	type ManageSupportCardResult,
	manageSupportCard,
	type ResolveChallengeInput,
	type ResolveChallengeResult,
	type ResolveSchoolEscapeInput,
	type ResolveSchoolEscapeResult,
	resolveChallenge,
	resolveSchoolEscape,
} from "./match-special-actions";

/** Two six-sided dice and their sum, as `roll_dice` returns them. */
export interface DiceRoll {
	dice: [number, number];
	total: number;
}

export interface GetBoardTilesInput {
	/** Số ô cần tra cứu (0–39). */
	tile?: number;
	/** Tên hoặc một phần tên ô cần tìm. */
	search?: string;
}

export interface GetBoardTilesResult {
	/** Các mục cách nhau bởi "; ", ví dụ `23|đất|Bài chòi, hát sắc bùa|9|4|6`. */
	tiles: string;
}

const BOARD_KIND_LABELS: Record<BoardTile["kind"], string> = {
	start: "bắt đầu",
	school: "trường học",
	property: "đất",
	challenge: "thử thách",
	support: "trợ năng",
};

function formatBoardTile(tile: BoardTile): string {
	if (tile.kind === "property") {
		return `${tile.index}|đất|${tile.name}|${tile.price}|${tile.rent}|${tile.resale}`;
	}
	return `${tile.index}|${BOARD_KIND_LABELS[tile.kind]}`;
}

/** Gộp các ô không phải đất cùng loại thành một mục `ô,ô,...|loại` cho gọn token. */
function groupBoardTiles(tiles: readonly BoardTile[]): string[] {
	const groups = new Map<BoardTile["kind"], number[]>();
	for (const tile of tiles) {
		const indices = groups.get(tile.kind) ?? [];
		indices.push(tile.index);
		groups.set(tile.kind, indices);
	}
	return [...groups].map(
		([kind, indices]) => `${indices.join(",")}|${BOARD_KIND_LABELS[kind]}`,
	);
}

function boardTilesResult(input: GetBoardTilesInput): GetBoardTilesResult {
	if (input.tile !== undefined) {
		const tile = getTile(input.tile);
		return { tiles: tile ? formatBoardTile(tile) : "" };
	}

	const search = input.search?.trim() ?? "";
	if (search) {
		const needle = normalizeVietnamese(search);
		const tokens = needle.split(" ").filter(Boolean);
		const properties = BOARD_TILES.filter(
			(tile): tile is Extract<BoardTile, { kind: "property" }> =>
				tile.kind === "property",
		);
		const normalizedNames = new Map(
			properties.map((tile) => [tile, normalizeVietnamese(tile.name)]),
		);
		const strict = properties.filter((tile) => {
			const hay = normalizedNames.get(tile) ?? "";
			const words = ` ${hay} `;
			return (
				hay.includes(needle) ||
				tokens.every((token) => words.includes(` ${token} `))
			);
		});
		const matchedProperties =
			strict.length > 0
				? strict
				: properties.filter((tile) => {
						const hay = normalizedNames.get(tile) ?? "";
						const words = ` ${hay} `;
						return tokens.some((token) => words.includes(` ${token} `));
					});
		const otherMatches = BOARD_TILES.filter((tile) => {
			if (tile.kind === "property") return false;
			const hay = normalizeVietnamese(BOARD_KIND_LABELS[tile.kind]);
			const words = ` ${hay} `;
			return (
				hay.includes(needle) ||
				tokens.every((token) => words.includes(` ${token} `))
			);
		});
		return {
			tiles: [
				...groupBoardTiles(otherMatches),
				...matchedProperties.map(formatBoardTile),
			].join("; "),
		};
	}

	const properties = BOARD_TILES.filter((tile) => tile.kind === "property");
	const others = BOARD_TILES.filter((tile) => tile.kind !== "property");
	return {
		tiles: [
			...groupBoardTiles(others),
			...properties.map(formatBoardTile),
		].join("; "),
	};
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
				"Khởi tạo một Ván chơi mới cho Cuộc trò chuyện hiện tại với 2 đến 6 Người chơi (mặc định mỗi người 0 tỏi, nợ 0, xuất phát Ô 0, đồng hồ đếm ngược 20 phút). Trả về bản tóm tắt trạng thái Ván chơi vừa tạo.",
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
							"Số tỏi ban đầu mỗi Người chơi nhận (mặc định 0 nếu không chỉ định).",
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

		get_board_tiles: tool({
			description:
				"Tra cứu sơ đồ bàn cờ 40 ô: tên ô, giá mua, tiền thuê và giá bán lại của từng ô Đất câu hỏi, dùng được cả trước khi bắt đầu Ván chơi. Không truyền gì để lấy toàn bộ bàn cờ; truyền search (tên ô) hoặc tile (số ô 0–39) để lọc cho gọn. Kết quả là chuỗi các mục cách nhau bởi dấu chấm phẩy: ô|loại|tên|giá mua|tiền thuê|giá bán lại cho ô đất, còn ô khác gộp dạng ô,ô,...|loại.",
			inputSchema: jsonSchema<GetBoardTilesInput>({
				type: "object",
				properties: {
					tile: {
						type: "integer",
						minimum: 0,
						maximum: 39,
						description: "Số ô cần tra cứu (0 đến 39).",
					},
					search: {
						type: "string",
						description:
							"Tên hoặc một phần tên ô cần tìm, ví dụ Bài chòi hoặc Chùa Thiên Ấn.",
					},
				},
				additionalProperties: false,
			}),
			execute: async (input): Promise<GetBoardTilesResult> =>
				boardTilesResult(input),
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
				"Rút một câu hỏi mẫu từ bộ dữ liệu theo chủ đề ô Đất câu hỏi và độ khó Dễ (easy) / Vừa (medium) / Khó (hard) khi chơi không dùng thẻ giấy. Nếu Người chơi vừa di chuyển trong cùng lượt, BẮT BUỘC gọi record_move_and_tile trước rồi mới gọi draw_question để rút đúng ô. Sau khi rút xong, chỉ đọc câu hỏi cho Người chơi và CHỜ lượt sau trả lời — tuyệt đối KHÔNG gọi record_question_result trong cùng lượt và KHÔNG đọc lộ đáp án.",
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
				drawQuestion(db, conversationId, input, random, now()),
		}),

		record_question_result: tool({
			description:
				"CHỈ gọi sau khi Người chơi đã thực sự đưa ra câu trả lời (hoặc nói bỏ cuộc/chịu thua). Tuyệt đối KHÔNG gọi tool này nếu Người chơi chỉ mới di chuyển và chọn độ khó mà chưa trả lời (khi đó hãy gọi record_move_and_tile rồi draw_question). Hỗ trợ gộp luôn di chuyển tới ô + tính Ô 0 + trừ tiền thuê nếu Người điều phối tường thuật cả bước đi lẫn đáp án; đối chiếu bộ mẫu nếu khớp hoặc lưu câu hỏi thẻ giấy tự do, thưởng 1/2/3 tỏi nếu đúng, hoặc mở quyền cướp 5 giây và phạt vào Trường học (Ô 10) nếu sai đủ 2 câu. Khi correct=false, hệ thống sẽ tự đếm ngược 5 giây và công bố đáp án nếu không ai cướp — tuyệt đối KHÔNG đọc lộ đáp án hay giải thích ngay trong lượt này.",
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
						description:
							"Câu trả lời thực tế của Người chơi (không được tự điền sẵn hay đánh sai khi Người chơi chưa trả lời).",
					},
					correct: {
						type: "boolean",
						description: "Kết quả chấm đúng (true) hay sai (false).",
					},
					correctAnswer: {
						type: "string",
						description:
							"Đáp án đúng ngắn gọn (nên truyền khi dùng thẻ giấy tự do không có trong bộ mẫu để hệ thống lưu lại công bố sau khi hết giờ cướp; nếu khớp bộ mẫu sẽ tự điền).",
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
				"Xử lý một Người chơi khác cướp câu hỏi đang mở sau khi có người trả lời sai. Nếu cướp đúng (mặc định true), tự động cộng tiền thưởng tương ứng độ khó cho người cướp, trả về đáp án và giải thích để bạn công bố, ghi nhận vào lịch sử hỏi–đáp, và giải phóng ngay khỏi Trường học nếu người cướp đang bị phạt. Nếu cướp sai (false), đồng hồ cướp tự đặt lại 5 giây cho người khác — tuyệt đối KHÔNG đọc lộ đáp án.",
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

		resolve_challenge: tool({
			description:
				"Xử lý Ô Thử thách: rút thẻ Thử thách mẫu từ bộ dữ liệu (draw) hoặc ghi nhận kết quả hoàn thành (completed), thất bại (failed) hay từ chối (refused). Hoàn thành tăng chuỗi lên 1 và thưởng ngay 3 tỏi + đặt lại chuỗi về 0 khi đạt 5 lần liên tiếp; thất bại hoặc từ chối trừ 3 tỏi (báo thiếu tiền không tự vay nợ nếu không đủ) và đặt lại chuỗi về 0.",
			inputSchema: jsonSchema<ResolveChallengeInput>({
				type: "object",
				properties: {
					player: {
						type: "string",
						description: "Tên Người chơi thực hiện Ô Thử thách.",
					},
					action: {
						type: "string",
						enum: ["draw", "completed", "failed", "refused"],
						description:
							"Hành động: draw (rút thẻ mẫu), completed (hoàn thành), failed (làm sai/không đạt), hoặc refused (từ chối).",
					},
					challengeName: {
						type: "string",
						description:
							"Tên hoặc nội dung ngắn gọn của thẻ Thử thách giấy ngoài đời (tùy chọn).",
					},
				},
				required: ["player", "action"],
				additionalProperties: false,
			}),
			execute: async (input): Promise<ResolveChallengeResult> =>
				resolveChallenge(db, conversationId, input, random, now()),
		}),

		manage_support_card: tool({
			description:
				"Xử lý Ô Trợ năng và túi thẻ Hỗ trợ của Người chơi: rút 1 thẻ mẫu từ bộ dữ liệu (draw), thêm tên thẻ Hỗ trợ giấy ngoài đời vào túi đồ (add), hoặc dùng 1 thẻ đang giữ để trả thẻ về xấp bài và áp dụng hiệu ứng (use, tự động giải phóng khỏi Trường học nếu dùng thẻ ra trường miễn phí).",
			inputSchema: jsonSchema<ManageSupportCardInput>({
				type: "object",
				properties: {
					player: {
						type: "string",
						description: "Tên Người chơi nhận hoặc sử dụng thẻ Hỗ trợ.",
					},
					action: {
						type: "string",
						enum: ["draw", "add", "use"],
						description:
							"Hành động: draw (rút thẻ mẫu), add (thêm thẻ giấy tự do vào túi), hoặc use (dùng thẻ đang giữ và trả về xấp bài).",
					},
					cardName: {
						type: "string",
						description:
							"Tên thẻ Hỗ trợ (bắt buộc khi add thẻ giấy ngoài đời; dùng để chọn thẻ khi use).",
					},
					cardId: {
						type: "string",
						description: "Mã thẻ Hỗ trợ tùy chọn khi add hoặc use.",
					},
					effect: {
						type: "string",
						enum: [
							"free_school_escape",
							"rent_waiver",
							"double_question_reward",
							"swap_question",
							"custom",
						],
						description:
							"Hiệu ứng chuẩn của thẻ (bỏ trống khi add sẽ tự suy đoán từ tên thẻ).",
					},
					bonusCash: {
						type: "integer",
						minimum: 1,
						description:
							"Số tỏi thưởng thêm khi dùng thẻ nhân đôi thưởng câu hỏi (tùy chọn).",
					},
				},
				required: ["player", "action"],
				additionalProperties: false,
			}),
			execute: async (input): Promise<ManageSupportCardResult> =>
				manageSupportCard(db, conversationId, input, random, now()),
		}),

		resolve_school_escape: tool({
			description:
				"Xử lý ra Trường học (Ô 10) cho Người chơi đang bị phạt (ngoài cách cướp câu hỏi): đóng 5 tỏi học phí (tuition, báo thiếu tiền không tự vay nợ), dùng thẻ Hỗ trợ ra trường miễn phí (support_card), hoặc thử vận may tung 2 xúc xắc (dice — dùng nguồn ngẫu nhiên hoặc truyền kết quả xúc xắc thật; ra đôi 1 hoặc đôi 6 thì ra trường và di chuyển đúng tổng số bước, trật thì ở lại trường).",
			inputSchema: jsonSchema<ResolveSchoolEscapeInput>({
				type: "object",
				properties: {
					player: {
						type: "string",
						description: "Tên Người chơi đang bị phạt ở Trường học.",
					},
					method: {
						type: "string",
						enum: ["tuition", "support_card", "dice"],
						description:
							"Cách ra Trường học: tuition (đóng 5 tỏi), support_card (dùng thẻ Hỗ trợ ra trường miễn phí), hoặc dice (tung 2 xúc xắc tìm đôi 1 hoặc đôi 6).",
					},
					cardName: {
						type: "string",
						description:
							"Tên thẻ Hỗ trợ tùy chọn khi method là support_card (bỏ trống sẽ tự tìm thẻ Ra Trường Miễn Phí trong túi).",
					},
					cardId: {
						type: "string",
						description: "Mã thẻ Hỗ trợ tùy chọn khi method là support_card.",
					},
					dice: {
						type: "array",
						items: { type: "integer", minimum: 1, maximum: 6 },
						minItems: 2,
						maxItems: 2,
						description:
							"Kết quả 2 viên xúc xắc tung thật ngoài đời khi method là dice (bỏ trống để Quản trò tự tung).",
					},
				},
				required: ["player", "method"],
				additionalProperties: false,
			}),
			execute: async (input): Promise<ResolveSchoolEscapeResult> =>
				resolveSchoolEscape(db, conversationId, input, random, now()),
		}),

		adjust_game_state: tool({
			description:
				"Công cụ chỉnh tay trạng thái Ván chơi theo ADR-0004 khi Người điều phối cần sửa nhanh vị trí ô, tiền mặt, nợ, trạng thái Trường học, phá sản, chuỗi Thử thách, thẻ Hỗ trợ, chủ sở hữu nhà hoặc bản ghi lịch sử hỏi–đáp do nhận diện giọng nói nhầm hoặc ngoại lệ bàn giấy.",
			inputSchema: jsonSchema<AdjustGameStateInput>({
				type: "object",
				properties: {
					reason: {
						type: "string",
						description:
							"Lý do ngắn gọn cho lần điều chỉnh thủ công (ví dụ: 'STT nghe nhầm ô 14 thành ô 4').",
					},
					playerAdjustments: {
						type: "array",
						description: "Danh sách điều chỉnh trực tiếp cho từng Người chơi.",
						items: {
							type: "object",
							properties: {
								player: {
									type: "string",
									description: "Tên Người chơi cần điều chỉnh.",
								},
								tile: {
									type: "integer",
									minimum: 0,
									maximum: 39,
									description:
										"Đặt thẳng vị trí ô (0–39), không kích hoạt Ô 0 hay tiền thuê.",
								},
								cash: {
									type: "integer",
									minimum: 0,
									description: "Đặt thẳng số tiền mặt (tỏi).",
								},
								cashDelta: {
									type: "integer",
									description: "Cộng/trừ tương đối tiền mặt (tỏi).",
								},
								debt: {
									type: "integer",
									minimum: 0,
									description: "Đặt thẳng số tiền nợ Ngân hàng (tỏi).",
								},
								debtDelta: {
									type: "integer",
									description: "Cộng/trừ tương đối tiền nợ (tỏi).",
								},
								bankrupt: {
									type: "boolean",
									description: "Đặt trạng thái phá sản (true/false).",
								},
								inSchool: {
									type: "boolean",
									description:
										"Đặt trạng thái đang bị phạt ở Trường học (true/false).",
								},
								challengeStreak: {
									type: "integer",
									minimum: 0,
									description: "Đặt số chuỗi hoàn thành Thử thách liên tiếp.",
								},
								supportCards: {
									type: "array",
									items: { type: "string" },
									description:
										"Thay thế toàn bộ túi thẻ Hỗ trợ bằng danh sách tên thẻ mới.",
								},
								addSupportCards: {
									type: "array",
									items: { type: "string" },
									description: "Thêm các thẻ Hỗ trợ vào túi đồ.",
								},
								removeSupportCards: {
									type: "array",
									items: { type: "string" },
									description: "Gỡ các thẻ Hỗ trợ theo tên/mã khỏi túi đồ.",
								},
								clearStuckCard: {
									type: "boolean",
									description: "Xóa trạng thái thẻ câu hỏi đang kẹt nếu true.",
								},
							},
							required: ["player"],
							additionalProperties: false,
						},
					},
					propertyAdjustments: {
						type: "array",
						description: "Danh sách điều chỉnh quyền sở hữu các ô Đất câu hỏi.",
						items: {
							type: "object",
							properties: {
								tile: {
									type: "integer",
									minimum: 0,
									maximum: 39,
									description: "Chỉ số ô Đất câu hỏi (0–39).",
								},
								owner: {
									anyOf: [{ type: "string" }, { type: "null" }],
									description:
										"Tên Người chơi sở hữu mới, hoặc null để trả nhà về Ngân hàng.",
								},
							},
							required: ["tile", "owner"],
							additionalProperties: false,
						},
					},
					qaAdjustments: {
						type: "array",
						description:
							"Danh sách điều chỉnh hoặc xóa bản ghi trong lịch sử hỏi–đáp.",
						items: {
							type: "object",
							properties: {
								id: {
									type: "string",
									description:
										"Mã bản ghi hỏi–đáp (vd: 'qa-1'); bỏ trống để sửa bản ghi mới nhất.",
								},
								remove: {
									type: "boolean",
									description: "Xóa hoàn toàn bản ghi khỏi lịch sử nếu true.",
								},
								player: { type: "string" },
								tile: { type: "integer", minimum: 0, maximum: 39 },
								difficulty: {
									type: "string",
									enum: ["easy", "medium", "hard"],
								},
								question: { type: "string" },
								playerAnswer: { type: "string" },
								correct: { type: "boolean" },
								explanation: { type: "string" },
								stealer: {
									anyOf: [{ type: "string" }, { type: "null" }],
								},
							},
							additionalProperties: false,
						},
					},
					clearActiveSteal: {
						type: "boolean",
						description: "Đóng/xóa cơ hội cướp câu hỏi đang mở nếu true.",
					},
				},
				required: ["reason"],
				additionalProperties: false,
			}),
			execute: async (input): Promise<AdjustGameStateResult> =>
				adjustGameState(db, conversationId, input, now()),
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
