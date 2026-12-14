import type { Db } from "#/db";
import {
	BOARD_SIZE,
	CHALLENGE_DECK,
	CHALLENGE_PENALTY,
	CHALLENGE_STREAK_BONUS,
	CHALLENGE_STREAK_TARGET,
	findCatalogSupportCard,
	getTile,
	inferSupportCardEffect,
	MAX_DEBT_BEFORE_BANKRUPTCY,
	normalizeVietnamese,
	SCHOOL_TILE,
	SCHOOL_TUITION_COST,
	SUPPORT_DECK,
} from "#/game/catalog";
import { buildCompactSnapshot } from "#/game/match-helpers";
import type {
	ChallengeCard,
	CompactMatchSnapshot,
	EndGameSignal,
	HeldSupportCard,
	MatchState,
	QuestionDifficulty,
	SupportCardEffect,
} from "#/game/types";
import { loadActiveMatch, loadActivePlayer, saveMatch } from "./match-engine";
import {
	ALL_DIFFICULTIES,
	type AppliedMoveResult,
	applyBankruptcyIfNeeded,
	applyPlayerMove,
	detectEndGameSignals,
	findPlayer,
} from "./match-rules-shared";

export type ChallengeAction = "draw" | "completed" | "failed" | "refused";

const VALID_CHALLENGE_ACTIONS: readonly ChallengeAction[] = [
	"draw",
	"completed",
	"failed",
	"refused",
];

export interface ResolveChallengeInput {
	player: string;
	action: ChallengeAction;
	challengeName?: string;
}

export type ResolveChallengeResult =
	| {
			ok: true;
			action: ChallengeAction;
			player: string;
			card: ChallengeCard | null;
			challengeName: string | null;
			previousStreak: number;
			streak: number;
			streakTarget: number;
			streakBonusAwarded: boolean;
			penaltyAmount: number;
			paidPenalty: boolean;
			shortfall: number;
			cashDelta: number;
			playerCash: number;
			warnings: string[];
			endGameSignals: EndGameSignal[];
			snapshot: CompactMatchSnapshot;
	  }
	| {
			ok: false;
			error: string;
			snapshot?: CompactMatchSnapshot;
	  };

function pickRandomIndex(length: number, random: () => number): number {
	return Math.min(length - 1, Math.max(0, Math.floor(random() * length)));
}

/**
 * Xử lý Ô Thử thách: rút thẻ Thử thách mẫu (`draw`) hoặc ghi nhận kết quả hoàn thành (`completed`),
 * làm sai (`failed`) hay từ chối (`refused`).
 * Hoàn thành 5 lần liên tiếp thưởng 3 tỏi và đặt lại chuỗi về 0; từ chối/sai trừ 3 tỏi (không tự vay nợ nếu thiếu) và đặt lại chuỗi về 0.
 */
export async function resolveChallenge(
	db: Db,
	conversationId: string,
	input: ResolveChallengeInput,
	random: () => number,
	now: Date,
): Promise<ResolveChallengeResult> {
	const nowMs = now.getTime();
	const loaded = await loadActivePlayer(
		db,
		conversationId,
		input.player,
		nowMs,
		{
			finishedError:
				"Ván chơi đã kết thúc nên không thể xử lý Ô Thử thách nữa.",
		},
	);
	if (!loaded.ok) return loaded;
	const { match, player } = loaded;

	if (!VALID_CHALLENGE_ACTIONS.includes(input.action)) {
		return {
			ok: false,
			error: `Hành động Thử thách không hợp lệ ("${String(input.action)}"). Chỉ hỗ trợ draw, completed, failed hoặc refused.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const warnings: string[] = [];
	const currentTile = getTile(player.tile);
	if (currentTile?.kind !== "challenge") {
		warnings.push(
			`${player.name} hiện đang đứng ở Ô ${player.tile} (${currentTile?.name ?? `Ô ${player.tile}`}) chứ không phải Ô Thử thách, vẫn xử lý theo tường thuật.`,
		);
	}
	if (player.inSchool) {
		warnings.push(
			`${player.name} hiện đang bị phạt ở Trường học (Ô 10) nhưng vẫn được ghi nhận thực hiện Thử thách.`,
		);
	}

	const previousStreak = player.challengeStreak;
	const challengeName = input.challengeName?.trim() || null;

	if (input.action === "draw") {
		const card =
			CHALLENGE_DECK[pickRandomIndex(CHALLENGE_DECK.length, random)] ?? null;
		return {
			ok: true,
			action: "draw",
			player: player.name,
			card,
			challengeName: card?.name ?? challengeName,
			previousStreak,
			streak: player.challengeStreak,
			streakTarget: CHALLENGE_STREAK_TARGET,
			streakBonusAwarded: false,
			penaltyAmount: 0,
			paidPenalty: false,
			shortfall: 0,
			cashDelta: 0,
			playerCash: player.cash,
			warnings,
			endGameSignals: detectEndGameSignals(match, nowMs),
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (input.action === "completed") {
		const nextStreak = previousStreak + 1;
		const streakBonusAwarded = nextStreak >= CHALLENGE_STREAK_TARGET;
		const cashDelta = streakBonusAwarded ? CHALLENGE_STREAK_BONUS : 0;
		if (streakBonusAwarded) {
			player.cash += CHALLENGE_STREAK_BONUS;
			player.challengeStreak = 0;
		} else {
			player.challengeStreak = nextStreak;
		}

		await saveMatch(db, conversationId, match, now);

		return {
			ok: true,
			action: "completed",
			player: player.name,
			card: null,
			challengeName,
			previousStreak,
			streak: player.challengeStreak,
			streakTarget: CHALLENGE_STREAK_TARGET,
			streakBonusAwarded,
			penaltyAmount: 0,
			paidPenalty: false,
			shortfall: 0,
			cashDelta,
			playerCash: player.cash,
			warnings,
			endGameSignals: detectEndGameSignals(match, nowMs),
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	// action === "failed" | "refused"
	player.challengeStreak = 0;
	let paidPenalty = false;
	let shortfall = 0;
	let cashDelta = 0;

	if (player.cash >= CHALLENGE_PENALTY) {
		player.cash -= CHALLENGE_PENALTY;
		paidPenalty = true;
		cashDelta = -CHALLENGE_PENALTY;
	} else {
		shortfall = CHALLENGE_PENALTY - player.cash;
		warnings.push(
			`${player.name} không đủ tiền mặt để nộp phạt ${CHALLENGE_PENALTY} tỏi vì ${input.action === "refused" ? "từ chối" : "không hoàn thành"} Thử thách (đang có ${player.cash} tỏi, thiếu ${shortfall} tỏi). Hãy bán nhà hoặc vay Ngân hàng trước khi thanh toán.`,
		);
	}

	await saveMatch(db, conversationId, match, now);

	return {
		ok: true,
		action: input.action,
		player: player.name,
		card: null,
		challengeName,
		previousStreak,
		streak: player.challengeStreak,
		streakTarget: CHALLENGE_STREAK_TARGET,
		streakBonusAwarded: false,
		penaltyAmount: CHALLENGE_PENALTY,
		paidPenalty,
		shortfall,
		cashDelta,
		playerCash: player.cash,
		warnings,
		endGameSignals: detectEndGameSignals(match, nowMs),
		snapshot: buildCompactSnapshot(match, nowMs),
	};
}

export type SupportCardAction = "draw" | "add" | "use";

const VALID_SUPPORT_ACTIONS: readonly SupportCardAction[] = [
	"draw",
	"add",
	"use",
];

const VALID_SUPPORT_EFFECTS: readonly SupportCardEffect[] = [
	"free_school_escape",
	"rent_waiver",
	"double_question_reward",
	"swap_question",
	"custom",
];

export interface ManageSupportCardInput {
	player: string;
	action: SupportCardAction;
	cardName?: string;
	cardId?: string;
	effect?: SupportCardEffect;
	bonusCash?: number;
}

export type ManageSupportCardResult =
	| {
			ok: true;
			action: SupportCardAction;
			player: string;
			card: HeldSupportCard;
			cardDescription: string | null;
			escapedSchool: boolean;
			effectApplied: SupportCardEffect | null;
			cashDelta: number;
			playerCash: number;
			remainingCards: HeldSupportCard[];
			warnings: string[];
			endGameSignals: EndGameSignal[];
			snapshot: CompactMatchSnapshot;
	  }
	| {
			ok: false;
			error: string;
			snapshot?: CompactMatchSnapshot;
	  };

function buildHeldSupportCard(
	rawName: string,
	options: { cardId?: string; effect?: SupportCardEffect } = {},
): { card: HeldSupportCard; description: string | null } {
	const trimmed = rawName.trim();
	const catalogById = options.cardId
		? findCatalogSupportCard(options.cardId)
		: null;
	const catalogByName = trimmed ? findCatalogSupportCard(trimmed) : null;
	const catalogMatch = catalogById ?? catalogByName;

	if (catalogMatch) {
		return {
			card: {
				id: catalogMatch.id,
				name: catalogMatch.name,
				effect: options.effect ?? catalogMatch.effect,
			},
			description: catalogMatch.description,
		};
	}

	const slug = normalizeVietnamese(trimmed).replace(/\s+/g, "-");
	return {
		card: {
			id: options.cardId?.trim() || `custom-${slug || "card"}`,
			name: trimmed,
			effect: options.effect ?? inferSupportCardEffect(trimmed),
		},
		description: null,
	};
}

function findHeldCardIndex(
	cards: readonly HeldSupportCard[],
	query: {
		cardId?: string;
		cardName?: string;
		effect?: SupportCardEffect;
	},
): number {
	const cardId = query.cardId?.trim();
	if (cardId) {
		const lowerId = cardId.toLocaleLowerCase("vi-VN");
		const idx = cards.findIndex(
			(card) => card.id.toLocaleLowerCase("vi-VN") === lowerId,
		);
		if (idx !== -1) return idx;
	}

	const cardName = query.cardName?.trim();
	if (cardName) {
		const exact = cards.findIndex((card) => card.name === cardName);
		if (exact !== -1) return exact;

		const lower = cardName.toLocaleLowerCase("vi-VN");
		const byLower = cards.findIndex(
			(card) => card.name.toLocaleLowerCase("vi-VN") === lower,
		);
		if (byLower !== -1) return byLower;

		const normalized = normalizeVietnamese(cardName);
		const byNorm = cards.findIndex(
			(card) => normalizeVietnamese(card.name) === normalized,
		);
		if (byNorm !== -1) return byNorm;

		const bySubstring = cards.findIndex((card) => {
			const hay = normalizeVietnamese(card.name);
			return (
				normalized.length >= 2 &&
				(hay.includes(normalized) || normalized.includes(hay))
			);
		});
		if (bySubstring !== -1) return bySubstring;

		const inferred = inferSupportCardEffect(cardName);
		if (inferred !== "custom") {
			const byEffect = cards.findIndex((card) => card.effect === inferred);
			if (byEffect !== -1) return byEffect;
		}
	}

	if (query.effect) {
		const byEffect = cards.findIndex((card) => card.effect === query.effect);
		if (byEffect !== -1) return byEffect;
	}

	return -1;
}

/**
 * Xử lý Ô Trợ năng & túi thẻ Hỗ trợ của Người chơi:
 * - `draw`: rút 1 thẻ mẫu từ bộ dữ liệu vào túi đồ.
 * - `add`: thêm 1 thẻ Hỗ trợ giấy tự do (hoặc khớp bộ mẫu) vào túi đồ.
 * - `use`: dùng 1 thẻ đang giữ, trả thẻ về xấp bài và áp dụng hiệu ứng tương ứng.
 */
export async function manageSupportCard(
	db: Db,
	conversationId: string,
	input: ManageSupportCardInput,
	random: () => number,
	now: Date,
): Promise<ManageSupportCardResult> {
	const nowMs = now.getTime();
	const loaded = await loadActivePlayer(
		db,
		conversationId,
		input.player,
		nowMs,
		{
			finishedError:
				"Ván chơi đã kết thúc nên không thể dùng hoặc nhận thẻ Hỗ trợ nữa.",
		},
	);
	if (!loaded.ok) return loaded;
	const { match, player } = loaded;

	if (!VALID_SUPPORT_ACTIONS.includes(input.action)) {
		return {
			ok: false,
			error: `Hành động thẻ Hỗ trợ không hợp lệ ("${String(input.action)}"). Chỉ hỗ trợ draw, add hoặc use.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (
		input.effect !== undefined &&
		!VALID_SUPPORT_EFFECTS.includes(input.effect)
	) {
		return {
			ok: false,
			error: `Hiệu ứng thẻ Hỗ trợ không hợp lệ ("${String(input.effect)}").`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const warnings: string[] = [];

	if (input.action === "draw") {
		const currentTile = getTile(player.tile);
		if (currentTile?.kind !== "support") {
			warnings.push(
				`${player.name} hiện đang đứng ở Ô ${player.tile} (${currentTile?.name ?? `Ô ${player.tile}`}) chứ không phải Ô Trợ năng, vẫn rút thẻ Hỗ trợ theo tường thuật.`,
			);
		}
		const drawn =
			SUPPORT_DECK[pickRandomIndex(SUPPORT_DECK.length, random)] ??
			SUPPORT_DECK[0];
		if (!drawn) {
			return {
				ok: false,
				error: "Bộ thẻ Hỗ trợ mẫu hiện đang trống.",
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}
		const card: HeldSupportCard = {
			id: drawn.id,
			name: drawn.name,
			effect: drawn.effect,
		};
		player.supportCards.push(card);

		await saveMatch(db, conversationId, match, now);

		return {
			ok: true,
			action: "draw",
			player: player.name,
			card,
			cardDescription: drawn.description,
			escapedSchool: false,
			effectApplied: null,
			cashDelta: 0,
			playerCash: player.cash,
			remainingCards: [...player.supportCards],
			warnings,
			endGameSignals: detectEndGameSignals(match, nowMs),
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (input.action === "add") {
		const rawName = input.cardName?.trim() ?? "";
		const rawId = input.cardId?.trim() ?? "";
		if (!rawName && !rawId) {
			return {
				ok: false,
				error:
					"Cần cung cấp tên thẻ Hỗ trợ (cardName) hoặc mã thẻ (cardId) để thêm vào túi đồ.",
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}

		const currentTile = getTile(player.tile);
		if (currentTile?.kind !== "support") {
			warnings.push(
				`${player.name} hiện đang đứng ở Ô ${player.tile} (${currentTile?.name ?? `Ô ${player.tile}`}) chứ không phải Ô Trợ năng, vẫn ghi nhận thêm thẻ Hỗ trợ theo tường thuật.`,
			);
		}

		const built = buildHeldSupportCard(rawName || rawId, {
			cardId: rawId || undefined,
			effect: input.effect,
		});
		player.supportCards.push(built.card);

		await saveMatch(db, conversationId, match, now);

		return {
			ok: true,
			action: "add",
			player: player.name,
			card: built.card,
			cardDescription: built.description,
			escapedSchool: false,
			effectApplied: null,
			cashDelta: 0,
			playerCash: player.cash,
			remainingCards: [...player.supportCards],
			warnings,
			endGameSignals: detectEndGameSignals(match, nowMs),
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	// action === "use"
	if (player.supportCards.length === 0) {
		return {
			ok: false,
			error: `${player.name} hiện không giữ thẻ Hỗ trợ nào trong túi đồ.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const hasLookup =
		Boolean(input.cardId?.trim()) ||
		Boolean(input.cardName?.trim()) ||
		input.effect !== undefined;

	let cardIndex = -1;
	if (!hasLookup) {
		if (player.supportCards.length === 1) {
			cardIndex = 0;
		} else {
			const heldList = player.supportCards.map((c) => c.name).join(", ");
			return {
				ok: false,
				error: `${player.name} đang giữ nhiều thẻ Hỗ trợ (${heldList}). Hãy chỉ rõ tên thẻ muốn sử dụng.`,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}
	} else {
		cardIndex = findHeldCardIndex(player.supportCards, {
			cardId: input.cardId,
			cardName: input.cardName,
			effect: input.effect,
		});
	}

	if (cardIndex === -1) {
		const heldList = player.supportCards.map((c) => c.name).join(", ");
		return {
			ok: false,
			error: `Không tìm thấy thẻ Hỗ trợ "${input.cardName ?? input.cardId ?? input.effect}" trong túi đồ của ${player.name} (đang giữ: ${heldList}).`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const [usedCard] = player.supportCards.splice(cardIndex, 1);
	if (!usedCard) {
		return {
			ok: false,
			error: `Không thể lấy thẻ Hỗ trợ của ${player.name}.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const catalogEntry =
		findCatalogSupportCard(usedCard.id) ??
		findCatalogSupportCard(usedCard.name);

	let escapedSchool = false;
	let cashDelta = 0;

	if (usedCard.effect === "free_school_escape") {
		if (player.inSchool) {
			player.inSchool = false;
			escapedSchool = true;
		} else {
			warnings.push(
				`${player.name} hiện không bị phạt ở Trường học nhưng vẫn dùng ${usedCard.name} và trả thẻ về xấp bài.`,
			);
		}
	} else if (
		usedCard.effect === "double_question_reward" &&
		input.bonusCash !== undefined
	) {
		if (!Number.isInteger(input.bonusCash) || input.bonusCash <= 0) {
			// Khôi phục thẻ vì đầu vào bonusCash không hợp lệ
			player.supportCards.splice(cardIndex, 0, usedCard);
			return {
				ok: false,
				error: `Số tỏi thưởng thêm (bonusCash) phải là số nguyên dương (hiện nhận ${input.bonusCash}).`,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}
		player.cash += input.bonusCash;
		cashDelta = input.bonusCash;
	}

	await saveMatch(db, conversationId, match, now);

	return {
		ok: true,
		action: "use",
		player: player.name,
		card: usedCard,
		cardDescription: catalogEntry?.description ?? null,
		escapedSchool,
		effectApplied: usedCard.effect,
		cashDelta,
		playerCash: player.cash,
		remainingCards: [...player.supportCards],
		warnings,
		endGameSignals: detectEndGameSignals(match, nowMs),
		snapshot: buildCompactSnapshot(match, nowMs),
	};
}

export type SchoolEscapeMethod = "tuition" | "support_card" | "dice";

const VALID_ESCAPE_METHODS: readonly SchoolEscapeMethod[] = [
	"tuition",
	"support_card",
	"dice",
];

export interface ResolveSchoolEscapeInput {
	player: string;
	method: SchoolEscapeMethod;
	cardName?: string;
	cardId?: string;
	dice?: [number, number];
}

export type ResolveSchoolEscapeResult =
	| {
			ok: true;
			method: SchoolEscapeMethod;
			player: string;
			escaped: boolean;
			tuitionPaid: number;
			playerCash: number;
			usedCard: HeldSupportCard | null;
			dice: [number, number] | null;
			diceTotal: number | null;
			move: AppliedMoveResult | null;
			warnings: string[];
			endGameSignals: EndGameSignal[];
			snapshot: CompactMatchSnapshot;
	  }
	| {
			ok: false;
			error: string;
			shortfall?: number;
			snapshot?: CompactMatchSnapshot;
	  };

function isValidDieValue(value: unknown): value is number {
	return (
		typeof value === "number" &&
		Number.isInteger(value) &&
		value >= 1 &&
		value <= 6
	);
}

/**
 * Xử lý ra khỏi Trường học (Ô 10) cho Người chơi đang bị phạt (ngoài cách cướp câu hỏi ở `resolve_steal`):
 * - `tuition`: đóng 5 tỏi học phí (báo thiếu tiền nếu không đủ, không tự vay nợ).
 * - `support_card`: dùng thẻ Hỗ trợ ra trường miễn phí và trả thẻ về xấp bài.
 * - `dice`: tung 2 xúc xắc (hoặc nhận kết quả tung ngoài đời); ra đôi 1 hoặc đôi 6 thì ra trường và đi đúng tổng số bước.
 */
export async function resolveSchoolEscape(
	db: Db,
	conversationId: string,
	input: ResolveSchoolEscapeInput,
	random: () => number,
	now: Date,
): Promise<ResolveSchoolEscapeResult> {
	const nowMs = now.getTime();
	const loaded = await loadActivePlayer(
		db,
		conversationId,
		input.player,
		nowMs,
		{
			finishedError:
				"Ván chơi đã kết thúc nên không thể xử lý ra Trường học nữa.",
		},
	);
	if (!loaded.ok) return loaded;
	const { match, player } = loaded;

	if (!VALID_ESCAPE_METHODS.includes(input.method)) {
		return {
			ok: false,
			error: `Phương thức ra Trường học không hợp lệ ("${String(input.method)}"). Chỉ hỗ trợ tuition, support_card hoặc dice.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (!player.inSchool) {
		const visitingNote =
			player.tile === SCHOOL_TILE
				? " (chỉ đang thăm bạn cũ ở Ô 10, không bị phạt nên có thể di chuyển bình thường)"
				: "";
		return {
			ok: false,
			error: `${player.name} hiện không bị phạt ở Trường học${visitingNote}.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const warnings: string[] = [];

	if (input.method === "tuition") {
		if (player.cash < SCHOOL_TUITION_COST) {
			const shortfall = SCHOOL_TUITION_COST - player.cash;
			return {
				ok: false,
				error: `${player.name} không đủ tiền mặt để đóng ${SCHOOL_TUITION_COST} tỏi học phí ra Trường học (đang có ${player.cash} tỏi, thiếu ${shortfall} tỏi). Hãy bán nhà hoặc vay Ngân hàng trước.`,
				shortfall,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}

		player.cash -= SCHOOL_TUITION_COST;
		player.inSchool = false;

		await saveMatch(db, conversationId, match, now);

		return {
			ok: true,
			method: "tuition",
			player: player.name,
			escaped: true,
			tuitionPaid: SCHOOL_TUITION_COST,
			playerCash: player.cash,
			usedCard: null,
			dice: null,
			diceTotal: null,
			move: null,
			warnings,
			endGameSignals: detectEndGameSignals(match, nowMs),
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (input.method === "support_card") {
		const hasExplicitLookup =
			Boolean(input.cardId?.trim()) || Boolean(input.cardName?.trim());
		const cardIndex = hasExplicitLookup
			? findHeldCardIndex(player.supportCards, {
					cardId: input.cardId,
					cardName: input.cardName,
				})
			: findHeldCardIndex(player.supportCards, {
					effect: "free_school_escape",
				});

		if (cardIndex === -1) {
			return {
				ok: false,
				error: `${player.name} không có thẻ Hỗ trợ ra Trường học miễn phí trong túi đồ.`,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}

		const [usedCard] = player.supportCards.splice(cardIndex, 1);
		if (!usedCard) {
			return {
				ok: false,
				error: `Không thể lấy thẻ Hỗ trợ của ${player.name}.`,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}

		if (usedCard.effect !== "free_school_escape") {
			warnings.push(
				`Thẻ "${usedCard.name}" không phải thẻ Ra Trường Miễn Phí chuẩn trong bộ mẫu nhưng vẫn được dùng để ra Trường học theo tường thuật.`,
			);
		}

		player.inSchool = false;
		await saveMatch(db, conversationId, match, now);

		return {
			ok: true,
			method: "support_card",
			player: player.name,
			escaped: true,
			tuitionPaid: 0,
			playerCash: player.cash,
			usedCard,
			dice: null,
			diceTotal: null,
			move: null,
			warnings,
			endGameSignals: detectEndGameSignals(match, nowMs),
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	// method === "dice"
	let dice: [number, number];
	if (input.dice !== undefined) {
		if (
			!Array.isArray(input.dice) ||
			input.dice.length !== 2 ||
			!isValidDieValue(input.dice[0]) ||
			!isValidDieValue(input.dice[1])
		) {
			return {
				ok: false,
				error:
					"Kết quả xúc xắc phải là cặp hai số nguyên từ 1 đến 6 (ví dụ [1, 1] hoặc [6, 6]).",
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}
		dice = [input.dice[0], input.dice[1]];
	} else {
		const rollDie = () =>
			Math.min(6, Math.max(1, Math.floor(random() * 6) + 1));
		dice = [rollDie(), rollDie()];
	}

	const diceTotal = dice[0] + dice[1];
	const isLuckyDouble =
		(dice[0] === 1 && dice[1] === 1) || (dice[0] === 6 && dice[1] === 6);

	if (!isLuckyDouble) {
		return {
			ok: true,
			method: "dice",
			player: player.name,
			escaped: false,
			tuitionPaid: 0,
			playerCash: player.cash,
			usedCard: null,
			dice,
			diceTotal,
			move: null,
			warnings,
			endGameSignals: detectEndGameSignals(match, nowMs),
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	// Ra đôi 1 hoặc đôi 6: giải phóng khỏi Trường học trước khi di chuyển đúng tổng số bước
	player.inSchool = false;
	const applied = applyPlayerMove(match, player, { steps: diceTotal }, nowMs);
	if (!applied.ok) {
		return {
			ok: false,
			error: applied.error,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	warnings.push(...applied.move.warnings);
	await saveMatch(db, conversationId, match, now);

	return {
		ok: true,
		method: "dice",
		player: player.name,
		escaped: true,
		tuitionPaid: 0,
		playerCash: player.cash,
		usedCard: null,
		dice,
		diceTotal,
		move: applied.move,
		warnings,
		endGameSignals: detectEndGameSignals(match, nowMs),
		snapshot: buildCompactSnapshot(match, nowMs),
	};
}

export interface PlayerAdjustment {
	player: string;
	tile?: number;
	cash?: number;
	cashDelta?: number;
	debt?: number;
	debtDelta?: number;
	bankrupt?: boolean;
	inSchool?: boolean;
	challengeStreak?: number;
	supportCards?: string[];
	addSupportCards?: string[];
	removeSupportCards?: string[];
	clearStuckCard?: boolean;
}

export interface PropertyAdjustment {
	tile: number;
	owner: string | null;
}

export interface QAAdjustment {
	id?: string;
	remove?: boolean;
	player?: string;
	tile?: number;
	difficulty?: QuestionDifficulty;
	question?: string;
	playerAnswer?: string;
	correct?: boolean;
	explanation?: string;
	stealer?: string | null;
}

export interface AdjustGameStateInput {
	reason: string;
	playerAdjustments?: PlayerAdjustment[];
	propertyAdjustments?: PropertyAdjustment[];
	qaAdjustments?: QAAdjustment[];
	clearActiveSteal?: boolean;
}

export type AdjustGameStateResult =
	| {
			ok: true;
			reason: string;
			changes: string[];
			warnings: string[];
			endGameSignals: EndGameSignal[];
			snapshot: CompactMatchSnapshot;
	  }
	| {
			ok: false;
			error: string;
			snapshot?: CompactMatchSnapshot;
	  };

function applyPlayerAdjustment(
	draft: MatchState,
	adj: PlayerAdjustment,
	changes: string[],
	warnings: string[],
): string | null {
	const player = findPlayer(draft, adj.player);
	if (!player) {
		return `Không tìm thấy Người chơi "${adj.player}" trong Ván chơi.`;
	}

	if (adj.tile !== undefined) {
		if (!Number.isInteger(adj.tile) || adj.tile < 0 || adj.tile >= BOARD_SIZE) {
			return `Chỉ số ô không hợp lệ (${adj.tile}) cho ${player.name}. Bàn cờ có 40 ô từ 0 đến ${BOARD_SIZE - 1}.`;
		}
		player.tile = adj.tile;
		changes.push(`${player.name} → Ô ${adj.tile}`);
	}

	if (adj.cash !== undefined && adj.cashDelta !== undefined) {
		return `Không thể truyền đồng thời cả cash và cashDelta cho ${player.name}.`;
	}
	if (adj.cash !== undefined) {
		if (!Number.isInteger(adj.cash) || adj.cash < 0) {
			return `Số tiền mặt phải là số nguyên không âm (hiện nhận ${adj.cash}).`;
		}
		player.cash = adj.cash;
		changes.push(`${player.name}: tiền ${adj.cash} tỏi`);
	} else if (adj.cashDelta !== undefined) {
		if (!Number.isInteger(adj.cashDelta)) {
			return `Mức thay đổi tiền mặt (cashDelta) phải là số nguyên (hiện nhận ${adj.cashDelta}).`;
		}
		const nextCash = player.cash + adj.cashDelta;
		if (nextCash < 0) {
			return `Điều chỉnh tiền mặt ${adj.cashDelta} tỏi khiến ${player.name} bị âm tiền (${nextCash} tỏi).`;
		}
		player.cash = nextCash;
		const sign = adj.cashDelta >= 0 ? "+" : "";
		changes.push(
			`${player.name}: tiền ${sign}${adj.cashDelta} → ${nextCash} tỏi`,
		);
	}

	if (adj.debt !== undefined && adj.debtDelta !== undefined) {
		return `Không thể truyền đồng thời cả debt và debtDelta cho ${player.name}.`;
	}
	if (adj.debt !== undefined) {
		if (!Number.isInteger(adj.debt) || adj.debt < 0) {
			return `Số tiền nợ phải là số nguyên không âm (hiện nhận ${adj.debt}).`;
		}
		player.debt = adj.debt;
		changes.push(`${player.name}: nợ ${adj.debt} tỏi`);
	} else if (adj.debtDelta !== undefined) {
		if (!Number.isInteger(adj.debtDelta)) {
			return `Mức thay đổi tiền nợ (debtDelta) phải là số nguyên (hiện nhận ${adj.debtDelta}).`;
		}
		const nextDebt = player.debt + adj.debtDelta;
		if (nextDebt < 0) {
			return `Điều chỉnh nợ ${adj.debtDelta} tỏi khiến ${player.name} bị âm nợ (${nextDebt} tỏi).`;
		}
		player.debt = nextDebt;
		const sign = adj.debtDelta >= 0 ? "+" : "";
		changes.push(
			`${player.name}: nợ ${sign}${adj.debtDelta} → ${nextDebt} tỏi`,
		);
	}

	if (adj.inSchool !== undefined) {
		player.inSchool = adj.inSchool;
		changes.push(
			adj.inSchool
				? `${player.name}: vào Trường học`
				: `${player.name}: ra Trường học`,
		);
		if (adj.inSchool && player.tile !== SCHOOL_TILE) {
			warnings.push(
				`${player.name} được đặt trạng thái bị phạt Trường học nhưng hiện đang ở Ô ${player.tile} (khác Ô 10).`,
			);
		}
	}

	if (adj.challengeStreak !== undefined) {
		if (!Number.isInteger(adj.challengeStreak) || adj.challengeStreak < 0) {
			return `Chuỗi Thử thách phải là số nguyên không âm (hiện nhận ${adj.challengeStreak}).`;
		}
		player.challengeStreak = adj.challengeStreak;
		changes.push(`${player.name}: chuỗi Thử thách ${adj.challengeStreak}`);
		if (adj.challengeStreak >= CHALLENGE_STREAK_TARGET) {
			warnings.push(
				`Chuỗi Thử thách của ${player.name} đang là ${adj.challengeStreak} (vượt ngưỡng tự thưởng ${CHALLENGE_STREAK_TARGET}).`,
			);
		}
	}

	if (adj.supportCards !== undefined) {
		const rebuilt: HeldSupportCard[] = [];
		for (const rawName of adj.supportCards) {
			const trimmed = rawName.trim();
			if (!trimmed) continue;
			rebuilt.push(buildHeldSupportCard(trimmed).card);
		}
		player.supportCards = rebuilt;
		changes.push(`${player.name}: cập nhật ${rebuilt.length} thẻ Hỗ trợ`);
	}

	if (adj.addSupportCards !== undefined && adj.addSupportCards.length > 0) {
		const addedNames: string[] = [];
		for (const rawName of adj.addSupportCards) {
			const trimmed = rawName.trim();
			if (!trimmed) continue;
			const built = buildHeldSupportCard(trimmed);
			player.supportCards.push(built.card);
			addedNames.push(built.card.name);
		}
		if (addedNames.length > 0) {
			changes.push(`${player.name}: thêm thẻ ${addedNames.join(", ")}`);
		}
	}

	if (
		adj.removeSupportCards !== undefined &&
		adj.removeSupportCards.length > 0
	) {
		const removedNames: string[] = [];
		for (const rawName of adj.removeSupportCards) {
			const idx = findHeldCardIndex(player.supportCards, {
				cardId: rawName,
				cardName: rawName,
			});
			if (idx !== -1) {
				const [removed] = player.supportCards.splice(idx, 1);
				if (removed) removedNames.push(removed.name);
			} else {
				warnings.push(
					`Không thấy thẻ Hỗ trợ "${rawName}" trong túi đồ của ${player.name} để gỡ.`,
				);
			}
		}
		if (removedNames.length > 0) {
			changes.push(`${player.name}: gỡ thẻ ${removedNames.join(", ")}`);
		}
	}

	if (adj.clearStuckCard) {
		player.stuckCard = null;
		changes.push(`${player.name}: xóa thẻ câu hỏi kẹt`);
	}

	if (adj.bankrupt === true) {
		player.bankrupt = true;
		player.inSchool = false;
		player.stuckCard = null;
		const returned: number[] = [];
		for (const [tileKey, owner] of Object.entries(draft.properties)) {
			if (owner === player.name) {
				delete draft.properties[tileKey];
				const tileNum = Number(tileKey);
				if (Number.isInteger(tileNum)) returned.push(tileNum);
			}
		}
		changes.push(
			returned.length > 0
				? `${player.name}: phá sản (thu hồi ${returned.length} nhà)`
				: `${player.name}: phá sản`,
		);
	} else if (adj.bankrupt === false) {
		player.bankrupt = false;
		changes.push(`${player.name}: khôi phục thi đấu`);
		if (player.debt > MAX_DEBT_BEFORE_BANKRUPTCY) {
			warnings.push(
				`${player.name} được giữ trạng thái chưa phá sản dù nợ hiện là ${player.debt} tỏi (vượt ngưỡng ${MAX_DEBT_BEFORE_BANKRUPTCY} tỏi).`,
			);
		}
	} else {
		const bankruptcy = applyBankruptcyIfNeeded(draft, player);
		if (bankruptcy.bankrupted) {
			changes.push(
				bankruptcy.returnedTiles.length > 0
					? `${player.name}: tự động phá sản do nợ ${player.debt} tỏi (thu hồi ${bankruptcy.returnedTiles.length} nhà)`
					: `${player.name}: tự động phá sản do nợ ${player.debt} tỏi`,
			);
		}
	}

	return null;
}

function applyPropertyAdjustment(
	draft: MatchState,
	adj: PropertyAdjustment,
	changes: string[],
	warnings: string[],
): string | null {
	if (!Number.isInteger(adj.tile) || adj.tile < 0 || adj.tile >= BOARD_SIZE) {
		return `Chỉ số ô không hợp lệ (${adj.tile}). Bàn cờ có 40 ô từ 0 đến ${BOARD_SIZE - 1}.`;
	}
	const tile = getTile(adj.tile);
	if (!tile || tile.kind !== "property") {
		return `Ô ${adj.tile}${tile ? ` (${tile.name})` : ""} không phải ô Đất câu hỏi nên không thể gán chủ sở hữu.`;
	}

	const key = String(tile.index);
	if (adj.owner === null) {
		delete draft.properties[key];
		changes.push(`Ô ${tile.index} → Ngân hàng`);
		return null;
	}

	const owner = findPlayer(draft, adj.owner);
	if (!owner) {
		return `Không tìm thấy Người chơi "${adj.owner}" để gán quyền sở hữu Ô ${tile.index}.`;
	}
	if (owner.bankrupt) {
		warnings.push(
			`${owner.name} đang ở trạng thái phá sản nhưng vẫn được gán quyền sở hữu Ô ${tile.index} (${tile.name}).`,
		);
	}
	draft.properties[key] = owner.name;
	changes.push(`Ô ${tile.index} → ${owner.name}`);
	return null;
}

function applyQAAdjustment(
	draft: MatchState,
	adj: QAAdjustment,
	changes: string[],
): string | null {
	let targetIndex = -1;
	if (adj.id !== undefined && adj.id.trim() !== "") {
		targetIndex = draft.qaHistory.findIndex((entry) => entry.id === adj.id);
		if (targetIndex === -1) {
			return `Không tìm thấy bản ghi hỏi–đáp mã "${adj.id}".`;
		}
	} else {
		targetIndex = draft.qaHistory.length - 1;
		if (targetIndex < 0) {
			return "Lịch sử hỏi–đáp hiện đang trống nên không có bản ghi để điều chỉnh.";
		}
	}

	const target = draft.qaHistory[targetIndex];
	if (!target) {
		return "Không tìm thấy bản ghi hỏi–đáp cần điều chỉnh.";
	}

	if (adj.remove) {
		draft.qaHistory.splice(targetIndex, 1);
		changes.push(`Xóa bản ghi hỏi–đáp ${target.id}`);
		return null;
	}

	if (adj.player !== undefined) {
		const found = findPlayer(draft, adj.player);
		if (!found) {
			return `Không tìm thấy Người chơi "${adj.player}" khi cập nhật bản ghi ${target.id}.`;
		}
		target.player = found.name;
	}

	if (adj.tile !== undefined) {
		if (!Number.isInteger(adj.tile) || adj.tile < 0 || adj.tile >= BOARD_SIZE) {
			return `Chỉ số ô không hợp lệ (${adj.tile}) trong bản ghi ${target.id}.`;
		}
		target.tile = adj.tile;
	}

	if (adj.difficulty !== undefined) {
		if (!ALL_DIFFICULTIES.includes(adj.difficulty)) {
			return `Độ khó không hợp lệ ("${String(adj.difficulty)}") trong bản ghi ${target.id}.`;
		}
		target.difficulty = adj.difficulty;
	}

	if (adj.question !== undefined) {
		const trimmed = adj.question.trim();
		if (!trimmed) {
			return `Nội dung câu hỏi trong bản ghi ${target.id} không được để trống.`;
		}
		target.question = trimmed;
	}

	if (adj.playerAnswer !== undefined) {
		target.playerAnswer = adj.playerAnswer.trim();
	}

	if (adj.correct !== undefined) {
		target.correct = adj.correct;
	}

	if (adj.explanation !== undefined) {
		target.explanation = adj.explanation.trim();
	}

	if (adj.stealer !== undefined) {
		if (adj.stealer === null) {
			target.stealer = null;
		} else {
			const stealer = findPlayer(draft, adj.stealer);
			if (!stealer) {
				return `Không tìm thấy Người chơi "${adj.stealer}" cho người cướp câu hỏi trong bản ghi ${target.id}.`;
			}
			target.stealer = stealer.name;
		}
	}

	changes.push(`Cập nhật bản ghi hỏi–đáp ${target.id}`);
	return null;
}

/**
 * Công cụ chỉnh tay trạng thái Ván chơi theo ADR-0004 cho Người điều phối
 * khi nhận diện giọng nói bị nhầm hoặc có ngoại lệ trên bàn cờ giấy ngoài đời.
 * Toàn bộ lô thay đổi được kiểm tra trọn vẹn trước khi lưu để tránh làm lệch dữ liệu.
 */
export async function adjustGameState(
	db: Db,
	conversationId: string,
	input: AdjustGameStateInput,
	now: Date,
): Promise<AdjustGameStateResult> {
	const nowMs = now.getTime();
	const loaded = await loadActiveMatch(
		db,
		conversationId,
		nowMs,
		"Ván chơi đã kết thúc nên không thể điều chỉnh trạng thái nữa.",
	);
	if (!loaded.ok) return loaded;
	const { match } = loaded;

	const playerAdjustments = input.playerAdjustments ?? [];
	const propertyAdjustments = input.propertyAdjustments ?? [];
	const qaAdjustments = input.qaAdjustments ?? [];
	const clearActiveSteal = input.clearActiveSteal === true;

	if (
		playerAdjustments.length === 0 &&
		propertyAdjustments.length === 0 &&
		qaAdjustments.length === 0 &&
		!clearActiveSteal
	) {
		return {
			ok: false,
			error:
				"Cần cung cấp ít nhất một điều chỉnh (Người chơi, quyền sở hữu nhà, lịch sử hỏi–đáp hoặc xóa cơ hội cướp).",
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const reason =
		input.reason?.trim() || "Điều chỉnh thủ công theo yêu cầu Người điều phối";
	const draft = structuredClone(match);
	const changes: string[] = [];
	const warnings: string[] = [];

	for (const adj of playerAdjustments) {
		const error = applyPlayerAdjustment(draft, adj, changes, warnings);
		if (error) {
			return {
				ok: false,
				error,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}
	}

	for (const adj of propertyAdjustments) {
		const error = applyPropertyAdjustment(draft, adj, changes, warnings);
		if (error) {
			return {
				ok: false,
				error,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}
	}

	for (const adj of qaAdjustments) {
		const error = applyQAAdjustment(draft, adj, changes);
		if (error) {
			return {
				ok: false,
				error,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}
	}

	if (clearActiveSteal) {
		draft.activeSteal = null;
		changes.push("Đóng cơ hội cướp câu hỏi đang mở");
	}

	await saveMatch(db, conversationId, draft, now);

	return {
		ok: true,
		reason,
		changes,
		warnings,
		endGameSignals: detectEndGameSignals(draft, nowMs),
		snapshot: buildCompactSnapshot(draft, nowMs),
	};
}
