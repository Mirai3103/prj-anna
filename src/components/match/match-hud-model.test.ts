import { describe, expect, it } from "vitest";
import type { MatchState } from "#/game/types";
import { buildMatchHudView, formatMatchTimer } from "./match-hud-model";

const BASE_TIME = Date.UTC(2026, 5, 1, 10, 0, 0);

function makeMatch(overrides: Partial<MatchState> = {}): MatchState {
	return {
		status: "active",
		startingCash: 10,
		durationMinutes: 20,
		elapsedMs: 0,
		timerRunning: true,
		timerStartedAt: BASE_TIME,
		createdAt: BASE_TIME,
		finishedAt: null,
		players: [
			{
				name: "Minh",
				tile: 4,
				cash: 12,
				debt: 0,
				bankrupt: false,
				inSchool: false,
				challengeStreak: 2,
				supportCards: [],
				stuckCard: null,
			},
			{
				name: "Lan Anh",
				tile: 10,
				cash: 6,
				debt: 3,
				bankrupt: false,
				inSchool: true,
				challengeStreak: 0,
				supportCards: [
					{
						id: "sup-escape",
						name: "Thẻ Ra Trường Miễn Phí",
						effect: "free_school_escape",
					},
				],
				stuckCard: null,
			},
		],
		properties: { "1": "Minh", "4": "Minh", "5": "Lan Anh" },
		activeSteal: null,
		qaHistory: [],
		rankings: null,
		...overrides,
	};
}

describe("formatMatchTimer", () => {
	it("định dạng đếm ngược chính xác theo giây còn lại và làm tròn lên cho phần lẻ giây", () => {
		const match = makeMatch({ durationMinutes: 20, timerStartedAt: BASE_TIME });

		const atStart = formatMatchTimer(match, BASE_TIME);
		expect(atStart.display).toBe("20:00");
		expect(atStart.statusLabel).toBe("Đang chạy");
		expect(atStart.isRunning).toBe(true);
		expect(atStart.isExpired).toBe(false);
		expect(atStart.isLowTime).toBe(false);
		expect(atStart.canToggle).toBe(true);

		// Trôi qua 200ms → còn 19:59.8, làm tròn lên vẫn hiển thị 20:00 cho đến hết giây đầu.
		expect(formatMatchTimer(match, BASE_TIME + 200).display).toBe("20:00");
		// Trôi qua 1.2s → còn 19:58.8 → hiển thị 19:59.
		expect(formatMatchTimer(match, BASE_TIME + 1_200).display).toBe("19:59");
	});

	it("đánh dấu sắp hết giờ trong 2 phút cuối và báo Hết giờ khi về 00:00", () => {
		const match = makeMatch({ durationMinutes: 20, timerStartedAt: BASE_TIME });

		const low = formatMatchTimer(match, BASE_TIME + 18 * 60_000 + 30_000);
		expect(low.display).toBe("01:30");
		expect(low.isLowTime).toBe(true);
		expect(low.isExpired).toBe(false);
		expect(low.canToggle).toBe(true);

		const expired = formatMatchTimer(match, BASE_TIME + 20 * 60_000 + 5_000);
		expect(expired.display).toBe("00:00");
		expect(expired.statusLabel).toBe("Hết giờ");
		expect(expired.isExpired).toBe(true);
		expect(expired.isLowTime).toBe(false);
		expect(expired.canToggle).toBe(false);
	});

	it("hiển thị trạng thái Tạm dừng khi đồng hồ đang dừng", () => {
		const match = makeMatch({
			durationMinutes: 15,
			elapsedMs: 5 * 60_000 + 15_000,
			timerRunning: false,
			timerStartedAt: null,
		});

		const view = formatMatchTimer(match, BASE_TIME + 999_999);
		expect(view.display).toBe("09:45");
		expect(view.statusLabel).toBe("Tạm dừng");
		expect(view.isRunning).toBe(false);
		expect(view.canToggle).toBe(true);
	});

	it("hiển thị thời gian đã chạy cho Ván chơi không giới hạn (kể cả trên 1 giờ)", () => {
		const match = makeMatch({
			durationMinutes: null,
			elapsedMs: 3_665_000, // 1 giờ 1 phút 5 giây
			timerRunning: false,
			timerStartedAt: null,
		});

		const view = formatMatchTimer(match, BASE_TIME);
		expect(view.display).toBe("1:01:05");
		expect(view.statusLabel).toBe("Tạm dừng · Không giới hạn");
		expect(view.isUnlimited).toBe(true);
		expect(view.isExpired).toBe(false);
		expect(view.canToggle).toBe(true);

		const running = formatMatchTimer(
			makeMatch({
				durationMinutes: null,
				elapsedMs: 65_000,
				timerRunning: true,
				timerStartedAt: BASE_TIME,
			}),
			BASE_TIME + 10_000,
		);
		expect(running.display).toBe("01:15");
		expect(running.statusLabel).toBe("Không giới hạn");
	});

	it("tắt nút điều khiển khi Ván chơi đã kết thúc", () => {
		const match = makeMatch({
			status: "finished",
			elapsedMs: 12 * 60_000,
			timerRunning: false,
			timerStartedAt: null,
			finishedAt: BASE_TIME + 12 * 60_000,
		});

		const view = formatMatchTimer(match, BASE_TIME + 15 * 60_000);
		expect(view.display).toBe("08:00");
		expect(view.statusLabel).toBe("Đã kết thúc");
		expect(view.canToggle).toBe(false);
	});
});

describe("buildMatchHudView", () => {
	it("tổng hợp chính xác tên ô bàn cờ, số nhà, thẻ bị kẹt và cơ hội cướp đang mở", () => {
		const match = makeMatch({
			players: [
				{
					name: "Minh",
					tile: 4,
					cash: 12,
					debt: 0,
					bankrupt: false,
					inSchool: false,
					challengeStreak: 3,
					supportCards: [],
					stuckCard: { tile: 4, failedDifficulties: ["easy", "medium"] },
				},
				{
					name: "Lan Anh",
					tile: 10,
					cash: 6,
					debt: 7,
					bankrupt: false,
					inSchool: true,
					challengeStreak: 0,
					supportCards: [
						{
							id: "sup-escape",
							name: "Thẻ Ra Trường Miễn Phí",
							effect: "free_school_escape",
						},
						{
							id: "sup-escape",
							name: "Thẻ Ra Trường Miễn Phí",
							effect: "free_school_escape",
						},
					],
					stuckCard: null,
				},
			],
			activeSteal: {
				tile: 4,
				difficulty: "medium",
				question: "Cây cầu dây văng ở Quảng Ngãi tên gì?",
				originalPlayer: "Minh",
				reward: 2,
				status: "open",
				stealer: null,
			},
		});

		const hud = buildMatchHudView(match, BASE_TIME + 60_000);
		expect(hud.ownedHouseCount).toBe(3);
		expect(hud.totalHouses).toBe(27);
		expect(hud.challengeStreakTarget).toBe(5);

		expect(hud.players[0]).toMatchObject({
			name: "Minh",
			tile: 4,
			tileName: "Chùa Thiên Ấn",
			houses: 2,
			isHighDebt: false,
			challengeStreak: 3,
			stuckCard: {
				tile: 4,
				tileName: "Chùa Thiên Ấn",
				failedLabels: ["Dễ", "Vừa"],
				remainingLabels: ["Khó"],
			},
		});
		expect(hud.players[1]).toMatchObject({
			name: "Lan Anh",
			tile: 10,
			tileName: "Trường học",
			houses: 1,
			inSchool: true,
			debt: 7,
			isHighDebt: true,
			supportCards: [
				{
					key: "free_school_escape:Thẻ Ra Trường Miễn Phí",
					name: "Thẻ Ra Trường Miễn Phí",
					count: 2,
				},
			],
		});
		expect(hud.activeSteal).toMatchObject({
			tile: 4,
			tileName: "Chùa Thiên Ấn",
			difficultyLabel: "Vừa",
			reward: 2,
			originalPlayer: "Minh",
		});
	});

	it("ẩn thông báo cướp câu hỏi khi cơ hội cướp đã được giải quyết", () => {
		const match = makeMatch({
			activeSteal: {
				tile: 4,
				difficulty: "easy",
				question: "Câu hỏi mẫu?",
				originalPlayer: "Minh",
				reward: 1,
				status: "resolved",
				stealer: "Lan Anh",
			},
		});

		const hud = buildMatchHudView(match, BASE_TIME);
		expect(hud.activeSteal).toBeNull();
	});

	it("hiển thị bảng xếp hạng chính thức khi Ván chơi kết thúc và tự suy luận nếu chưa có rankings", () => {
		const explicitRankings = [
			{
				rank: 1,
				name: "Minh",
				houses: 2,
				cash: 12,
				debt: 0,
				propertyValue: 11,
				netWorth: 23,
				bankrupt: false,
			},
			{
				rank: 2,
				name: "Lan Anh",
				houses: 1,
				cash: 6,
				debt: 3,
				propertyValue: 6,
				netWorth: 9,
				bankrupt: false,
			},
		];
		const withExplicit = buildMatchHudView(
			makeMatch({
				status: "finished",
				timerRunning: false,
				timerStartedAt: null,
				rankings: explicitRankings,
			}),
			BASE_TIME,
		);
		expect(withExplicit.rankings).toEqual(explicitRankings);

		// Nếu Ván chơi kết thúc nhưng rankings tạm để null, HUD vẫn tính đúng theo luật (số nhà → tài sản ròng).
		const fallback = buildMatchHudView(
			makeMatch({
				status: "finished",
				timerRunning: false,
				timerStartedAt: null,
				rankings: null,
				players: [
					{
						name: "Lan Anh",
						tile: 5,
						cash: 15,
						debt: 0,
						bankrupt: false,
						inSchool: false,
						challengeStreak: 0,
						supportCards: [],
						stuckCard: null,
					},
					{
						name: "Minh",
						tile: 4,
						cash: 13,
						debt: 2,
						bankrupt: false,
						inSchool: false,
						challengeStreak: 0,
						supportCards: [],
						stuckCard: null,
					},
				],
				// Cả hai đều có 1 nhà: Lan Anh (Ô 9 giá 5) netWorth = 15 + 5 - 0 = 20; Minh (Ô 1 giá 10) netWorth = 13 + 10 - 2 = 21.
				properties: { "9": "Lan Anh", "1": "Minh" },
			}),
			BASE_TIME,
		);
		expect(fallback.rankings).toEqual([
			{
				rank: 1,
				name: "Minh",
				houses: 1,
				cash: 13,
				debt: 2,
				propertyValue: 10,
				netWorth: 21,
				bankrupt: false,
			},
			{
				rank: 2,
				name: "Lan Anh",
				houses: 1,
				cash: 15,
				debt: 0,
				propertyValue: 5,
				netWorth: 20,
				bankrupt: false,
			},
		]);

		// Trường hợp hòa cả số nhà lẫn tài sản ròng dùng chung computeMatchRankings (đồng hạng 1, 1, 3).
		const tiedFallback = buildMatchHudView(
			makeMatch({
				status: "finished",
				timerRunning: false,
				timerStartedAt: null,
				rankings: null,
				players: [
					{
						name: "Minh",
						tile: 4,
						cash: 10,
						debt: 0,
						bankrupt: false,
						inSchool: false,
						challengeStreak: 0,
						supportCards: [],
						stuckCard: null,
					},
					{
						name: "Vy",
						tile: 5,
						cash: 12,
						debt: 2,
						bankrupt: false,
						inSchool: false,
						challengeStreak: 0,
						supportCards: [],
						stuckCard: null,
					},
					{
						name: "Hùng",
						tile: 1,
						cash: 5,
						debt: 0,
						bankrupt: false,
						inSchool: false,
						challengeStreak: 0,
						supportCards: [],
						stuckCard: null,
					},
				],
				properties: { "4": "Minh", "7": "Vy", "9": "Hùng" },
			}),
			BASE_TIME,
		);
		expect(tiedFallback.rankings?.map((r) => [r.rank, r.name])).toEqual([
			[1, "Minh"],
			[1, "Vy"],
			[3, "Hùng"],
		]);
	});
});
