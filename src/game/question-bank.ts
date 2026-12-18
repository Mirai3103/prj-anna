import type { QuestionEntry } from "./types";

/**
 * Bộ câu hỏi chính thức bóc tách từ `bộ câu hỏi (7).docx`:
 * 27 chủ đề thuộc 3 nhóm (Di tích, Đặc sản, Văn hóa), mỗi chủ đề 3 mức Dễ / Vừa / Khó (81 câu hỏi).
 */
export const QUESTION_BANK: readonly QuestionEntry[] = [
	// =========================================================================
	// NHÓM 1: DI TÍCH (9 chủ đề × 3 mức = 27 câu)
	// =========================================================================

	// 1. Khu chứng tích Sơn Mỹ
	{
		id: "dt-son-my-easy",
		theme: "Di tích",
		topic: "Khu chứng tích Sơn Mỹ",
		imageUrl: "/questions/dt-son-my.jpeg",
		difficulty: "easy",
		question: "Vụ thảm sát Sơn Mỹ xảy ra tại xã nào của tỉnh Quảng Ngãi?",
		answer: "Xã Tịnh Khê (trước đây thuộc huyện Sơn Tịnh).",
		explanation:
			"Khu chứng tích Sơn Mỹ nằm tại xã Tịnh Khê, tỉnh Quảng Ngãi, nơi lưu giữ ký ức về vụ thảm sát ngày 16 tháng 3 năm 1968.",
	},
	{
		id: "dt-son-my-medium",
		theme: "Di tích",
		topic: "Khu chứng tích Sơn Mỹ",
		imageUrl: "/questions/dt-son-my.jpeg",
		difficulty: "medium",
		question: "Lực lượng quân đội nước nào đã gây ra vụ thảm sát Sơn Mỹ?",
		answer: "Quân đội Mỹ.",
		explanation:
			"Vụ thảm sát Sơn Mỹ do quân đội Mỹ gây ra vào năm 1968, khiến hàng trăm người dân vô tội ở thôn Mỹ Lai thiệt mạng.",
	},
	{
		id: "dt-son-my-hard",
		theme: "Di tích",
		topic: "Khu chứng tích Sơn Mỹ",
		imageUrl: "/questions/dt-son-my.jpeg",
		difficulty: "hard",
		question:
			"Vì sao việc khắc ghi tên từng nạn nhân tại Khu chứng tích Sơn Mỹ có ý nghĩa quan trọng đối với các thế hệ sau?",
		answer:
			"Giúp tưởng nhớ từng người đã mất, nhắc nhở về những mất mát do chiến tranh gây ra và giáo dục các thế hệ sau biết trân trọng hòa bình.",
		explanation:
			"Mỗi cái tên đại diện cho một con người với cuộc đời và gia đình riêng. Việc khắc ghi tên các nạn nhân giúp họ không bị lãng quên, đồng thời nhắc nhở thế hệ sau về hậu quả của chiến tranh và giá trị của hòa bình.",
	},

	// 2. Di tích Khởi nghĩa Ba Tơ
	{
		id: "dt-ba-to-easy",
		theme: "Di tích",
		topic: "Di tích Khởi nghĩa Ba Tơ",
		imageUrl: "/questions/dt-ba-to.jpeg",
		difficulty: "easy",
		question: "Khởi nghĩa Ba Tơ là sự kiện lịch sử tiêu biểu của tỉnh nào?",
		answer: "Tỉnh Quảng Ngãi.",
		explanation:
			"Khởi nghĩa Ba Tơ nổ ra ngày 11 tháng 3 năm 1945 tại huyện Ba Tơ, tỉnh Quảng Ngãi, mở đầu cho cao trào cách mạng tiến tới Tổng khởi nghĩa tháng Tám.",
	},
	{
		id: "dt-ba-to-medium",
		theme: "Di tích",
		topic: "Di tích Khởi nghĩa Ba Tơ",
		imageUrl: "/questions/dt-ba-to.jpeg",
		difficulty: "medium",
		question:
			"Sau khi giành chính quyền ở Ba Tơ, hai thành quả cách mạng quan trọng nào được xác lập vào ngày 12/3/1945?",
		answer: "Thành lập chính quyền cách mạng và Đội du kích Ba Tơ.",
		explanation:
			"Ngày 12 tháng 3 năm 1945, Ủy ban nhân dân cách mạng Ba Tơ và Đội du kích Ba Tơ chính thức ra đời, trở thành lực lượng vũ trang nòng cốt của địa phương.",
	},
	{
		id: "dt-ba-to-hard",
		theme: "Di tích",
		topic: "Di tích Khởi nghĩa Ba Tơ",
		imageUrl: "/questions/dt-ba-to.jpeg",
		difficulty: "hard",
		question:
			"Yếu tố nào quan trọng giúp Ba Tơ trở thành địa điểm thuận lợi để phát động khởi nghĩa vào tháng 3/1945?",
		answer: "Có cơ sở cách mạng vững chắc và sự ủng hộ của đông đảo nhân dân.",
		explanation:
			"Ba Tơ có các chiến sĩ cách mạng bị quản thúc tại Căng an trí, đã xây dựng được cơ sở cách mạng và vận động quần chúng, tạo điều kiện thuận lợi cho việc phát động khởi nghĩa.",
	},

	// 3. Nhà ngục Kon Tum
	{
		id: "dt-nha-nguc-kon-tum-easy",
		theme: "Di tích",
		topic: "Nhà ngục Kon Tum",
		imageUrl: "/questions/dt-nha-nguc-kon-tum.png",
		difficulty: "easy",
		question:
			"Có chữ Nhà nhưng chẳng phải nơi sum họp. Có chữ Ngục nhưng điều còn lại không chỉ là song sắt. Tôi là nơi nào?",
		answer: "Nhà ngục Kon Tum.",
		explanation:
			"Nhà ngục Kon Tum là di tích lịch sử ghi dấu tinh thần đấu tranh bất khuất của các chiến sĩ cách mạng bị thực dân Pháp giam cầm.",
	},
	{
		id: "dt-nha-nguc-kon-tum-medium",
		theme: "Di tích",
		topic: "Nhà ngục Kon Tum",
		imageUrl: "/questions/dt-nha-nguc-kon-tum.png",
		difficulty: "medium",
		question: "Thực dân Pháp xây dựng Nhà ngục Kon Tum nhằm mục đích gì?",
		answer: "Giam giữ, đày ải và đàn áp các chiến sĩ cách mạng, tù chính trị.",
		explanation:
			"Tù chính trị là những người bị chính quyền bắt giam vì hoạt động chính trị, đấu tranh chống lại chính quyền hoặc tham gia các phong trào cách mạng.",
	},
	{
		id: "dt-nha-nguc-kon-tum-hard",
		theme: "Di tích",
		topic: "Nhà ngục Kon Tum",
		imageUrl: "/questions/dt-nha-nguc-kon-tum.png",
		difficulty: "hard",
		question:
			"Hai cuộc đấu tranh tiêu biểu của tù chính trị tại Nhà ngục Kon Tum tháng 12/1931 có tên gọi là gì?",
		answer: "Đấu tranh Lưu huyết và đấu tranh Tuyệt thực.",
		explanation:
			"Đấu tranh Lưu huyết (12/12/1931) phản đối việc bị đưa trở lại lao động khổ sai trên công trường Đường 14 khiến nhiều chiến sĩ hy sinh và bị thương; Đấu tranh Tuyệt thực (12–16/12/1931) là hình thức nhịn ăn tập thể để phản đối chế độ lao dịch hà khắc và yêu cầu cải thiện điều kiện giam giữ.",
	},

	// 4. Di tích Trụ sở Ủy ban Kháng chiến Hành chính Nam Trung Bộ
	{
		id: "dt-huynh-thuc-khang-easy",
		theme: "Di tích",
		topic: "Di tích Trụ sở Ủy ban Kháng chiến Hành chính Nam Trung Bộ",
		imageUrl: "/questions/dt-huynh-thuc-khang.jpeg",
		difficulty: "easy",
		question:
			"Qua cuộc đời và những kỷ vật giản dị được lưu giữ tại Nhà lưu niệm, cụ Huỳnh Thúc Kháng để lại cho thế hệ sau bài học về phẩm chất nào?",
		answer: "Lối sống giản dị, thanh liêm, cần kiệm và tinh thần yêu nước.",
		explanation:
			"Những kỷ vật giản dị tại Nhà lưu niệm phản ánh nhân cách thanh liêm, tận tụy vì dân vì nước của cụ Huỳnh Thúc Kháng.",
	},
	{
		id: "dt-huynh-thuc-khang-medium",
		theme: "Di tích",
		topic: "Di tích Trụ sở Ủy ban Kháng chiến Hành chính Nam Trung Bộ",
		imageUrl: "/questions/dt-huynh-thuc-khang.jpeg",
		difficulty: "medium",
		question:
			"Nhà lưu niệm cụ Huỳnh Thúc Kháng gắn với hoạt động của cụ trong giai đoạn lịch sử nào?",
		answer:
			"Giai đoạn kháng chiến chống thực dân Pháp, từ năm 1946 đến năm 1947.",
		explanation:
			"Đây là khoảng thời gian cụ Huỳnh Thúc Kháng sống và làm việc tại Nghĩa Hành, tham gia hoạt động kháng chiến ở Nam Trung Bộ.",
	},
	{
		id: "dt-huynh-thuc-khang-hard",
		theme: "Di tích",
		topic: "Di tích Trụ sở Ủy ban Kháng chiến Hành chính Nam Trung Bộ",
		imageUrl: "/questions/dt-huynh-thuc-khang.jpeg",
		difficulty: "hard",
		question:
			"Tính đến năm 2026, kỷ niệm bao nhiêu năm ngày sinh của cụ Huỳnh Thúc Kháng?",
		answer: "150 năm.",
		explanation:
			"Cụ Huỳnh Thúc Kháng sinh ngày 1 tháng 10 năm 1876 và mất ngày 21 tháng 4 năm 1947, nên tính đến năm 2026 là tròn 150 năm ngày sinh của cụ.",
	},

	// 5. Chùa Thiên Ấn
	{
		id: "dt-chua-thien-an-easy",
		theme: "Di tích",
		topic: "Chùa Thiên Ấn",
		imageUrl: "/questions/dt-chua-thien-an.png",
		difficulty: "easy",
		question:
			"Có một cái tên mang ý nghĩa như con dấu của trời, gắn với ngọn núi nổi tiếng bên dòng sông Trà Khúc. Ngôi cổ tự nào tọa lạc trên đỉnh ngọn núi ấy?",
		answer: "Chùa Thiên Ấn.",
		explanation:
			"Chùa Thiên Ấn tọa lạc trên đỉnh núi Thiên Ấn bên bờ bắc sông Trà Khúc, là ngôi cổ tự và danh thắng nổi tiếng bậc nhất của Quảng Ngãi.",
	},
	{
		id: "dt-chua-thien-an-medium",
		theme: "Di tích",
		topic: "Chùa Thiên Ấn",
		imageUrl: "/questions/dt-chua-thien-an.png",
		difficulty: "medium",
		question:
			"Ở phía Tây Nam chùa Thiên Ấn có phần mộ của một nhà yêu nước từng giữ chức Quyền Chủ tịch nước Việt Nam Dân chủ Cộng hòa. Đó là mộ của ai?",
		answer: "Cụ Huỳnh Thúc Kháng.",
		explanation:
			"Theo di nguyện, phần mộ cụ Huỳnh Thúc Kháng được an táng ở phía Tây Nam chùa Thiên Ấn trên đỉnh núi Thiên Ấn.",
	},
	{
		id: "dt-chua-thien-an-hard",
		theme: "Di tích",
		topic: "Chùa Thiên Ấn",
		imageUrl: "/questions/dt-chua-thien-an.png",
		difficulty: "hard",
		question:
			"Vào thời chúa Nguyễn ở Đàng Trong, vị chúa nào đã ban biển ngạch “Sắc tứ Thiên Ấn tự” cho ngôi chùa?",
		answer: "Chúa Nguyễn Phúc Chu.",
		explanation:
			"Việc ban biển Sắc tứ thể hiện sự ban tặng và công nhận của người đứng đầu chính quyền đối với ngôi chùa. Tấm biển này trở thành một dấu mốc lịch sử gắn với sự phát triển của chùa Thiên Ấn.",
	},

	// 6. Chùa Minh Đức
	{
		id: "dt-chua-minh-duc-easy",
		theme: "Di tích",
		topic: "Chùa Minh Đức",
		imageUrl: "/questions/dt-chua-minh-duc.jpeg",
		difficulty: "easy",
		question:
			"Trên non Thiên Mã vươn cao, Áo trắng từ bi, hướng vào biển xanh. Tượng cao đứng giữa trời thanh, Chốn nào mang nét an lành, uy nghi?",
		answer: "Chùa Minh Đức.",
		explanation:
			"Chùa Minh Đức tọa lạc trên núi Thiên Mã bên cửa biển sông Trà Khúc, nổi bật với tượng Phật Bà Quan Âm hướng ra biển Đông.",
	},
	{
		id: "dt-chua-minh-duc-medium",
		theme: "Di tích",
		topic: "Chùa Minh Đức",
		imageUrl: "/questions/dt-chua-minh-duc.jpeg",
		difficulty: "medium",
		question:
			"Vì sao Hòa thượng Thích Tâm Vị quyết định chọn núi Thiên Mã làm nơi xây dựng Chùa Minh Đức?",
		answer:
			"Vì đây là nơi gắn bó với quê hương của Hòa thượng, đồng thời phù hợp với tâm nguyện xây dựng ngôi chùa để tưởng nhớ sư phụ Thích Minh Đức.",
		explanation:
			"Hòa thượng Thích Tâm Vị chọn núi Thiên Mã ở quê hương Quảng Ngãi để kiến tạo Chùa Minh Đức nhằm tri ân và tưởng nhớ ân sư Thích Minh Đức.",
	},
	{
		id: "dt-chua-minh-duc-hard",
		theme: "Di tích",
		topic: "Chùa Minh Đức",
		imageUrl: "/questions/dt-chua-minh-duc.jpeg",
		difficulty: "hard",
		question:
			"Hai bức tường phía Đông và phía Tây của Đại Hùng Bảo Điện tại Chùa Minh Đức được trang trí bằng bao nhiêu bức phù điêu tái hiện cuộc đời Đức Phật?",
		answer: "64 bức phù điêu.",
		explanation:
			"64 bức phù điêu kể lại những dấu mốc trong cuộc đời Đức Phật, được thể hiện bằng nghệ thuật điêu khắc trên hai bức tường của Đại Hùng Bảo Điện, giúp Phật tử và du khách tìm hiểu cuộc đời Đức Phật qua hình ảnh trực quan.",
	},

	// 7. Cổng Tò Vò
	{
		id: "dt-cong-to-vo-easy",
		theme: "Di tích",
		topic: "Cổng Tò Vò",
		imageUrl: "/questions/dt-cong-to-vo.jpeg",
		difficulty: "easy",
		question: "Cổng Tò Vò ở Lý Sơn có dạng địa hình tự nhiên gì?",
		answer: "Một cầu đá tự nhiên có dạng vòm.",
		explanation:
			"Cổng Tò Vò là một cấu trúc đá tự nhiên có phần thân kéo dài và khoảng trống bên dưới tạo thành hình vòm giống một chiếc cổng.",
	},
	{
		id: "dt-cong-to-vo-medium",
		theme: "Di tích",
		topic: "Cổng Tò Vò",
		imageUrl: "/questions/dt-cong-to-vo.jpeg",
		difficulty: "medium",
		question:
			"Dòng dung nham từ núi lửa Giếng Tiền nguội đi và đông cứng đã tạo thành loại đá nào cấu tạo nên Cổng Tò Vò?",
		answer: "Đá bazan.",
		explanation:
			"Khi phun trào, dung nham nóng chảy nguội dần và đông cứng lại thành đá bazan. Loại đá này có màu sẫm, là vật liệu quan trọng cấu tạo nên vòm đá Cổng Tò Vò.",
	},
	{
		id: "dt-cong-to-vo-hard",
		theme: "Di tích",
		topic: "Cổng Tò Vò",
		imageUrl: "/questions/dt-cong-to-vo.jpeg",
		difficulty: "hard",
		question:
			"Trước khi dòng dung nham núi lửa Giếng Tiền phủ lên, bên dưới khu vực Cổng Tò Vò vốn tồn tại loại đá nào?",
		answer: "Đá cát kết san hô.",
		explanation:
			"Theo nghiên cứu địa chất tại Lý Sơn, lớp đá bazan hình thành từ dung nham núi lửa phủ lên lớp cát kết san hô có trước đó, cho thấy khu vực Cổng Tò Vò đã trải qua nhiều giai đoạn hình thành địa chất.",
	},

	// 8. Nhà thờ gỗ Kon Tum
	{
		id: "dt-nha-tho-go-kon-tum-easy",
		theme: "Di tích",
		topic: "Nhà thờ gỗ Kon Tum",
		imageUrl: "/questions/dt-nha-tho-go-kon-tum.jpeg",
		difficulty: "easy",
		question:
			"Nhà thờ Gỗ Kon Tum là công trình kiến trúc tiêu biểu của tôn giáo nào?",
		answer: "Đạo Công giáo.",
		explanation:
			"Nhà thờ gỗ Kon Tum còn gọi là Nhà thờ chính tòa Kon Tum, là công trình tôn giáo tiêu biểu của đồng bào Công giáo tại Tây Nguyên.",
	},
	{
		id: "dt-nha-tho-go-kon-tum-medium",
		theme: "Di tích",
		topic: "Nhà thờ gỗ Kon Tum",
		imageUrl: "/questions/dt-nha-tho-go-kon-tum.jpeg",
		difficulty: "medium",
		question: "Nhà thờ gỗ Kon Tum được làm chủ yếu từ loại gỗ nào?",
		answer: "Gỗ cà chít (gỗ sến đỏ).",
		explanation:
			"Gỗ cà chít có độ cứng, độ bền cao và khả năng chịu lực tốt nên phù hợp với các cấu kiện chịu lực như cột, kèo và khung nhà, góp phần tạo nên kết cấu vững chắc cho công trình.",
	},
	{
		id: "dt-nha-tho-go-kon-tum-hard",
		theme: "Di tích",
		topic: "Nhà thờ gỗ Kon Tum",
		imageUrl: "/questions/dt-nha-tho-go-kon-tum.jpeg",
		difficulty: "hard",
		question:
			"Nhà thờ Gỗ Kon Tum là sự kết hợp độc đáo giữa phong cách kiến trúc Roman của phương Tây và kiến trúc nhà sàn truyền thống của dân tộc nào?",
		answer:
			"Kiến trúc phương Tây và kiến trúc nhà sàn truyền thống của người Ba Na.",
		explanation:
			"Nhà thờ gỗ Kon Tum được các giáo sĩ phương Tây xây dựng theo nét nhà thờ châu Âu, đồng thời sử dụng gỗ và kỹ thuật truyền thống của người Ba Na, tạo nên sự giao thoa giữa kiến trúc phương Tây và văn hóa Tây Nguyên.",
	},

	// 9. Di tích văn hóa Sa Huỳnh
	{
		id: "dt-van-hoa-sa-huynh-easy",
		theme: "Di tích",
		topic: "Di tích văn hóa Sa Huỳnh",
		imageUrl: "/questions/dt-van-hoa-sa-huynh.jpeg",
		difficulty: "easy",
		question:
			"Hình thức mai táng đặc trưng nhất được tìm thấy tại các di tích văn hóa Sa Huỳnh là gì?",
		answer: "Mai táng bằng chum gốm (mộ chum).",
		explanation:
			"Mộ chum gốm là nét đặc trưng nổi bật nhất của cư dân Văn hóa Sa Huỳnh thời kỳ sơ sử.",
	},
	{
		id: "dt-van-hoa-sa-huynh-medium",
		theme: "Di tích",
		topic: "Di tích văn hóa Sa Huỳnh",
		imageUrl: "/questions/dt-van-hoa-sa-huynh.jpeg",
		difficulty: "medium",
		question:
			"Chum xưa nằm giữa cát vàng, Khuyên tai hai thú điểm trang thuở nào. Không lời mà kể biết bao, Một nền văn hóa tự hào ngàn năm, là nơi nào?",
		answer: "Văn hóa Sa Huỳnh.",
		explanation:
			"Mộ chum và khuyên tai hai đầu thú là những di vật tiêu biểu gắn liền với nền Văn hóa Sa Huỳnh rực rỡ.",
	},
	{
		id: "dt-van-hoa-sa-huynh-hard",
		theme: "Di tích",
		topic: "Di tích văn hóa Sa Huỳnh",
		imageUrl: "/questions/dt-van-hoa-sa-huynh.jpeg",
		difficulty: "hard",
		question:
			"Năm 1909, phát hiện nào của M. Vinet đã mở đầu cho quá trình nghiên cứu văn hóa Sa Huỳnh?",
		answer:
			"Khu mộ chum cổ với khoảng 200 chum gốm được chôn trong cồn cát ven biển.",
		explanation:
			"Năm 1909, học giả người Pháp M. Vinet phát hiện khoảng 200 mộ chum trong cồn cát ven biển Sa Huỳnh, mở đầu cho việc nghiên cứu nền văn hóa này.",
	},

	// =========================================================================
	// NHÓM 2: ĐẶC SẢN (9 chủ đề × 3 mức = 27 câu)
	// =========================================================================

	// 1. Don
	{
		id: "ds-don-easy",
		theme: "Đặc sản",
		topic: "Don",
		imageUrl: "/questions/ds-don.png",
		difficulty: "easy",
		question:
			"Loài nhuyễn thể nào sống ở vùng nước lợ sông Trà Khúc và sông Vệ, nổi tiếng là đặc sản Quảng Ngãi?",
		answer: "Con don.",
		explanation:
			"Con don thuộc họ nhuyễn thể hai mảnh vỏ sống ở vùng nước lợ sông Trà và sông Vệ, tạo nên nước dùng ngọt thanh đặc trưng cho món don.",
	},
	{
		id: "ds-don-medium",
		theme: "Đặc sản",
		topic: "Don",
		imageUrl: "/questions/ds-don.png",
		difficulty: "medium",
		question: "Don thường được ăn kèm với những nguyên liệu nào?",
		answer:
			"Hành lá, hành tây, ớt xanh và bánh tráng. (Chấp nhận người chơi kể đúng hai thành phần trở lên).",
		explanation:
			"Một tô don nóng hổi thường có thêm hành lá, hành tây, ớt xanh và ăn kèm bánh tráng gạo nướng giòn.",
	},
	{
		id: "ds-don-hard",
		theme: "Đặc sản",
		topic: "Don",
		imageUrl: "/questions/ds-don.png",
		difficulty: "hard",
		question:
			"Người dân vùng sông Trà thường sử dụng phương pháp gì để thu hoạch những con don vùi dưới lớp cát ở đáy sông?",
		answer: "Nhủi don (dùng dụng cụ chuyên dụng để cào, tìm don dưới lớp cát).",
		explanation:
			"Don thường vùi mình dưới lớp cát ở đáy sông nên người dân phải sử dụng dụng cụ chuyên dụng để nhủi, cào tìm và thu hoạch. Công việc này gắn liền với đời sống mưu sinh của người dân vùng sông nước Quảng Ngãi.",
	},

	// 2. Cá bống sông Trà
	{
		id: "ds-ca-bong-song-tra-easy",
		theme: "Đặc sản",
		topic: "Cá bống sông Trà",
		imageUrl: "/questions/ds-ca-bong-song-tra.png",
		difficulty: "easy",
		question:
			"Thân hình bé nhỏ xinh xinh, Kho tiêu thơm nức, đậm tình quê hương. Sông Trà dòng nước thân thương, Đặc sản xứ Quảng, ai thường nhớ tên?",
		answer: "Cá bống sông Trà.",
		explanation:
			"Cá bống sông Trà kho tiêu là món đặc sản trứ danh của Quảng Ngãi, thịt săn chắc, đậm đà ăn cùng cơm nóng.",
	},
	{
		id: "ds-ca-bong-song-tra-medium",
		theme: "Đặc sản",
		topic: "Cá bống sông Trà",
		imageUrl: "/questions/ds-ca-bong-song-tra.png",
		difficulty: "medium",
		question:
			"Khi kho cá bống sông Trà, vì sao người ta thường đun trên lửa nhỏ thay vì lửa lớn?",
		answer:
			"Giúp cá thấm đều gia vị, giữ được độ săn chắc và hạn chế bị cháy hoặc nát.",
		explanation:
			"Kho liu riu trên lửa nhỏ giúp gia vị ngấm từ từ vào từng con cá nhỏ mà vẫn giữ nguyên hình dáng và độ săn ngon.",
	},
	{
		id: "ds-ca-bong-song-tra-hard",
		theme: "Đặc sản",
		topic: "Cá bống sông Trà",
		imageUrl: "/questions/ds-ca-bong-song-tra.png",
		difficulty: "hard",
		question:
			"Trong các loài cá bống sống ở sông Trà, loài nào được đánh giá cao về giá trị ẩm thực nhờ thịt thơm ngon, thường sinh sống ở khu vực lòng sông có cát trắng và nước chảy?",
		answer: "Cá bống cát.",
		explanation:
			"Cá bống cát thường sống ở khu vực lòng sông có cát trắng, nước chảy. Cá có thịt thơm ngon, là một trong những loại được ưa chuộng để chế biến món cá bống sông Trà kho tiêu.",
	},

	// 3. Ram bắp
	{
		id: "ds-ram-bap-easy",
		theme: "Đặc sản",
		topic: "Ram bắp",
		imageUrl: "/questions/ds-ram-bap.jpeg",
		difficulty: "easy",
		question:
			"Bắp kia vốn đứng trên cây, Vào đây cuốn lại, đổi ngay áo vàng. Chảo dầu nóng rực sẵn sàng, Đố bạn món ấy tên là gì đây?",
		answer: "Ram bắp.",
		explanation:
			"Ram bắp là món ăn dân dã nổi tiếng của Quảng Ngãi với lớp bánh tráng giòn rụm bên ngoài và nhân bắp bùi ngọt bên trong.",
	},
	{
		id: "ds-ram-bap-medium",
		theme: "Đặc sản",
		topic: "Ram bắp",
		imageUrl: "/questions/ds-ram-bap.jpeg",
		difficulty: "medium",
		question: "Nguyên liệu chính để làm nhân ram bắp Quảng Ngãi là gì?",
		answer: "Bắp (bắp nếp hoặc ngô Mỹ còn non).",
		explanation:
			"Nhân ram bắp được bào hoặc giã từ hạt bắp non dẻo ngọt, trộn thêm hành tím và gia vị vừa ăn.",
	},
	{
		id: "ds-ram-bap-hard",
		theme: "Đặc sản",
		topic: "Ram bắp",
		imageUrl: "/questions/ds-ram-bap.jpeg",
		difficulty: "hard",
		question:
			"Vì sao ram bắp sau khi cuốn phải được đem chiên ngay, không nên để lâu?",
		answer:
			"Vì độ ẩm từ phần nhân có thể làm bánh tráng bị ướt, khiến ram chiên không giòn hoặc bị thủng.",
		explanation:
			"Phần nhân bắp có độ ẩm tự nhiên dễ thấm vào bánh tráng làm lớp vỏ mất độ khô và dai cần thiết. Vì vậy, ram bắp cần được chiên ngay sau khi cuốn để giữ hình dạng và độ giòn.",
	},

	// 4. Tỏi cô đơn Lý Sơn
	{
		id: "ds-toi-co-don-ly-son-easy",
		theme: "Đặc sản",
		topic: "Tỏi cô đơn Lý Sơn",
		imageUrl: "/questions/ds-toi-co-don-ly-son.jpeg",
		difficulty: "easy",
		question:
			"Tỏi cô đơn Lý Sơn có đặc điểm gì nổi bật về số lượng tép trong mỗi củ?",
		answer: "Mỗi củ chỉ có một tép.",
		explanation:
			"Khác với tỏi nhiều tép thông thường, tỏi cô đơn Lý Sơn chỉ kết duy nhất một tép tròn đầy với hương thơm dịu và giá trị dinh dưỡng cao.",
	},
	{
		id: "ds-toi-co-don-ly-son-medium",
		theme: "Đặc sản",
		topic: "Tỏi cô đơn Lý Sơn",
		imageUrl: "/questions/ds-toi-co-don-ly-son.jpeg",
		difficulty: "medium",
		question: "Trong năm, người dân Lý Sơn thường trồng tỏi vào vụ mùa nào?",
		answer: "Vụ Đông – Xuân.",
		explanation:
			"Tỏi thường được xuống giống từ tháng 9 đến tháng 10 âm lịch và thu hoạch vào khoảng tháng 2 đến tháng 3 năm sau. Đây là vụ tỏi duy nhất trong năm ở Lý Sơn.",
	},
	{
		id: "ds-toi-co-don-ly-son-hard",
		theme: "Đặc sản",
		topic: "Tỏi cô đơn Lý Sơn",
		imageUrl: "/questions/ds-toi-co-don-ly-son.jpeg",
		difficulty: "hard",
		question:
			"Trong phương pháp canh tác tỏi cải tiến ở Lý Sơn, thân và xác thực vật đã xử lý được dùng để thay thế vật liệu nào trong việc che phủ ruộng tỏi?",
		answer: "Cát san hô.",
		explanation:
			"Vì cát san hô là tài nguyên tự nhiên có nguồn gốc từ hệ sinh thái biển, việc khai thác quá nhiều có thể làm ảnh hưởng đến môi trường và hệ sinh thái ven biển.",
	},

	// 5. Cá niên nướng
	{
		id: "ds-ca-nien-nuong-easy",
		theme: "Đặc sản",
		topic: "Cá niên nướng",
		imageUrl: "/questions/ds-ca-nien-nuong.jpeg",
		difficulty: "easy",
		question: "Cá niên thường sinh sống ở môi trường nước nào?",
		answer: "Các dòng suối miền núi có nước trong, chảy xiết, nhiều ghềnh đá.",
		explanation:
			"Cá niên sống ở vùng thượng nguồn các con suối trong lành miền núi Quảng Ngãi, ăn rêu đá nên thịt rất sạch và thơm.",
	},
	{
		id: "ds-ca-nien-nuong-medium",
		theme: "Đặc sản",
		topic: "Cá niên nướng",
		imageUrl: "/questions/ds-ca-nien-nuong.jpeg",
		difficulty: "medium",
		question: "Vì sao cá niên nướng thường không cần tẩm ướp quá nhiều gia vị?",
		answer:
			"Để giữ được vị ngọt tự nhiên, béo bùi và hương vị đặc trưng của cá.",
		explanation:
			"Thịt cá niên vốn ngọt thơm tự nhiên nên chỉ cần nướng mộc hoặc rắc ít muối ớt là đủ giữ trọn hương vị núi rừng.",
	},
	{
		id: "ds-ca-nien-nuong-hard",
		theme: "Đặc sản",
		topic: "Cá niên nướng",
		imageUrl: "/questions/ds-ca-nien-nuong.jpeg",
		difficulty: "hard",
		question:
			"Khi thưởng thức cá niên nướng nguyên con, bộ phận nào tạo nên vị đắng nhân nhẫn đặc trưng của món ăn?",
		answer: "Ruột cá niên.",
		explanation:
			"Khác với vị ngọt, béo bùi của thịt cá, ruột cá có vị đắng nhân nhẫn khá đặc trưng. Sự kết hợp giữa các hương vị này tạo nên nét riêng của món cá niên nướng Quảng Ngãi.",
	},

	// 6. Xôi măng cá nục
	{
		id: "ds-xoi-mang-ca-nuc-easy",
		theme: "Đặc sản",
		topic: "Xôi măng cá nục",
		imageUrl: "/questions/ds-xoi-mang-ca-nuc.png",
		difficulty: "easy",
		question:
			"Phần xôi trong món xôi măng cá nục thường có màu sắc đặc trưng nào?",
		answer: "Màu vàng nghệ.",
		explanation:
			"Gạo nếp được ngâm với bột nghệ trước khi đồ, giúp xôi có màu vàng đặc trưng và đẹp mắt.",
	},
	{
		id: "ds-xoi-mang-ca-nuc-medium",
		theme: "Đặc sản",
		topic: "Xôi măng cá nục",
		imageUrl: "/questions/ds-xoi-mang-ca-nuc.png",
		difficulty: "medium",
		question: "Ba thành phần chính tạo nên món xôi măng cá nục là gì?",
		answer: "Xôi nếp, măng và cá nục.",
		explanation:
			"Món ăn kết hợp hài hòa giữa xôi nếp vàng nghệ dẻo thơm, măng rừng xào giòn và cá nục kho đậm đà.",
	},
	{
		id: "ds-xoi-mang-ca-nuc-hard",
		theme: "Đặc sản",
		topic: "Xôi măng cá nục",
		imageUrl: "/questions/ds-xoi-mang-ca-nuc.png",
		difficulty: "hard",
		question:
			"Trước khi đem xào, măng rừng thường được sơ chế bằng cách nào để giảm vị hăng và đắng?",
		answer:
			"Luộc sơ măng trong nước, sau đó vớt ra rồi thái thành từng lát nhỏ vừa ăn.",
		explanation:
			"Măng rừng sau khi thu hái thường được luộc sơ để giảm vị hăng và đắng giúp măng dễ ăn hơn, rồi thái nhỏ đem xào với gia vị để ăn kèm xôi và cá nục.",
	},

	// 7. Cơm lam
	{
		id: "ds-com-lam-easy",
		theme: "Đặc sản",
		topic: "Cơm lam",
		difficulty: "easy",
		question:
			"Hạt nếp trắng, dẻo thơm, Mang hương núi rừng, đậm đà quê hương. Thân hình thuôn dài dễ thương, Món ngon Tây Nguyên, gọi tên món gì?",
		answer: "Cơm lam.",
		explanation:
			"Cơm lam là món cơm dẻo thơm mang đậm hương vị tre nứa và núi rừng của đồng bào vùng cao.",
	},
	{
		id: "ds-com-lam-medium",
		theme: "Đặc sản",
		topic: "Cơm lam",
		difficulty: "medium",
		question:
			"Cơm lam được nấu bằng cách cho gạo nếp vào vật dụng tự nhiên nào?",
		answer: "Ống tre hoặc ống nứa.",
		explanation:
			"Gạo nếp vo sạch được cho vào ống tre hoặc ống nứa tươi rồi nướng trên than hồng đến khi chín dẻo.",
	},
	{
		id: "ds-com-lam-hard",
		theme: "Đặc sản",
		topic: "Cơm lam",
		difficulty: "hard",
		question:
			"Trong đời sống của người Mơ Nâm ở Măng Đen, nguyên liệu gạo nếp dùng làm cơm lam thường gắn với hình thức canh tác truyền thống nào?",
		answer: "Trồng lúa rẫy.",
		explanation:
			"Đồng bào Mơ Nâm ở Măng Đen trồng lúa nếp trên nương rẫy vùng cao, cho hạt gạo dẻo thơm đặc trưng để nấu cơm lam.",
	},

	// 8. Thịt trâu gác bếp
	{
		id: "ds-thit-trau-gac-bep-easy",
		theme: "Đặc sản",
		topic: "Thịt trâu gác bếp",
		imageUrl: "/questions/ds-thit-trau-gac-bep.png",
		difficulty: "easy",
		question:
			"Chẳng là áo, Chẳng là khăn, Nằm trên gác bếp, Khói hun thơm lừng. Núi rừng gửi vị thân thương, Đố bạn món ấy tên thường gọi chi?",
		answer: "Thịt trâu gác bếp.",
		explanation:
			"Thịt trâu gác bếp được sấy khô tự nhiên nhờ hơi nóng và khói củi trên gác bếp, giữ được hương thơm đặc trưng.",
	},
	{
		id: "ds-thit-trau-gac-bep-medium",
		theme: "Đặc sản",
		topic: "Thịt trâu gác bếp",
		imageUrl: "/questions/ds-thit-trau-gac-bep.png",
		difficulty: "medium",
		question:
			"Thịt trâu gác bếp thường được tẩm ướp với những loại gia vị đặc trưng nào?",
		answer: "Muối, ớt, sả và các loại gia vị địa phương.",
		explanation:
			"Các gia vị như muối, ớt, sả giúp thịt trâu đậm vị, dậy mùi thơm và bảo quản được lâu trên gác bếp.",
	},
	{
		id: "ds-thit-trau-gac-bep-hard",
		theme: "Đặc sản",
		topic: "Thịt trâu gác bếp",
		difficulty: "hard",
		question:
			"Món đặc sản nào của Kon Tum kết hợp cá suối với kiến vàng, tạo nên vị chua đặc trưng?",
		answer: "Cá gỏi kiến vàng.",
		explanation:
			"Cá gỏi kiến vàng là món đặc sản độc đáo của Kon Tum, chế biến từ cá suối kết hợp với kiến vàng để tạo nên vị chua đặc trưng của ẩm thực núi rừng Tây Nguyên.",
	},

	// 9. Rượu cần
	{
		id: "ds-ruou-can-easy",
		theme: "Đặc sản",
		topic: "Rượu cần",
		imageUrl: "/questions/ds-ruou-can.png",
		difficulty: "easy",
		question:
			"Rượu cần là nét văn hóa truyền thống quen thuộc của nhiều dân tộc ở vùng nào của Việt Nam?",
		answer: "Tây Nguyên.",
		explanation:
			"Rượu cần gắn bó mật thiết với đời sống sinh hoạt cộng đồng và lễ hội truyền thống của các dân tộc Tây Nguyên.",
	},
	{
		id: "ds-ruou-can-medium",
		theme: "Đặc sản",
		topic: "Rượu cần",
		imageUrl: "/questions/ds-ruou-can.png",
		difficulty: "medium",
		question: "Rượu cần truyền thống thường được đựng trong vật dụng nào?",
		answer: "Ché (ghè).",
		explanation:
			"Rượu cần được ủ men lá từ gạo hoặc nếp ngay trong ché gốm và dùng cần trúc để uống trực tiếp.",
	},
	{
		id: "ds-ruou-can-hard",
		theme: "Đặc sản",
		topic: "Rượu cần",
		imageUrl: "/questions/ds-ruou-can.png",
		difficulty: "hard",
		question:
			"Trong các dịp lễ hội truyền thống ở Tây Nguyên, việc mọi người cùng uống rượu cần quanh ché rượu thể hiện nét đẹp văn hóa nào?",
		answer: "Tinh thần cộng đồng, sự gắn kết và chia sẻ giữa mọi người.",
		explanation:
			"Ché rượu cần gắn với đời sống tinh thần của nhiều cộng đồng dân tộc Tây Nguyên. Những dịp sinh hoạt bên ché rượu tạo cơ hội để mọi người gặp gỡ, giao lưu, chia sẻ niềm vui và củng cố tình đoàn kết trong buôn làng.",
	},

	// =========================================================================
	// NHÓM 3: VĂN HÓA (9 chủ đề × 3 mức = 27 câu)
	// =========================================================================

	// 1. Lễ Khao lề thế lính Hoàng Sa
	{
		id: "vh-khao-le-hoang-sa-easy",
		theme: "Văn hóa",
		topic: "Lễ Khao lề thế lính Hoàng Sa",
		imageUrl: "/questions/vh-khao-le-hoang-sa.png",
		difficulty: "easy",
		question:
			"Thuyền nan vượt sóng trùng khơi, Giữ gìn biển đảo, muôn đời nhớ ơn. Lý Sơn ghi tạc công ơn, Lễ gì tưởng nhớ những người năm xưa?",
		answer: "Lễ Khao lề thế lính Hoàng Sa.",
		explanation:
			"Lễ Khao lề thế lính Hoàng Sa là nghi lễ truyền thống ở đảo Lý Sơn nhằm tri ân và tưởng nhớ các hùng binh đội Hoàng Sa năm xưa.",
	},
	{
		id: "vh-khao-le-hoang-sa-medium",
		theme: "Văn hóa",
		topic: "Lễ Khao lề thế lính Hoàng Sa",
		imageUrl: "/questions/vh-khao-le-hoang-sa.png",
		difficulty: "medium",
		question:
			"Lễ Khao lề thế lính Hoàng Sa tổ chức chính lễ vào ngày nào theo âm lịch?",
		answer: "Ngày 16 tháng 3 âm lịch.",
		explanation:
			"Hàng năm vào ngày 16 tháng 3 âm lịch, người dân Lý Sơn long trọng tổ chức chính lễ Khao lề thế lính Hoàng Sa.",
	},
	{
		id: "vh-khao-le-hoang-sa-hard",
		theme: "Văn hóa",
		topic: "Lễ Khao lề thế lính Hoàng Sa",
		imageUrl: "/questions/vh-khao-le-hoang-sa.png",
		difficulty: "hard",
		question:
			"Theo quan niệm dân gian, hình nhân thế mạng trong lễ Khao lề thế lính Hoàng Sa mang ý nghĩa gì?",
		answer:
			"Tượng trưng cho việc gánh chịu tai ương thay cho người lính, gửi gắm mong ước họ được bình an khi làm nhiệm vụ trên biển.",
		explanation:
			"Nghi thức thả thuyền câu và hình nhân thế mạng thể hiện tấm lòng của hậu phương cầu mong bình an cho người lính vượt sóng gió ra Hoàng Sa.",
	},

	// 2. Nghệ thuật trình diễn chiêng ba của người Hrê
	{
		id: "vh-chieng-ba-hre-easy",
		theme: "Văn hóa",
		topic: "Nghệ thuật trình diễn chiêng ba của người Hrê",
		imageUrl: "/questions/vh-chieng-ba-hre.png",
		difficulty: "easy",
		question:
			"Dàn chiêng ba truyền thống của người Hrê gồm bao nhiêu chiếc chiêng?",
		answer: "Ba chiếc chiêng.",
		explanation:
			"Bộ chiêng ba gồm ba chiếc chiêng có kích thước và cao độ khác nhau hòa âm tạo nên nét nhạc đặc trưng của người Hrê.",
	},
	{
		id: "vh-chieng-ba-hre-medium",
		theme: "Văn hóa",
		topic: "Nghệ thuật trình diễn chiêng ba của người Hrê",
		imageUrl: "/questions/vh-chieng-ba-hre.png",
		difficulty: "medium",
		question:
			"Trong bộ chiêng ba của người Hrê, chiếc chiêng nào đảm nhiệm vai trò giữ nhịp khi trình diễn?",
		answer: "Chinh Tum (chiêng mẹ).",
		explanation:
			"Chinh Tum giữ nhịp, trong khi chinh Vông và chinh Túc phối hợp tạo nên giai điệu. Ba chiếc chiêng có kích cỡ và cách diễn tấu khác nhau, tạo nên sự hòa phối đặc trưng của nghệ thuật chiêng ba.",
	},
	{
		id: "vh-chieng-ba-hre-hard",
		theme: "Văn hóa",
		topic: "Nghệ thuật trình diễn chiêng ba của người Hrê",
		imageUrl: "/questions/vh-chieng-ba-hre.png",
		difficulty: "hard",
		question:
			"Nghệ thuật trình diễn chiêng ba của người Hrê thường gắn liền với những dịp sinh hoạt văn hóa nào trong cộng đồng?",
		answer:
			"Các lễ hội, nghi lễ truyền thống và sinh hoạt cộng đồng của người Hrê.",
		explanation:
			"Tiếng chiêng ba luôn vang lên trong lễ mừng lúa mới, lễ cưới hỏi và các dịp hội tụ cộng đồng của đồng bào Hrê.",
	},

	// 3. Nghề dệt thổ cẩm Làng Teng (dân tộc Hrê)
	{
		id: "vh-tho-cam-lang-teng-easy",
		theme: "Văn hóa",
		topic: "Nghề dệt thổ cẩm Làng Teng (dân tộc Hrê)",
		imageUrl: "/questions/vh-tho-cam-lang-teng.png",
		difficulty: "easy",
		question:
			"Không phải họa sĩ cầm màu, Mà từng sợi chỉ kết nhau thành hình. Đỏ, đen đan dệt lung linh, Áo quần truyền thống đẹp xinh sắc màu. Đố ai biết nghề gì khéo tay?",
		answer: "Nghề dệt thổ cẩm Làng Teng.",
		explanation:
			"Nghề dệt thổ cẩm Làng Teng ở xã Ba Thành, huyện Ba Tơ là di sản văn hóa phi vật thể quốc gia của đồng bào Hrê.",
	},
	{
		id: "vh-tho-cam-lang-teng-medium",
		theme: "Văn hóa",
		topic: "Nghề dệt thổ cẩm Làng Teng (dân tộc Hrê)",
		imageUrl: "/questions/vh-tho-cam-lang-teng.png",
		difficulty: "medium",
		question:
			"Trước đây, nguyên liệu chính được người Hrê sử dụng để dệt nên những tấm thổ cẩm Làng Teng là loại sợi nào?",
		answer: "Sợi bông.",
		explanation:
			"Người Hrê trồng bông, kéo sợi và nhuộm màu tự nhiên để dệt nên những tấm thổ cẩm Làng Teng bền đẹp.",
	},
	{
		id: "vh-tho-cam-lang-teng-hard",
		theme: "Văn hóa",
		topic: "Nghề dệt thổ cẩm Làng Teng (dân tộc Hrê)",
		imageUrl: "/questions/vh-tho-cam-lang-teng.png",
		difficulty: "hard",
		question:
			"Những hoa văn trên thổ cẩm Làng Teng thường lấy cảm hứng từ những hình ảnh nào trong cuộc sống của người Hrê?",
		answer:
			"Núi rừng, dòng sông, chim muông, hoa lá và các hoạt động sinh hoạt truyền thống.",
		explanation:
			"Người Hrê đưa những hình ảnh quen thuộc đó lên thổ cẩm để thể hiện sự gắn bó giữa con người với thiên nhiên và bản làng.",
	},

	// 4. Nghề làm gốm cổ Mỹ Thiện
	{
		id: "vh-gom-my-thien-easy",
		theme: "Văn hóa",
		topic: "Nghề làm gốm cổ Mỹ Thiện",
		imageUrl: "/questions/vh-gom-my-thien.jpeg",
		difficulty: "easy",
		question:
			"Châu Ổ có một làng nghề, Nặn nên bao vật say mê lòng người. Mỹ Thiện tên gọi thân thương, Thuộc vùng đất nào quê hương Quảng Ngãi?",
		answer: "Thôn Mỹ Thiện, xã Bình Sơn, tỉnh Quảng Ngãi.",
		explanation:
			"Làng gốm cổ Mỹ Thiện nằm ven sông Trà Bồng tại khu vực thị trấn Châu Ổ, huyện Bình Sơn, tỉnh Quảng Ngãi.",
	},
	{
		id: "vh-gom-my-thien-medium",
		theme: "Văn hóa",
		topic: "Nghề làm gốm cổ Mỹ Thiện",
		imageUrl: "/questions/vh-gom-my-thien.jpeg",
		difficulty: "medium",
		question:
			"Kỹ thuật trang trí hoa văn nổi bật, tạo nên dấu ấn riêng cho nhiều sản phẩm gốm Mỹ Thiện là gì?",
		answer: "Kỹ thuật đắp nổi hoa văn trên bề mặt sản phẩm.",
		explanation:
			"Nghệ nhân gốm Mỹ Thiện nổi tiếng với kỹ thuật đắp nổi họa tiết rồng, hoa lá sinh động kết hợp tráng men truyền thống.",
	},
	{
		id: "vh-gom-my-thien-hard",
		theme: "Văn hóa",
		topic: "Nghề làm gốm cổ Mỹ Thiện",
		imageUrl: "/questions/vh-gom-my-thien.jpeg",
		difficulty: "hard",
		question:
			"Trong các hoa văn trang trí trên gốm Mỹ Thiện, hình tượng nào gắn với quan niệm dân gian về sự đủ đầy, thịnh vượng?",
		answer: "Hình tượng con chuột.",
		explanation:
			"Theo quan niệm dân gian, hình tượng con chuột gắn với sự sinh sôi và no đủ nên thường được đắp nổi trên đồ gốm Mỹ Thiện.",
	},

	// 5. Tục chôn người chết trong chum - Văn hóa Sa Huỳnh
	{
		id: "vh-mo-chum-sa-huynh-easy",
		theme: "Văn hóa",
		topic: "Tục chôn người chết trong chum - Văn hóa Sa Huỳnh",
		imageUrl: "/questions/vh-mo-chum-sa-huynh.jpeg",
		difficulty: "easy",
		question:
			"Hình thức mai táng đặc trưng nhất được tìm thấy tại các di tích văn hóa Sa Huỳnh là gì?",
		answer: "Mai táng bằng chum gốm (mộ chum).",
		explanation:
			"Mộ chum gốm là hình thức mai táng tiêu biểu nhất, tạo nên dấu ấn đặc trưng của Văn hóa Sa Huỳnh.",
	},
	{
		id: "vh-mo-chum-sa-huynh-medium",
		theme: "Văn hóa",
		topic: "Tục chôn người chết trong chum - Văn hóa Sa Huỳnh",
		imageUrl: "/questions/vh-mo-chum-sa-huynh.jpeg",
		difficulty: "medium",
		question:
			"Từ đất sét qua bàn tay, Nặn thành chum quý, tháng ngày còn lưu. Nung qua lửa đỏ bền lâu, Đố bạn vật liệu làm chum là gì?",
		answer: "Đất sét.",
		explanation:
			"Những chiếc chum mai táng của cư dân Sa Huỳnh được nặn thủ công từ đất sét rồi nung chín qua lửa để tồn tại hàng nghìn năm.",
	},
	{
		id: "vh-mo-chum-sa-huynh-hard",
		theme: "Văn hóa",
		topic: "Tục chôn người chết trong chum - Văn hóa Sa Huỳnh",
		imageUrl: "/questions/vh-mo-chum-sa-huynh.jpeg",
		difficulty: "hard",
		question:
			"Không chỉ có những chum gốm, Trong mộ còn có những gì đi theo? Khuyên tai, hạt chuỗi, đồ đồng, Giúp ta hiểu thêm người xưa thuở nào. Đố bạn đó là những hiện vật gì?",
		answer: "Đồ tùy táng.",
		explanation:
			"Đồ tùy táng là những vật được chôn cùng người đã mất như khuyên tai, hạt chuỗi hay đồ đồng, giúp hậu thế hiểu thêm về đời sống của người xưa.",
	},

	// 6. Nghệ thuật múa Cà Đáo của dân tộc Co
	{
		id: "vh-mua-ca-dao-easy",
		theme: "Văn hóa",
		topic: "Nghệ thuật múa Cà Đáo của dân tộc Co",
		imageUrl: "/questions/vh-mua-ca-dao.png",
		difficulty: "easy",
		question:
			"Chiêng ngân vang vọng núi rừng, Chân xoay nhịp bước, tay nâng dịu dàng. Điệu múa dân tộc Co mang tên gì?",
		answer: "Múa Cà đáo.",
		explanation:
			"Múa Cà đáo là điệu múa dân gian đặc sắc gắn với tiếng chiêng và các lễ hội truyền thống của đồng bào dân tộc Co.",
	},
	{
		id: "vh-mua-ca-dao-medium",
		theme: "Văn hóa",
		topic: "Nghệ thuật múa Cà Đáo của dân tộc Co",
		imageUrl: "/questions/vh-mua-ca-dao.png",
		difficulty: "medium",
		question:
			"Cà đáo Đường Nước nhẹ nhàng, Cà đáo Đường Rừng rộn ràng, mạnh mẽ. Hai điệu múa ấy khác nhau thế nào?",
		answer:
			"Cà Đáo Đường Nước có động tác nhẹ nhàng, chậm rãi, khoan thai; Cà Đáo Đường Rừng có động tác nhanh nhẹn, dứt khoát, tiết tấu sôi nổi.",
		explanation:
			"Sự đối lập giữa nhịp điệu khoan thai của Cà đáo Đường Nước và tiết tấu sôi nổi của Cà đáo Đường Rừng thể hiện đời sống gắn bó với sông suối và núi rừng của người Co.",
	},
	{
		id: "vh-mua-ca-dao-hard",
		theme: "Văn hóa",
		topic: "Nghệ thuật múa Cà Đáo của dân tộc Co",
		imageUrl: "/questions/vh-mua-ca-dao.png",
		difficulty: "hard",
		question:
			"Tay đưa nhịp nhàng, chân bám đất, Người Co gửi gắm ước vọng gì qua điệu múa?",
		answer:
			"Ước vọng mưa thuận gió hòa, mùa màng tươi tốt, cuộc sống bình yên, no ấm.",
		explanation:
			"Điệu múa Cà đáo chuyển tải niềm biết ơn thần linh và ước vọng về mùa màng bội thu, bản làng bình yên của người Co.",
	},

	// 7. Nghệ thuật bài chòi, hát sắc bùa
	{
		id: "vh-bai-choi-sac-bua-easy",
		theme: "Văn hóa",
		topic: "Nghệ thuật bài chòi, hát sắc bùa",
		imageUrl: "/questions/vh-bai-choi.jpeg",
		difficulty: "easy",
		question:
			"Có chòi, có thẻ, có người hô vang, Người nghe hồi hộp, người mang tiếng cười. Tiếng đàn, câu hát gọi mời, Trò chơi dân dã, rộn vui xóm làng. Đố ai biết nghệ thuật hát gì?",
		answer: "Nghệ thuật bài chòi.",
		explanation:
			"Bài chòi là loại hình nghệ thuật dân gian kết hợp trò chơi đánh thẻ, âm nhạc và câu hát hô thai vui nhộn mỗi dịp xuân về.",
	},
	{
		id: "vh-bai-choi-sac-bua-medium",
		theme: "Văn hóa",
		topic: "Nghệ thuật bài chòi, hát sắc bùa",
		imageUrl: "/questions/vh-hat-sac-bua.jpeg",
		difficulty: "medium",
		question:
			"Đầu xuân rộn rã tiếng đàn, Từng nhà ghé chúc bình an, phát tài. Cùng nhau lập một phường hát, Đó là phường hát mang tên gì?",
		answer: "Phường hát sắc bùa.",
		explanation:
			"Đây là nhóm người thực hiện những bài hát, lời chúc mang ý nghĩa cầu mong gia đình gặp nhiều may mắn, bình an và sung túc trong năm mới.",
	},
	{
		id: "vh-bai-choi-sac-bua-hard",
		theme: "Văn hóa",
		topic: "Nghệ thuật bài chòi, hát sắc bùa",
		imageUrl: "/questions/vh-bai-choi.jpeg",
		difficulty: "hard",
		question:
			"Nghệ thuật bài chòi Trung Bộ được UNESCO ghi danh vào Danh sách Di sản văn hóa phi vật thể đại diện của nhân loại vào năm nào?",
		answer: "Năm 2017.",
		explanation:
			"Ngày 7/12/2017, UNESCO chính thức ghi danh Nghệ thuật Bài Chòi Trung Bộ Việt Nam, ghi nhận giá trị của loại hình kết hợp âm nhạc, thơ ca, diễn xuất và trò chơi dân gian.",
	},

	// 8. Tín ngưỡng thờ cúng cá Ông (tục thờ cá voi)
	{
		id: "vh-ca-ong-easy",
		theme: "Văn hóa",
		topic: "Tín ngưỡng thờ cúng cá Ông (tục thờ cá voi)",
		imageUrl: "/questions/vh-ca-ong.png",
		difficulty: "easy",
		question:
			"Thân hình khổng lồ giữa khơi, Ngư dân kính trọng, gọi lời thân thương. Chẳng phải thần biển trên tường, Mà là loài vật được thương, được thờ. Đố ai biết được tên loài cá chi?",
		answer: "Cá voi (Cá Ông).",
		explanation:
			"Cá Ông là cách gọi thể hiện sự kính trọng của ngư dân dành cho cá voi. Trong quan niệm dân gian, cá Ông là loài vật linh thiêng, thường cứu giúp người đi biển khi gặp nạn.",
	},
	{
		id: "vh-ca-ong-medium",
		theme: "Văn hóa",
		topic: "Tín ngưỡng thờ cúng cá Ông (tục thờ cá voi)",
		imageUrl: "/questions/vh-ca-ong.png",
		difficulty: "medium",
		question:
			"Theo quan niệm dân gian của ngư dân vùng biển, cá Ông được xem là vị thần bảo hộ, che chở cho những ai?",
		answer: "Ngư dân và những người đi biển.",
		explanation:
			"Ngư dân tin rằng cá Ông có thể cứu giúp người gặp nạn, phù hộ cho những chuyến ra khơi được bình an. Tín ngưỡng này thể hiện niềm tin và sự gắn bó sâu sắc của cư dân với biển cả.",
	},
	{
		id: "vh-ca-ong-hard",
		theme: "Văn hóa",
		topic: "Tín ngưỡng thờ cúng cá Ông (tục thờ cá voi)",
		imageUrl: "/questions/vh-ca-ong.png",
		difficulty: "hard",
		question:
			"Ở nhiều làng biển Quảng Ngãi, nơi thờ tự cá Ông thường được gọi bằng tên gì?",
		answer: "Lăng Ông (lăng thờ cá Ông).",
		explanation:
			"Lăng Ông là nơi cư dân vùng biển thờ phụng cá Ông, thể hiện lòng biết ơn và niềm tin vào sự che chở của vị thần biển. Tùy địa phương, nơi thờ tự còn có thể được gọi là lăng dinh Ông.",
	},

	// 9. Văn hóa kiến trúc cổ Trường Lũy
	{
		id: "vh-truong-luy-easy",
		theme: "Văn hóa",
		topic: "Văn hóa kiến trúc cổ Trường Lũy",
		imageUrl: "/questions/vh-truong-luy.jpeg",
		difficulty: "easy",
		question:
			"Năm 1819, việc đắp thêm Trường Lũy được ghi nhận dưới triều vua nào?",
		answer: "Vua Gia Long.",
		explanation:
			"Năm 1819 dưới triều vua Gia Long, Tả quân Lê Văn Duyệt được giao chỉ huy việc tu bổ và đắp dài thêm tuyến Trường Lũy Quảng Ngãi.",
	},
	{
		id: "vh-truong-luy-medium",
		theme: "Văn hóa",
		topic: "Văn hóa kiến trúc cổ Trường Lũy",
		imageUrl: "/questions/vh-truong-luy.jpeg",
		difficulty: "medium",
		question: "Trường Lũy được xây dựng chủ yếu bằng những vật liệu nào?",
		answer: "Đá và đất.",
		explanation:
			"Trường Lũy Quảng Ngãi dài hơn trăm cây số được xây đắp khéo léo từ đá và đất tự nhiên dọc theo địa hình vùng giáp ranh.",
	},
	{
		id: "vh-truong-luy-hard",
		theme: "Văn hóa",
		topic: "Văn hóa kiến trúc cổ Trường Lũy",
		imageUrl: "/questions/vh-truong-luy.jpeg",
		difficulty: "hard",
		question:
			"Ngoài chức năng phòng thủ, Trường Lũy còn góp phần quản lý hoạt động nào giữa miền núi và đồng bằng?",
		answer: "Hoạt động đi lại và trao đổi hàng hóa.",
		explanation:
			"Trường Lũy vừa là công trình phòng thủ an ninh, vừa đóng vai trò kiểm soát giao thương và đi lại giữa cư dân miền núi và đồng bằng.",
	},
];
