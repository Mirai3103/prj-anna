import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChatPanel } from "#/components/chat/chat-panel";
import type { ConversationLanguage } from "#/lib/conversation-language";
import { cx } from "#/lib/cx";
import {
	getConversationFn,
	setConversationLanguageFn,
} from "#/server/conversations.functions";
import { Route as StageRoute } from "./_stage";

export const Route = createFileRoute("/_stage/c/$conversationId")({
	loader: ({ params }) => getConversationFn({ data: params.conversationId }),
	// The chat reads its messages only when it mounts, so a cached copy from an earlier visit would
	// hide the turns said since. Drop it on leaving, and coming back always loads the latest.
	gcTime: 0,
	component: ConversationPage,
	notFoundComponent: ConversationNotFound,
});

function ConversationPage() {
	const conversation = Route.useLoaderData();
	const router = useRouter();
	const setConversationLanguage = useServerFn(setConversationLanguageFn);

	async function handleLanguageChange(language: ConversationLanguage) {
		await setConversationLanguage({ data: { id: conversation.id, language } });
		await router.invalidate({
			filter: (match) =>
				match.routeId === StageRoute.id || match.routeId === Route.id,
		});
	}

	return (
		<ChatPanel
			key={conversation.id}
			conversationId={conversation.id}
			initialLanguage={conversation.language}
			initialMessages={conversation.messages}
			activeSteal={
				conversation.match?.status === "active"
					? conversation.match.activeSteal
					: null
			}
			onLanguageChange={handleLanguageChange}
			// A saved turn can retitle/reorder the Conversation and mutate Match state for the live HUD.
			onConversationChange={() =>
				router.invalidate({
					filter: (match) =>
						match.routeId === StageRoute.id || match.routeId === Route.id,
				})
			}
		/>
	);
}

function ConversationNotFound() {
	return (
		<section
			className={cx(
				"absolute inset-x-3 top-20 md:inset-y-3 md:right-3 md:left-auto md:w-[min(24rem,calc(100%-1.5rem))]",
				"surface-panel flex flex-col items-center justify-center gap-3 rounded-xl p-4 text-center",
			)}
		>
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
		</section>
	);
}
