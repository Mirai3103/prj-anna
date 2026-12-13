import { eq } from "drizzle-orm";
import type { Db } from "#/db";
import { matches } from "#/db/schema";
import {
	DEFAULT_DURATION_MINUTES,
	DEFAULT_STARTING_CASH,
	MAX_PLAYERS,
	MIN_PLAYERS,
	START_TILE,
} from "#/game/catalog";
import {
	buildCompactSnapshot,
	buildFullMatchSnapshot,
} from "#/game/match-helpers";
import type {
	CompactMatchSnapshot,
	FullMatchSnapshot,
	MatchState,
} from "#/game/types";

export interface StartMatchInput {
	players: string[];
	startingCash?: number;
	durationMinutes?: number | null;
}

export type StartMatchResult =
	| {
			ok: true;
			players: string[];
			startingCash: number;
			durationMinutes: number | null;
			warnings: string[];
			snapshot: CompactMatchSnapshot;
	  }
	| {
			ok: false;
			error: string;
			snapshot?: CompactMatchSnapshot;
	  };

export type GetGameStateResult =
	| {
			ok: true;
			hasMatch: true;
			match: FullMatchSnapshot;
	  }
	| {
			ok: true;
			hasMatch: false;
			match: null;
			message: string;
	  };

/** Đọc trạng thái Ván chơi gắn với một Cuộc trò chuyện, hoặc `null` nếu chưa bắt đầu ván. */
export async function loadMatch(
	db: Db,
	conversationId: string,
): Promise<MatchState | null> {
	const row = await db.query.matches.findFirst({
		where: eq(matches.conversationId, conversationId),
	});
	return row?.state ?? null;
}

/** Ghi trạng thái Ván chơi vào SQLite (tạo mới nếu chưa có, cập nhật nếu đã tồn tại). */
export async function saveMatch(
	db: Db,
	conversationId: string,
	state: MatchState,
	updatedAt: Date,
): Promise<void> {
	await db
		.insert(matches)
		.values({
			conversationId,
			state,
			createdAt: updatedAt,
			updatedAt,
		})
		.onConflictDoUpdate({
			target: matches.conversationId,
			set: {
				state,
				updatedAt,
			},
		});
}

/**
 * Khởi tạo một Ván chơi mới gắn với `conversationId`.
 * Không ghi đè nếu Cuộc trò chuyện đã có Ván chơi trước đó.
 */
export async function startMatch(
	db: Db,
	conversationId: string,
	input: StartMatchInput,
	now: Date,
): Promise<StartMatchResult> {
	const nowMs = now.getTime();
	const existing = await loadMatch(db, conversationId);
	if (existing) {
		return {
			ok: false,
			error:
				"Cuộc trò chuyện này đã có Ván chơi rồi. Hãy tiếp tục ván hiện tại hoặc mở Cuộc trò chuyện mới để tạo ván khác.",
			snapshot: buildCompactSnapshot(existing, nowMs),
		};
	}

	const rawPlayers = Array.isArray(input.players) ? input.players : [];
	const names = rawPlayers
		.map((name) => (typeof name === "string" ? name.trim() : ""))
		.filter((name) => name.length > 0);

	if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) {
		return {
			ok: false,
			error: `Một Ván chơi cần từ ${MIN_PLAYERS} đến ${MAX_PLAYERS} Người chơi (hiện nhận ${names.length}).`,
		};
	}

	const seen = new Set<string>();
	for (const name of names) {
		const key = name.toLocaleLowerCase("vi-VN");
		if (seen.has(key)) {
			return {
				ok: false,
				error: `Tên Người chơi "${name}" bị trùng. Mỗi Người chơi cần một tên riêng để tránh nhầm lẫn.`,
			};
		}
		seen.add(key);
	}

	const startingCash =
		input.startingCash === undefined
			? DEFAULT_STARTING_CASH
			: input.startingCash;
	if (!Number.isInteger(startingCash) || startingCash < 0) {
		return {
			ok: false,
			error: "Số tỏi ban đầu phải là số nguyên không âm.",
		};
	}

	const durationMinutes =
		input.durationMinutes === undefined
			? DEFAULT_DURATION_MINUTES
			: input.durationMinutes;
	if (
		durationMinutes !== null &&
		(!Number.isFinite(durationMinutes) || durationMinutes <= 0)
	) {
		return {
			ok: false,
			error:
				"Thời lượng Ván chơi phải là số phút lớn hơn 0, hoặc để null nếu không giới hạn thời gian.",
		};
	}

	const state: MatchState = {
		status: "active",
		startingCash,
		durationMinutes,
		elapsedMs: 0,
		timerRunning: true,
		timerStartedAt: nowMs,
		createdAt: nowMs,
		finishedAt: null,
		players: names.map((name) => ({
			name,
			tile: START_TILE,
			cash: startingCash,
			debt: 0,
			bankrupt: false,
			inSchool: false,
			challengeStreak: 0,
			supportCards: [],
			stuckCard: null,
		})),
		properties: {},
		activeSteal: null,
		qaHistory: [],
		rankings: null,
	};

	await saveMatch(db, conversationId, state, now);

	return {
		ok: true,
		players: names,
		startingCash,
		durationMinutes,
		warnings: [],
		snapshot: buildCompactSnapshot(state, nowMs),
	};
}

/** Đọc toàn bộ trạng thái Ván chơi hiện tại để Quản trò trả lời các câu hỏi tra cứu. */
export async function getGameState(
	db: Db,
	conversationId: string,
	now: Date,
): Promise<GetGameStateResult> {
	const match = await loadMatch(db, conversationId);
	if (!match) {
		return {
			ok: true,
			hasMatch: false,
			match: null,
			message: "Cuộc trò chuyện này chưa bắt đầu Ván chơi nào.",
		};
	}
	return {
		ok: true,
		hasMatch: true,
		match: buildFullMatchSnapshot(match, now.getTime()),
	};
}
