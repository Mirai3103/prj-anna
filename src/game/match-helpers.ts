import { getTile, TOTAL_PROPERTY_TILES } from "./catalog";
import type {
	ActiveStealState,
	CompactMatchSnapshot,
	FullMatchSnapshot,
	FullPropertySummary,
	MatchState,
	PlayerRanking,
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

/** Liệt kê toàn bộ ô Đất câu hỏi hợp lệ đang có chủ sở hữu, sắp xếp theo chỉ số ô tăng dần. */
export function listOwnedProperties(
	properties: Readonly<Record<string, string>>,
): FullPropertySummary[] {
	const owned: FullPropertySummary[] = [];
	for (const [tileKey, owner] of Object.entries(properties)) {
		const tileIndex = Number(tileKey);
		const tile = getTile(tileIndex);
		if (tile?.kind === "property") {
			owned.push({
				tile: tile.index,
				name: tile.name,
				price: tile.price,
				rent: tile.rent,
				resale: tile.resale,
				owner,
			});
		}
	}
	return owned.sort((a, b) => a.tile - b.tile);
}

/** Trả về danh sách chỉ số ô Đất câu hỏi hợp lệ mà một Người chơi đang sở hữu (tăng dần). */
export function ownedTilesOf(
	properties: Readonly<Record<string, string>>,
	playerName: string,
): number[] {
	return listOwnedProperties(properties)
		.filter((property) => property.owner === playerName)
		.map((property) => property.tile);
}

/**
 * Tính bảng xếp hạng chính thức khi kết thúc Ván chơi:
 * - Người chơi chưa phá sản luôn xếp trên Người chơi đã phá sản.
 * - Ưu tiên nhiều nhà nhất; hòa số nhà thì xét tài sản ròng = tiền mặt + tổng giá mua các nhà đang giữ − tiền nợ.
 * - Bằng nhau cả trạng thái phá sản, số nhà và tài sản ròng thì đồng hạng (1, 1, 3).
 */
export function computeMatchRankings(
	match: Pick<MatchState, "players" | "properties">,
): PlayerRanking[] {
	const ownedProperties = listOwnedProperties(match.properties);
	const statsByOwner = new Map<
		string,
		{ houses: number; propertyValue: number }
	>();
	for (const property of ownedProperties) {
		const current = statsByOwner.get(property.owner) ?? {
			houses: 0,
			propertyValue: 0,
		};
		current.houses += 1;
		current.propertyValue += property.price;
		statsByOwner.set(property.owner, current);
	}

	const entries = match.players.map((player) => {
		const stats = statsByOwner.get(player.name) ?? {
			houses: 0,
			propertyValue: 0,
		};
		const netWorth = player.cash + stats.propertyValue - player.debt;
		return {
			name: player.name,
			houses: stats.houses,
			cash: player.cash,
			debt: player.debt,
			propertyValue: stats.propertyValue,
			netWorth,
			bankrupt: player.bankrupt,
		};
	});

	entries.sort((a, b) => {
		if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
		if (b.houses !== a.houses) return b.houses - a.houses;
		return b.netWorth - a.netWorth;
	});

	const rankings: PlayerRanking[] = [];
	for (let i = 0; i < entries.length; i += 1) {
		const entry = entries[i];
		if (!entry) continue;
		const prev = rankings[i - 1];
		const isTie =
			prev !== undefined &&
			prev.bankrupt === entry.bankrupt &&
			prev.houses === entry.houses &&
			prev.netWorth === entry.netWorth;
		rankings.push({
			rank: isTie ? prev.rank : i + 1,
			...entry,
		});
	}

	return rankings;
}

function buildSnapshotBase(match: MatchState, nowMs: number) {
	const ownedProperties = listOwnedProperties(match.properties);
	const tilesByOwner = new Map<string, number[]>();
	for (const property of ownedProperties) {
		const list = tilesByOwner.get(property.owner);
		if (list) list.push(property.tile);
		else tilesByOwner.set(property.owner, [property.tile]);
	}

	return {
		status: match.status,
		durationMinutes: match.durationMinutes,
		elapsedMs: computeEffectiveElapsedMs(match, nowMs),
		remainingMs: computeRemainingMs(match, nowMs),
		timerRunning: match.timerRunning,
		ownedHouseCount: ownedProperties.length,
		totalHouses: TOTAL_PROPERTY_TILES,
		ownedProperties,
		playersWithContext: match.players.map((player) => {
			const ownedTiles = tilesByOwner.get(player.name) ?? [];
			return {
				player,
				tileName: getTile(player.tile)?.name ?? `Ô ${player.tile}`,
				houses: ownedTiles.length,
				ownedTiles,
			};
		}),
	};
}

/** Ẩn đáp án và giải thích khỏi snapshot trả cho LLM trong lúc cơ hội cướp vẫn đang mở. */
function sanitizeActiveStealForSnapshot(
	steal: ActiveStealState | null,
): ActiveStealState | null {
	if (!steal || steal.status !== "open") return steal;
	const { answer: _answer, explanation: _explanation, ...rest } = steal;
	return rest;
}

/** Xây bản tóm tắt gọn trạng thái Ván chơi để đính kèm kết quả mọi tool cập nhật state (ADR-0005). */
export function buildCompactSnapshot(
	match: MatchState,
	nowMs: number,
): CompactMatchSnapshot {
	const base = buildSnapshotBase(match, nowMs);
	return {
		status: base.status,
		durationMinutes: base.durationMinutes,
		elapsedMs: base.elapsedMs,
		remainingMs: base.remainingMs,
		timerRunning: base.timerRunning,
		ownedHouseCount: base.ownedHouseCount,
		totalHouses: base.totalHouses,
		players: base.playersWithContext.map(({ player, tileName, houses }) => ({
			name: player.name,
			tile: player.tile,
			tileName,
			cash: player.cash,
			debt: player.debt,
			houses,
			bankrupt: player.bankrupt,
			inSchool: player.inSchool,
			challengeStreak: player.challengeStreak,
			supportCardCount: player.supportCards.length,
			stuckFailedDifficulties: player.stuckCard?.failedDifficulties ?? [],
		})),
		activeSteal: sanitizeActiveStealForSnapshot(match.activeSteal),
	};
}

/** Xây ảnh chụp đầy đủ trạng thái Ván chơi cho tool đọc `get_game_state`. */
export function buildFullMatchSnapshot(
	match: MatchState,
	nowMs: number,
): FullMatchSnapshot {
	const base = buildSnapshotBase(match, nowMs);
	const openStealId =
		match.activeSteal?.status === "open" ? match.activeSteal.id : undefined;
	return {
		status: base.status,
		startingCash: match.startingCash,
		durationMinutes: base.durationMinutes,
		elapsedMs: base.elapsedMs,
		remainingMs: base.remainingMs,
		timerRunning: base.timerRunning,
		timerStartedAt: match.timerStartedAt,
		createdAt: match.createdAt,
		finishedAt: match.finishedAt,
		ownedHouseCount: base.ownedHouseCount,
		totalHouses: base.totalHouses,
		players: base.playersWithContext.map(
			({ player, tileName, houses, ownedTiles }) => ({
				...player,
				tileName,
				houses,
				ownedTiles,
			}),
		),
		ownedProperties: base.ownedProperties,
		activeSteal: sanitizeActiveStealForSnapshot(match.activeSteal),
		qaHistory: openStealId
			? match.qaHistory.map((entry) =>
					entry.id === openStealId ? { ...entry, explanation: "" } : entry,
				)
			: match.qaHistory,
		rankings: match.rankings,
	};
}
