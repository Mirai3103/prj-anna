import { createFileRoute, redirect } from "@tanstack/react-router";
import { createConversationFn } from "#/server/conversations.functions";

/**
 * The root page starts a new Conversation and opens it. Creating happens in the loader, so avoid
 * linking here with preloading on: a preload would create an empty Conversation.
 */
export const Route = createFileRoute("/")({
	loader: async () => {
		const { id } = await createConversationFn();
		throw redirect({
			to: "/c/$conversationId",
			params: { conversationId: id },
			replace: true,
		});
	},
});
