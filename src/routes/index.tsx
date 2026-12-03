import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { anna } from "#/character/anna";
import { ChatPanel } from "#/components/chat/chat-panel";
import { ConversationSidebar } from "#/components/conversations/conversation-sidebar";
import type { VoiceLevelSource } from "#/components/stage/lip-sync";
import { SampleVoiceButton } from "#/components/stage/sample-voice-button";
import { Stage } from "#/components/stage/stage";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
	const [voice, setVoice] = useState<VoiceLevelSource | null>(null);

	return (
		<main className="relative h-dvh w-full overflow-hidden">
			<Stage character={anna} voice={voice} className="absolute inset-0" />
			<ConversationSidebar className="absolute inset-y-3 left-3 hidden w-64 md:flex" />
			<ChatPanel className="absolute inset-y-3 right-3 w-[min(24rem,calc(100%-1.5rem))]" />
			<SampleVoiceButton
				onVoiceChange={setVoice}
				className="absolute bottom-4 left-1/2 -translate-x-1/2"
			/>
		</main>
	);
}
