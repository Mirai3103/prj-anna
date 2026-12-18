import { describe, expect, it } from "vitest";
import { activeStealKey } from "#/components/match/steal-countdown";
import { buildStealExpiredAnnouncement } from "./steal-announcement";

describe("buildStealExpiredAnnouncement", () => {
	it("ghép câu công bố đáp án kèm giải thích bằng tiếng Việt thuần văn nói", () => {
		const text = buildStealExpiredAnnouncement({
			answer: "Con don",
			explanation: "Con don sống ở vùng nước lợ sông Trà và sông Vệ",
			language: "vi",
			random: () => 0,
		});
		expect(text).toBe(
			"Hết năm giây cướp câu hỏi rồi nha! Đáp án đúng là Con don. Con don sống ở vùng nước lợ sông Trà và sông Vệ. Mời người chơi tiếp theo tung xúc xắc đi tiếp nhé!",
		);
	});

	it("trả câu gọn khi không có đáp án lưu sẵn (thẻ giấy tự do)", () => {
		const text = buildStealExpiredAnnouncement({
			answer: null,
			explanation: null,
			language: "vi",
			random: () => 0.4,
		});
		expect(text).toContain("Hết giờ mất rồi cả bàn ơi!");
		expect(text).toContain("Chưa ai giành được điểm câu này");
	});

	it("hỗ trợ tiếng Anh khi cuộc trò chuyện khóa ngôn ngữ en", () => {
		const text = buildStealExpiredAnnouncement({
			answer: "Bana people.",
			explanation: null,
			language: "en",
			random: () => 0,
		});
		expect(text).toContain("The right answer is Bana people.");
	});
});

describe("activeStealKey", () => {
	it("trả về null khi không mở cướp và đổi khóa khi attempt tăng", () => {
		expect(activeStealKey(null)).toBeNull();
		expect(
			activeStealKey({
				id: "qa-1",
				tile: 1,
				difficulty: "easy",
				question: "Q",
				originalPlayer: "Minh",
				reward: 1,
				status: "resolved",
				stealer: "Vy",
				attempt: 1,
			}),
		).toBeNull();
		expect(
			activeStealKey({
				id: "qa-1",
				tile: 1,
				difficulty: "easy",
				question: "Q",
				originalPlayer: "Minh",
				reward: 1,
				status: "open",
				stealer: null,
				attempt: 1,
			}),
		).toBe("qa-1:1");
		expect(
			activeStealKey({
				id: "qa-1",
				tile: 1,
				difficulty: "easy",
				question: "Q",
				originalPlayer: "Minh",
				reward: 1,
				status: "open",
				stealer: null,
				attempt: 2,
			}),
		).toBe("qa-1:2");
	});
});
