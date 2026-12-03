import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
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
