import { eq } from "drizzle-orm";
import type { Db } from "#/db";
import { matches } from "#/db/schema";
import { buildCompactSnapshot } from "#/game/match-helpers";
import type {
	CompactMatchSnapshot,
	MatchState,
	PlayerState,
} from "#/game/types";
import { findPlayer } from "./match-rules-shared";

export type MatchLoadFailure = {
	ok: false;
	error: string;
	snapshot?: CompactMatchSnapshot;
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

/** Nạp Ván chơi đang hoạt động; từ chối sạch nếu chưa có Ván chơi hoặc Ván chơi đã kết thúc. */
export async function loadActiveMatch(
	db: Db,
	conversationId: string,
	nowMs: number,
	finishedError: string,
): Promise<{ ok: true; match: MatchState } | MatchLoadFailure> {
	const match = await loadMatch(db, conversationId);
	if (!match) {
		return {
			ok: false,
			error:
				"Cuộc trò chuyện này chưa có Ván chơi nào. Hãy khởi tạo Ván chơi trước.",
		};
	}
	if (match.status === "finished") {
		return {
			ok: false,
			error: finishedError,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}
	return { ok: true, match };
}

/** Nạp Ván chơi đang hoạt động cùng một Người chơi còn thi đấu (chưa phá sản). */
export async function loadActivePlayer(
	db: Db,
	conversationId: string,
	rawPlayerName: string,
	nowMs: number,
	finishedError: string,
): Promise<
	{ ok: true; match: MatchState; player: PlayerState } | MatchLoadFailure
> {
	const loaded = await loadActiveMatch(
		db,
		conversationId,
		nowMs,
		finishedError,
	);
	if (!loaded.ok) return loaded;

	const player = findPlayer(loaded.match, rawPlayerName);
	if (!player) {
		return {
			ok: false,
			error: `Không tìm thấy Người chơi "${rawPlayerName}" trong Ván chơi.`,
			snapshot: buildCompactSnapshot(loaded.match, nowMs),
		};
	}

	if (player.bankrupt) {
		return {
			ok: false,
			error: `Người chơi ${player.name} đã phá sản và rời khỏi Ván chơi.`,
			snapshot: buildCompactSnapshot(loaded.match, nowMs),
		};
	}

	return { ok: true, match: loaded.match, player };
}
