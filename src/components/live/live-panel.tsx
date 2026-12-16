import { useEffect, useMemo, useRef } from "react";
import { ToolSummaryCard } from "#/components/chat/tool-cards";
import { Button } from "#/components/ui/button";
import { MicIcon, SpeakerIcon, SpeakerOffIcon } from "#/components/ui/icons";
import { LanguageBadge, LanguagePicker } from "#/components/ui/language-picker";
import { cx } from "#/lib/cx";
import type { LiveSessionSummary } from "#/server/live/types";
import {
	estimatedLiveCostUsd,
	formatLiveDuration,
	liveActivity,
} from "./live-format";
import type { LiveTalk, LiveTalkStatus } from "./use-live-talk";

const STATUS_LABEL: Record<LiveTalkStatus, string> = {
	idle: "Chưa bắt đầu",
	connecting: "Đang kết nối…",
	active: "Đang trò chuyện",
	ending: "Đang kết thúc…",
	ended: "Đã kết thúc",
	error: "Gặp lỗi",
};

export function LivePanel({
	talk,
	configured,
	className,
}: {
	talk: LiveTalk;
	configured: boolean;
	className?: string;
}) {
	const scrollRef = useRef<HTMLDivElement>(null);
	const blocks = useMemo(() => liveActivity(talk.events), [talk.events]);
	const canStart =
		talk.status === "idle" ||
		talk.status === "ended" ||
		talk.status === "error";
	const isRunning =
		talk.status === "active" ||
		talk.status === "connecting" ||
		talk.status === "ending";

	// biome-ignore lint/correctness/useExhaustiveDependencies: scroll when the transcript grows.
	useEffect(() => {
		scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
	}, [talk.events.length]);

	return (
		<section
			aria-label="Trò chuyện trực tiếp với Lan"
			className={cx(
				"surface-panel flex min-h-0 flex-col gap-2 rounded-xl p-3",
				className,
			)}
		>
			<header className="hidden items-start justify-between gap-3 md:flex">
				<div className="min-w-0">
					<div className="flex items-center gap-2">
						<h2 className="truncate text-base font-semibold text-primary-900">
							Trò chuyện trực tiếp
						</h2>
						{talk.status !== "idle" && (
							<LanguageBadge language={talk.language} />
						)}
					</div>
					<p className="truncate text-xs text-neutral-600">
						{STATUS_LABEL[talk.status]}
						{talk.title ? ` · ${talk.title}` : ""}
					</p>
				</div>
				<Button
					variant="ghost"
					shape="circle"
					size="sm"
					aria-label={talk.muted ? "Bật tiếng Lan" : "Tắt tiếng Lan"}
					aria-pressed={talk.muted}
					title={talk.muted ? "Bật tiếng Lan" : "Tắt tiếng Lan"}
					onClick={talk.toggleMuted}
					className="-mt-1 -mr-1"
				>
					{talk.muted ? (
						<SpeakerOffIcon className="size-4" />
					) : (
						<SpeakerIcon className="size-4" />
					)}
				</Button>
			</header>

			{!configured && (
				<p className="rounded-lg bg-complementary-100/80 px-3 py-2 text-sm text-complementary-800">
					Chưa cấu hình <code>OPENAI_LIVE_API_KEY</code>. Thêm key vào môi
					trường server để bật Trò chuyện trực tiếp.
				</p>
			)}

			{talk.error && (
				<p
					role="alert"
					className="rounded-lg bg-complementary-100/80 px-3 py-2 text-sm text-complementary-800"
				>
					{talk.error}
				</p>
			)}

			<div
				ref={scrollRef}
				aria-live="polite"
				className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto py-1"
			>
				{blocks.length === 0 ? (
					<div className="m-auto flex max-w-72 flex-col items-center gap-2.5 text-center">
						{talk.status === "idle" && (
							<>
								<LanguagePicker
									value={talk.language}
									onChange={talk.setLanguage}
									disabled={!configured}
								/>
								<p className="text-xs text-neutral-500">
									Chọn ngôn ngữ trước khi bắt đầu (cố định suốt phiên).
								</p>
							</>
						)}
						<p className="text-sm text-primary-700/80">
							{isRunning
								? "Lan đang nghe. Cứ nói tự nhiên, không cần giữ nút micro."
								: "Bấm Bắt đầu trò chuyện rồi nói với Lan. Micro sẽ mở liên tục trong phiên."}
						</p>
					</div>
				) : (
					blocks.map((block) =>
						block.kind === "message" ? (
							<div
								key={block.key}
								className={cx(
									"max-w-[85%] animate-fade-in rounded-lg px-3 py-2 text-sm whitespace-pre-wrap break-words",
									block.from === "user"
										? "self-end bg-primary-500/85 text-white"
										: "self-start bg-white/70 text-neutral-800",
								)}
							>
								{block.text}
							</div>
						) : (
							<ToolSummaryCard key={block.key} card={block.card} />
						),
					)
				)}
			</div>

			{talk.sessionId && (
				<p className="text-xs text-neutral-500">
					{talk.sessionId && (
						<>
							Thời lượng {formatLiveDuration(talk.elapsedMs)} · ~$
							{estimatedLiveCostUsd(talk.elapsedMs).toFixed(2)}
							<span className="text-neutral-400">
								{" "}
								(chưa gồm backend và tool)
							</span>
						</>
					)}
				</p>
			)}

			<LiveControls talk={talk} configured={configured} canStart={canStart} />
		</section>
	);
}

/**
 * The phone's always-visible live control bar. Like the chat composer, it sits at the bottom
 * without covering Lan; the transcript and Match HUD live behind the menu button instead.
 */
export function LiveMobileBar({
	talk,
	configured,
	className,
}: {
	talk: LiveTalk;
	configured: boolean;
	className?: string;
}) {
	const canStart =
		talk.status === "idle" ||
		talk.status === "ended" ||
		talk.status === "error";
	const detail = talk.sessionId
		? `${STATUS_LABEL[talk.status]} · ${formatLiveDuration(talk.elapsedMs)} · ~$${estimatedLiveCostUsd(talk.elapsedMs).toFixed(2)}`
		: STATUS_LABEL[talk.status];

	return (
		<section
			aria-label="Điều khiển trò chuyện trực tiếp"
			className={cx(
				"bg-linear-to-t from-primary-50/70 via-primary-50/40 to-transparent px-3 pt-8 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
				className,
			)}
		>
			{!configured && (
				<p className="mb-2 rounded-lg bg-complementary-100/80 px-3 py-2 text-xs text-complementary-800">
					Chưa cấu hình <code>OPENAI_LIVE_API_KEY</code>.
				</p>
			)}
			{talk.error && (
				<p
					role="alert"
					className="mb-2 rounded-lg bg-complementary-100/80 px-3 py-2 text-xs text-complementary-800"
				>
					{talk.error}
				</p>
			)}
			{talk.status === "idle" && (
				<div className="mb-2 flex justify-center">
					<LanguagePicker
						value={talk.language}
						onChange={talk.setLanguage}
						disabled={!configured}
					/>
				</div>
			)}
			<div className="flex items-center gap-2">
				<div className="min-w-0 flex-1">
					<div className="flex items-center gap-1.5">
						<p className="truncate text-sm font-semibold text-primary-800">
							{detail}
						</p>
						{talk.status !== "idle" && (
							<LanguageBadge language={talk.language} />
						)}
					</div>
					{talk.title && (
						<p className="truncate text-xs text-neutral-600">{talk.title}</p>
					)}
				</div>
				{canStart ? (
					<Button
						variant="primary"
						disabled={!configured}
						onClick={() => void talk.start()}
					>
						<MicIcon className="size-4" />
						Bắt đầu
					</Button>
				) : (
					<Button
						variant="secondary"
						disabled={talk.status === "ending"}
						onClick={() => void talk.end()}
					>
						Kết thúc
					</Button>
				)}
			</div>
		</section>
	);
}

function LiveControls({
	talk,
	configured,
	canStart,
}: {
	talk: LiveTalk;
	configured: boolean;
	canStart: boolean;
}) {
	const isRunning =
		talk.status === "active" ||
		talk.status === "connecting" ||
		talk.status === "ending";
	return (
		<div className="flex items-center gap-2">
			{canStart ? (
				<Button
					variant="primary"
					className="flex-1"
					disabled={!configured}
					onClick={() => void talk.start()}
				>
					<MicIcon className="size-4" />
					Bắt đầu trò chuyện
				</Button>
			) : (
				<Button
					variant="secondary"
					className="flex-1"
					disabled={talk.status === "ending"}
					onClick={() => void talk.end()}
				>
					Kết thúc
				</Button>
			)}
			{!isRunning && talk.status !== "idle" && (
				<Button variant="ghost" onClick={talk.reset} disabled={!configured}>
					Phiên mới
				</Button>
			)}
		</div>
	);
}

export function LiveHistory({
	sessions,
	activeId,
	disabled,
	onOpen,
	className,
}: {
	sessions: LiveSessionSummary[];
	activeId: string | null;
	disabled: boolean;
	onOpen: (sessionId: string) => void;
	className?: string;
}) {
	return (
		<aside
			aria-label="Phiên trực tiếp"
			className={cx(
				"surface-panel flex min-h-0 w-full flex-col gap-2 rounded-xl p-2 md:w-64",
				className,
			)}
		>
			<header className="flex min-h-8 items-center justify-between gap-2 pl-2">
				<h2 className="text-sm font-semibold text-primary-900">
					Phiên trực tiếp
				</h2>
			</header>
			{sessions.length === 0 ? (
				<p className="rounded-lg bg-white/40 px-3 py-6 text-center text-xs text-neutral-500">
					Chưa có phiên nào. Bấm Bắt đầu trò chuyện để tạo phiên đầu tiên.
				</p>
			) : (
				<nav className="min-h-0 flex-1 overflow-y-auto">
					<ul className="flex flex-col gap-0.5">
						{sessions.map((session) => (
							<li key={session.id}>
								<button
									type="button"
									disabled={disabled}
									onClick={() => onOpen(session.id)}
									className={cx(
										"block w-full rounded-lg px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50",
										session.id === activeId
											? "bg-primary-500/15 font-semibold text-primary-800"
											: "text-neutral-700 hover:bg-primary-500/10 hover:text-primary-700",
									)}
								>
									<span className="block truncate">
										{session.title ?? "Phiên trực tiếp mới"}
									</span>
									<span className="mt-0.5 block text-xs text-neutral-500">
										{statusLabel(session.status)} ·{" "}
										<time dateTime={new Date(session.startedAt).toISOString()}>
											{formatStartedAt(session.startedAt)}
										</time>
									</span>
								</button>
							</li>
						))}
					</ul>
				</nav>
			)}
		</aside>
	);
}

function statusLabel(status: LiveSessionSummary["status"]): string {
	switch (status) {
		case "active":
		case "starting":
			return "Đang chạy";
		case "failed":
			return "Lỗi";
		default:
			return "Đã kết thúc";
	}
}

function formatStartedAt(value: Date): string {
	return new Intl.DateTimeFormat("vi-VN", {
		dateStyle: "short",
		timeStyle: "short",
	}).format(new Date(value));
}
