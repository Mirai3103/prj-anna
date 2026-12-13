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
