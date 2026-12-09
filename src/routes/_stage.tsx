import {
	createFileRoute,
	Outlet,
	useNavigate,
	useParams,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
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
import {
	type AnnaVoice,
	AnnaVoiceContext,
	useAnnaVoiceController,
} from "#/components/stage/anna-voice";
import { Stage } from "#/components/stage/stage";
import { Button } from "#/components/ui/button";
import {
	CloseIcon,
	MenuIcon,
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
	// Lives here, not in the chat, so Lan keeps talking while the player switches Conversations.
	const { voice, controls } = useAnnaVoiceController();
	const [menuView, setMenuView] = useState<MobileMenuView | null>(null);

	const { conversationId } = useParams({ strict: false });
	// Opening another Conversation from the menu closes it, so the player is back on the Stage.
	// biome-ignore lint/correctness/useExhaustiveDependencies: close on each switch of Conversation.
	useEffect(() => setMenuView(null), [conversationId]);
	const openTitle =
		conversations.find((conversation) => conversation.id === conversationId)
			?.title ?? UNTITLED;

	return (
		<AnnaVoiceContext value={controls}>
			<MobileMenuContext value={{ view: menuView, setView: setMenuView }}>
				<main className="relative h-dvh w-full overflow-hidden">
					<Stage character={anna} voice={voice} className="absolute inset-0" />
					{/* Lets clicks through to the Stage around the sidebar, or below it once collapsed. */}
					<div className="pointer-events-none absolute inset-y-3 left-3 hidden flex-col items-start *:pointer-events-auto md:flex">
						<ConversationSidebar conversations={conversations} />
						<SettingsButton className="mt-2" />
					</div>

					{menuView && (
						<div className="surface-sheet absolute inset-0 z-10 animate-fade-in md:hidden" />
					)}
					<MobileHeader
						title={openTitle}
						voice={controls}
						view={menuView}
						onViewChange={setMenuView}
					/>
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
		</AnnaVoiceContext>
	);
}

const menuTabs: { view: MobileMenuView; label: string }[] = [
	{ view: "chat", label: "Tin nhắn" },
	{ view: "history", label: "Cuộc trò chuyện" },
];

/** The phone's top bar: who is on the Stage, the open Conversation, mute, and the menu. */
function MobileHeader({
	title,
	voice,
	view,
	onViewChange,
}: {
	title: string;
	voice: AnnaVoice;
	view: MobileMenuView | null;
	onViewChange: (view: MobileMenuView | null) => void;
}) {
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
					{menuTabs.map((tab) => (
						<button
							key={tab.view}
							type="button"
							role="tab"
							aria-selected={view === tab.view}
							onClick={() => onViewChange(tab.view)}
							className={cx(
								"flex-1 rounded-full text-sm font-semibold transition-colors",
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
