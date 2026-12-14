import { eq } from "drizzle-orm";
import type { Db } from "#/db";
import { matches } from "#/db/schema";
import {
	BOARD_SIZE,
	DEFAULT_DURATION_MINUTES,
	DEFAULT_STARTING_CASH,
	drawCatalogQuestion,
	findCatalogQuestion,
	getTile,
	MAX_PLAYERS,
	MIN_PLAYERS,
	normalizeVietnamese,
	QUESTION_REWARDS,
	SCHOOL_TILE,
	START_TILE,
	TOTAL_PROPERTY_TILES,
} from "#/game/catalog";
import {
	buildCompactSnapshot,
	buildFullMatchSnapshot,
	computeEffectiveElapsedMs,
	computeMatchRankings,
	listOwnedProperties,
	ownedTilesOf,
} from "#/game/match-helpers";
import type {
	CompactMatchSnapshot,
	EndGameSignal,
	FullMatchSnapshot,
	MatchState,
	PlayerRanking,
	PropertyPrice,
	QAEntry,
	QuestionDifficulty,
	QuestionEntry,
} from "#/game/types";
import {
	ALL_DIFFICULTIES,
	type AppliedMoveResult,
	applyBankruptcyIfNeeded,
	applyPlayerMove,
	DIFFICULTY_LABELS,
	detectEndGameSignals,
	findPlayer,
	type RentPaymentSummary,
	type StartPayoutSummary,
	type TileInfo,
} from "./match-rules-shared";

export {
	applyBankruptcyIfNeeded,
	applyPlayerMove,
	detectEndGameSignals,
	findPlayer,
} from "./match-rules-shared";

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

export interface RecordMoveAndTileInput {
	player: string;
	targetTile?: number;
	steps?: number;
	passedStart?: boolean;
}

export type RecordMoveAndTileResult =
	| {
			ok: true;
			player: string;
			fromTile: number;
			toTile: number;
			passedStart: boolean;
			tile: TileInfo;
			startPayout: StartPayoutSummary | null;
			rentPayment: RentPaymentSummary | null;
			warnings: string[];
			endGameSignals: EndGameSignal[];
			snapshot: CompactMatchSnapshot;
	  }
	| {
			ok: false;
			error: string;
			snapshot?: CompactMatchSnapshot;
	  };

/**
 * Di chuyển một Người chơi tới ô đích (hoặc theo số bước), tự động xử lý vòng qua Ô 0
 * (kèm tự tăng nợ & phá sản), tiền thuê nhà khi dừng trên ô đã có chủ, và cảnh báo mềm theo ADR-0004.
 */
export async function recordMoveAndTile(
	db: Db,
	conversationId: string,
	input: RecordMoveAndTileInput,
	now: Date,
): Promise<RecordMoveAndTileResult> {
	const nowMs = now.getTime();
	const match = await loadMatch(db, conversationId);
	if (!match) {
		return {
			ok: false,
			error:
				"Cuộc trò chuyện này chưa có Ván chơi nào. Hãy khởi tạo Ván chơi trước.",
		};
	}

	const player = findPlayer(match, input.player);
	if (!player) {
		return {
			ok: false,
			error: `Không tìm thấy Người chơi "${input.player}" trong Ván chơi.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (player.bankrupt) {
		return {
			ok: false,
			error: `Người chơi ${player.name} đã phá sản và rời khỏi Ván chơi.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const applied = applyPlayerMove(match, player, {
		targetTile: input.targetTile,
		steps: input.steps,
		passedStart: input.passedStart,
	});
	if (!applied.ok) {
		return {
			ok: false,
			error: applied.error,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	await saveMatch(db, conversationId, match, now);

	return {
		ok: true,
		player: player.name,
		...applied.move,
		snapshot: buildCompactSnapshot(match, nowMs),
	};
}

export interface DrawQuestionInput {
	player?: string;
	tile?: number;
	difficulty?: QuestionDifficulty;
}

export type DrawQuestionResult =
	| {
			ok: true;
			player: string | null;
			tile: number | null;
			tileName: string | null;
			theme: string;
			themeMatched: boolean;
			difficulty: QuestionDifficulty;
			reward: number;
			questionId: string;
			question: string;
			answer: string;
			explanation: string;
			remainingDifficulties: QuestionDifficulty[];
			warnings: string[];
	  }
	| {
			ok: false;
			error: string;
			failedDifficulties?: QuestionDifficulty[];
			remainingDifficulties?: QuestionDifficulty[];
	  };

/**
 * Rút một câu hỏi mẫu từ bộ dữ liệu theo chủ đề ô và độ khó Dễ / Vừa / Khó.
 * Tôn trọng các mức độ còn lại nếu Người chơi đang kẹt thẻ câu hỏi ở ô đó và tránh lặp câu đã hỏi.
 */
export async function drawQuestion(
	db: Db,
	conversationId: string,
	input: DrawQuestionInput,
	random: () => number,
): Promise<DrawQuestionResult> {
	const match = await loadMatch(db, conversationId);
	const warnings: string[] = [];

	let resolvedPlayerName: string | null = null;
	let playerTile: number | null = null;
	let stuckCard: {
		tile: number;
		failedDifficulties: QuestionDifficulty[];
	} | null = null;

	if (input.player !== undefined) {
		if (!match) {
			return {
				ok: false,
				error:
					"Cuộc trò chuyện này chưa có Ván chơi nào để tra cứu thông tin Người chơi.",
			};
		}
		const found = findPlayer(match, input.player);
		if (!found) {
			return {
				ok: false,
				error: `Không tìm thấy Người chơi "${input.player}" trong Ván chơi.`,
			};
		}
		resolvedPlayerName = found.name;
		playerTile = found.tile;
		stuckCard = found.stuckCard;
	}

	const tileIndex = input.tile !== undefined ? input.tile : playerTile;
	let tileTheme: string | undefined;
	let tileName: string | null = null;

	if (tileIndex !== null) {
		if (
			!Number.isInteger(tileIndex) ||
			tileIndex < 0 ||
			tileIndex >= BOARD_SIZE
		) {
			return {
				ok: false,
				error: `Chỉ số ô không hợp lệ (${tileIndex}). Bàn cờ có 40 ô từ 0 đến ${BOARD_SIZE - 1}.`,
			};
		}
		const tile = getTile(tileIndex);
		if (tile) {
			tileName = tile.name;
			if (tile.kind === "property") {
				tileTheme = tile.theme;
			} else {
				warnings.push(
					`Ô ${tile.index} (${tile.name}) không phải ô Đất câu hỏi, vẫn rút câu hỏi mẫu theo độ khó yêu cầu.`,
				);
			}
		}
	}

	const activeStuck =
		stuckCard !== null && (tileIndex === null || stuckCard.tile === tileIndex)
			? stuckCard
			: null;

	const remainingDifficulties: QuestionDifficulty[] = activeStuck
		? ALL_DIFFICULTIES.filter(
				(diff) => !activeStuck.failedDifficulties.includes(diff),
			)
		: [...ALL_DIFFICULTIES];

	let difficulty = input.difficulty;
	if (difficulty === undefined) {
		difficulty = remainingDifficulties[0] ?? "easy";
	} else if (!ALL_DIFFICULTIES.includes(difficulty)) {
		return {
			ok: false,
			error: `Độ khó không hợp lệ ("${String(difficulty)}"). Chỉ hỗ trợ easy (Dễ), medium (Vừa) hoặc hard (Khó).`,
		};
	} else if (activeStuck?.failedDifficulties.includes(difficulty)) {
		const remainingText = remainingDifficulties
			.map((d) => DIFFICULTY_LABELS[d])
			.join(", ");
		return {
			ok: false,
			error: `${resolvedPlayerName ?? "Người chơi"} đã trả lời sai mức ${DIFFICULTY_LABELS[difficulty]} ở thẻ hiện tại. Hãy chọn mức còn lại: ${remainingText}.`,
			failedDifficulties: [...activeStuck.failedDifficulties],
			remainingDifficulties,
		};
	}

	const excludeQuestions = match
		? match.qaHistory.map((entry) => entry.question)
		: [];
	const drawn = drawCatalogQuestion({
		difficulty,
		theme: tileTheme,
		excludeQuestions,
		random,
	});
	if (!drawn) {
		return {
			ok: false,
			error: `Không tìm thấy câu hỏi mức ${DIFFICULTY_LABELS[difficulty]} trong bộ dữ liệu mẫu.`,
		};
	}

	const themeMatched = tileTheme
		? normalizeVietnamese(drawn.theme) === normalizeVietnamese(tileTheme)
		: true;

	return {
		ok: true,
		player: resolvedPlayerName,
		tile: tileIndex,
		tileName,
		theme: drawn.theme,
		themeMatched,
		difficulty: drawn.difficulty,
		reward: QUESTION_REWARDS[drawn.difficulty],
		questionId: drawn.id,
		question: drawn.question,
		answer: drawn.answer,
		explanation: drawn.explanation,
		remainingDifficulties,
		warnings,
	};
}

export interface PurchaseOptionSummary {
	tile: number;
	tileName: string;
	price: PropertyPrice;
	rent: number;
	resale: number;
	unowned: boolean;
	owner: string | null;
	affordable: boolean;
	shortfall: number;
}

export interface RecordQuestionResultInput {
	player: string;
	tile?: number;
	steps?: number;
	passedStart?: boolean;
	difficulty: QuestionDifficulty;
	question: string;
	playerAnswer: string;
	correct: boolean;
	explanation?: string;
	cardRef?: string;
}

export type RecordQuestionResultOutput =
	| {
			ok: true;
			player: string;
			tile: number;
			tileName: string;
			difficulty: QuestionDifficulty;
			correct: boolean;
			reward: number;
			move: AppliedMoveResult | null;
			catalogMatch: QuestionEntry | null;
			purchaseOption: PurchaseOptionSummary | null;
			stealOpened: boolean;
			sentToSchool: boolean;
			remainingDifficulties: QuestionDifficulty[];
			qaEntry: QAEntry;
			warnings: string[];
			endGameSignals: EndGameSignal[];
			snapshot: CompactMatchSnapshot;
	  }
	| {
			ok: false;
			error: string;
			snapshot?: CompactMatchSnapshot;
	  };

/**
 * Ghi nhận kết quả một lượt hỏi–đáp (hỗ trợ gộp luôn bước di chuyển đến ô trong cùng lời gọi).
 * Đối chiếu bộ câu hỏi mẫu nếu khớp hoặc chấp nhận câu hỏi thẻ giấy tự do, lưu lịch sử hỏi–đáp,
 * thưởng 1/2/3 tỏi khi đúng, hoặc mở quyền cướp + phạt vào Ô 10 sau 3 mức sai.
 */
export async function recordQuestionResult(
	db: Db,
	conversationId: string,
	input: RecordQuestionResultInput,
	now: Date,
): Promise<RecordQuestionResultOutput> {
	const nowMs = now.getTime();
	const match = await loadMatch(db, conversationId);
	if (!match) {
		return {
			ok: false,
			error:
				"Cuộc trò chuyện này chưa có Ván chơi nào. Hãy khởi tạo Ván chơi trước.",
		};
	}

	const player = findPlayer(match, input.player);
	if (!player) {
		return {
			ok: false,
			error: `Không tìm thấy Người chơi "${input.player}" trong Ván chơi.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (player.bankrupt) {
		return {
			ok: false,
			error: `Người chơi ${player.name} đã phá sản và rời khỏi Ván chơi.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (!ALL_DIFFICULTIES.includes(input.difficulty)) {
		return {
			ok: false,
			error: `Độ khó không hợp lệ ("${String(input.difficulty)}"). Chỉ hỗ trợ easy (Dễ), medium (Vừa) hoặc hard (Khó).`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const questionText =
		typeof input.question === "string" ? input.question.trim() : "";
	if (!questionText) {
		return {
			ok: false,
			error: "Nội dung câu hỏi không được để trống.",
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const warnings: string[] = [];
	const endGameSignals: EndGameSignal[] = [];
	let move: AppliedMoveResult | null = null;

	const shouldMove =
		input.steps !== undefined ||
		(input.tile !== undefined && input.tile !== player.tile) ||
		input.passedStart === true;

	if (shouldMove) {
		const applied = applyPlayerMove(match, player, {
			targetTile: input.tile,
			steps: input.steps,
			passedStart: input.passedStart,
		});
		if (!applied.ok) {
			return {
				ok: false,
				error: applied.error,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}
		move = applied.move;
		warnings.push(...applied.move.warnings);
		endGameSignals.push(...applied.move.endGameSignals);
	} else if (input.tile !== undefined) {
		if (
			!Number.isInteger(input.tile) ||
			input.tile < 0 ||
			input.tile >= BOARD_SIZE
		) {
			return {
				ok: false,
				error: `Chỉ số ô không hợp lệ (${input.tile}). Bàn cờ có 40 ô từ 0 đến ${BOARD_SIZE - 1}.`,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}
	}

	const qaTile = player.tile;
	const tile = getTile(qaTile);
	const tileName = tile?.name ?? `Ô ${qaTile}`;

	if (tile && tile.kind !== "property") {
		warnings.push(
			`Ô ${qaTile} (${tileName}) không phải ô Đất câu hỏi, vẫn ghi nhận kết quả hỏi–đáp theo tường thuật.`,
		);
	}

	const catalogMatch =
		findCatalogQuestion(questionText, input.difficulty) ??
		findCatalogQuestion(questionText);
	const resolvedExplanation =
		input.explanation?.trim() || catalogMatch?.explanation || "";
	const resolvedCardRef = input.cardRef?.trim() || catalogMatch?.id;

	const baseReward = QUESTION_REWARDS[input.difficulty];
	let reward = 0;
	let purchaseOption: PurchaseOptionSummary | null = null;
	let stealOpened = false;
	let sentToSchool = false;
	let remainingDifficulties: QuestionDifficulty[] = [];

	if (input.correct) {
		reward = baseReward;
		player.cash += reward;
		player.stuckCard = null;
		if (match.activeSteal?.status === "open") {
			match.activeSteal = null;
		}

		if (tile?.kind === "property") {
			const owner = match.properties[String(qaTile)] ?? null;
			if (owner === null) {
				const affordable = player.cash >= tile.price;
				purchaseOption = {
					tile: tile.index,
					tileName: tile.name,
					price: tile.price,
					rent: tile.rent,
					resale: tile.resale,
					unowned: true,
					owner: null,
					affordable,
					shortfall: affordable ? 0 : tile.price - player.cash,
				};
			} else {
				purchaseOption = {
					tile: tile.index,
					tileName: tile.name,
					price: tile.price,
					rent: tile.rent,
					resale: tile.resale,
					unowned: false,
					owner,
					affordable: false,
					shortfall: 0,
				};
			}
		}
	} else {
		stealOpened = true;
		if (player.stuckCard && player.stuckCard.tile === qaTile) {
			if (player.stuckCard.failedDifficulties.includes(input.difficulty)) {
				warnings.push(
					`${player.name} đã từng sai mức ${DIFFICULTY_LABELS[input.difficulty]} trên thẻ ở Ô ${qaTile} trước đó.`,
				);
			} else {
				player.stuckCard.failedDifficulties.push(input.difficulty);
			}
			if (resolvedCardRef && !player.stuckCard.cardRef) {
				player.stuckCard.cardRef = resolvedCardRef;
			}
		} else {
			player.stuckCard = {
				tile: qaTile,
				...(resolvedCardRef ? { cardRef: resolvedCardRef } : {}),
				failedDifficulties: [input.difficulty],
			};
		}

		match.activeSteal = {
			tile: qaTile,
			difficulty: input.difficulty,
			question: questionText,
			originalPlayer: player.name,
			reward: baseReward,
			status: "open",
			stealer: null,
		};

		const failedAllThree = ALL_DIFFICULTIES.every((diff) =>
			player.stuckCard?.failedDifficulties.includes(diff),
		);
		if (failedAllThree) {
			sentToSchool = true;
			// Phạt vào thẳng Ô 10 (Trường học), tuyệt đối không tính đi qua Ô 0.
			player.tile = SCHOOL_TILE;
			player.inSchool = true;
			player.stuckCard = null;
			remainingDifficulties = [];
		} else {
			remainingDifficulties = ALL_DIFFICULTIES.filter(
				(diff) => !player.stuckCard?.failedDifficulties.includes(diff),
			);
		}
	}

	const qaEntry: QAEntry = {
		id: `qa-${match.qaHistory.length + 1}`,
		timestamp: nowMs,
		player: player.name,
		tile: qaTile,
		difficulty: input.difficulty,
		question: questionText,
		playerAnswer:
			typeof input.playerAnswer === "string" ? input.playerAnswer.trim() : "",
		correct: input.correct,
		explanation: resolvedExplanation,
		stealer: null,
	};
	match.qaHistory.push(qaEntry);

	await saveMatch(db, conversationId, match, now);

	return {
		ok: true,
		player: player.name,
		tile: qaTile,
		tileName,
		difficulty: input.difficulty,
		correct: input.correct,
		reward,
		move,
		catalogMatch,
		purchaseOption,
		stealOpened,
		sentToSchool,
		remainingDifficulties,
		qaEntry,
		warnings,
		endGameSignals,
		snapshot: buildCompactSnapshot(match, nowMs),
	};
}

export interface ResolveStealInput {
	stealer: string;
	correct?: boolean;
	stealerAnswer?: string;
}

export type ResolveStealResult =
	| {
			ok: true;
			stealer: string;
			originalPlayer: string;
			tile: number;
			difficulty: QuestionDifficulty;
			correct: boolean;
			reward: number;
			escapedSchool: boolean;
			warnings: string[];
			snapshot: CompactMatchSnapshot;
	  }
	| {
			ok: false;
			error: string;
			snapshot?: CompactMatchSnapshot;
	  };

/**
 * Xử lý một Người chơi khác cướp câu hỏi đang mở sau khi có người trả lời sai.
 * Nếu cướp đúng: cộng thưởng tương ứng độ khó, cập nhật người cướp vào lịch sử hỏi–đáp,
 * và giải phóng ngay khỏi Trường học nếu người cướp đang bị phạt.
 */
export async function resolveSteal(
	db: Db,
	conversationId: string,
	input: ResolveStealInput,
	now: Date,
): Promise<ResolveStealResult> {
	const nowMs = now.getTime();
	const match = await loadMatch(db, conversationId);
	if (!match) {
		return {
			ok: false,
			error:
				"Cuộc trò chuyện này chưa có Ván chơi nào. Hãy khởi tạo Ván chơi trước.",
		};
	}

	const activeSteal = match.activeSteal;
	if (!activeSteal || activeSteal.status !== "open") {
		return {
			ok: false,
			error: "Hiện không có câu hỏi nào đang mở quyền cướp.",
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const stealer = findPlayer(match, input.stealer);
	if (!stealer) {
		return {
			ok: false,
			error: `Không tìm thấy Người chơi "${input.stealer}" trong Ván chơi.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (stealer.bankrupt) {
		return {
			ok: false,
			error: `Người chơi ${stealer.name} đã phá sản nên không thể cướp câu hỏi.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (stealer.name === activeSteal.originalPlayer) {
		return {
			ok: false,
			error: `${stealer.name} là người vừa trả lời sai câu này nên không thể tự cướp câu hỏi của chính mình.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const isCorrect = input.correct ?? true;
	let reward = 0;
	let escapedSchool = false;

	if (isCorrect) {
		reward = activeSteal.reward;
		stealer.cash += reward;

		if (stealer.inSchool) {
			stealer.inSchool = false;
			escapedSchool = true;
		}

		activeSteal.status = "resolved";
		activeSteal.stealer = stealer.name;

		for (let i = match.qaHistory.length - 1; i >= 0; i -= 1) {
			const entry = match.qaHistory[i];
			if (
				entry &&
				!entry.correct &&
				entry.stealer === null &&
				entry.player === activeSteal.originalPlayer &&
				entry.tile === activeSteal.tile &&
				entry.difficulty === activeSteal.difficulty
			) {
				entry.stealer = stealer.name;
				break;
			}
		}

		await saveMatch(db, conversationId, match, now);
	}

	return {
		ok: true,
		stealer: stealer.name,
		originalPlayer: activeSteal.originalPlayer,
		tile: activeSteal.tile,
		difficulty: activeSteal.difficulty,
		correct: isCorrect,
		reward,
		escapedSchool,
		warnings: [],
		snapshot: buildCompactSnapshot(match, nowMs),
	};
}

export type PropertyTradeAction = "buy" | "sell";

export interface TradePropertyInput {
	player: string;
	action: PropertyTradeAction;
	tile?: number;
}

export type TradePropertyResult =
	| {
			ok: true;
			action: PropertyTradeAction;
			player: string;
			tile: number;
			tileName: string;
			amount: number;
			price: PropertyPrice;
			rent: number;
			resale: number;
			playerCash: number;
			playerHouses: number;
			ownedHouseCount: number;
			totalHouses: number;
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

/**
 * Mua ô Đất câu hỏi chưa có chủ (trừ đúng giá mua 5–10 tỏi, kiểm soát trần 27 nhà)
 * hoặc bán lại nhà đang sở hữu về Ngân hàng theo bảng giá bán lại (3–6 tỏi).
 */
export async function tradeProperty(
	db: Db,
	conversationId: string,
	input: TradePropertyInput,
	now: Date,
): Promise<TradePropertyResult> {
	const nowMs = now.getTime();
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
			error: "Ván chơi đã kết thúc nên không thể mua bán nhà nữa.",
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const player = findPlayer(match, input.player);
	if (!player) {
		return {
			ok: false,
			error: `Không tìm thấy Người chơi "${input.player}" trong Ván chơi.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (player.bankrupt) {
		return {
			ok: false,
			error: `Người chơi ${player.name} đã phá sản và rời khỏi Ván chơi.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (input.action !== "buy" && input.action !== "sell") {
		return {
			ok: false,
			error: `Hành động giao dịch nhà không hợp lệ ("${String(input.action)}"). Chỉ hỗ trợ "buy" (mua) hoặc "sell" (bán).`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const tileIndex =
		input.tile !== undefined
			? input.tile
			: input.action === "buy"
				? player.tile
				: undefined;

	if (tileIndex === undefined) {
		const owned = ownedTilesOf(match.properties, player.name);
		const ownedHint =
			owned.length > 0
				? ` Các ô ${player.name} đang sở hữu: ${owned.join(", ")}.`
				: ` ${player.name} hiện không sở hữu ngôi nhà nào.`;
		return {
			ok: false,
			error: `Cần chỉ định chỉ số ô Đất câu hỏi muốn bán.${ownedHint}`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (
		!Number.isInteger(tileIndex) ||
		tileIndex < 0 ||
		tileIndex >= BOARD_SIZE
	) {
		return {
			ok: false,
			error: `Chỉ số ô không hợp lệ (${tileIndex}). Bàn cờ có 40 ô từ 0 đến ${BOARD_SIZE - 1}.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const tile = getTile(tileIndex);
	if (!tile || tile.kind !== "property") {
		return {
			ok: false,
			error: `Ô ${tileIndex}${tile ? ` (${tile.name})` : ""} không phải ô Đất câu hỏi nên không thể mua hoặc bán nhà.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const tileKey = String(tile.index);
	const currentOwner = match.properties[tileKey] ?? null;
	const warnings: string[] = [];

	if (input.action === "buy") {
		if (currentOwner === player.name) {
			return {
				ok: false,
				error: `${player.name} đã sở hữu Ô ${tile.index} (${tile.name}) rồi.`,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}
		if (currentOwner !== null) {
			return {
				ok: false,
				error: `Ô ${tile.index} (${tile.name}) đã thuộc sở hữu của ${currentOwner}, không thể mua lại.`,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}

		const currentOwnedTotal = listOwnedProperties(match.properties).length;
		const playerOwnedTotal = ownedTilesOf(match.properties, player.name).length;
		if (
			currentOwnedTotal >= TOTAL_PROPERTY_TILES ||
			playerOwnedTotal >= TOTAL_PROPERTY_TILES
		) {
			return {
				ok: false,
				error: `Bàn cờ đã đạt tối đa ${TOTAL_PROPERTY_TILES} ngôi nhà, không thể xây thêm.`,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}

		if (player.cash < tile.price) {
			const shortfall = tile.price - player.cash;
			return {
				ok: false,
				error: `${player.name} không đủ tiền mặt để mua Ô ${tile.index} (${tile.name}) giá ${tile.price} tỏi (đang có ${player.cash} tỏi, thiếu ${shortfall} tỏi). Hãy bán nhà hoặc vay Ngân hàng trước.`,
				shortfall,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}

		if (player.tile !== tile.index) {
			warnings.push(
				`${player.name} đang đứng ở Ô ${player.tile} nhưng được ghi nhận mua nhà tại Ô ${tile.index} (${tile.name}). Hãy xác nhận lại với Người điều phối.`,
			);
		}
		if (player.inSchool) {
			warnings.push(
				`${player.name} hiện đang bị phạt ở Trường học nhưng vẫn được ghi nhận mua nhà tại Ô ${tile.index} (${tile.name}).`,
			);
		}
		if (player.stuckCard?.tile === tile.index) {
			warnings.push(
				`${player.name} đang bị kẹt thẻ câu hỏi ở Ô ${tile.index} (${tile.name}) nhưng vẫn mua nhà tại ô này. Hãy xác nhận lại với Người điều phối.`,
			);
		}

		player.cash -= tile.price;
		match.properties[tileKey] = player.name;

		await saveMatch(db, conversationId, match, now);

		const ownedHouseCount = listOwnedProperties(match.properties).length;
		const playerHouses = ownedTilesOf(match.properties, player.name).length;

		return {
			ok: true,
			action: "buy",
			player: player.name,
			tile: tile.index,
			tileName: tile.name,
			amount: tile.price,
			price: tile.price,
			rent: tile.rent,
			resale: tile.resale,
			playerCash: player.cash,
			playerHouses,
			ownedHouseCount,
			totalHouses: TOTAL_PROPERTY_TILES,
			warnings,
			endGameSignals: detectEndGameSignals(match, nowMs),
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (currentOwner !== player.name) {
		return {
			ok: false,
			error:
				currentOwner === null
					? `Ô ${tile.index} (${tile.name}) hiện chưa có chủ nên ${player.name} không thể bán.`
					: `Ô ${tile.index} (${tile.name}) thuộc sở hữu của ${currentOwner}, không phải của ${player.name}.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	delete match.properties[tileKey];
	player.cash += tile.resale;

	await saveMatch(db, conversationId, match, now);

	const ownedHouseCount = listOwnedProperties(match.properties).length;
	const playerHouses = ownedTilesOf(match.properties, player.name).length;

	return {
		ok: true,
		action: "sell",
		player: player.name,
		tile: tile.index,
		tileName: tile.name,
		amount: tile.resale,
		price: tile.price,
		rent: tile.rent,
		resale: tile.resale,
		playerCash: player.cash,
		playerHouses,
		ownedHouseCount,
		totalHouses: TOTAL_PROPERTY_TILES,
		warnings,
		endGameSignals: detectEndGameSignals(match, nowMs),
		snapshot: buildCompactSnapshot(match, nowMs),
	};
}

export type DebtAction = "borrow" | "repay";

export interface ManageDebtInput {
	player: string;
	action: DebtAction;
	amount: number;
}

export type ManageDebtResult =
	| {
			ok: true;
			action: DebtAction;
			player: string;
			amount: number;
			cash: number;
			debt: number;
			bankrupted: boolean;
			returnedTiles: number[];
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

/**
 * Xử lý vay Ngân hàng (`borrow`) hoặc trả nợ (`repay`).
 * Khi tổng nợ vượt quá 9 tỏi, tự động đánh dấu Người chơi phá sản, thu hồi toàn bộ nhà về Ngân hàng
 * và kiểm tra tín hiệu kết thúc ván nếu chỉ còn 1 Người chơi chưa phá sản.
 */
export async function manageDebt(
	db: Db,
	conversationId: string,
	input: ManageDebtInput,
	now: Date,
): Promise<ManageDebtResult> {
	const nowMs = now.getTime();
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
			error: "Ván chơi đã kết thúc nên không thể vay hoặc trả nợ nữa.",
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const player = findPlayer(match, input.player);
	if (!player) {
		return {
			ok: false,
			error: `Không tìm thấy Người chơi "${input.player}" trong Ván chơi.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (player.bankrupt) {
		return {
			ok: false,
			error: `Người chơi ${player.name} đã phá sản và rời khỏi Ván chơi.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (input.action !== "borrow" && input.action !== "repay") {
		return {
			ok: false,
			error: `Hành động vay/trả nợ không hợp lệ ("${String(input.action)}"). Chỉ hỗ trợ "borrow" (vay) hoặc "repay" (trả nợ).`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (!Number.isInteger(input.amount) || input.amount <= 0) {
		return {
			ok: false,
			error: `Số tỏi vay hoặc trả phải là số nguyên dương (hiện nhận ${input.amount}).`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	const warnings: string[] = [];

	if (input.action === "borrow") {
		player.cash += input.amount;
		player.debt += input.amount;

		const bankruptcy = applyBankruptcyIfNeeded(match, player);
		await saveMatch(db, conversationId, match, now);

		return {
			ok: true,
			action: "borrow",
			player: player.name,
			amount: input.amount,
			cash: player.cash,
			debt: player.debt,
			bankrupted: bankruptcy.bankrupted,
			returnedTiles: bankruptcy.returnedTiles,
			warnings,
			endGameSignals: detectEndGameSignals(match, nowMs),
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	if (player.debt <= 0) {
		return {
			ok: false,
			error: `${player.name} hiện không có khoản nợ Ngân hàng nào cần trả.`,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	let repayAmount = input.amount;
	if (repayAmount > player.debt) {
		warnings.push(
			`${player.name} chỉ đang nợ ${player.debt} tỏi nên chỉ trừ đúng ${player.debt} tỏi để xóa hết nợ.`,
		);
		repayAmount = player.debt;
	}

	if (player.cash < repayAmount) {
		const shortfall = repayAmount - player.cash;
		return {
			ok: false,
			error: `${player.name} không đủ tiền mặt để trả ${repayAmount} tỏi nợ (đang có ${player.cash} tỏi, thiếu ${shortfall} tỏi).`,
			shortfall,
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	player.cash -= repayAmount;
	player.debt -= repayAmount;

	await saveMatch(db, conversationId, match, now);

	return {
		ok: true,
		action: "repay",
		player: player.name,
		amount: repayAmount,
		cash: player.cash,
		debt: player.debt,
		bankrupted: false,
		returnedTiles: [],
		warnings,
		endGameSignals: detectEndGameSignals(match, nowMs),
		snapshot: buildCompactSnapshot(match, nowMs),
	};
}

export type EndMatchReason =
	| "time_expired"
	| "all_houses_built"
	| "one_survivor"
	| "operator_request";

const VALID_END_REASONS: readonly EndMatchReason[] = [
	"time_expired",
	"all_houses_built",
	"one_survivor",
	"operator_request",
];

export interface EndMatchInput {
	reason?: EndMatchReason;
}

export type EndMatchResult =
	| {
			ok: true;
			reason: EndMatchReason;
			winners: string[];
			rankings: PlayerRanking[];
			elapsedMs: number;
			finishedAt: number;
			warnings: string[];
			snapshot: CompactMatchSnapshot;
	  }
	| {
			ok: false;
			error: string;
			snapshot?: CompactMatchSnapshot;
	  };

/**
 * Chốt kết thúc Ván chơi: dừng đồng hồ, chuyển trạng thái sang `finished`,
 * tính và lưu bảng xếp hạng chính thức (nhiều nhà nhất; hòa xét tài sản ròng).
 */
export async function endMatch(
	db: Db,
	conversationId: string,
	input: EndMatchInput,
	now: Date,
): Promise<EndMatchResult> {
	const nowMs = now.getTime();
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
			error: "Ván chơi này đã kết thúc trước đó.",
			snapshot: buildCompactSnapshot(match, nowMs),
		};
	}

	let reason: EndMatchReason;
	if (input.reason !== undefined) {
		if (!VALID_END_REASONS.includes(input.reason)) {
			return {
				ok: false,
				error: `Lý do kết thúc không hợp lệ ("${String(input.reason)}"). Chỉ hỗ trợ time_expired, all_houses_built, one_survivor hoặc operator_request.`,
				snapshot: buildCompactSnapshot(match, nowMs),
			};
		}
		reason = input.reason;
	} else {
		const signals = detectEndGameSignals(match, nowMs);
		if (signals.some((signal) => signal.reason === "one_survivor")) {
			reason = "one_survivor";
		} else if (signals.some((signal) => signal.reason === "all_houses_built")) {
			reason = "all_houses_built";
		} else if (signals.some((signal) => signal.reason === "time_expired")) {
			reason = "time_expired";
		} else {
			reason = "operator_request";
		}
	}

	const elapsedMs = computeEffectiveElapsedMs(match, nowMs);
	match.elapsedMs = elapsedMs;
	match.timerRunning = false;
	match.timerStartedAt = null;
	match.status = "finished";
	match.finishedAt = nowMs;
	if (match.activeSteal?.status === "open") {
		match.activeSteal = null;
	}

	const rankings = computeMatchRankings(match);
	match.rankings = rankings;

	const winners = rankings
		.filter((entry) => entry.rank === 1)
		.map((entry) => entry.name);

	await saveMatch(db, conversationId, match, now);

	return {
		ok: true,
		reason,
		winners,
		rankings,
		elapsedMs,
		finishedAt: nowMs,
		warnings: [],
		snapshot: buildCompactSnapshot(match, nowMs),
	};
}
