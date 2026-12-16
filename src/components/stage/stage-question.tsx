import { createContext, useContext } from "react";
import { findCatalogQuestion } from "#/game/catalog";
import type { MatchState, QuestionDifficulty } from "#/game/types";
import type { AnnaUIMessage } from "#/server/anna-tools";

/** Dữ liệu ảnh minh họa cho câu hỏi đang hiện hành trên Sân khấu. */
export interface StageQuestionIllustration {
	imageUrl: string;
	topic: string | null;
	theme: string | null;
	difficulty: QuestionDifficulty;
}

export interface StreamingQuestionReport {
	conversationId: string;
	/**
	 * `undefined` nếu chưa có tool nào trong hội thoại quyết định trạng thái câu hỏi hiện tại;
	 * `null` nếu tool gần nhất đã chuyển sang hành động khác (di chuyển, thử thách, kết thúc ván).
	 */
	illustration: StageQuestionIllustration | null | undefined;
}

export const StageQuestionContext = createContext<
	((report: StreamingQuestionReport | null) => void) | null
>(null);

export function useStageQuestionReporter() {
	return useContext(StageQuestionContext);
}

/** Lấy ảnh minh họa câu hỏi đang active từ trạng thái bền vững của Ván chơi. */
export function resolveMatchQuestionIllustration(
	match: MatchState | null | undefined,
): StageQuestionIllustration | null {
	if (!match || match.status !== "active") return null;

	if (match.currentQuestion !== undefined) {
		if (!match.currentQuestion?.imageUrl) return null;
		return {
			imageUrl: match.currentQuestion.imageUrl,
			topic: match.currentQuestion.topic,
			theme: match.currentQuestion.theme,
			difficulty: match.currentQuestion.difficulty,
		};
	}

	if (match.activeSteal?.status === "open") {
		const matched = findCatalogQuestion(
			match.activeSteal.question,
			match.activeSteal.difficulty,
		);
		if (matched?.imageUrl) {
			return {
				imageUrl: matched.imageUrl,
				topic: matched.topic ?? null,
				theme: matched.theme,
				difficulty: matched.difficulty,
			};
		}
	}

	return null;
}

/**
 * Đọc kết quả tool mới nhất từ luồng chat đang stream để hiện/ẩn ảnh câu hỏi ngay lập tức
 * trước khi route loader kịp invalidate lại `MatchState` từ server.
 */
export function extractStreamingQuestionIllustration(
	messages: readonly AnnaUIMessage[],
): StageQuestionIllustration | null | undefined {
	for (let m = messages.length - 1; m >= 0; m -= 1) {
		const message = messages[m];
		if (!message || message.role !== "assistant") continue;
		for (let p = message.parts.length - 1; p >= 0; p -= 1) {
			const part = message.parts[p];
			if (!part || !("state" in part) || part.state !== "output-available") {
				continue;
			}
			if (part.type === "tool-draw_question") {
				if (!part.output.ok) continue;
				if (!part.output.imageUrl) return null;
				return {
					imageUrl: part.output.imageUrl,
					topic: part.output.topic,
					theme: part.output.theme,
					difficulty: part.output.difficulty,
				};
			}
			if (part.type === "tool-record_question_result") {
				if (!part.output.ok) continue;
				const match = part.output.catalogMatch;
				if (!match?.imageUrl) return null;
				return {
					imageUrl: match.imageUrl,
					topic: match.topic ?? null,
					theme: match.theme,
					difficulty: part.output.difficulty,
				};
			}
			if (
				part.type === "tool-record_move_and_tile" ||
				part.type === "tool-resolve_challenge" ||
				part.type === "tool-start_match" ||
				part.type === "tool-end_match"
			) {
				if (part.output.ok) return null;
			}
		}
	}
	return undefined;
}
