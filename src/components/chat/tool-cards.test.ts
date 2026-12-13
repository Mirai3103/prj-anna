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
});
