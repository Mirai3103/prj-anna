import {
	createFileRoute,
	Link,
	Outlet,
	useMatch,
	useNavigate,
	useParams,
	useRouter,
} from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { anna } from "#/character/anna";
import {
	ConversationSidebar,
	UNTITLED,
} from "#/components/conversations/conversation-sidebar";
import {
	MobileMenuContext,
	type MobileMenuView,
	mobileMenuTop,
} from "#/components/layout/mobile-menu";
import { MatchHud } from "#/components/match/match-hud";
import {
	StealCountdownContext,
	type StealCountdownView,
} from "#/components/match/steal-countdown";
import {
	type AnnaVoice,
	AnnaVoiceContext,
	useAnnaVoiceController,
} from "#/components/stage/anna-voice";
import { Stage } from "#/components/stage/stage";
import {
	resolveMatchQuestionIllustration,
	StageQuestionContext,
	type StreamingQuestionReport,
} from "#/components/stage/stage-question";
import { Button } from "#/components/ui/button";
import {
	CloseIcon,
	MenuIcon,
	MicIcon,
	SettingsIcon,
	SpeakerIcon,
	SpeakerOffIcon,
} from "#/components/ui/icons";
import { cx } from "#/lib/cx";
import { listConversationsFn } from "#/server/conversations.functions";

/**
 * The Stage with the Conversation list floating beside it. A pathless layout, so the Live2D Stage
 * stays mounted while the player switches Conversations; the child route renders the open Conversation.
 * The list reloads on every navigation (loaders are stale at once) and when a child invalidates it.
 *
 * On a phone the Stage gets the whole screen: a header on top, the composer at the bottom, and the
 * messages and the Conversation list only behind the menu button.
 */
export const Route = createFileRoute("/_stage")({
	loader: () => listConversationsFn(),
	component: StageLayout,
});

function StageLayout() {
	const conversations = Route.useLoaderData();
	const router = useRouter();
	// Lives here, not in the chat, so Lan keeps talking while the player switches Conversations.
	const { voice, speakingText, controls } = useAnnaVoiceController();
	const [menuView, setMenuView] = useState<MobileMenuView | null>(null);
	const [streamingReport, setStreamingReport] =
		useState<StreamingQuestionReport | null>(null);
	const [stealCountdown, setStealCountdown] =
		useState<StealCountdownView | null>(null);
	const stealCountdownContext = useMemo(
		() => ({ view: stealCountdown, setView: setStealCountdown }),
		[stealCountdown],
	);

	const { conversationId } = useParams({ strict: false });
	const conversationMatch = useMatch({
		from: "/_stage/c/$conversationId",
		shouldThrow: false,
	});
	const activeConversation = conversationMatch?.loaderData;
	const activeMatch = activeConversation?.match ?? null;
	const hasMatch = activeMatch !== null;

	// Opening another Conversation from the menu closes it, so the player is back on the Stage.
	// biome-ignore lint/correctness/useExhaustiveDependencies: close on each switch of Conversation.
	useEffect(() => setMenuView(null), [conversationId]);
	useEffect(() => {
		if (menuView === "match" && !hasMatch) setMenuView(null);
	}, [menuView, hasMatch]);

	const openTitle =
		conversations.find((conversation) => conversation.id === conversationId)
			?.title ?? UNTITLED;
	const questionIllustration =
		conversationId &&
		streamingReport?.conversationId === conversationId &&
		streamingReport.illustration !== undefined
			? streamingReport.illustration
			: resolveMatchQuestionIllustration(activeMatch);

	function invalidateMatch() {
		return router.invalidate({
			filter: (match) => match.routeId === "/_stage/c/$conversationId",
		});
	}

	return (
		<AnnaVoiceContext value={controls}>
			<StageQuestionContext value={setStreamingReport}>
				<StealCountdownContext value={stealCountdownContext}>
					<MobileMenuContext value={{ view: menuView, setView: setMenuView }}>
						<main className="relative h-dvh w-full overflow-hidden">
							<Stage
								character={anna}
								voice={voice}
								speakingText={speakingText}
								questionIllustration={questionIllustration}
								className="absolute inset-0"
							/>
							{/* Lets clicks through to the Stage around the left floating panels. */}
							<div className="pointer-events-none absolute inset-y-3 left-3 z-20 hidden flex-col items-start gap-2 *:pointer-events-auto md:flex">
								{activeConversation && activeMatch && (
									<MatchHud
										key={activeConversation.id}
										conversationId={activeConversation.id}
										match={activeMatch}
										onMatchChange={invalidateMatch}
										className="max-h-[min(30rem,52%)] shrink"
									/>
								)}
								<ConversationSidebar
									conversations={conversations}
									className="overflow-hidden"
								/>
								<LiveButton />
								<SettingsButton />
							</div>

							{menuView && (
								<div className="surface-sheet absolute inset-0 z-10 animate-fade-in md:hidden" />
							)}
							<MobileHeader
								title={openTitle}
								voice={controls}
								view={menuView}
								hasMatch={hasMatch}
								onViewChange={setMenuView}
							/>
							{menuView === "match" && activeConversation && activeMatch && (
								<div
									className={cx(
										"absolute inset-x-3 bottom-3 z-20 flex flex-col md:hidden",
										mobileMenuTop,
									)}
								>
									<MatchHud
										key={activeConversation.id}
										conversationId={activeConversation.id}
										match={activeMatch}
										onMatchChange={invalidateMatch}
										collapsible={false}
										className="min-h-0 flex-1"
									/>
								</div>
							)}
							{menuView === "history" && (
								<div
									className={cx(
										"absolute inset-x-3 bottom-3 z-20 flex flex-col md:hidden",
										mobileMenuTop,
									)}
								>
									<ConversationSidebar
										conversations={conversations}
										collapsible={false}
									/>
								</div>
							)}

							<Outlet />
						</main>
					</MobileMenuContext>
				</StealCountdownContext>
			</StageQuestionContext>
		</AnnaVoiceContext>
	);
}

const baseMenuTabs: { view: MobileMenuView; label: string }[] = [
	{ view: "chat", label: "Tin nhắn" },
	{ view: "history", label: "Cuộc trò chuyện" },
];

const matchMenuTabs: { view: MobileMenuView; label: string }[] = [
	{ view: "chat", label: "Tin nhắn" },
	{ view: "match", label: "Ván chơi" },
	{ view: "history", label: "Cuộc trò chuyện" },
];

/** The phone's top bar: who is on the Stage, the open Conversation, mute, and the menu. */
function MobileHeader({
	title,
	voice,
	view,
	hasMatch,
	onViewChange,
}: {
	title: string;
	voice: AnnaVoice;
	view: MobileMenuView | null;
	hasMatch: boolean;
	onViewChange: (view: MobileMenuView | null) => void;
}) {
	const tabs = hasMatch ? matchMenuTabs : baseMenuTabs;
	return (
		<header className="absolute inset-x-0 top-0 z-30 flex flex-col gap-2 px-3 pt-3 md:hidden">
			<div className="flex h-12 items-center gap-2">
				<div
					aria-hidden="true"
					className="surface-overlay grid size-12 shrink-0 place-items-center rounded-full text-base font-semibold text-primary-700"
				>
					{anna.name.slice(0, 1)}
				</div>
				<div className="flex min-w-0 flex-1 flex-col px-1 leading-tight">
					<h1 className="truncate text-base font-semibold text-primary-900">
						{anna.name}
					</h1>
					<p className="truncate text-xs text-neutral-600">{title}</p>
				</div>
				<Button
					variant="ghost"
					shape="circle"
					size="lg"
					aria-label="Tắt tiếng"
					aria-pressed={voice.muted}
					title={voice.muted ? "Bật tiếng Lan" : "Tắt tiếng Lan"}
					onClick={() => voice.setMuted(!voice.muted)}
					className="surface-overlay"
				>
					{voice.muted ? (
						<SpeakerOffIcon className="size-5" />
					) : (
						<SpeakerIcon className="size-5" />
					)}
				</Button>
				<Link
					to="/live"
					aria-label="Trò chuyện trực tiếp"
					title="Trò chuyện trực tiếp"
					className="surface-overlay inline-flex size-12 shrink-0 items-center justify-center rounded-full text-primary-700 transition-colors hover:bg-primary-500/10"
				>
					<MicIcon className="size-5" />
				</Link>
				<SettingsButton size="lg" />
				<Button
					variant="ghost"
					shape="circle"
					size="lg"
					aria-label={view ? "Đóng menu" : "Mở menu"}
					aria-expanded={view !== null}
					onClick={() => onViewChange(view ? null : "chat")}
					className="surface-overlay"
				>
					{view ? (
						<CloseIcon className="size-5" />
					) : (
						<MenuIcon className="size-5" />
					)}
				</Button>
			</div>

			{view && (
				<div
					role="tablist"
					aria-label="Menu"
					className="surface-overlay flex h-10 animate-fade-in gap-1 rounded-full p-1"
				>
					{tabs.map((tab) => (
						<button
							key={tab.view}
							type="button"
							role="tab"
							aria-selected={view === tab.view}
							onClick={() => onViewChange(tab.view)}
							className={cx(
								"flex-1 truncate rounded-full px-2 text-xs font-semibold transition-colors sm:text-sm",
								view === tab.view
									? "bg-primary-500/85 text-white"
									: "text-neutral-700 hover:bg-primary-500/10",
							)}
						>
							{tab.label}
						</button>
					))}
				</div>
			)}
		</header>
	);
}

/** Opens the live-talk page. */
function LiveButton() {
	return (
		<Link
			to="/live"
			aria-label="Trò chuyện trực tiếp"
			title="Trò chuyện trực tiếp"
			className="surface-overlay inline-flex size-10 shrink-0 items-center justify-center rounded-full text-primary-700 transition-colors hover:bg-primary-500/10"
		>
			<MicIcon className="size-5" />
		</Link>
	);
}

/** Opens the settings page, over the Stage. */
function SettingsButton({
	size = "md",
	className,
}: {
	size?: "md" | "lg";
	className?: string;
}) {
	const navigate = useNavigate();
	return (
		<Button
			variant="ghost"
			shape="circle"
			size={size}
			aria-label="Cài đặt"
			title="Cài đặt"
			onClick={() => void navigate({ to: "/settings" })}
			className={cx("surface-overlay", className)}
		>
			<SettingsIcon className="size-5" />
		</Button>
	);
}
