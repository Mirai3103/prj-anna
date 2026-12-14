import {
	BOARD_SIZE,
	getTile,
	MAX_DEBT_BEFORE_BANKRUPTCY,
	normalizeVietnamese,
	START_TILE,
	TOTAL_PROPERTY_TILES,
} from "#/game/catalog";
import { computeRemainingMs, listOwnedProperties } from "#/game/match-helpers";
import type {
	BoardTile,
	EndGameSignal,
	MatchState,
	PlayerState,
} from "#/game/types";

export interface StartPayoutItem {
	payer: string;
	paidCash: number;
	addedDebt: number;
	bankrupted: boolean;
	returnedTiles: number[];
}

export interface StartPayoutSummary {
	totalCollected: number;
	payments: StartPayoutItem[];
}

export interface RentPaymentSummary {
	owner: string;
	amount: number;
	paid: boolean;
	shortfall: number;
}

export type TileInfo = BoardTile & {
	owner: string | null;
};

export interface MovePlayerInput {
	targetTile?: number;
	steps?: number;
	passedStart?: boolean;
}

export interface AppliedMoveResult {
	fromTile: number;
	toTile: number;
	passedStart: boolean;
	tile: TileInfo;
	startPayout: StartPayoutSummary | null;
	rentPayment: RentPaymentSummary | null;
	warnings: string[];
	endGameSignals: EndGameSignal[];
}

/** Tìm Người chơi theo tên (khớp chính xác, không phân biệt hoa thường, hoặc bỏ dấu nếu duy nhất). */
export function findPlayer(
	match: MatchState,
	rawName: string,
): PlayerState | null {
	const trimmed = rawName.trim();
	if (!trimmed) return null;

	const exact = match.players.find((player) => player.name === trimmed);
	if (exact) return exact;

	const lower = trimmed.toLocaleLowerCase("vi-VN");
	const byLower = match.players.find(
		(player) => player.name.toLocaleLowerCase("vi-VN") === lower,
	);
	if (byLower) return byLower;

	const normalized = normalizeVietnamese(trimmed);
	const byNormalized = match.players.filter(
		(player) => normalizeVietnamese(player.name) === normalized,
	);
	return byNormalized.length === 1 ? (byNormalized[0] ?? null) : null;
}

/** Kiểm tra chỉ số ô bàn cờ hợp lệ (số nguyên từ 0 đến 39); trả `null` nếu hợp lệ hoặc thông báo lỗi tiếng Việt. */
export function validateTileIndex(
	tile: number,
	label = "Chỉ số ô",
): string | null {
	if (!Number.isInteger(tile) || tile < 0 || tile >= BOARD_SIZE) {
		return `${label} không hợp lệ (${tile}). Bàn cờ có ${BOARD_SIZE} ô từ 0 đến ${BOARD_SIZE - 1}.`;
	}
	return null;
}

/** Đánh dấu một Người chơi phá sản, xóa trạng thái Trường học / thẻ kẹt và thu hồi toàn bộ nhà về Ngân hàng. */
export function markPlayerBankrupt(
	match: MatchState,
	player: PlayerState,
): number[] {
	player.bankrupt = true;
	player.inSchool = false;
	player.stuckCard = null;

	const returnedTiles: number[] = [];
	for (const [tileKey, owner] of Object.entries(match.properties)) {
		if (owner === player.name) {
			delete match.properties[tileKey];
			const tileIndex = Number(tileKey);
			if (Number.isInteger(tileIndex)) {
				returnedTiles.push(tileIndex);
			}
		}
	}
	returnedTiles.sort((a, b) => a - b);
	return returnedTiles;
}

/**
 * Kiểm tra ngưỡng phá sản (tổng nợ vượt quá 9 tỏi) cho một Người chơi.
 * Nếu phá sản: đánh dấu loại khỏi ván, xóa trạng thái Trường học / thẻ kẹt, và thu hồi toàn bộ nhà về Ngân hàng.
 */
export function applyBankruptcyIfNeeded(
	match: MatchState,
	player: PlayerState,
): { bankrupted: boolean; returnedTiles: number[] } {
	if (player.bankrupt || player.debt <= MAX_DEBT_BEFORE_BANKRUPTCY) {
		return { bankrupted: false, returnedTiles: [] };
	}

	return {
		bankrupted: true,
		returnedTiles: markPlayerBankrupt(match, player),
	};
}

/** Kiểm tra các tín hiệu kết thúc Ván chơi hiện hành (còn tối đa 1 người sống sót, xây đủ 27 nhà hoặc hết giờ). */
export function detectEndGameSignals(
	match: MatchState,
	nowMs?: number,
): EndGameSignal[] {
	if (match.status !== "active") return [];

	const signals: EndGameSignal[] = [];
	const survivors = match.players.filter((player) => !player.bankrupt);
	if (survivors.length <= 1) {
		signals.push({
			reason: "one_survivor",
			survivor: survivors[0]?.name ?? null,
		});
	}

	const ownedHouseCount = listOwnedProperties(match.properties).length;
	if (ownedHouseCount >= TOTAL_PROPERTY_TILES) {
		signals.push({
			reason: "all_houses_built",
			ownedHouseCount,
		});
	}

	if (nowMs !== undefined && computeRemainingMs(match, nowMs) === 0) {
		signals.push({ reason: "time_expired" });
	}

	return signals;
}

/** Tạo thông tin ô kèm chủ sở hữu (nếu là ô Đất câu hỏi). */
export function describeTile(match: MatchState, tileIndex: number): TileInfo {
	const tile = getTile(tileIndex);
	if (!tile) {
		throw new Error(`Invalid tile index: ${tileIndex}`);
	}
	return {
		...tile,
		owner:
			tile.kind === "property"
				? (match.properties[String(tile.index)] ?? null)
				: null,
	};
}

/** Kiểm tra đầu vào di chuyển (`targetTile` hoặc `steps`) và tính ô đích + cờ đi qua Ô 0. */
export function resolveMoveDestination(
	fromTile: number,
	input: MovePlayerInput,
):
	| { ok: true; toTile: number; passedStart: boolean }
	| { ok: false; error: string } {
	const hasTarget = input.targetTile !== undefined;
	const hasSteps = input.steps !== undefined;

	if (!hasTarget && !hasSteps) {
		return {
			ok: false,
			error:
				"Cần cung cấp ô đích (targetTile từ 0 đến 39) hoặc số bước di chuyển (steps lớn hơn 0).",
		};
	}

	if (hasTarget) {
		const target = input.targetTile as number;
		const tileError = validateTileIndex(target, "Chỉ số ô đích");
		if (tileError) {
			return { ok: false, error: tileError };
		}
		const defaultPassedStart =
			target !== fromTile && (target === START_TILE || target < fromTile);
		return {
			ok: true,
			toTile: target,
			passedStart:
				input.passedStart !== undefined
					? input.passedStart
					: defaultPassedStart,
		};
	}

	const steps = input.steps as number;
	if (!Number.isInteger(steps) || steps <= 0) {
		return {
			ok: false,
			error: `Số bước di chuyển phải là số nguyên dương (hiện nhận ${steps}).`,
		};
	}

	const toTile = (fromTile + steps) % BOARD_SIZE;
	const defaultPassedStart = fromTile + steps >= BOARD_SIZE;
	return {
		ok: true,
		toTile,
		passedStart:
			input.passedStart !== undefined ? input.passedStart : defaultPassedStart,
	};
}

/**
 * Thực hiện bước di chuyển trên bàn cờ (dùng chung cho `record_move_and_tile`,
 * luồng gộp trong `record_question_result`, và thoát Trường học bằng xúc xắc đôi ở #13).
 */
export function applyPlayerMove(
	match: MatchState,
	player: PlayerState,
	input: MovePlayerInput,
	nowMs?: number,
): { ok: true; move: AppliedMoveResult } | { ok: false; error: string } {
	const fromTile = player.tile;
	const resolved = resolveMoveDestination(fromTile, input);
	if (!resolved.ok) return resolved;

	const { toTile, passedStart } = resolved;
	const warnings: string[] = [];

	if (player.inSchool && toTile !== fromTile) {
		warnings.push(
			`${player.name} hiện đang bị phạt ở Trường học (Ô 10) nhưng vẫn được ghi nhận di chuyển sang Ô ${toTile}. Hãy xác nhận lại với Người điều phối xem ${player.name} đã thoát Trường học chưa.`,
		);
	}

	if (player.stuckCard && player.stuckCard.tile !== toTile) {
		warnings.push(
			`${player.name} đang bị kẹt thẻ câu hỏi ở Ô ${player.stuckCard.tile} nhưng vẫn di chuyển sang Ô ${toTile}. Hãy xác nhận lại với Người điều phối.`,
		);
		player.stuckCard = null;
	}

	player.tile = toTile;

	let startPayout: StartPayoutSummary | null = null;
	if (passedStart) {
		const payments: StartPayoutItem[] = [];
		let totalCollected = 0;

		for (const other of match.players) {
			if (other.name === player.name || other.bankrupt) continue;

			if (other.cash >= 1) {
				other.cash -= 1;
				player.cash += 1;
				totalCollected += 1;
				payments.push({
					payer: other.name,
					paidCash: 1,
					addedDebt: 0,
					bankrupted: false,
					returnedTiles: [],
				});
			} else {
				other.debt += 1;
				player.cash += 1;
				totalCollected += 1;
				const bankruptcy = applyBankruptcyIfNeeded(match, other);
				payments.push({
					payer: other.name,
					paidCash: 0,
					addedDebt: 1,
					bankrupted: bankruptcy.bankrupted,
					returnedTiles: bankruptcy.returnedTiles,
				});
			}
		}

		startPayout = { totalCollected, payments };
	}

	const tileInfo = describeTile(match, toTile);
	let rentPayment: RentPaymentSummary | null = null;
	const actuallyMoved =
		toTile !== fromTile || passedStart || input.steps !== undefined;

	if (
		actuallyMoved &&
		tileInfo.kind === "property" &&
		tileInfo.owner !== null &&
		tileInfo.owner !== player.name
	) {
		const owner = findPlayer(match, tileInfo.owner);
		if (owner && !owner.bankrupt) {
			const amount = tileInfo.rent;
			if (player.cash >= amount) {
				player.cash -= amount;
				owner.cash += amount;
				rentPayment = {
					owner: owner.name,
					amount,
					paid: true,
					shortfall: 0,
				};
			} else {
				const shortfall = amount - player.cash;
				rentPayment = {
					owner: owner.name,
					amount,
					paid: false,
					shortfall,
				};
				warnings.push(
					`${player.name} không đủ tiền mặt để trả ${amount} tỏi tiền thuê cho ${owner.name} (đang có ${player.cash} tỏi, thiếu ${shortfall} tỏi). Hãy bán nhà hoặc vay Ngân hàng trước khi thanh toán.`,
				);
			}
		}
	}

	return {
		ok: true,
		move: {
			fromTile,
			toTile,
			passedStart,
			tile: tileInfo,
			startPayout,
			rentPayment,
			warnings,
			endGameSignals: detectEndGameSignals(match, nowMs),
		},
	};
}
