import { createFileRoute, Outlet } from "@tanstack/react-router";
import { anna } from "#/character/anna";
import { ConversationSidebar } from "#/components/conversations/conversation-sidebar";
import {
	AnnaVoiceContext,
	useAnnaVoiceController,
} from "#/components/stage/anna-voice";
import { Stage } from "#/components/stage/stage";
import { listConversationsFn } from "#/server/conversations.functions";

/**
 * The Stage with the Conversation list floating beside it. A pathless layout, so the Live2D Stage
 * stays mounted while the player switches Conversations; the child route renders the open Conversation.
 * The list reloads on every navigation (loaders are stale at once) and when a child invalidates it.
 */
export const Route = createFileRoute("/_stage")({
	loader: () => listConversationsFn(),
	component: StageLayout,
});

function StageLayout() {
	const conversations = Route.useLoaderData();
	// Lives here, not in the chat, so Anna keeps talking while the player switches Conversations.
	const { voice, controls } = useAnnaVoiceController();

	return (
		<AnnaVoiceContext value={controls}>
			<main className="relative h-dvh w-full overflow-hidden">
				<Stage character={anna} voice={voice} className="absolute inset-0" />
				{/* Lets clicks through to the Stage around the sidebar, or below it once collapsed. */}
				<div className="pointer-events-none absolute inset-y-3 left-3 hidden flex-col items-start *:pointer-events-auto md:flex">
					<ConversationSidebar conversations={conversations} />
				</div>
				<Outlet />
			</main>
		</AnnaVoiceContext>
	);
}
