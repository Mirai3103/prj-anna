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

export const BOARD_SIZE = 40;
export const START_TILE = 0;
export const SCHOOL_TILE = 10;
export const TOTAL_PROPERTY_TILES = 27;
export const MAX_DEBT_BEFORE_BANKRUPTCY = 9;
export const CHALLENGE_STREAK_TARGET = 5;
export const CHALLENGE_STREAK_BONUS = 3;
export const CHALLENGE_PENALTY = 3;
export const SCHOOL_TUITION_COST = 5;
export const DEFAULT_STARTING_CASH = 10;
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
 * Bản đồ 40 ô mẫu cho "Chinh Phục Xứ Quảng – Dựng Xây Cơ Ngơi" (chỉ số 0–39).
 * Phân bổ chuẩn luật: 1 ô Bắt đầu (0), 1 ô Trường học (10), 27 ô Đất câu hỏi, 8 ô Thử thách, 3 ô Trợ năng.
 * Dữ liệu địa danh tạm mock và tách biệt khỏi logic engine để thay bằng bộ chính thức về sau.
 */
export const BOARD_TILES: readonly BoardTile[] = [
	{ index: 0, kind: "start", name: "Ô Bắt đầu" },
	propertyTile(1, "Núi Ấn Sông Trà", "Danh thắng", 5),
	propertyTile(2, "Thành cổ Quảng Ngãi", "Lịch sử", 5),
	propertyTile(3, "Chùa Thiên Ấn", "Di sản", 5),
	propertyTile(4, "Cầu Cổ Lũy", "Địa danh", 6),
	{ index: 5, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(6, "Biển Mỹ Khê", "Du lịch biển", 6),
	{ index: 7, kind: "support", name: "Ô Trợ năng" },
	propertyTile(8, "Khu chứng tích Sơn Mỹ", "Lịch sử", 6),
	propertyTile(9, "Rừng dừa nước Tịnh Khê", "Sinh thái", 6),
	{ index: 10, kind: "school", name: "Trường học" },
	propertyTile(11, "Cảng Sa Kỳ", "Biển đảo", 6),
	propertyTile(12, "Cổng Tò Vò Lý Sơn", "Biển đảo", 7),
	propertyTile(13, "Đỉnh Thới Lới", "Biển đảo", 7),
	{ index: 14, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(15, "Chùa Hang Lý Sơn", "Di sản", 7),
	propertyTile(16, "Đảo Bé An Bình", "Biển đảo", 7),
	propertyTile(17, "Nhà trưng bày Hải đội Hoàng Sa", "Lịch sử", 7),
	propertyTile(18, "Biển Khe Hai", "Du lịch biển", 8),
	{ index: 19, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(20, "Khu kinh tế Dung Quất", "Kinh tế", 8),
	{ index: 21, kind: "support", name: "Ô Trợ năng" },
	propertyTile(22, "Bãi biển Sa Huỳnh", "Di sản", 8),
	{ index: 23, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(24, "Đồng muối Sa Huỳnh", "Văn hóa", 8),
	propertyTile(25, "Đầm An Khê", "Di sản", 8),
	propertyTile(26, "Văn hóa Sa Huỳnh", "Khảo cổ", 9),
	propertyTile(27, "Bệnh xá Đặng Thùy Trâm", "Lịch sử", 9),
	{ index: 28, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(29, "Thác Trắng Minh Long", "Sinh thái", 9),
	propertyTile(30, "Khu di tích Khởi nghĩa Ba Tơ", "Lịch sử", 9),
	propertyTile(31, "Suối khoáng nóng Nghĩa Thuận", "Du lịch", 9),
	{ index: 32, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(33, "Làng gốm Mỹ Thiện", "Làng nghề", 10),
	{ index: 34, kind: "support", name: "Ô Trợ năng" },
	{ index: 35, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(36, "Ẩm thực Cá bống sông Trà", "Ẩm thực", 10),
	propertyTile(37, "Kẹo gương và Mạch nha Quảng Ngãi", "Ẩm thực", 10),
	{ index: 38, kind: "challenge", name: "Ô Thử thách" },
	propertyTile(39, "Vương quốc Tỏi Lý Sơn", "Đặc sản", 10),
];

/** Tra cứu ô bàn cờ theo chỉ số 0–39. */
export function getTile(index: number): BoardTile | undefined {
	if (!Number.isInteger(index) || index < 0 || index >= BOARD_TILES.length) {
		return undefined;
	}
	return BOARD_TILES[index];
}

/**
 * Bộ câu hỏi mẫu 3 mức Dễ / Vừa / Khó về di sản, lịch sử, văn hóa và ẩm thực Quảng Ngãi.
 * Tách riêng khỏi rule engine để dễ thay thế bằng ngân hàng câu hỏi chính thức.
 */
export const QUESTION_BANK: readonly QuestionEntry[] = [
	// Mức Dễ (easy — thưởng 1 tỏi)
	{
		id: "q-easy-1",
		theme: "Danh thắng",
		difficulty: "easy",
		question:
			"Biểu tượng thiên nhiên nổi tiếng gắn liền với Quảng Ngãi gồm ngọn núi nào và dòng sông nào?",
		answer: "Núi Thiên Ấn và sông Trà Khúc",
		explanation:
			"Núi Thiên Ấn nằm bên bờ bắc sông Trà Khúc, tạo nên cảnh quan Núi Ấn Sông Trà được xem là biểu tượng của đất Quảng Ngãi.",
	},
	{
		id: "q-easy-2",
		theme: "Đặc sản",
		difficulty: "easy",
		question: "Huyện đảo nào của Quảng Ngãi được mệnh danh là vương quốc tỏi?",
		answer: "Huyện đảo Lý Sơn",
		explanation:
			"Tỏi Lý Sơn trồng trên đất cát san hô pha đất bazan núi lửa nên có hương thơm dịu, vị cay thanh rất đặc trưng.",
	},
	{
		id: "q-easy-3",
		theme: "Ẩm thực",
		difficulty: "easy",
		question:
			"Món đặc sản cá bống kho tiêu nổi tiếng của Quảng Ngãi gắn với tên con sông nào?",
		answer: "Sông Trà Khúc",
		explanation:
			"Cá bống sông Trà có thịt săn chắc, kho tiêu mặn ngọt ăn với cơm nóng là món ngon trứ danh của người dân xứ Quảng.",
	},
	{
		id: "q-easy-4",
		theme: "Biển đảo",
		difficulty: "easy",
		question:
			"Cổng đá tự nhiên hình vòm do nham thạch núi lửa tạo nên ở Lý Sơn có tên gọi dân gian là gì?",
		answer: "Cổng Tò Vò",
		explanation:
			"Cổng Tò Vò nằm ở đảo Lớn Lý Sơn, hình thành từ dung nham núi lửa gặp nước biển đông cứng tạo thành vòm đá độc đáo.",
	},
	{
		id: "q-easy-5",
		theme: "Di sản",
		difficulty: "easy",
		question:
			"Ngôi cổ tự nổi tiếng tọa lạc trên đỉnh núi Thiên Ấn có tên là gì?",
		answer: "Chùa Thiên Ấn",
		explanation:
			"Chùa Thiên Ấn được xây dựng từ cuối thế kỷ mười bảy, là danh thắng tâm linh nổi tiếng bậc nhất của Quảng Ngãi.",
	},
	{
		id: "q-easy-6",
		theme: "Ẩm thực",
		difficulty: "easy",
		question:
			"Món kẹo truyền thống trong suốt, giòn tan rắc mè và đậu phộng của Quảng Ngãi gọi là gì?",
		answer: "Kẹo gương",
		explanation:
			"Kẹo gương Quảng Ngãi có màu vàng trong như tấm gương mỏng, vị ngọt thanh và giòn rụm, thường dùng kèm trà nóng.",
	},
	{
		id: "q-easy-7",
		theme: "Du lịch biển",
		difficulty: "easy",
		question:
			"Bãi biển nổi tiếng nằm gần thành phố Quảng Ngãi, có rừng dương xanh và bờ cát mịn là biển nào?",
		answer: "Biển Mỹ Khê",
		explanation:
			"Biển Mỹ Khê thuộc xã Tịnh Khê với bờ cát cong thoai thoải, sóng êm và rừng dương chắn gió rất thơ mộng.",
	},
	{
		id: "q-easy-8",
		theme: "Văn hóa",
		difficulty: "easy",
		question:
			"Nghề làm muối lâu đời ở cực nam tỉnh Quảng Ngãi gắn với vùng đất nào?",
		answer: "Sa Huỳnh",
		explanation:
			"Đồng muối Sa Huỳnh là vựa muối lớn ở miền Trung, tạo nên những ô ruộng muối óng ánh nổi tiếng của Quảng Ngãi.",
	},

	// Mức Vừa (medium — thưởng 2 tỏi)
	{
		id: "q-med-1",
		theme: "Lịch sử",
		difficulty: "medium",
		question:
			"Đội dân binh xưa xuất phát từ Lý Sơn ra khẳng định chủ quyền biển đảo ở Hoàng Sa có tên là gì?",
		answer: "Hải đội Hoàng Sa",
		explanation:
			"Hải đội Hoàng Sa được lập từ thời chúa Nguyễn để đo đạc hải trình, dựng mốc chủ quyền và bảo vệ vùng biển Hoàng Sa.",
	},
	{
		id: "q-med-2",
		theme: "Di sản",
		difficulty: "medium",
		question:
			"Nền văn hóa khảo cổ thời đại đồ sắt nổi tiếng phát hiện đầu tiên tại Quảng Ngãi năm 1909 là gì?",
		answer: "Văn hóa Sa Huỳnh",
		explanation:
			"Văn hóa Sa Huỳnh nổi tiếng với tục táng mộ chum gốm cùng nhiều trang sức đá mã não, thủy tinh tinh xảo.",
	},
	{
		id: "q-med-3",
		theme: "Lịch sử",
		difficulty: "medium",
		question:
			"Cuộc khởi nghĩa vũ trang nổi tiếng nổ ra ngày 11 tháng 3 năm 1945 tại miền núi Quảng Ngãi là khởi nghĩa nào?",
		answer: "Khởi nghĩa Ba Tơ",
		explanation:
			"Khởi nghĩa Ba Tơ thắng lợi đã thành lập Đội du kích Ba Tơ, lực lượng tiền thân quan trọng của lực lượng vũ trang Khu năm.",
	},
	{
		id: "q-med-4",
		theme: "Lịch sử",
		difficulty: "medium",
		question:
			"Nữ bác sĩ liệt sĩ gắn với cuốn nhật ký nổi tiếng và bệnh xá tại Đức Phổ, Quảng Ngãi là ai?",
		answer: "Bác sĩ Đặng Thùy Trâm",
		explanation:
			"Bác sĩ Đặng Thùy Trâm công tác tại bệnh xá Đức Phổ trong kháng chiến chống Mỹ và để lại cuốn nhật ký đầy xúc động.",
	},
	{
		id: "q-med-5",
		theme: "Biển đảo",
		difficulty: "medium",
		question:
			"Ngọn núi lửa đã tắt cao nhất trên đảo Lớn Lý Sơn có hồ nước ngọt trên miệng núi tên là gì?",
		answer: "Núi Thới Lới",
		explanation:
			"Đỉnh Thới Lới cao khoảng một trăm bảy mươi mét, nơi có cột cờ Tổ quốc và hồ chứa nước ngọt quý giá cho người dân đảo.",
	},
	{
		id: "q-med-6",
		theme: "Làng nghề",
		difficulty: "medium",
		question:
			"Làng nghề làm gốm thủ công truyền thống lâu đời ở huyện Bình Sơn, Quảng Ngãi có tên là gì?",
		answer: "Làng gốm Mỹ Thiện",
		explanation:
			"Làng gốm Mỹ Thiện ở thị trấn Châu Ổ nổi tiếng với kỹ thuật vuốt bàn xoay thủ công và men gốm mộc mạc truyền thống.",
	},
	{
		id: "q-med-7",
		theme: "Kinh tế",
		difficulty: "medium",
		question:
			"Nhà máy lọc dầu đầu tiên của Việt Nam được xây dựng tại khu kinh tế nào của Quảng Ngãi?",
		answer: "Khu kinh tế Dung Quất",
		explanation:
			"Nhà máy lọc dầu Dung Quất nằm ở huyện Bình Sơn, đánh dấu bước ngoặt quan trọng của ngành công nghiệp lọc hóa dầu Việt Nam.",
	},
	{
		id: "q-med-8",
		theme: "Ẩm thực",
		difficulty: "medium",
		question:
			"Món don đặc sản dân dã của Quảng Ngãi được chế biến chủ yếu từ loài nhuyễn thể sống ở đâu?",
		answer: "Sông Trà Khúc và sông Vệ",
		explanation:
			"Con don nhỏ như hến sinh sống ở vùng nước lợ cuối sông Trà Khúc và sông Vệ, nấu nước ngọt thanh ăn cùng bánh tráng nướng.",
	},

	// Mức Khó (hard — thưởng 3 tỏi)
	{
		id: "q-hard-1",
		theme: "Di sản",
		difficulty: "hard",
		question:
			"Di tích quốc gia đặc biệt Văn hóa Sa Huỳnh gắn liền với đầm nước ngọt tự nhiên nổi tiếng nào?",
		answer: "Đầm An Khê",
		explanation:
			"Đầm An Khê ở thị xã Đức Phổ là không gian sinh tồn quan trọng của cư dân văn hóa Sa Huỳnh cổ cách đây hàng nghìn năm.",
	},
	{
		id: "q-hard-2",
		theme: "Văn hóa",
		difficulty: "hard",
		question:
			"Lễ cúng truyền thống vào tháng hai âm lịch hàng năm ở Lý Sơn để tưởng nhớ các hùng binh đi biển gọi là gì?",
		answer: "Lễ Khao lề thế lính Hoàng Sa",
		explanation:
			"Lễ Khao lề thế lính Hoàng Sa là di sản văn hóa phi vật thể quốc gia, tái hiện nghi lễ tiễn các đội dân binh ra quần đảo Hoàng Sa xưa.",
	},
	{
		id: "q-hard-3",
		theme: "Lịch sử",
		difficulty: "hard",
		question:
			"Nhà chí sĩ yêu nước nổi tiếng của Quảng Ngãi có phần mộ yên nghỉ ngay trên đỉnh núi Thiên Ấn là ai?",
		answer: "Cụ Huỳnh Thúc Kháng",
		explanation:
			"Cụ Huỳnh Thúc Kháng từng giữ chức Quyền Chủ tịch nước năm 1946 và yên nghỉ trên đỉnh núi Thiên Ấn theo di nguyện của cụ.",
	},
	{
		id: "q-hard-4",
		theme: "Địa danh",
		difficulty: "hard",
		question:
			"Cây cầu dây văng hiện đại bắc qua cửa biển sông Trà Khúc nối xã Tịnh Khê và Nghĩa Phú tên là gì?",
		answer: "Cầu Cổ Lũy",
		explanation:
			"Cầu Cổ Lũy mang tên thắng cảnh Cổ Lũy cô thôn xưa, là cầu dây văng đầu tiên của tỉnh Quảng Ngãi nối tuyến đường ven biển.",
	},
	{
		id: "q-hard-5",
		theme: "Sinh thái",
		difficulty: "hard",
		question:
			"Ngọn thác nước cao hơn bốn mươi mét nằm giữa núi rừng huyện Minh Long, Quảng Ngãi có tên là gì?",
		answer: "Thác Trắng Minh Long",
		explanation:
			"Thác Trắng Minh Long đổ xuống hồ nước xanh ngọc quanh năm mát lạnh, là điểm du lịch sinh thái nổi tiếng ở vùng cao Quảng Ngãi.",
	},
	{
		id: "q-hard-6",
		theme: "Di sản",
		difficulty: "hard",
		question:
			"Ngôi chùa ở Lý Sơn có tên chữ là Thiên Khổng Thạch Tự, nằm sâu trong hang đá tự nhiên sát biển là chùa nào?",
		answer: "Chùa Hang",
		explanation:
			"Chùa Hang nằm trong hang đá lớn dưới chân núi Thới Lới, được sóng biển bào mòn hàng triệu năm tạo nên không gian linh thiêng.",
	},
	{
		id: "q-hard-7",
		theme: "Ẩm thực",
		difficulty: "hard",
		question:
			"Mạch nha Mộ Đức nổi tiếng của Quảng Ngãi được ủ lên men tự nhiên từ hai nguyên liệu chính nào?",
		answer: "Mầm lúa và gạo nếp",
		explanation:
			"Mạch nha truyền thống làm từ nếp nấu chín ủ với mầm lúa non phơi khô, tạo vị ngọt dịu tự nhiên không cần dùng đường tinh luyện.",
	},
	{
		id: "q-hard-8",
		theme: "Biển đảo",
		difficulty: "hard",
		question:
			"Đảo Bé thuộc huyện đảo Lý Sơn còn có tên gọi hành chính quen thuộc là xã đảo nào?",
		answer: "Đảo An Bình",
		explanation:
			"Đảo Bé An Bình nổi tiếng với bãi Sau nước trong vắt, ghềnh đá bazan và những rạn san hô gần bờ rất đẹp.",
	},
];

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

/** Bốc một câu hỏi mẫu theo độ khó (ưu tiên đúng chủ đề ô và chưa từng xuất hiện trong Ván chơi). */
export function drawCatalogQuestion({
	difficulty,
	theme,
	excludeQuestions = [],
	random,
}: {
	difficulty: QuestionDifficulty;
	theme?: string;
	excludeQuestions?: readonly string[];
	random: () => number;
}): QuestionEntry | null {
	const byDifficulty = QUESTION_BANK.filter((q) => q.difficulty === difficulty);
	if (byDifficulty.length === 0) return null;

	const excluded = new Set(excludeQuestions.map(normalizeVietnamese));
	const normalizedTheme = theme ? normalizeVietnamese(theme) : null;

	const themeMatches = normalizedTheme
		? byDifficulty.filter(
				(q) => normalizeVietnamese(q.theme) === normalizedTheme,
			)
		: [];
	const themeUnused = themeMatches.filter(
		(q) => !excluded.has(normalizeVietnamese(q.question)),
	);
	const anyUnused = byDifficulty.filter(
		(q) => !excluded.has(normalizeVietnamese(q.question)),
	);

	const pool =
		themeUnused.length > 0
			? themeUnused
			: anyUnused.length > 0
				? anyUnused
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
