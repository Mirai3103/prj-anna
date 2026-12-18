/** Trạng thái vòng đời của một Ván chơi. */
export type MatchStatus = "active" | "finished";

/** Ba mức độ câu hỏi trên thẻ Đất câu hỏi. */
export type QuestionDifficulty = "easy" | "medium" | "hard";

/** Sáu mức giá mua nhà chính thức theo luật (5–10 tỏi). */
export type PropertyPrice = 5 | 6 | 7 | 8 | 9 | 10;

export type TileKind =
	| "start"
	| "school"
	| "property"
	| "challenge"
	| "support";

export interface StartTile {
	index: 0;
	kind: "start";
	name: string;
}

export interface SchoolTile {
	index: 10;
	kind: "school";
	name: string;
}

export interface PropertyTile {
	index: number;
	kind: "property";
	name: string;
	theme: string;
	price: PropertyPrice;
	rent: number;
	resale: number;
}

export interface ChallengeTile {
	index: number;
	kind: "challenge";
	name: string;
}

export interface SupportTile {
	index: number;
	kind: "support";
	name: string;
}

export type BoardTile =
	| StartTile
	| SchoolTile
	| PropertyTile
	| ChallengeTile
	| SupportTile;

export interface QuestionEntry {
	id: string;
	theme: string;
	topic?: string;
	imageUrl?: string;
	difficulty: QuestionDifficulty;
	question: string;
	answer: string;
	explanation: string;
}

export interface ChallengeCard {
	id: string;
	name: string;
	description: string;
}

export type SupportCardEffect =
	| "free_school_escape"
	| "rent_waiver"
	| "double_question_reward"
	| "swap_question"
	| "custom";

export interface SupportCardEntry {
	id: string;
	name: string;
	effect: SupportCardEffect;
	description: string;
}

/** Một thẻ Hỗ trợ đang nằm trong túi đồ của Người chơi (từ catalog hoặc thẻ giấy ngoài đời). */
export interface HeldSupportCard {
	id: string;
	name: string;
	effect: SupportCardEffect;
}

/** Trạng thái thẻ câu hỏi bị kẹt khi Người chơi trả lời sai trên một ô Đất câu hỏi. */
export interface StuckCardState {
	tile: number;
	cardRef?: string;
	failedDifficulties: QuestionDifficulty[];
}

/** Trạng thái của một Người chơi trên bàn cờ trong Ván chơi. */
export interface PlayerState {
	name: string;
	tile: number;
	cash: number;
	debt: number;
	bankrupt: boolean;
	inSchool: boolean;
	challengeStreak: number;
	supportCards: HeldSupportCard[];
	stuckCard: StuckCardState | null;
}

/** Cơ hội cướp câu hỏi đang mở (hoặc vừa giải quyết/hết giờ) khi một Người chơi vừa trả lời sai. */
export interface ActiveStealState {
	/** Mã định danh lượt hỏi–đáp gắn với cơ hội cướp (trùng `QAEntry.id`), dùng chống đóng nhầm câu mới. */
	id?: string;
	tile: number;
	difficulty: QuestionDifficulty;
	question: string;
	originalPlayer: string;
	reward: number;
	status: "open" | "resolved" | "expired";
	stealer: string | null;
	/** Tăng mỗi khi một Người chơi khác cướp sai để client đặt lại đồng hồ 5 giây. */
	attempt?: number;
	/** Đáp án đúng lưu nội bộ để công bố khi hết giờ; bị ẩn khỏi snapshot trả cho LLM khi đang mở. */
	answer?: string | null;
	/** Giải thích lưu nội bộ để công bố khi hết giờ; bị ẩn khỏi snapshot trả cho LLM khi đang mở. */
	explanation?: string | null;
}

/** Câu hỏi đang hiện hành trong lượt hỏi–đáp (dùng để hiển thị ảnh minh họa trên Sân khấu). */
export interface CurrentQuestionState {
	questionId: string | null;
	theme: string | null;
	topic: string | null;
	difficulty: QuestionDifficulty;
	question: string;
	imageUrl: string | null;
}

/** Một lượt hỏi–đáp đã được ghi lại trong lịch sử Ván chơi. */
export interface QAEntry {
	id: string;
	timestamp: number;
	player: string;
	tile: number;
	difficulty: QuestionDifficulty;
	question: string;
	playerAnswer: string;
	correct: boolean;
	explanation: string;
	stealer: string | null;
}

/** Bảng xếp hạng chính thức khi Ván chơi kết thúc. */
export interface PlayerRanking {
	rank: number;
	name: string;
	houses: number;
	cash: number;
	debt: number;
	propertyValue: number;
	netWorth: number;
	bankrupt: boolean;
}

/**
 * Toàn bộ trạng thái bền vững của một Ván chơi gắn với tối đa một Cuộc trò chuyện.
 * Lưu trực tiếp dạng JSON trong SQLite và dùng chung cho cả server lẫn HUD phía client.
 */
export interface MatchState {
	status: MatchStatus;
	startingCash: number;
	/** Thời lượng tính bằng phút, hoặc `null` nếu không giới hạn thời gian. */
	durationMinutes: number | null;
	/** Tổng thời gian đã trôi qua trước mốc `timerStartedAt` hiện tại (ms). */
	elapsedMs: number;
	timerRunning: boolean;
	/** Mốc thời gian epoch ms khi đồng hồ bắt đầu chạy lần gần nhất; `null` khi tạm dừng/kết thúc. */
	timerStartedAt: number | null;
	createdAt: number;
	finishedAt: number | null;
	players: PlayerState[];
	/** Ánh xạ chỉ số ô Đất câu hỏi (chuỗi "1".."39") → tên Người chơi đang sở hữu nhà. */
	properties: Record<string, string>;
	activeSteal: ActiveStealState | null;
	currentQuestion?: CurrentQuestionState | null;
	qaHistory: QAEntry[];
	rankings: PlayerRanking[] | null;
}

/** Tóm tắt ngắn gọn một Người chơi trả về kèm kết quả các tool thay đổi trạng thái (ADR-0005). */
export interface CompactPlayerSummary {
	name: string;
	tile: number;
	tileName: string;
	cash: number;
	debt: number;
	houses: number;
	bankrupt: boolean;
	inSchool: boolean;
	challengeStreak: number;
	supportCardCount: number;
	stuckFailedDifficulties: QuestionDifficulty[];
}

/** Bản tóm tắt gọn trạng thái Ván chơi trả kèm mọi tool cập nhật state (ADR-0005). */
export interface CompactMatchSnapshot {
	status: MatchStatus;
	durationMinutes: number | null;
	elapsedMs: number;
	remainingMs: number | null;
	timerRunning: boolean;
	ownedHouseCount: number;
	totalHouses: number;
	players: CompactPlayerSummary[];
	activeSteal: ActiveStealState | null;
}

/** Thông tin chi tiết một Người chơi trong kết quả `get_game_state`. */
export interface FullPlayerSummary extends PlayerState {
	tileName: string;
	houses: number;
	ownedTiles: number[];
}

/** Thông tin sở hữu một ô Đất câu hỏi trong kết quả `get_game_state`. */
export interface FullPropertySummary {
	tile: number;
	name: string;
	price: PropertyPrice;
	rent: number;
	resale: number;
	owner: string;
}

/** Toàn bộ trạng thái Ván chơi trả về bởi tool tra cứu `get_game_state`. */
export interface FullMatchSnapshot {
	status: MatchStatus;
	startingCash: number;
	durationMinutes: number | null;
	elapsedMs: number;
	remainingMs: number | null;
	timerRunning: boolean;
	timerStartedAt: number | null;
	createdAt: number;
	finishedAt: number | null;
	ownedHouseCount: number;
	totalHouses: number;
	players: FullPlayerSummary[];
	ownedProperties: FullPropertySummary[];
	activeSteal: ActiveStealState | null;
	qaHistory: QAEntry[];
	rankings: PlayerRanking[] | null;
}

/** Tín hiệu kết thúc Ván chơi mà engine phát hiện sau mỗi biến động trạng thái. */
export type EndGameSignal =
	| { reason: "one_survivor"; survivor: string | null }
	| { reason: "all_houses_built"; ownedHouseCount: number }
	| { reason: "time_expired" };
