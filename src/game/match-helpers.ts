import { getTile, TOTAL_PROPERTY_TILES } from "./catalog";
import type {
	CompactMatchSnapshot,
	FullMatchSnapshot,
	FullPropertySummary,
	MatchState,
} from "./types";

/** Tính tổng thời gian đã trôi qua của Ván chơi tại thời điểm `nowMs` (ms). */
export function computeEffectiveElapsedMs(
	match: Pick<MatchState, "elapsedMs" | "timerRunning" | "timerStartedAt">,
	nowMs: number,
): number {
	if (!match.timerRunning || match.timerStartedAt === null) {
		return match.elapsedMs;
	}
	return match.elapsedMs + Math.max(0, nowMs - match.timerStartedAt);
}

/** Tính thời gian còn lại của Ván chơi (ms), hoặc `null` nếu Ván chơi không giới hạn thời gian. */
export function computeRemainingMs(
	match: Pick<
		MatchState,
		"durationMinutes" | "elapsedMs" | "timerRunning" | "timerStartedAt"
	>,
	nowMs: number,
): number | null {
	if (match.durationMinutes === null) return null;
	const totalMs = match.durationMinutes * 60_000;
	return Math.max(0, totalMs - computeEffectiveElapsedMs(match, nowMs));
}

/** Trả về danh sách chỉ số ô nhà mà một Người chơi đang sở hữu (tăng dần). */
export function ownedTilesOf(
	properties: Readonly<Record<string, string>>,
	playerName: string,
): number[] {
	const tiles: number[] = [];
	for (const [tileKey, owner] of Object.entries(properties)) {
		if (owner === playerName) {
			const tileIndex = Number(tileKey);
			if (Number.isInteger(tileIndex)) tiles.push(tileIndex);
		}
	}
	return tiles.sort((a, b) => a - b);
}

/** Xây bản tóm tắt gọn trạng thái Ván chơi để đính kèm kết quả mọi tool cập nhật state (ADR-0005). */
export function buildCompactSnapshot(
	match: MatchState,
	nowMs: number,
): CompactMatchSnapshot {
	const elapsedMs = computeEffectiveElapsedMs(match, nowMs);
	const remainingMs = computeRemainingMs(match, nowMs);
	const ownedHouseCount = Object.keys(match.properties).length;

	return {
		status: match.status,
		durationMinutes: match.durationMinutes,
		elapsedMs,
		remainingMs,
		timerRunning: match.timerRunning,
		ownedHouseCount,
		totalHouses: TOTAL_PROPERTY_TILES,
		players: match.players.map((player) => ({
			name: player.name,
			tile: player.tile,
			tileName: getTile(player.tile)?.name ?? `Ô ${player.tile}`,
			cash: player.cash,
			debt: player.debt,
			houses: ownedTilesOf(match.properties, player.name).length,
			bankrupt: player.bankrupt,
			inSchool: player.inSchool,
			challengeStreak: player.challengeStreak,
			supportCardCount: player.supportCards.length,
			stuckFailedDifficulties: player.stuckCard?.failedDifficulties ?? [],
		})),
		activeSteal: match.activeSteal,
	};
}

/** Xây ảnh chụp đầy đủ trạng thái Ván chơi cho tool đọc `get_game_state`. */
export function buildFullMatchSnapshot(
	match: MatchState,
	nowMs: number,
): FullMatchSnapshot {
	const elapsedMs = computeEffectiveElapsedMs(match, nowMs);
	const remainingMs = computeRemainingMs(match, nowMs);
	const ownedProperties: FullPropertySummary[] = [];

	for (const [tileKey, owner] of Object.entries(match.properties)) {
		const tileIndex = Number(tileKey);
		const tile = getTile(tileIndex);
		if (tile?.kind === "property") {
			ownedProperties.push({
				tile: tile.index,
				name: tile.name,
				price: tile.price,
				rent: tile.rent,
				resale: tile.resale,
				owner,
			});
		}
	}
	ownedProperties.sort((a, b) => a.tile - b.tile);

	return {
		status: match.status,
		startingCash: match.startingCash,
		durationMinutes: match.durationMinutes,
		elapsedMs,
		remainingMs,
		timerRunning: match.timerRunning,
		timerStartedAt: match.timerStartedAt,
		createdAt: match.createdAt,
		finishedAt: match.finishedAt,
		ownedHouseCount: ownedProperties.length,
		totalHouses: TOTAL_PROPERTY_TILES,
		players: match.players.map((player) => {
			const ownedTiles = ownedTilesOf(match.properties, player.name);
			return {
				...player,
				tileName: getTile(player.tile)?.name ?? `Ô ${player.tile}`,
				houses: ownedTiles.length,
				ownedTiles,
			};
		}),
		ownedProperties,
		activeSteal: match.activeSteal,
		qaHistory: match.qaHistory,
		rankings: match.rankings,
	};
}
