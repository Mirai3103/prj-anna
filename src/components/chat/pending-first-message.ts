const pendingFirstMessages = new Map<string, string>();

/**
 * Queues the first message sent from the draft `/` screen so `/c/$conversationId` dispatches it
 * immediately once mounted, without creating a Conversation row on page load.
 */
export function setPendingFirstMessage(conversationId: string, text: string) {
	pendingFirstMessages.set(conversationId, text);
}

/** Reads and removes the queued first message for `conversationId`, if any. */
export function consumePendingFirstMessage(
	conversationId: string,
): string | null {
	const text = pendingFirstMessages.get(conversationId) ?? null;
	if (text !== null) pendingFirstMessages.delete(conversationId);
	return text;
}
