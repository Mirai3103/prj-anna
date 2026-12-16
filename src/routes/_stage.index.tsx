import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChatPanel } from "#/components/chat/chat-panel";
import { setPendingFirstMessage } from "#/components/chat/pending-first-message";
import {
	type ConversationLanguage,
	DEFAULT_CONVERSATION_LANGUAGE,
} from "#/lib/conversation-language";
import { createConversationFn } from "#/server/conversations.functions";

/**
 * The root page shows a fresh draft chat inside the Stage layout without writing anything to
 * SQLite. A Conversation row is only created when the player actually sends their first message.
 */
export const Route = createFileRoute("/_stage/")({
	component: DraftConversationPage,
});

function DraftConversationPage() {
	const navigate = useNavigate();
	const createConversation = useServerFn(createConversationFn);

	async function handleStartConversation(
		text: string,
		language: ConversationLanguage,
	) {
		const { id } = await createConversation({ data: { language } });
		setPendingFirstMessage(id, text);
		await navigate({
			to: "/c/$conversationId",
			params: { conversationId: id },
			replace: true,
		});
	}

	return (
		<ChatPanel
			key="draft"
			conversationId={null}
			initialLanguage={DEFAULT_CONVERSATION_LANGUAGE}
			initialMessages={[]}
			onStartConversation={handleStartConversation}
			onConversationChange={() => undefined}
		/>
	);
}
