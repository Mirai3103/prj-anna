import type { Db } from "#/db";
import {
	computeEffectiveElapsedMs,
	computeRemainingMs,
} from "#/game/match-helpers";
import type { MatchState } from "#/game/types";
import { loadMatch, saveMatch } from "./match-engine";

/**
 * Tạm dừng đồng hồ đếm ngược của Ván chơi gắn với `conversationId`.
 * Cộng dồn thời gian đã trôi qua tính tới `now` và lưu bền vững xuống SQLite.
 */
export async function pauseMatchTimer(
	db: Db,
	conversationId: string,
	now: Date,
): Promise<MatchState | null> {
	const match = await loadMatch(db, conversationId);
	if (!match) return null;
	if (!match.timerRunning) return match;

	const updated: MatchState = {
		...match,
		elapsedMs: computeEffectiveElapsedMs(match, now.getTime()),
		timerRunning: false,
		timerStartedAt: null,
	};
	await saveMatch(db, conversationId, updated, now);
	return updated;
}

/**
 * Tiếp tục chạy đồng hồ của Ván chơi đang tạm dừng từ mốc `now`.
 * Không thay đổi trạng thái nếu Ván chơi đã kết thúc, đồng hồ đang chạy sẵn, hoặc đã hết giờ.
 */
export async function resumeMatchTimer(
	db: Db,
	conversationId: string,
	now: Date,
): Promise<MatchState | null> {
	const match = await loadMatch(db, conversationId);
	if (!match) return null;
	const nowMs = now.getTime();
	const remainingMs = computeRemainingMs(match, nowMs);
	if (
		match.status === "finished" ||
		match.timerRunning ||
		(remainingMs !== null && remainingMs <= 0)
	) {
		return match;
	}

	const updated: MatchState = {
		...match,
		timerRunning: true,
		timerStartedAt: nowMs,
	};
	await saveMatch(db, conversationId, updated, now);
	return updated;
}
