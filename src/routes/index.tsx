import { createFileRoute } from "@tanstack/react-router";
import { ChatPanel } from "#/components/chat/chat-panel";
import { ConversationSidebar } from "#/components/conversations/conversation-sidebar";
import { Stage } from "#/components/stage/stage";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
	return (
		<main className="relative h-dvh w-full overflow-hidden">
			<Stage className="absolute inset-0" />
			<ConversationSidebar className="absolute inset-y-3 left-3 hidden w-64 md:flex" />
			<ChatPanel className="absolute inset-y-3 right-3 w-[min(24rem,calc(100%-1.5rem))]" />
		</main>
	);
}
