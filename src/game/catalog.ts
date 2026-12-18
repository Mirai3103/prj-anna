import { QUESTION_BANK } from "./question-bank";
import type {
	BoardTile,
	ChallengeCard,
	PropertyPrice,
	PropertyTile,
	QuestionDifficulty,
	QuestionEntry,
	SupportCardEffect,
	SupportCardEntry,
} from "./types";

export { QUESTION_BANK };

export const BOARD_SIZE = 40;
export const START_TILE = 0;
export const SCHOOL_TILE = 10;
export const TOTAL_PROPERTY_TILES = 27;
export const MAX_DEBT_BEFORE_BANKRUPTCY = 9;
export const CHALLENGE_STREAK_TARGET = 5;
export const CHALLENGE_STREAK_BONUS = 3;
export const CHALLENGE_PENALTY = 3;
export const SCHOOL_TUITION_COST = 5;
export const MAX_WRONG_ANSWERS_BEFORE_SCHOOL = 2;
/** Thời gian mở quyền cướp câu hỏi cho các Người chơi còn lại (ms). */
export const STEAL_WINDOW_MS = 5_000;
export const DEFAULT_STARTING_CASH = 0;
export const DEFAULT_DURATION_MINUTES = 20;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;

/** Bảng giá mua nhà chính thức: giá mua → tiền thuê & giá bán lại cho Ngân hàng (đơn vị: tỏi). */
export const PROPERTY_ECONOMICS: Record<
	PropertyPrice,
	{ rent: number; resale: number }
> = {
	5: { rent: 1, resale: 3 },
	6: { rent: 2, resale: 4 },
	7: { rent: 2, resale: 5 },
	8: { rent: 3, resale: 5 },
	9: { rent: 4, resale: 6 },
	10: { rent: 5, resale: 6 },
};

/** Danh sách đầy đủ 3 mức độ câu hỏi theo thứ tự tăng dần. */
export const ALL_DIFFICULTIES: readonly QuestionDifficulty[] = [
	"easy",
	"medium",
	"hard",
];

/** Nhãn tiếng Việt tương ứng cho từng mức độ câu hỏi. */
export const DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
	easy: "Dễ",
	medium: "Vừa",
	hard: "Khó",
};

/** Tiền thưởng (tỏi) khi trả lời đúng câu hỏi theo độ khó. */
export const QUESTION_REWARDS: Record<QuestionDifficulty, number> = {
	easy: 1,
	medium: 2,
	hard: 3,
};

function propertyTile(
	index: number,
	name: string,
	theme: string,
	price: PropertyPrice,
): PropertyTile {
	const { rent, resale } = PROPERTY_ECONOMICS[price];
	return { index, kind: "property", name, theme, price, rent, resale };
}

/**
 * Bản đồ 40 ô chính thức của "Quảng Ngãi Ký: Khám phá di sản – Dựng xây cơ ngơi" (chỉ số 0–39, chiều kim đồng hồ).
 * Phân bổ chuẩn luật: 1 ô Bắt đầu (0), 1 ô Trường học (10), 27 ô Đất câu hỏi (9 Di tích, 9 Đặc sản, 9 Văn hóa),
 * 8 ô Thử thách (2, 6, 14, 18, 25, 29, 33, 38), 3 ô Trợ năng (8, 16, 37) kèm bảng giá mua nhà chính thức (5–10 tỏi).
 */
export const BOARD_TILES: readonly BoardTile[] = [
	{ index: 0, kind: "start", name: "Ô Bắt đầu" },
	propertyTile(1, "Khu chứng tích Sơn Mỹ", "Di tích", 10),
	{ index: 2, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(3, "Trình diễn chiêng ba người Hrê", "Văn hóa", 7),
	propertyTile(4, "Chùa Thiên Ấn", "Di tích", 7),
	propertyTile(5, "Tỏi cô đơn Lý Sơn", "Đặc sản", 10),
	{ index: 6, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(7, "Cơm lam", "Đặc sản", 7),
	{ index: 8, kind: "support", name: "Ô Trợ năng" },
	propertyTile(9, "Dệt thổ cẩm Làng Teng", "Văn hóa", 5),
	{ index: 10, kind: "school", name: "Trường học" },
	propertyTile(11, "Thịt trâu gác bếp", "Đặc sản", 6),
	propertyTile(12, "Nghề làm gốm cổ Mỹ Thiện", "Văn hóa", 5),
	propertyTile(13, "Nhà thờ gỗ Kon Tum", "Di tích", 6),
	{ index: 14, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(15, "Văn hóa Sa Huỳnh", "Văn hóa", 6),
	{ index: 16, kind: "support", name: "Ô Trợ năng" },
	propertyTile(17, "Di tích văn hóa Sa Huỳnh", "Di tích", 5),
	{ index: 18, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(19, "Xôi măng cá nục", "Đặc sản", 5),
	propertyTile(20, "Kiến trúc cổ Trường Lũy", "Văn hóa", 10),
	propertyTile(21, "Cổng Tò Vò", "Di tích", 7),
	propertyTile(22, "Rượu cần", "Đặc sản", 5),
	propertyTile(23, "Bài chòi, hát sắc bùa", "Văn hóa", 9),
	propertyTile(24, "Chùa Minh Đức", "Di tích", 8),
	{ index: 25, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(26, "Lễ Khao lề thế lính Hoàng Sa", "Văn hóa", 9),
	propertyTile(27, "Cá niên nướng", "Đặc sản", 8),
	propertyTile(28, "Nhà ngục Kon Tum", "Di tích", 9),
	{ index: 29, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(30, "Ram bắp", "Đặc sản", 8),
	propertyTile(31, "Nghệ thuật múa Cà Đáo của dân tộc Co", "Văn hóa", 6),
	propertyTile(32, "Trụ sở UBKC hành chính Nam Trung Bộ", "Di tích", 9),
	{ index: 33, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(34, "Cá bống sông Trà", "Đặc sản", 9),
	propertyTile(35, "Tín ngưỡng thờ cúng cá Ông", "Văn hóa", 8),
	propertyTile(36, "Di tích Khởi nghĩa Ba Tơ", "Di tích", 9),
	{ index: 37, kind: "support", name: "Ô Trợ năng" },
	{ index: 38, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(39, "Don", "Đặc sản", 9),
];

/** Tra cứu ô bàn cờ theo chỉ số 0–39. */
export function getTile(index: number): BoardTile | undefined {
	if (!Number.isInteger(index) || index < 0 || index >= BOARD_TILES.length) {
		return undefined;
	}
	return BOARD_TILES[index];
}

/** Bộ thẻ Thử thách mẫu (tạm mock, dễ thay bằng thẻ thật sau). */
export const CHALLENGE_DECK: readonly ChallengeCard[] = [
	{
		id: "ch-1",
		name: "Kể nhanh đặc sản xứ Quảng",
		description: "Kể tên 3 món đặc sản Quảng Ngãi trong vòng 10 giây.",
	},
	{
		id: "ch-2",
		name: "Đọc đúng câu ca dao",
		description:
			"Đọc trôi chảy một câu ca dao hoặc câu thơ nhắc tới Quảng Ngãi, Núi Ấn hoặc Sông Trà.",
	},
	{
		id: "ch-3",
		name: "Diễn tả địa danh không nói tên",
		description:
			"Diễn tả một địa danh Quảng Ngãi trong 15 giây để ít nhất một người trên bàn đoán đúng.",
	},
	{
		id: "ch-4",
		name: "Hát một câu dân ca miền Trung",
		description:
			"Ngân nga hoặc hát một câu dân ca bài chòi hoặc hò khoan miền Trung thật tự tin.",
	},
	{
		id: "ch-5",
		name: "Kể tên 3 địa danh biển đảo",
		description:
			"Kể tên 3 bãi biển hoặc địa điểm nổi tiếng gắn với biển đảo Quảng Ngãi trong 10 giây.",
	},
	{
		id: "ch-6",
		name: "Nối chữ chủ đề Di sản",
		description:
			"Chơi 3 lượt nối chữ tiếng Việt không vấp bắt đầu từ từ Quảng Ngãi cùng người ngồi kế bên.",
	},
	{
		id: "ch-7",
		name: "Lời mời du lịch 15 giây",
		description:
			"Đóng vai hướng dẫn viên mời mọi người đi du lịch Lý Sơn thật hào hứng trong 15 giây.",
	},
	{
		id: "ch-8",
		name: "Nhớ nhanh bảng giá nhà",
		description:
			"Nói đúng tiền thuê của hai mức giá nhà bất kỳ do Quản trò hỏi mà không nhìn bảng.",
	},
];

/** Bộ thẻ Hỗ trợ mẫu (tạm mock; engine vẫn chấp nhận mọi tên thẻ giấy ngoài đời). */
export const SUPPORT_DECK: readonly SupportCardEntry[] = [
	{
		id: "sup-escape",
		name: "Thẻ Ra Trường Miễn Phí",
		effect: "free_school_escape",
		description:
			"Dùng để ra khỏi ô Trường học ngay lập tức mà không tốn 5 tỏi học phí.",
	},
	{
		id: "sup-rent",
		name: "Thẻ Miễn Tiền Thuê",
		effect: "rent_waiver",
		description:
			"Miễn toàn bộ tiền thuê nhà một lần khi dừng chân trên ô đất của Người chơi khác.",
	},
	{
		id: "sup-double",
		name: "Thẻ Nhân Đôi Thưởng Câu Hỏi",
		effect: "double_question_reward",
		description:
			"Nhân đôi số tỏi thưởng cho một câu hỏi trả lời đúng trong lượt của mình.",
	},
	{
		id: "sup-swap",
		name: "Thẻ Đổi Câu Hỏi",
		effect: "swap_question",
		description: "Đổi sang một câu hỏi khác cùng độ khó trong lượt của mình.",
	},
	{
		id: "sup-hint",
		name: "Thẻ Trợ Giúp Từ Bạn Bè",
		effect: "custom",
		description: "Nhờ một Người chơi khác gợi ý trước khi chốt đáp án câu hỏi.",
	},
];

/** Chuẩn hóa tiếng Việt (bỏ dấu, đưa về chữ thường, gộp khoảng trắng) để so khớp câu hỏi/thẻ linh hoạt. */
export function normalizeVietnamese(text: string): string {
	return text
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/đ/g, "d")
		.replace(/Đ/g, "d")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim();
}

/**
 * So khớp câu hỏi do Người điều phối đọc từ thẻ giấy với bộ câu hỏi mẫu.
 * Chịu được thiếu dấu tiếng Việt, khác hoa thường và sai khác nhẹ khi nhận diện giọng nói.
 */
export function findCatalogQuestion(
	questionText: string,
	difficulty?: QuestionDifficulty,
): QuestionEntry | null {
	const needle = normalizeVietnamese(questionText);
	if (needle.length < 4) return null;

	const candidates = difficulty
		? QUESTION_BANK.filter((entry) => entry.difficulty === difficulty)
		: QUESTION_BANK;

	let best: { entry: QuestionEntry; score: number } | null = null;
	const needleTokens = new Set(needle.split(" ").filter(Boolean));

	for (const entry of candidates) {
		const hay = normalizeVietnamese(entry.question);
		if (hay === needle) return entry;
		if (hay.includes(needle) || needle.includes(hay)) {
			const ratio =
				Math.min(needle.length, hay.length) /
				Math.max(needle.length, hay.length);
			if (ratio >= 0.45 && (!best || ratio > best.score)) {
				best = { entry, score: ratio };
			}
			continue;
		}
		const hayTokens = new Set(hay.split(" ").filter(Boolean));
		let shared = 0;
		for (const token of needleTokens) {
			if (hayTokens.has(token)) shared += 1;
		}
		const jaccard =
			shared / Math.max(1, needleTokens.size + hayTokens.size - shared);
		if (jaccard >= 0.6 && (!best || jaccard > best.score)) {
			best = { entry, score: jaccard };
		}
	}

	return best?.entry ?? null;
}

const TILE_THEME_CATEGORY_ALIASES: Record<string, readonly string[]> = {
	"di tich": ["di tich"],
	"dac san": ["dac san"],
	"van hoa": ["van hoa"],
	"di san": ["di tich", "van hoa"],
	"lich su": ["di tich"],
	"bien dao": ["di tich", "van hoa", "dac san"],
	"khao co": ["di tich", "van hoa"],
	"danh thang": ["di tich"],
	"dia danh": ["di tich"],
	"am thuc": ["dac san"],
	"lang nghe": ["van hoa"],
};

const TILE_NAME_TOPIC_ALIASES: Record<string, readonly string[]> = {
	"trinh dien chieng ba nguoi hre": [
		"nghe thuat trinh dien chieng ba cua nguoi hre",
	],
	"det tho cam lang teng": ["nghe det tho cam lang teng dan toc hre"],
	"van hoa sa huynh": ["tuc chon nguoi chet trong chum van hoa sa huynh"],
	"kien truc co truong luy": ["van hoa kien truc co truong luy"],
	"bai choi hat sac bua": ["nghe thuat bai choi hat sac bua"],
	"tru so ubkc hanh chinh nam trung bo": [
		"di tich tru so uy ban khang chien hanh chinh nam trung bo",
	],
	"tin nguong tho cung ca ong": ["tin nguong tho cung ca ong tuc tho ca voi"],
	// Các cách gọi ngắn / mở rộng khi Người điều phối đọc tên ô ngoài đời
	"cong to vo ly son": ["cong to vo"],
	"khu di tich khoi nghia ba to": ["di tich khoi nghia ba to"],
	"nha trung bay hai doi hoang sa": ["le khao le the linh hoang sa"],
	"lang gom my thien": ["nghe lam gom co my thien"],
	"am thuc ca bong song tra": ["ca bong song tra"],
	"vuong quoc toi ly son": ["toi co don ly son"],
};

function matchesTileTopic(entry: QuestionEntry, tileName?: string): boolean {
	if (!tileName || !entry.topic) return false;
	const normTile = normalizeVietnamese(tileName);
	const normTopic = normalizeVietnamese(entry.topic);
	if (!normTile || !normTopic) return false;
	if (normTile === normTopic) return true;
	const aliases = TILE_NAME_TOPIC_ALIASES[normTile];
	if (aliases) return aliases.includes(normTopic);
	return (
		normTile.length >= 6 &&
		normTopic.length >= 6 &&
		(normTile.includes(normTopic) || normTopic.includes(normTile))
	);
}

function matchesTheme(entry: QuestionEntry, theme?: string): boolean {
	if (!theme) return false;
	const normTheme = normalizeVietnamese(theme);
	const normEntryTheme = normalizeVietnamese(entry.theme);
	if (!normTheme) return false;
	if (normEntryTheme === normTheme) return true;
	const aliases = TILE_THEME_CATEGORY_ALIASES[normTheme];
	return aliases ? aliases.includes(normEntryTheme) : false;
}

/** Kiểm tra câu hỏi có khớp tên ô (topic) hoặc chủ đề ô bàn cờ không. */
export function isQuestionThemeMatch(
	entry: QuestionEntry,
	theme?: string,
	tileName?: string,
): boolean {
	return matchesTileTopic(entry, tileName) || matchesTheme(entry, theme);
}

/** Bốc một câu hỏi theo độ khó (ưu tiên đúng chủ đề/địa danh ô và chưa từng xuất hiện trong Ván chơi). */
export function drawCatalogQuestion({
	difficulty,
	theme,
	tileName,
	excludeQuestions = [],
	random,
}: {
	difficulty: QuestionDifficulty;
	theme?: string;
	tileName?: string;
	excludeQuestions?: readonly string[];
	random: () => number;
}): QuestionEntry | null {
	const byDifficulty = QUESTION_BANK.filter((q) => q.difficulty === difficulty);
	if (byDifficulty.length === 0) return null;

	const excluded = new Set(excludeQuestions.map(normalizeVietnamese));
	const topicMatches = tileName
		? byDifficulty.filter((q) => matchesTileTopic(q, tileName))
		: [];
	const themeMatches = theme
		? byDifficulty.filter((q) => matchesTheme(q, theme))
		: [];

	const topicUnused = topicMatches.filter(
		(q) => !excluded.has(normalizeVietnamese(q.question)),
	);
	const themeUnused = themeMatches.filter(
		(q) => !excluded.has(normalizeVietnamese(q.question)),
	);
	const anyUnused = byDifficulty.filter(
		(q) => !excluded.has(normalizeVietnamese(q.question)),
	);

	const pool =
		topicUnused.length > 0
			? topicUnused
			: themeUnused.length > 0
				? themeUnused
				: anyUnused.length > 0
					? anyUnused
					: topicMatches.length > 0
						? topicMatches
						: themeMatches.length > 0
							? themeMatches
							: byDifficulty;

	const index = Math.min(pool.length - 1, Math.floor(random() * pool.length));
	return pool[index] ?? null;
}

/** Suy đoán hiệu ứng chuẩn từ tên thẻ Hỗ trợ (kể cả thẻ giấy ngoài đời được nhập tự do). */
export function inferSupportCardEffect(name: string): SupportCardEffect {
	const normalized = normalizeVietnamese(name);
	if (normalized.includes("ra truong") || normalized.includes("thoat truong")) {
		return "free_school_escape";
	}
	if (normalized.includes("mien") && normalized.includes("thue")) {
		return "rent_waiver";
	}
	if (normalized.includes("nhan doi")) return "double_question_reward";
	if (normalized.includes("doi cau hoi")) return "swap_question";
	return "custom";
}

/** Tra cứu thẻ Hỗ trợ trong bộ mẫu theo mã hoặc tên (không phân biệt dấu và hoa thường). */
export function findCatalogSupportCard(query: string): SupportCardEntry | null {
	const trimmed = query.trim();
	if (!trimmed) return null;
	const lower = trimmed.toLocaleLowerCase("vi-VN");
	const normalized = normalizeVietnamese(trimmed);
	return (
		SUPPORT_DECK.find(
			(card) =>
				card.id.toLocaleLowerCase("vi-VN") === lower ||
				normalizeVietnamese(card.name) === normalized,
		) ?? null
	);
}
