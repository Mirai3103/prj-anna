import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { anna } from "#/character/anna";
import { ChatPanel } from "#/components/chat/chat-panel";
import { ConversationSidebar } from "#/components/conversations/conversation-sidebar";
import type { VoiceLevelSource } from "#/components/stage/lip-sync";
import { SampleVoiceButton } from "#/components/stage/sample-voice-button";
import { Stage } from "#/components/stage/stage";
import { getConversationFn } from "#/server/conversations.functions";

export const Route = createFileRoute("/c/$conversationId")({
	loader: ({ params }) => getConversationFn({ data: params.conversationId }),
	component: ConversationPage,
	notFoundComponent: ConversationNotFound,
});

function ConversationPage() {
	const conversation = Route.useLoaderData();
	const [voice, setVoice] = useState<VoiceLevelSource | null>(null);

	return (
		<main className="relative h-dvh w-full overflow-hidden">
			<Stage character={anna} voice={voice} className="absolute inset-0" />
			<ConversationSidebar className="absolute inset-y-3 left-3 hidden w-64 md:flex" />
			<ChatPanel
				key={conversation.id}
				conversationId={conversation.id}
				initialMessages={conversation.messages}
				className="absolute inset-y-3 right-3 w-[min(24rem,calc(100%-1.5rem))]"
			/>
			<SampleVoiceButton
				onVoiceChange={setVoice}
				className="absolute bottom-4 left-1/2 -translate-x-1/2"
			/>
		</main>
	);
}

function ConversationNotFound() {
	return (
		<main className="flex h-dvh flex-col items-center justify-center gap-3 text-center">
			<p className="text-base font-semibold text-primary-900">
				Không tìm thấy Cuộc trò chuyện này.
			</p>
			<Link
				to="/"
				preload={false}
				className="text-sm font-semibold text-primary-600 underline"
			>
				Bắt đầu Cuộc trò chuyện mới
			</Link>
		</main>
	);
}
