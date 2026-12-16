import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import {
	type ConversationLanguage,
	isConversationLanguage,
} from "#/lib/conversation-language";
import { getBackend } from "./composition.server";

/** Every Conversation without its messages, the most recently updated first. */
export const listConversationsFn = createServerFn({ method: "GET" }).handler(
	() => getBackend().listConversations(),
);

/** Starts an empty Conversation. A thin RPC shell over the Backend. */
export const createConversationFn = createServerFn({ method: "POST" }).handler(
	async () => {
		const conversation = await getBackend().createConversation();
		return { id: conversation.id };
	},
);

/** Sets a Conversation's locked language before its first message. */
export const setConversationLanguageFn = createServerFn({ method: "POST" })
	.validator((data: { id: string; language: ConversationLanguage }) => {
		if (!data || typeof data.id !== "string" || !data.id.trim()) {
			throw new Error("Thiếu mã Cuộc trò chuyện.");
		}
		if (!isConversationLanguage(data.language)) {
			throw new Error("Ngôn ngữ không hợp lệ.");
		}
		return { id: data.id, language: data.language };
	})
	.handler(async ({ data }) => {
		const updated = await getBackend().setConversationLanguage(
			data.id,
			data.language,
		);
		return { id: updated.id, language: updated.language };
	});

/**
 * Loads a Conversation with all its messages, or throws `notFound`.
 * UI messages type their metadata and tool payloads as `unknown`, which the serializability check
 * rejects. They are plain JSON read back from SQLite, so the output check is turned off.
 */
export const getConversationFn = createServerFn({
	method: "GET",
	strict: { output: false },
})
	.validator((id: string) => id)
	.handler(async ({ data: id }) => {
		const conversation = await getBackend().getConversation(id);
		if (!conversation) throw notFound();
		return conversation;
	});
