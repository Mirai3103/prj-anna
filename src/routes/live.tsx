import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { anna } from "#/character/anna";
import { mobileMenuTop } from "#/components/layout/mobile-menu";
import {
	LiveHistory,
	LiveMobileBar,
	LivePanel,
} from "#/components/live/live-panel";
import { useLiveTalk } from "#/components/live/use-live-talk";
import { MatchHud } from "#/components/match/match-hud";
import { Stage } from "#/components/stage/stage";
import { resolveMatchQuestionIllustration } from "#/components/stage/stage-question";
import { Button } from "#/components/ui/button";
import {
	ArrowLeftIcon,
	CloseIcon,
	MenuIcon,
	SettingsIcon,
	SpeakerIcon,
	SpeakerOffIcon,
} from "#/components/ui/icons";
import { cx } from "#/lib/cx";
import { listLiveSessionsFn } from "#/server/live.functions";

export const Route = createFileRoute("/live")({
	loader: () => listLiveSessionsFn(),
	component: LivePage,
});

type LiveMobileView = "chat" | "match" | "history";

function LivePage() {
	const { configured, sessions } = Route.useLoaderData();
	const router = useRouter();
	const [mobileView, setMobileView] = useState<LiveMobileView | null>(null);
	const talk = useLiveTalk({
		onSessionsChanged: () => {
			void router.invalidate({
				filter: (match) => match.routeId === Route.id,
			});
		},
	});
	const busy =
		talk.status === "connecting" ||
		talk.status === "active" ||
		talk.status === "ending";

	useEffect(() => {
		if (mobileView === "match" && !talk.match) setMobileView(null);
	}, [mobileView, talk.match]);

	const tabs: { view: LiveMobileView; label: string }[] = talk.match
		? [
				{ view: "chat", label: "Hội thoại" },
				{ view: "match", label: "Ván chơi" },
				{ view: "history", label: "Lịch sử" },
			]
		: [
				{ view: "chat", label: "Hội thoại" },
				{ view: "history", label: "Lịch sử" },
			];

	async function openSession(sessionId: string) {
		await talk.openSession(sessionId);
		setMobileView(null);
	}

	const questionIllustration = resolveMatchQuestionIllustration(talk.match);

	return (
		<main className="relative h-dvh w-full overflow-hidden">
			<Stage
				character={anna}
				voice={talk.voice}
				speakingText={talk.speakingText}
				questionIllustration={questionIllustration}
				hasDesktopHeader
				className="absolute inset-0"
			/>

			<header className="absolute inset-x-3 top-3 z-30 flex flex-col gap-2">
				<div className="flex h-12 items-center gap-2">
					<Link
						to="/"
						aria-label="Về khung chat"
						title="Về khung chat"
						className="surface-overlay inline-flex size-10 shrink-0 items-center justify-center rounded-full text-primary-700 transition-colors hover:bg-primary-500/10"
					>
						<ArrowLeftIcon className="size-5" />
					</Link>
					<div className="surface-overlay flex min-w-0 flex-1 items-center gap-2 rounded-full px-3 py-1.5">
						<div className="min-w-0 flex-1 leading-tight">
							<h1 className="truncate text-sm font-semibold text-primary-900">
								Lan · Trò chuyện trực tiếp
							</h1>
							<p className="truncate text-xs text-neutral-600">
								{talk.title ?? "Nói tự nhiên, không cần giữ nút micro"}
							</p>
						</div>
					</div>
					<Button
						variant="ghost"
						shape="circle"
						size="lg"
						aria-label={talk.muted ? "Bật tiếng Lan" : "Tắt tiếng Lan"}
						aria-pressed={talk.muted}
						title={talk.muted ? "Bật tiếng Lan" : "Tắt tiếng Lan"}
						onClick={talk.toggleMuted}
						className="surface-overlay md:hidden"
					>
						{talk.muted ? (
							<SpeakerOffIcon className="size-5" />
						) : (
							<SpeakerIcon className="size-5" />
						)}
					</Button>
					<Link
						to="/settings"
						aria-label="Cài đặt"
						title="Cài đặt"
						className="surface-overlay inline-flex size-10 shrink-0 items-center justify-center rounded-full text-primary-700 transition-colors hover:bg-primary-500/10"
					>
						<SettingsIcon className="size-5" />
					</Link>
					<Button
						variant="ghost"
						shape="circle"
						size="lg"
						aria-label={mobileView ? "Đóng menu" : "Mở menu"}
						aria-expanded={mobileView !== null}
						onClick={() => setMobileView(mobileView ? null : "chat")}
						className="surface-overlay md:hidden"
					>
						{mobileView ? (
							<CloseIcon className="size-5" />
						) : (
							<MenuIcon className="size-5" />
						)}
					</Button>
				</div>

				{mobileView && (
					<div
						role="tablist"
						aria-label="Menu trò chuyện trực tiếp"
						className="surface-overlay flex h-10 animate-fade-in gap-1 rounded-full p-1 md:hidden"
					>
						{tabs.map((tab) => (
							<button
								key={tab.view}
								type="button"
								role="tab"
								aria-selected={mobileView === tab.view}
								onClick={() => setMobileView(tab.view)}
								className={cx(
									"flex-1 truncate rounded-full px-2 text-xs font-semibold transition-colors sm:text-sm",
									mobileView === tab.view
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

			<div className="pointer-events-none absolute top-20 bottom-3 left-3 z-20 hidden flex-col items-start gap-2 *:pointer-events-auto md:flex">
				{talk.match && talk.conversationId && (
					<MatchHud
						key={talk.conversationId}
						conversationId={talk.conversationId}
						match={talk.match}
						onMatchChange={() => undefined}
						className="max-h-[min(30rem,52%)] shrink"
					/>
				)}
				<LiveHistory
					sessions={sessions}
					activeId={talk.sessionId}
					disabled={busy}
					onOpen={(id) => void openSession(id)}
					className="overflow-hidden"
				/>
			</div>

			{mobileView && (
				<div className="surface-sheet absolute inset-0 z-10 animate-fade-in md:hidden" />
			)}

			{mobileView === "match" && talk.match && talk.conversationId && (
				<div
					className={cx(
						"absolute inset-x-3 bottom-3 z-20 flex flex-col md:hidden",
						mobileMenuTop,
					)}
				>
					<MatchHud
						key={`mobile-${talk.conversationId}`}
						conversationId={talk.conversationId}
						match={talk.match}
						onMatchChange={() => undefined}
						collapsible={false}
						className="min-h-0 flex-1"
					/>
				</div>
			)}

			{mobileView === "history" && (
				<div
					className={cx(
						"absolute inset-x-3 bottom-3 z-20 flex flex-col md:hidden",
						mobileMenuTop,
					)}
				>
					<LiveHistory
						sessions={sessions}
						activeId={talk.sessionId}
						disabled={busy}
						onOpen={(id) => void openSession(id)}
						className="min-h-0 flex-1"
					/>
				</div>
			)}

			<LivePanel
				talk={talk}
				configured={configured}
				className={cx(
					"absolute inset-x-3 bottom-3 z-20 md:top-20 md:right-3 md:bottom-3 md:left-auto md:w-[min(24rem,calc(100%-1.5rem))]",
					mobileView === "chat" ? mobileMenuTop : "max-md:hidden",
				)}
			/>

			{!mobileView && (
				<LiveMobileBar
					talk={talk}
					configured={configured}
					className="absolute inset-x-0 bottom-0 z-20 md:hidden"
				/>
			)}
		</main>
	);
}
