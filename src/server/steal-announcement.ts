import type { ConversationLanguage } from "#/lib/conversation-language";

const VI_INTROS = [
	"Hết năm giây cướp câu hỏi rồi nha!",
	"Hết giờ mất rồi cả bàn ơi!",
	"Năm giây trôi qua rồi, không ai chốt đáp án nè!",
] as const;

const EN_INTROS = [
	"Time is up for the five-second steal!",
	"Five seconds are gone and nobody jumped in!",
	"That wraps up the steal window!",
] as const;

function ensureSentence(text: string): string {
	const trimmed = text.trim();
	if (!trimmed) return "";
	return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function pick<T>(items: readonly T[], random: () => number): T {
	const index = Math.min(
		items.length - 1,
		Math.max(0, Math.floor(random() * items.length)),
	);
	return items[index] as T;
}

/**
 * Tạo câu công bố đáp án bằng văn nói thuần túy (không Markdown, không emoji)
 * khi hết thời gian 5 giây cướp câu hỏi.
 */
export function buildStealExpiredAnnouncement({
	answer,
	explanation,
	language,
	random,
}: {
	answer: string | null;
	explanation: string | null;
	language: ConversationLanguage;
	random: () => number;
}): string {
	const cleanAnswer = answer ? ensureSentence(answer) : "";
	const cleanExplanation = explanation ? ensureSentence(explanation) : "";

	if (language === "en") {
		const intro = pick(EN_INTROS, random);
		if (!cleanAnswer) {
			return `${intro} Nobody claimed this one, so let the next player roll the dice and keep moving!`;
		}
		const parts = [intro, `The right answer is ${cleanAnswer}`];
		if (cleanExplanation && cleanExplanation !== cleanAnswer) {
			parts.push(cleanExplanation);
		}
		parts.push("Next player, go ahead and roll the dice!");
		return parts.join(" ");
	}

	const intro = pick(VI_INTROS, random);
	if (!cleanAnswer) {
		return `${intro} Chưa ai giành được điểm câu này, mời người chơi tiếp theo tung xúc xắc đi tiếp nhé!`;
	}
	const parts = [intro, `Đáp án đúng là ${cleanAnswer}`];
	if (cleanExplanation && cleanExplanation !== cleanAnswer) {
		parts.push(cleanExplanation);
	}
	parts.push("Mời người chơi tiếp theo tung xúc xắc đi tiếp nhé!");
	return parts.join(" ");
}
