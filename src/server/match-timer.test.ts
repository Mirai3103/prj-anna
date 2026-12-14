import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import {
	computeEffectiveElapsedMs,
	computeRemainingMs,
} from "#/game/match-helpers";
import { loadMatch, saveMatch } from "./match-engine";
import {
	readAll,
	setupBackend,
	textStream,
	toolCallStream,
} from "./test-helpers";

/** Tạo một đồng hồ điều khiển được theo mốc thời gian cụ thể để test độ bền đồng hồ Ván chơi. */
function controllableClock(initialMs = Date.UTC(2026, 5, 1, 9, 0, 0)) {
	let currentMs = initialMs;
	return {
		now: () => new Date(currentMs),
		advance(deltaMs: number) {
			currentMs += deltaMs;
		},
		set(ms: number) {
			currentMs = ms;
		},
		current: () => currentMs,
	};
}

/** Mở một Cuộc trò chuyện và khởi tạo Ván chơi qua tool `start_match` của Quản trò. */
async function startMatchViaChat(
	options: { players?: string[]; durationMinutes?: number | null } = {},
) {
	const clock = controllableClock();
	const model = new MockLanguageModelV4({
		doStream: [
			{
				stream: toolCallStream("c-start", "start_match", {
					players: options.players ?? ["Minh", "Lan Anh"],
					...(options.durationMinutes !== undefined
						? { durationMinutes: options.durationMinutes }
						: {}),
				}),
			},
			{ stream: textStream("Ván chơi bắt đầu nha!") },
		],
	});
	const { backend, db } = setupBackend(model, { now: clock.now });
	const conversation = await backend.createConversation();
	await readAll(
		await backend.sendMessage(conversation.id, {
			id: "u-start",
			text: "Bắt đầu ván mới",
		}),
	);
	return { backend, db, clock, conversationId: conversation.id };
}

describe("đồng hồ Ván chơi qua seam Backend", () => {
	it("trả về null khi tạm dừng hoặc tiếp tục trên Cuộc trò chuyện chưa có Ván chơi", async () => {
		const clock = controllableClock();
		const { backend } = setupBackend(
			new MockLanguageModelV4({ doStream: [] }),
			{
				now: clock.now,
			},
		);
		const conversation = await backend.createConversation();

		expect(await backend.pauseMatchTimer(conversation.id)).toBeNull();
		expect(await backend.resumeMatchTimer(conversation.id)).toBeNull();
		expect(await backend.pauseMatchTimer("khong-ton-tai")).toBeNull();
	});

	it("tạm dừng đồng hồ sẽ cộng dồn chính xác thời gian đã trôi qua và giữ nguyên sau khi tải lại", async () => {
		const { backend, clock, conversationId } = await startMatchViaChat({
			durationMinutes: 20,
		});

		clock.advance(5 * 60_000); // trôi qua 5 phút
		const paused = await backend.pauseMatchTimer(conversationId);

		expect(paused).not.toBeNull();
		expect(paused?.timerRunning).toBe(false);
		expect(paused?.timerStartedAt).toBeNull();
		expect(paused?.elapsedMs).toBe(5 * 60_000);

		// Chờ thêm 10 phút trong lúc đang tạm dừng — đồng hồ không bị trôi thêm.
		clock.advance(10 * 60_000);
		const reloaded = await backend.getConversation(conversationId);
		expect(reloaded?.match?.timerRunning).toBe(false);
		expect(reloaded?.match?.elapsedMs).toBe(5 * 60_000);
		expect(
			reloaded?.match
				? computeRemainingMs(reloaded.match, clock.current())
				: null,
		).toBe(15 * 60_000);
	});

	it("tiếp tục và tạm dừng nhiều lượt cộng dồn chính xác tổng thời gian đã chạy", async () => {
		const { backend, clock, conversationId } = await startMatchViaChat({
			durationMinutes: 20,
		});

		// Chặng 1: chạy 3 phút 30 giây rồi tạm dừng.
		clock.advance(210_000);
		await backend.pauseMatchTimer(conversationId);

		// Nghỉ giữa hiệp 7 phút (không được tính vào đồng hồ).
		clock.advance(420_000);

		// Chặng 2: tiếp tục chạy 4 phút 15 giây rồi tạm dừng lần nữa.
		const resumed = await backend.resumeMatchTimer(conversationId);
		expect(resumed?.timerRunning).toBe(true);
		expect(resumed?.timerStartedAt).toBe(clock.current());
		expect(resumed?.elapsedMs).toBe(210_000);

		clock.advance(255_000);
		const pausedAgain = await backend.pauseMatchTimer(conversationId);
		expect(pausedAgain?.timerRunning).toBe(false);
		expect(pausedAgain?.elapsedMs).toBe(465_000);

		// Tải lại sau khi đóng/mở trang: còn đúng 20 phút - 7 phút 45 giây = 12 phút 15 giây.
		clock.advance(600_000);
		const reloaded = await backend.getConversation(conversationId);
		expect(reloaded?.match?.elapsedMs).toBe(465_000);
		expect(
			reloaded?.match
				? computeRemainingMs(reloaded.match, clock.current())
				: null,
		).toBe(735_000);
	});

	it("gọi tạm dừng hoặc tiếp tục lặp lại có tính lũy đẳng và không làm lệch giờ", async () => {
		const { backend, clock, conversationId } = await startMatchViaChat({
			durationMinutes: 15,
		});
		const started = await backend.getConversation(conversationId);
		const initialStartedAt = started?.match?.timerStartedAt;

		// Gọi tiếp tục khi đồng hồ đang chạy sẵn không được đặt lại mốc bắt đầu.
		clock.advance(90_000);
		const stillRunning = await backend.resumeMatchTimer(conversationId);
		expect(stillRunning?.timerRunning).toBe(true);
		expect(stillRunning?.timerStartedAt).toBe(initialStartedAt);
		expect(stillRunning?.elapsedMs).toBe(0);

		// Tạm dừng sau 2 phút tổng cộng, sau đó gọi tạm dừng thêm lần nữa 3 phút sau.
		clock.advance(30_000);
		const firstPause = await backend.pauseMatchTimer(conversationId);
		expect(firstPause?.elapsedMs).toBe(120_000);

		clock.advance(180_000);
		const secondPause = await backend.pauseMatchTimer(conversationId);
		expect(secondPause?.timerRunning).toBe(false);
		expect(secondPause?.elapsedMs).toBe(120_000);
	});

	it("hỗ trợ tạm dừng và tiếp tục cho Ván chơi không giới hạn thời gian", async () => {
		const { backend, clock, conversationId } = await startMatchViaChat({
			durationMinutes: null,
		});

		clock.advance(95_000);
		const paused = await backend.pauseMatchTimer(conversationId);
		expect(paused?.durationMinutes).toBeNull();
		expect(paused?.elapsedMs).toBe(95_000);
		expect(paused ? computeRemainingMs(paused, clock.current()) : "err").toBe(
			null,
		);

		clock.advance(300_000);
		const resumed = await backend.resumeMatchTimer(conversationId);
		expect(resumed?.timerRunning).toBe(true);
		clock.advance(25_000);

		const reloaded = await backend.getConversation(conversationId);
		expect(
			reloaded?.match
				? computeEffectiveElapsedMs(reloaded.match, clock.current())
				: -1,
		).toBe(120_000);
		expect(
			reloaded?.match
				? computeRemainingMs(reloaded.match, clock.current())
				: "err",
		).toBeNull();
	});

	it("không cho tiếp tục chạy đồng hồ khi Ván chơi đã kết thúc", async () => {
		const { backend, db, clock, conversationId } = await startMatchViaChat({
			durationMinutes: 20,
		});
		clock.advance(600_000);
		const existing = await loadMatch(db, conversationId);
		expect(existing).not.toBeNull();
		if (!existing) return;

		await saveMatch(
			db,
			conversationId,
			{
				...existing,
				status: "finished",
				elapsedMs: 600_000,
				timerRunning: false,
				timerStartedAt: null,
				finishedAt: clock.current(),
			},
			clock.now(),
		);

		clock.advance(60_000);
		const afterResume = await backend.resumeMatchTimer(conversationId);
		expect(afterResume?.status).toBe("finished");
		expect(afterResume?.timerRunning).toBe(false);
		expect(afterResume?.timerStartedAt).toBeNull();
		expect(afterResume?.elapsedMs).toBe(600_000);
	});

	it("không cho tiếp tục chạy đồng hồ khi đồng hồ đếm ngược đã hết giờ", async () => {
		const { backend, clock, conversationId } = await startMatchViaChat({
			durationMinutes: 15,
		});

		// Chạy quá 15 phút rồi tạm dừng (thời gian còn lại = 0).
		clock.advance(16 * 60_000);
		const paused = await backend.pauseMatchTimer(conversationId);
		expect(paused?.timerRunning).toBe(false);
		expect(paused?.elapsedMs).toBe(16 * 60_000);

		clock.advance(60_000);
		const afterResume = await backend.resumeMatchTimer(conversationId);
		expect(afterResume?.timerRunning).toBe(false);
		expect(afterResume?.timerStartedAt).toBeNull();
		expect(afterResume?.elapsedMs).toBe(16 * 60_000);

		const reloaded = await backend.getConversation(conversationId);
		expect(reloaded?.match?.timerRunning).toBe(false);
		expect(reloaded?.match?.timerStartedAt).toBeNull();
	});

	it("không trừ ngược thời gian đã trôi qua nếu đồng hồ hệ thống lùi nhẹ", async () => {
		const { backend, clock, conversationId } = await startMatchViaChat({
			durationMinutes: 20,
		});
		clock.advance(120_000);
		await backend.pauseMatchTimer(conversationId);
		await backend.resumeMatchTimer(conversationId);

		// Giả lập lệch đồng hồ lùi 5 giây ngay sau khi tiếp tục.
		clock.advance(-5_000);
		const paused = await backend.pauseMatchTimer(conversationId);
		expect(paused?.elapsedMs).toBe(120_000);
	});
});
