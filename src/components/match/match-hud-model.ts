import { getTile, TOTAL_PROPERTY_TILES } from "#/game/catalog";
import {
	computeEffectiveElapsedMs,
	computeRemainingMs,
	listOwnedProperties,
} from "#/game/match-helpers";
import type {
	HeldSupportCard,
	MatchState,
	MatchStatus,
	PlayerRanking,
	QuestionDifficulty,
} from "#/game/types";

const LOW_TIME_THRESHOLD_MS = 2 * 60_000;
const HIGH_DEBT_THRESHOLD = 7;
const CHALLENGE_STREAK_TARGET = 5;
const ALL_DIFFICULTIES: readonly QuestionDifficulty[] = [
	"easy",
	"medium",
	"hard",
];

const DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
	easy: "Dễ",
	medium: "Vừa",
	hard: "Khó",
};

export interface MatchTimerView {
	/** Chuỗi giờ hiển thị (`MM:SS` hoặc `H:MM:SS`). */
	display: string;
	/** Nhãn trạng thái ngắn bằng tiếng Việt. */
	statusLabel: string;
	isRunning: boolean;
	isUnlimited: boolean;
	isExpired: boolean;
	isLowTime: boolean;
	/** Có hiển thị nút Tạm dừng / Tiếp tục hay không. */
	canToggle: boolean;
}

export interface StuckCardView {
	tile: number;
	tileName: string;
	failedLabels: string[];
	remainingLabels: string[];
}

export interface SupportCardSummary {
	key: string;
	name: string;
	count: number;
}

export interface MatchHudPlayerView {
	name: string;
	tile: number;
	tileName: string;
	cash: number;
	debt: number;
	/** Cảnh báo nợ đang ở mức nguy hiểm (gần ngưỡng phá sản > 9 tỏi). */
	isHighDebt: boolean;
	houses: number;
	bankrupt: boolean;
	inSchool: boolean;
	challengeStreak: number;
	supportCards: SupportCardSummary[];
	stuckCard: StuckCardView | null;
}

export interface ActiveStealView {
	tile: number;
	tileName: string;
	difficultyLabel: string;
	reward: number;
	originalPlayer: string;
	question: string;
}

export interface MatchHudView {
	status: MatchStatus;
	timer: MatchTimerView;
	ownedHouseCount: number;
	totalHouses: number;
	challengeStreakTarget: number;
	players: MatchHudPlayerView[];
	activeSteal: ActiveStealView | null;
	rankings: PlayerRanking[] | null;
}

/** Định dạng một khoảng thời gian (ms) thành `MM:SS` hoặc `H:MM:SS`. */
function formatClockSeconds(totalSeconds: number): string {
	const safe = Math.max(0, totalSeconds);
	const hours = Math.floor(safe / 3600);
	const minutes = Math.floor((safe % 3600) / 60);
	const seconds = safe % 60;
	const mm = String(minutes).padStart(2, "0");
	const ss = String(seconds).padStart(2, "0");
	return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Tính toán dữ liệu hiển thị cho đồng hồ đếm ngược / không giới hạn của Ván chơi. */
export function formatMatchTimer(
	match: Pick<
		MatchState,
		| "status"
		| "durationMinutes"
		| "elapsedMs"
		| "timerRunning"
		| "timerStartedAt"
	>,
	nowMs: number,
): MatchTimerView {
	const isUnlimited = match.durationMinutes === null;
	const isFinished = match.status === "finished";
	const remainingMs = computeRemainingMs(match, nowMs);
	const elapsedMs = computeEffectiveElapsedMs(match, nowMs);
	const isExpired = remainingMs !== null && remainingMs <= 0;
	const isLowTime =
		!isFinished &&
		!isExpired &&
		remainingMs !== null &&
		remainingMs <= LOW_TIME_THRESHOLD_MS;

	const display =
		remainingMs !== null
			? formatClockSeconds(Math.ceil(remainingMs / 1000))
			: formatClockSeconds(Math.floor(elapsedMs / 1000));

	let statusLabel: string;
	if (isFinished) {
		statusLabel = "Đã kết thúc";
	} else if (isExpired) {
		statusLabel = "Hết giờ";
	} else if (isUnlimited) {
		statusLabel = match.timerRunning
			? "Không giới hạn"
			: "Tạm dừng · Không giới hạn";
	} else {
		statusLabel = match.timerRunning ? "Đang chạy" : "Tạm dừng";
	}

	return {
		display,
		statusLabel,
		isRunning: match.timerRunning && !isFinished && !isExpired,
		isUnlimited,
		isExpired,
		isLowTime,
		canToggle: !isFinished && !isExpired,
	};
}

function tileNameOf(index: number): string {
	return getTile(index)?.name ?? `Ô ${index}`;
}

function computeFallbackRankings(match: MatchState): PlayerRanking[] {
	const ownedProperties = listOwnedProperties(match.properties);
	const statsByOwner = new Map<string, { houses: number; value: number }>();
	for (const property of ownedProperties) {
		const prev = statsByOwner.get(property.owner) ?? { houses: 0, value: 0 };
		statsByOwner.set(property.owner, {
			houses: prev.houses + 1,
			value: prev.value + property.price,
		});
	}

	const entries = match.players.map((player) => {
		const stats = statsByOwner.get(player.name) ?? { houses: 0, value: 0 };
		return {
			name: player.name,
			houses: stats.houses,
			cash: player.cash,
			debt: player.debt,
			propertyValue: stats.value,
			netWorth: player.cash + stats.value - player.debt,
			bankrupt: player.bankrupt,
		};
	});

	entries.sort((a, b) => {
		if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
		if (b.houses !== a.houses) return b.houses - a.houses;
		return b.netWorth - a.netWorth;
	});

	return entries.map((entry, index) => ({
		rank: index + 1,
		...entry,
	}));
}

function summarizeSupportCards(
	cards: readonly HeldSupportCard[],
): SupportCardSummary[] {
	const grouped = new Map<string, SupportCardSummary>();
	for (const card of cards) {
		const key = `${card.effect}:${card.name}`;
		const existing = grouped.get(key);
		if (existing) {
			existing.count += 1;
		} else {
			grouped.set(key, { key, name: card.name, count: 1 });
		}
	}
	return [...grouped.values()];
}

/** Chuyển `MatchState` bền vững thành mô hình hiển thị hoàn chỉnh cho HUD Ván chơi. */
export function buildMatchHudView(
	match: MatchState,
	nowMs: number,
): MatchHudView {
	const ownedProperties = listOwnedProperties(match.properties);
	const houseCountByOwner = new Map<string, number>();
	for (const property of ownedProperties) {
		houseCountByOwner.set(
			property.owner,
			(houseCountByOwner.get(property.owner) ?? 0) + 1,
		);
	}

	const players: MatchHudPlayerView[] = match.players.map((player) => {
		const stuck = player.stuckCard;
		const failedSet = new Set(stuck?.failedDifficulties ?? []);
		const stuckCard: StuckCardView | null = stuck
			? {
					tile: stuck.tile,
					tileName: tileNameOf(stuck.tile),
					failedLabels: stuck.failedDifficulties.map(
						(difficulty) => DIFFICULTY_LABELS[difficulty],
					),
					remainingLabels: ALL_DIFFICULTIES.filter(
						(difficulty) => !failedSet.has(difficulty),
					).map((difficulty) => DIFFICULTY_LABELS[difficulty]),
				}
			: null;

		return {
			name: player.name,
			tile: player.tile,
			tileName: tileNameOf(player.tile),
			cash: player.cash,
			debt: player.debt,
			isHighDebt: player.debt >= HIGH_DEBT_THRESHOLD,
			houses: houseCountByOwner.get(player.name) ?? 0,
			bankrupt: player.bankrupt,
			inSchool: player.inSchool,
			challengeStreak: player.challengeStreak,
			supportCards: summarizeSupportCards(player.supportCards),
			stuckCard,
		};
	});

	const steal = match.activeSteal;
	const activeSteal: ActiveStealView | null =
		steal && steal.status === "open"
			? {
					tile: steal.tile,
					tileName: tileNameOf(steal.tile),
					difficultyLabel: DIFFICULTY_LABELS[steal.difficulty],
					reward: steal.reward,
					originalPlayer: steal.originalPlayer,
					question: steal.question,
				}
			: null;

	const rankings =
		match.status === "finished"
			? (match.rankings ?? computeFallbackRankings(match))
			: null;

	return {
		status: match.status,
		timer: formatMatchTimer(match, nowMs),
		ownedHouseCount: ownedProperties.length,
		totalHouses: TOTAL_PROPERTY_TILES,
		challengeStreakTarget: CHALLENGE_STREAK_TARGET,
		players,
		activeSteal,
		rankings,
	};
}
