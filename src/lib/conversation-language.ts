/** Ngôn ngữ được chọn và khóa cố định cho một Cuộc trò chuyện. */
export const CONVERSATION_LANGUAGES = ["vi", "en"] as const;

export type ConversationLanguage = (typeof CONVERSATION_LANGUAGES)[number];

export const DEFAULT_CONVERSATION_LANGUAGE: ConversationLanguage = "vi";

export const CONVERSATION_LANGUAGE_LABELS: Record<
	ConversationLanguage,
	string
> = {
	vi: "Tiếng Việt",
	en: "English",
};

/** HTTP header mang ngôn ngữ của Cuộc trò chuyện lên `/api/transcribe`. */
export const CONVERSATION_LANGUAGE_HEADER = "X-Anna-Language";

export function isConversationLanguage(
	value: unknown,
): value is ConversationLanguage {
	return value === "vi" || value === "en";
}

export function normalizeConversationLanguage(
	value: unknown,
): ConversationLanguage {
	return value === "en" ? "en" : DEFAULT_CONVERSATION_LANGUAGE;
}
