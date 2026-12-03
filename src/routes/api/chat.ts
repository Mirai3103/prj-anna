import { createFileRoute } from "@tanstack/react-router";
import { createUIMessageStreamResponse } from "ai";
import {
	ConversationNotFoundError,
	type PlayerMessage,
} from "#/server/backend";
import { getBackend } from "#/server/composition.server";

/**
 * Chat endpoint for `useChat`. The client sends only its newest message (the server already has
 * the rest of the Conversation); this shell parses it and streams the Backend's reply back.
 */
export const Route = createFileRoute("/api/chat")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				const parsed = parseChatRequest(await request.json().catch(() => null));
				if (!parsed) {
					return Response.json(
						{ error: "Yêu cầu không hợp lệ" },
						{ status: 400 },
					);
				}

				try {
					const stream = await getBackend().sendMessage(
						parsed.conversationId,
						parsed.message,
					);
					return createUIMessageStreamResponse({ stream });
				} catch (error) {
					if (error instanceof ConversationNotFoundError) {
						return Response.json({ error: error.message }, { status: 404 });
					}
					throw error;
				}
			},
		},
	},
});

/** Expects `{ id, message }` as sent by the chat transport, with a user text message. */
function parseChatRequest(
	body: unknown,
): { conversationId: string; message: PlayerMessage } | null {
	if (!isRecord(body) || typeof body.id !== "string") return null;
	const message = body.message;
	if (
		!isRecord(message) ||
		typeof message.id !== "string" ||
		message.role !== "user" ||
		!Array.isArray(message.parts)
	) {
		return null;
	}

	const text = message.parts
		.map((part) =>
			isRecord(part) && part.type === "text" && typeof part.text === "string"
				? part.text
				: "",
		)
		.join("")
		.trim();
	if (!text) return null;

	return { conversationId: body.id, message: { id: message.id, text } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}
