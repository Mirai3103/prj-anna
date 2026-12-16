import { DIFFICULTY_LABELS } from "#/game/catalog";
import { cx } from "#/lib/cx";
import type { AnnaUIMessage } from "#/server/anna-tools";

export interface ToolCardView {
	icon: string;
	label: string;
	detail?: string;
	pending: boolean;
	tone?: "default" | "warning";
}

export type MessageBlock =
	| { kind: "text"; key: string; text: string }
	| { kind: "tool"; key: string; card: ToolCardView };

type AnnaMessagePart = AnnaUIMessage["parts"][number];
type CompletedCard = Omit<ToolCardView, "pending">;

type ToolPartShape<Output> =
	| { toolCallId: string; state: "output-available"; output: Output }
	| { toolCallId: string; state: "input-streaming" | "input-available" }
	| { toolCallId: string; state: string };

/** Gom khung xử lý trạng thái đang chạy / hoàn tất để mỗi tool chỉ cần mô tả nhãn và kết quả. */
function resolveToolCard<Output>(
	part: ToolPartShape<Output>,
	pending: { icon: string; label: string },
	formatOutput: (output: Output) => CompletedCard,
): { key: string; card: ToolCardView } | null {
	if (part.state === "output-available" && "output" in part) {
		return {
			key: part.toolCallId,
			card: { ...formatOutput(part.output), pending: false },
		};
	}
	if (part.state === "input-streaming" || part.state === "input-available") {
		return {
			key: part.toolCallId,
			card: { ...pending, pending: true },
		};
	}
	return null;
}

/** Định dạng chi tiết vòng qua Ô 0 và tiền thuê phát sinh từ một bước di chuyển. */
function formatMoveDetails(
	move: {
		startPayout: { totalCollected: number } | null;
		rentPayment: {
			owner: string;
			amount: number;
			paid: boolean;
			shortfall: number;
		} | null;
	} | null,
): string[] {
	if (!move) return [];
	const details: string[] = [];
	if (move.startPayout) {
		details.push(`Qua Ô 0 (+${move.startPayout.totalCollected} tỏi)`);
	}
	if (move.rentPayment) {
		details.push(
			move.rentPayment.paid
				? `Trả thuê ${move.rentPayment.amount} tỏi cho ${move.rentPayment.owner}`
				: `Thiếu ${move.rentPayment.shortfall} tỏi tiền thuê cho ${move.rentPayment.owner}`,
		);
	}
	return details;
}

/**
 * Ánh xạ một tool part của AI SDK sang thẻ tóm tắt gọn cho khung trò chuyện.
 * Các tool mới ở những ticket sau (#11–#13) chỉ cần bổ sung nhánh ở đây.
 */
export function toolCardOfPart(
	part: AnnaMessagePart,
): { key: string; card: ToolCardView } | null {
	switch (part.type) {
		case "tool-roll_dice":
			return resolveToolCard(
				part,
				{ icon: "🎲", label: "Đang đổ xúc xắc…" },
				(output) => ({
					icon: "🎲",
					label: `Đổ xúc xắc: ${output.dice[0]} + ${output.dice[1]} = ${output.total}`,
				}),
			);

		case "tool-start_match":
			return resolveToolCard(
				part,
				{ icon: "🏁", label: "Đang khởi tạo Ván chơi…" },
				(output) => {
					if (!output.ok) {
						return {
							icon: "⚠️",
							label: "Không thể khởi tạo Ván chơi",
							detail: output.error,
							tone: "warning",
						};
					}
					const duration =
						output.durationMinutes === null
							? "Không giới hạn"
							: `${output.durationMinutes} phút`;
					return {
						icon: "🏁",
						label: `Bắt đầu Ván chơi (${output.players.length} Người chơi)`,
						detail: `${output.players.join(", ")} · ${output.startingCash} tỏi · ${duration}`,
					};
				},
			);

		case "tool-get_game_state":
			return resolveToolCard(
				part,
				{ icon: "📋", label: "Đang xem trạng thái Ván chơi…" },
				(output) =>
					output.hasMatch && output.match
						? {
								icon: "📋",
								label: "Tra cứu trạng thái Ván chơi",
								detail: `${output.match.players.length} Người chơi · ${output.match.ownedHouseCount}/${output.match.totalHouses} nhà`,
							}
						: {
								icon: "📋",
								label: "Chưa có Ván chơi nào",
							},
			);

		case "tool-record_move_and_tile":
			return resolveToolCard(
				part,
				{ icon: "🚶", label: "Đang ghi nhận di chuyển…" },
				(output) => {
					if (!output.ok) {
						return {
							icon: "⚠️",
							label: "Không thể ghi nhận di chuyển",
							detail: output.error,
							tone: "warning",
						};
					}
					const details = formatMoveDetails(output);
					if (details.length === 0 && output.warnings.length > 0) {
						details.push(output.warnings[0] ?? "");
					}
					return {
						icon: "🚶",
						label: `${output.player} → Ô ${output.toTile} (${output.tile.name})`,
						...(details.length > 0 ? { detail: details.join(" · ") } : {}),
						...(output.warnings.length > 0 ? { tone: "warning" as const } : {}),
					};
				},
			);

		case "tool-draw_question":
			return resolveToolCard(
				part,
				{ icon: "🃏", label: "Đang rút câu hỏi…" },
				(output) => {
					if (!output.ok) {
						return {
							icon: "⚠️",
							label: "Không thể rút câu hỏi",
							detail: output.error,
							tone: "warning",
						};
					}
					const details: string[] = [];
					if (output.tile !== null) {
						details.push(
							output.tileName
								? `Ô ${output.tile} (${output.tileName})`
								: `Ô ${output.tile}`,
						);
					}
					details.push(`Thưởng ${output.reward} tỏi`);
					return {
						icon: "🃏",
						label: `Rút câu hỏi mức ${DIFFICULTY_LABELS[output.difficulty]} (${output.theme})`,
						detail: details.join(" · "),
						...(output.warnings.length > 0 ? { tone: "warning" as const } : {}),
					};
				},
			);

		case "tool-record_question_result":
			return resolveToolCard(
				part,
				{ icon: "❓", label: "Đang ghi nhận hỏi–đáp…" },
				(output) => {
					if (!output.ok) {
						return {
							icon: "⚠️",
							label: "Không thể ghi nhận hỏi–đáp",
							detail: output.error,
							tone: "warning",
						};
					}
					const diffLabel = DIFFICULTY_LABELS[output.difficulty];
					const details: string[] = [
						`Ô ${output.tile} (${output.tileName})`,
						...formatMoveDetails(output.move),
					];
					if (output.correct) {
						if (output.purchaseOption?.unowned) {
							details.push(
								output.purchaseOption.affordable
									? `Đủ tiền mua nhà (${output.purchaseOption.price} tỏi)`
									: `Chưa đủ mua nhà (giá ${output.purchaseOption.price} tỏi)`,
							);
						}
					} else if (output.sentToSchool) {
						details.push("Sai đủ 2 câu → vào Trường học (Ô 10)");
					} else {
						details.push("Mở quyền cướp câu hỏi");
					}
					const warnTone = output.warnings.length > 0 || output.sentToSchool;
					return {
						icon: output.correct ? "✅" : "❌",
						label: output.correct
							? `${output.player} trả lời đúng (${diffLabel}, +${output.reward} tỏi)`
							: `${output.player} trả lời sai (${diffLabel})`,
						detail: details.join(" · "),
						...(warnTone ? { tone: "warning" as const } : {}),
					};
				},
			);

		case "tool-resolve_steal":
			return resolveToolCard(
				part,
				{ icon: "⚡", label: "Đang xử lý cướp câu hỏi…" },
				(output) => {
					if (!output.ok) {
						return {
							icon: "⚠️",
							label: "Không thể cướp câu hỏi",
							detail: output.error,
							tone: "warning",
						};
					}
					const diffLabel = DIFFICULTY_LABELS[output.difficulty];
					if (!output.correct) {
						return {
							icon: "⚡",
							label: `${output.stealer} cướp câu chưa đúng`,
							detail: "Câu hỏi vẫn đang mở quyền cướp",
						};
					}
					const details = [`Câu ${diffLabel} của ${output.originalPlayer}`];
					if (output.escapedSchool) {
						details.push("Ra khỏi Trường học");
					}
					return {
						icon: "⚡",
						label: `${output.stealer} cướp câu thành công (+${output.reward} tỏi)`,
						detail: details.join(" · "),
					};
				},
			);

		case "tool-trade_property":
			return resolveToolCard(
				part,
				{ icon: "🏠", label: "Đang xử lý giao dịch nhà…" },
				(output) => {
					if (!output.ok) {
						return {
							icon: "⚠️",
							label: "Không thể giao dịch nhà",
							detail: output.error,
							tone: "warning",
						};
					}
					const details: string[] = [
						output.tileName,
						`${output.ownedHouseCount}/${output.totalHouses} nhà`,
					];
					if (
						output.endGameSignals.some(
							(signal) => signal.reason === "all_houses_built",
						)
					) {
						details.push("Phủ kín 27 nhà — đủ điều kiện kết thúc ván");
					}
					return {
						icon: output.action === "buy" ? "🏠" : "💰",
						label:
							output.action === "buy"
								? `${output.player} mua nhà Ô ${output.tile} (−${output.amount} tỏi)`
								: `${output.player} bán nhà Ô ${output.tile} (+${output.amount} tỏi)`,
						detail: details.join(" · "),
						...(output.warnings.length > 0 ? { tone: "warning" as const } : {}),
					};
				},
			);

		case "tool-manage_debt":
			return resolveToolCard(
				part,
				{ icon: "🏦", label: "Đang cập nhật vay/trả nợ…" },
				(output) => {
					if (!output.ok) {
						return {
							icon: "⚠️",
							label: "Không thể cập nhật khoản nợ",
							detail: output.error,
							tone: "warning",
						};
					}
					if (output.bankrupted) {
						const details: string[] = [
							output.returnedTiles.length > 0
								? `Thu hồi ${output.returnedTiles.length} nhà về Ngân hàng`
								: "Loại khỏi Ván chơi",
						];
						if (
							output.endGameSignals.some(
								(signal) => signal.reason === "one_survivor",
							)
						) {
							details.push("Còn 1 Người chơi — đủ điều kiện kết thúc ván");
						}
						return {
							icon: "💥",
							label: `${output.player} phá sản (nợ ${output.debt} tỏi)`,
							detail: details.join(" · "),
							tone: "warning",
						};
					}
					return {
						icon: "🏦",
						label:
							output.action === "borrow"
								? `${output.player} vay ${output.amount} tỏi (tổng nợ ${output.debt} tỏi)`
								: `${output.player} trả nợ ${output.amount} tỏi (còn nợ ${output.debt} tỏi)`,
						detail: `Tiền mặt: ${output.cash} tỏi`,
						...(output.warnings.length > 0 ? { tone: "warning" as const } : {}),
					};
				},
			);

		case "tool-end_match":
			return resolveToolCard(
				part,
				{ icon: "🏆", label: "Đang chốt kết quả Ván chơi…" },
				(output) => {
					if (!output.ok) {
						return {
							icon: "⚠️",
							label: "Không thể kết thúc Ván chơi",
							detail: output.error,
							tone: "warning",
						};
					}
					const label =
						output.winners.length === 1
							? `Kết thúc Ván chơi — Quán quân: ${output.winners[0]}`
							: output.winners.length > 1
								? `Kết thúc Ván chơi — Đồng hạng nhất: ${output.winners.join(", ")}`
								: "Kết thúc Ván chơi";
					const detail = output.rankings
						.map(
							(entry) =>
								`#${entry.rank} ${entry.name}: ${entry.houses} nhà (${entry.netWorth} tỏi)`,
						)
						.join(" · ");
					return {
						icon: "🏆",
						label,
						...(detail ? { detail } : {}),
					};
				},
			);

		case "tool-resolve_challenge":
			return resolveToolCard(
				part,
				{ icon: "🎯", label: "Đang xử lý Ô Thử thách…" },
				(output) => {
					if (!output.ok) {
						return {
							icon: "⚠️",
							label: "Không thể xử lý Ô Thử thách",
							detail: output.error,
							tone: "warning",
						};
					}
					if (output.action === "draw") {
						return {
							icon: "🎯",
							label: `Rút thẻ Thử thách cho ${output.player}`,
							...(output.card ? { detail: output.card.name } : {}),
							...(output.warnings.length > 0
								? { tone: "warning" as const }
								: {}),
						};
					}
					if (output.action === "completed") {
						if (output.streakBonusAwarded) {
							return {
								icon: "🎉",
								label: `${output.player} hoàn thành ${output.streakTarget} Thử thách liên tiếp (+${output.cashDelta} tỏi)`,
								detail: `Đặt lại chuỗi về 0 · Tiền mặt: ${output.playerCash} tỏi`,
								...(output.warnings.length > 0
									? { tone: "warning" as const }
									: {}),
							};
						}
						return {
							icon: "🎯",
							label: `${output.player} hoàn thành Thử thách (chuỗi ${output.streak}/${output.streakTarget})`,
							...(output.challengeName ? { detail: output.challengeName } : {}),
							...(output.warnings.length > 0
								? { tone: "warning" as const }
								: {}),
						};
					}
					const verb = output.action === "refused" ? "từ chối" : "thất bại";
					if (!output.paidPenalty) {
						return {
							icon: "⚠️",
							label: `${output.player} ${verb} Thử thách (thiếu ${output.shortfall} tỏi)`,
							detail: "Đặt lại chuỗi về 0 · Cần bán nhà hoặc vay Ngân hàng",
							tone: "warning",
						};
					}
					return {
						icon: "🎯",
						label: `${output.player} ${verb} Thử thách (−${output.penaltyAmount} tỏi)`,
						detail: `Đặt lại chuỗi về 0 · Tiền mặt: ${output.playerCash} tỏi`,
						tone: "warning",
					};
				},
			);

		case "tool-manage_support_card":
			return resolveToolCard(
				part,
				{ icon: "🎴", label: "Đang cập nhật thẻ Hỗ trợ…" },
				(output) => {
					if (!output.ok) {
						return {
							icon: "⚠️",
							label: "Không thể cập nhật thẻ Hỗ trợ",
							detail: output.error,
							tone: "warning",
						};
					}
					if (output.action === "draw" || output.action === "add") {
						const verb = output.action === "draw" ? "rút" : "nhận";
						return {
							icon: "🎴",
							label: `${output.player} ${verb} thẻ Hỗ trợ: ${output.card.name}`,
							detail: `Túi đồ hiện có ${output.remainingCards.length} thẻ`,
							...(output.warnings.length > 0
								? { tone: "warning" as const }
								: {}),
						};
					}
					const details: string[] = [];
					if (output.escapedSchool) details.push("Ra khỏi Trường học");
					if (output.cashDelta > 0) details.push(`+${output.cashDelta} tỏi`);
					details.push(`Còn ${output.remainingCards.length} thẻ`);
					return {
						icon: "✨",
						label: `${output.player} dùng thẻ: ${output.card.name}`,
						detail: details.join(" · "),
						...(output.warnings.length > 0 ? { tone: "warning" as const } : {}),
					};
				},
			);

		case "tool-resolve_school_escape":
			return resolveToolCard(
				part,
				{ icon: "🏫", label: "Đang xử lý ra Trường học…" },
				(output) => {
					if (!output.ok) {
						return {
							icon: "⚠️",
							label: "Không thể ra Trường học",
							detail: output.error,
							tone: "warning",
						};
					}
					if (output.method === "tuition") {
						return {
							icon: "🏫",
							label: `${output.player} đóng ${output.tuitionPaid} tỏi học phí ra Trường học`,
							detail: `Tiền mặt còn ${output.playerCash} tỏi`,
						};
					}
					if (output.method === "support_card") {
						return {
							icon: "🏫",
							label: `${output.player} dùng thẻ ra Trường học miễn phí`,
							...(output.usedCard ? { detail: output.usedCard.name } : {}),
							...(output.warnings.length > 0
								? { tone: "warning" as const }
								: {}),
						};
					}
					const diceText = output.dice
						? `${output.dice[0]} + ${output.dice[1]} = ${output.diceTotal}`
						: "";
					if (!output.escaped) {
						return {
							icon: "🏫",
							label: `${output.player} tung ${diceText} — chưa ra được Trường học`,
							detail: "Cần đôi 1 hoặc đôi 6 · Ở lại Ô 10",
							tone: "warning",
						};
					}
					const details: string[] = output.move
						? [
								`→ Ô ${output.move.toTile} (${output.move.tile.name})`,
								...formatMoveDetails(output.move),
							]
						: [];
					return {
						icon: "🎲",
						label: `${output.player} tung đôi ${output.dice?.[0] ?? ""} (${diceText}) ra Trường học`,
						...(details.length > 0 ? { detail: details.join(" · ") } : {}),
						...(output.warnings.length > 0 ? { tone: "warning" as const } : {}),
					};
				},
			);

		case "tool-adjust_game_state":
			return resolveToolCard(
				part,
				{ icon: "🛠️", label: "Đang điều chỉnh trạng thái Ván chơi…" },
				(output) => {
					if (!output.ok) {
						return {
							icon: "⚠️",
							label: "Không thể điều chỉnh trạng thái",
							detail: output.error,
							tone: "warning",
						};
					}
					return {
						icon: "🛠️",
						label: `Điều chỉnh trạng thái: ${output.reason}`,
						...(output.changes.length > 0
							? { detail: output.changes.join(" · ") }
							: {}),
						...(output.warnings.length > 0 ? { tone: "warning" as const } : {}),
					};
				},
			);

		default:
			return null;
	}
}

/**
 * Thẻ cho một lời gọi tool của Phiên trực tiếp. Phía live không dùng UI message của AI SDK,
 * nên dựng đúng hình dạng part mà `toolCardOfPart` đã biết.
 */
export function liveToolCard({
	name,
	callId,
	output,
	pending,
}: {
	name: string;
	callId: string;
	output?: unknown;
	pending: boolean;
}): { key: string; card: ToolCardView } | null {
	const part = pending
		? {
				type: `tool-${name}`,
				toolCallId: callId,
				state: "input-available",
			}
		: {
				type: `tool-${name}`,
				toolCallId: callId,
				state: "output-available",
				output,
			};
	return toolCardOfPart(part as unknown as AnnaMessagePart);
}

/**
 * Chuyển các phần tử trong một tin nhắn thành danh sách khối hiển thị theo đúng thứ tự:
 * các đoạn văn bản liên tiếp gộp thành một bong bóng, mỗi lời gọi tool trở thành một thẻ tóm tắt gọn.
 */
export function blocksOf(message: AnnaUIMessage): MessageBlock[] {
	const blocks: MessageBlock[] = [];
	message.parts.forEach((part, index) => {
		const last = blocks.at(-1);
		if (part.type === "text") {
			if (last?.kind === "text") last.text += part.text;
			else blocks.push({ kind: "text", key: `t${index}`, text: part.text });
			return;
		}
		const toolCard = toolCardOfPart(part);
		if (toolCard) {
			blocks.push({ kind: "tool", key: toolCard.key, card: toolCard.card });
		}
	});
	return blocks.filter((block) => block.kind !== "text" || block.text !== "");
}

/** Thẻ tóm tắt gọn cho một lần gọi tool của Quản trò giữa các đoạn lời thoại. */
export function ToolSummaryCard({
	card,
	failed = false,
}: {
	card: ToolCardView;
	/** Lượt phản hồi chứa lệnh gọi tool này bị lỗi giữa chừng và không được lưu. */
	failed?: boolean;
}) {
	const isWarning = card.tone === "warning";
	return (
		<div
			aria-invalid={failed || undefined}
			className={cx(
				"max-w-[90%] animate-fade-in self-start rounded-lg border px-3 py-1.5 text-sm",
				isWarning
					? "border-complementary-200/80 bg-complementary-50/85 text-complementary-800"
					: "border-primary-200/70 bg-primary-50/80 text-primary-800",
				failed && "border-dashed border-complementary-300 opacity-60",
			)}
		>
			<div className={cx("font-semibold", card.pending && "animate-pulse")}>
				{card.icon} {card.label}
			</div>
			{card.detail && (
				<div
					className={cx(
						"mt-0.5 text-xs font-normal",
						isWarning ? "text-complementary-700" : "text-primary-700/90",
					)}
				>
					{card.detail}
				</div>
			)}
		</div>
	);
}
