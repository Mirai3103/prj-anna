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

function isPendingToolState(state: string): boolean {
	return state === "input-streaming" || state === "input-available";
}

/**
 * Ánh xạ một tool part của AI SDK sang thẻ tóm tắt gọn cho khung chat.
 * Các tool mới ở những ticket sau (#11–#13) chỉ cần bổ sung nhánh ở đây.
 */
export function toolCardOfPart(
	part: AnnaMessagePart,
): { key: string; card: ToolCardView } | null {
	switch (part.type) {
		case "tool-roll_dice": {
			if (part.state === "output-available") {
				return {
					key: part.toolCallId,
					card: {
						icon: "🎲",
						label: `Đổ xúc xắc: ${part.output.dice[0]} + ${part.output.dice[1]} = ${part.output.total}`,
						pending: false,
					},
				};
			}
			if (isPendingToolState(part.state)) {
				return {
					key: part.toolCallId,
					card: {
						icon: "🎲",
						label: "Đang đổ xúc xắc…",
						pending: true,
					},
				};
			}
			return null;
		}

		case "tool-start_match": {
			if (part.state === "output-available") {
				if (part.output.ok) {
					const duration =
						part.output.durationMinutes === null
							? "Không giới hạn"
							: `${part.output.durationMinutes} phút`;
					return {
						key: part.toolCallId,
						card: {
							icon: "🏁",
							label: `Bắt đầu Ván chơi (${part.output.players.length} Người chơi)`,
							detail: `${part.output.players.join(", ")} · ${part.output.startingCash} tỏi · ${duration}`,
							pending: false,
						},
					};
				}
				return {
					key: part.toolCallId,
					card: {
						icon: "⚠️",
						label: "Không thể khởi tạo Ván chơi",
						detail: part.output.error,
						pending: false,
						tone: "warning",
					},
				};
			}
			if (isPendingToolState(part.state)) {
				return {
					key: part.toolCallId,
					card: {
						icon: "🏁",
						label: "Đang khởi tạo Ván chơi…",
						pending: true,
					},
				};
			}
			return null;
		}

		case "tool-get_game_state": {
			if (part.state === "output-available") {
				if (part.output.hasMatch && part.output.match) {
					return {
						key: part.toolCallId,
						card: {
							icon: "📋",
							label: "Tra cứu trạng thái Ván chơi",
							detail: `${part.output.match.players.length} Người chơi · ${part.output.match.ownedHouseCount}/${part.output.match.totalHouses} nhà`,
							pending: false,
						},
					};
				}
				return {
					key: part.toolCallId,
					card: {
						icon: "📋",
						label: "Chưa có Ván chơi nào",
						pending: false,
					},
				};
			}
			if (isPendingToolState(part.state)) {
				return {
					key: part.toolCallId,
					card: {
						icon: "📋",
						label: "Đang xem trạng thái Ván chơi…",
						pending: true,
					},
				};
			}
			return null;
		}

		default:
			return null;
	}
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
