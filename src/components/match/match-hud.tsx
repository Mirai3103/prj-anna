import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	ChevronDownIcon,
	ChevronUpIcon,
	ClockIcon,
	PauseIcon,
	PlayIcon,
	TrophyIcon,
} from "#/components/ui/icons";
import type { MatchState, PlayerRanking } from "#/game/types";
import { cx } from "#/lib/cx";
import {
	pauseMatchTimerFn,
	resumeMatchTimerFn,
} from "#/server/match.functions";
import {
	type ActiveStealView,
	buildMatchHudView,
	type MatchHudPlayerView,
	type MatchTimerView,
} from "./match-hud-model";
import {
	type StealCountdownView,
	useStealCountdownView,
} from "./steal-countdown";

interface MatchHudProps {
	conversationId: string;
	match: MatchState;
	/** Làm mới dữ liệu tuyến sau khi tạm dừng hoặc tiếp tục đồng hồ thành công. */
	onMatchChange: () => Promise<void> | void;
	/** Cho phép thu gọn thành thanh gọn trên desktop; trên điện thoại luôn mở trọn tab. */
	collapsible?: boolean;
	className?: string;
}

function timerAccentClasses(timer: MatchTimerView) {
	const urgent = timer.isExpired || timer.isLowTime;
	return {
		icon: urgent ? "text-complementary-600" : "text-primary-600",
		clockText: urgent ? "text-complementary-700" : "text-primary-800",
		statusText: urgent ? "text-complementary-700" : "text-neutral-600",
		card: timer.isExpired
			? "border-complementary-300 bg-complementary-100/80 text-complementary-900"
			: timer.isLowTime
				? "border-complementary-200/80 bg-complementary-50/80 text-complementary-900"
				: "border-primary-200/70 bg-white/65 text-primary-900",
	};
}

/**
 * Bảng trạng thái Ván chơi (HUD) chỉ đọc nổi quanh Sân khấu.
 * Tự chạy đồng hồ đếm ngược phía client theo mốc thời gian đã lưu trong SQLite và đồng bộ ngay
 * khi Quản trò gọi tool hoặc Người điều phối bấm Tạm dừng / Tiếp tục.
 */
export function MatchHud({
	conversationId,
	match,
	onMatchChange,
	collapsible = true,
	className,
}: MatchHudProps) {
	const [collapsed, setCollapsed] = useState(false);
	const [toggling, setToggling] = useState(false);
	const [timerError, setTimerError] = useState<string | null>(null);
	// Khởi tạo từ mốc bền vững để SSR và client render đầu khớp nhau hoàn toàn, sau đó đồng bộ Date.now().
	const [nowMs, setNowMs] = useState(
		() => match.timerStartedAt ?? match.finishedAt ?? match.createdAt,
	);

	const pauseTimer = useServerFn(pauseMatchTimerFn);
	const resumeTimer = useServerFn(resumeMatchTimerFn);
	const stealCountdown = useStealCountdownView(conversationId);

	useEffect(() => {
		setNowMs(Date.now());
		if (match.status !== "active" || !match.timerRunning) return;
		const id = window.setInterval(() => setNowMs(Date.now()), 500);
		return () => window.clearInterval(id);
	}, [match]);

	const hud = buildMatchHudView(match, nowMs);
	const timerAccent = timerAccentClasses(hud.timer);

	async function handleToggleTimer() {
		if (!hud.timer.canToggle || toggling) return;
		setToggling(true);
		setTimerError(null);
		try {
			if (match.timerRunning) {
				await pauseTimer({ data: conversationId });
			} else {
				await resumeTimer({ data: conversationId });
			}
			await onMatchChange();
			setNowMs(Date.now());
		} catch {
			setTimerError("Không cập nhật được đồng hồ lúc này.");
		} finally {
			setToggling(false);
		}
	}

	if (collapsible && collapsed) {
		return (
			<div
				className={cx("flex shrink-0 flex-col items-start gap-1", className)}
			>
				<section
					aria-label="Trạng thái Ván chơi"
					className="surface-overlay flex animate-fade-in items-center gap-1.5 rounded-full py-1 pr-1.5 pl-3 shadow-xs"
				>
					<ClockIcon className={cx("size-4 shrink-0", timerAccent.icon)} />
					<span className="text-xs font-semibold text-primary-900">
						Ván chơi
					</span>
					<span
						className={cx(
							"font-mono text-xs font-bold tabular-nums",
							timerAccent.clockText,
						)}
					>
						{hud.timer.display}
					</span>
					{hud.timer.canToggle && (
						<TimerToggleButton
							isRunning={hud.timer.isRunning}
							disabled={toggling}
							onClick={handleToggleTimer}
							compact
						/>
					)}
					<Button
						variant="ghost"
						shape="circle"
						size="sm"
						aria-label="Mở rộng bảng Ván chơi"
						aria-expanded={false}
						title="Mở rộng bảng Ván chơi"
						onClick={() => setCollapsed(false)}
						className="size-7"
					>
						<ChevronDownIcon className="size-4" />
					</Button>
				</section>
				{timerError && <TimerErrorNotice message={timerError} />}
			</div>
		);
	}

	return (
		<aside
			aria-label="Trạng thái Ván chơi"
			className={cx(
				"surface-panel flex min-h-0 w-full animate-slide-up-and-fade flex-col gap-2 overflow-hidden rounded-xl p-2.5 md:w-72",
				className,
			)}
		>
			<header className="flex min-h-7 shrink-0 items-center justify-between gap-2 px-1">
				<div className="flex min-w-0 items-center gap-1.5">
					<h2 className="truncate text-sm font-bold text-primary-900">
						Ván chơi
					</h2>
					<span className="shrink-0 rounded-full bg-primary-500/15 px-2 py-0.5 text-[11px] font-semibold text-primary-800">
						{hud.ownedHouseCount}/{hud.totalHouses} nhà
					</span>
				</div>
				{collapsible && (
					<Button
						variant="ghost"
						shape="circle"
						size="sm"
						aria-label="Thu gọn bảng Ván chơi"
						aria-expanded={true}
						title="Thu gọn bảng Ván chơi"
						onClick={() => setCollapsed(true)}
					>
						<ChevronUpIcon className="size-4" />
					</Button>
				)}
			</header>

			{/* Đồng hồ đếm ngược / không giới hạn */}
			<div
				className={cx(
					"flex shrink-0 items-center justify-between gap-2 rounded-lg border px-2.5 py-2",
					timerAccent.card,
				)}
			>
				<div className="flex min-w-0 items-center gap-2">
					<ClockIcon className={cx("size-4 shrink-0", timerAccent.icon)} />
					<div className="min-w-0 leading-tight">
						<div className="font-mono text-base font-bold tabular-nums">
							{hud.timer.display}
						</div>
						<div
							className={cx(
								"truncate text-[11px] font-medium",
								timerAccent.statusText,
							)}
						>
							{hud.timer.statusLabel}
						</div>
					</div>
				</div>

				{hud.timer.canToggle && (
					<TimerToggleButton
						isRunning={hud.timer.isRunning}
						disabled={toggling}
						onClick={handleToggleTimer}
					/>
				)}
			</div>

			{timerError && <TimerErrorNotice message={timerError} />}

			<div className="-mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-1">
				{hud.activeSteal && (
					<ActiveStealBanner
						steal={hud.activeSteal}
						countdown={stealCountdown}
					/>
				)}

				{hud.rankings && <FinalRankingsCard rankings={hud.rankings} />}

				<ul className="flex flex-col gap-1.5" aria-label="Danh sách Người chơi">
					{hud.players.map((player) => (
						<PlayerRow
							key={player.name}
							player={player}
							challengeStreakTarget={hud.challengeStreakTarget}
						/>
					))}
				</ul>
			</div>
		</aside>
	);
}

function TimerToggleButton({
	isRunning,
	disabled,
	onClick,
	compact = false,
}: {
	isRunning: boolean;
	disabled: boolean;
	onClick: () => void;
	compact?: boolean;
}) {
	const label = isRunning ? "Tạm dừng" : "Tiếp tục";
	const ariaLabel = isRunning ? "Tạm dừng đồng hồ" : "Tiếp tục đồng hồ";
	const icon = isRunning ? (
		<PauseIcon className="size-3.5" />
	) : (
		<PlayIcon className="size-3.5" />
	);

	if (compact) {
		return (
			<Button
				variant="ghost"
				shape="circle"
				size="sm"
				aria-label={ariaLabel}
				title={label}
				disabled={disabled}
				onClick={onClick}
				className="size-7"
			>
				{icon}
			</Button>
		);
	}

	return (
		<Button
			variant={isRunning ? "secondary" : "primary"}
			shape="rounded"
			size="sm"
			aria-label={ariaLabel}
			disabled={disabled}
			onClick={onClick}
		>
			{icon}
			{label}
		</Button>
	);
}

function TimerErrorNotice({ message }: { message: string }) {
	return (
		<p
			role="alert"
			className="shrink-0 rounded-lg bg-complementary-100/90 px-2.5 py-1.5 text-xs font-medium text-complementary-800 shadow-xs"
		>
			{message}
		</p>
	);
}

function ActiveStealBanner({
	steal,
	countdown,
}: {
	steal: ActiveStealView;
	countdown: StealCountdownView | null;
}) {
	const secondsLeft = countdown
		? Math.max(0, Math.ceil(countdown.remainingMs / 1000))
		: null;
	const progressPct = countdown
		? Math.max(
				0,
				Math.min(100, (countdown.remainingMs / countdown.totalMs) * 100),
			)
		: 0;
	const statusText =
		countdown?.phase === "waiting_speech"
			? "Chờ Lan đọc xong…"
			: countdown?.phase === "expiring"
				? "Đang công bố đáp án…"
				: countdown?.phase === "paused"
					? "Đang tạm dừng"
					: secondsLeft !== null
						? `Còn ${secondsLeft} giây`
						: null;

	return (
		<output className="block rounded-lg border border-complementary-300/80 bg-complementary-50/90 px-2.5 py-2 text-xs text-complementary-900">
			<div className="flex items-center justify-between gap-1 font-bold text-complementary-800">
				<span>⚡ Đang mở cướp câu hỏi</span>
				<span className="shrink-0 rounded-full bg-complementary-200/80 px-1.5 py-0.5 text-[11px] tabular-nums">
					{countdown?.phase === "running" && secondsLeft !== null
						? `${secondsLeft}s · +${steal.reward} tỏi`
						: `+${steal.reward} tỏi`}
				</span>
			</div>
			<p className="mt-0.5 text-[11px] font-medium text-complementary-700">
				Ô {steal.tile} · {steal.tileName} ({steal.difficultyLabel}) · từ{" "}
				{steal.originalPlayer}
			</p>
			<p className="mt-1 line-clamp-2 text-[11px] text-complementary-900/90">
				“{steal.question}”
			</p>
			{countdown && (
				<div className="mt-2 space-y-1.5">
					<div className="h-1.5 w-full overflow-hidden rounded-full bg-complementary-200/80">
						<div
							className={cx(
								"h-full rounded-full transition-[width] duration-100 ease-linear",
								countdown.phase === "running" && (secondsLeft ?? 0) <= 2
									? "bg-complementary-600"
									: "bg-complementary-500",
							)}
							style={{ width: `${progressPct}%` }}
						/>
					</div>
					<div className="flex items-center justify-between gap-2 text-[11px]">
						<span className="font-medium text-complementary-800 tabular-nums">
							{statusText}
						</span>
						<button
							type="button"
							disabled={countdown.phase === "expiring"}
							onClick={countdown.skip}
							className="cursor-pointer font-semibold text-complementary-700 underline underline-offset-2 hover:text-complementary-900 disabled:cursor-not-allowed disabled:opacity-50"
						>
							Hiện đáp án
						</button>
					</div>
					{countdown.error && (
						<p role="alert" className="text-[11px] text-complementary-700">
							{countdown.error}
						</p>
					)}
				</div>
			)}
		</output>
	);
}

function FinalRankingsCard({ rankings }: { rankings: PlayerRanking[] }) {
	return (
		<section
			aria-label="Bảng xếp hạng chung cuộc"
			className="rounded-lg border border-primary-300/70 bg-primary-50/90 px-2.5 py-2"
		>
			<div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-primary-900">
				<TrophyIcon className="size-4 text-complementary-600" />
				<span>Bảng xếp hạng chung cuộc</span>
			</div>
			<ol className="flex flex-col gap-1">
				{rankings.map((entry) => (
					<li
						key={entry.name}
						className={cx(
							"flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs",
							entry.rank === 1
								? "bg-complementary-100/85 font-semibold text-complementary-950"
								: "bg-white/70 text-neutral-800",
						)}
					>
						<div className="flex min-w-0 items-center gap-1.5">
							<span className="w-5 shrink-0 font-mono text-[11px] font-bold text-primary-700">
								#{entry.rank}
							</span>
							<span className="truncate">{entry.name}</span>
							{entry.bankrupt && (
								<span className="shrink-0 rounded bg-neutral-200 px-1 text-[10px] font-semibold text-neutral-600">
									Phá sản
								</span>
							)}
						</div>
						<div className="shrink-0 text-right font-mono text-[11px] tabular-nums">
							<span className="font-bold text-primary-900">
								{entry.houses} nhà
							</span>
							<span className="text-neutral-500">
								{" "}
								· {entry.netWorth} tỏi ròng
							</span>
						</div>
					</li>
				))}
			</ol>
		</section>
	);
}

function PlayerRow({
	player,
	challengeStreakTarget,
}: {
	player: MatchHudPlayerView;
	challengeStreakTarget: number;
}) {
	return (
		<li
			className={cx(
				"rounded-lg border px-2.5 py-2 text-xs transition-colors",
				player.bankrupt
					? "border-neutral-200/80 bg-neutral-100/70 text-neutral-500 opacity-75"
					: "border-white/70 bg-white/70 text-neutral-800",
			)}
		>
			<div className="flex items-start justify-between gap-2">
				<div className="flex min-w-0 flex-wrap items-center gap-1">
					<span
						className={cx(
							"truncate font-bold",
							player.bankrupt
								? "text-neutral-600 line-through"
								: "text-primary-950",
						)}
					>
						{player.name}
					</span>
					{player.bankrupt && (
						<span className="rounded-full bg-neutral-200 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-700">
							Phá sản
						</span>
					)}
					{player.inSchool && !player.bankrupt && (
						<span className="rounded-full bg-complementary-100 px-1.5 py-0.5 text-[10px] font-semibold text-complementary-800">
							Trường học
						</span>
					)}
				</div>

				<div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums">
					<span className="text-primary-900">{player.cash} tỏi</span>
					<span className="text-neutral-400">·</span>
					<span className="text-primary-700">{player.houses} nhà</span>
				</div>
			</div>

			<div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-neutral-600">
				<span className="truncate">
					Ô {player.tile} · {player.tileName}
				</span>
				{player.debt > 0 && (
					<span
						className={cx(
							"shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums",
							player.isHighDebt
								? "bg-complementary-500/20 text-complementary-800"
								: "bg-complementary-100/90 text-complementary-700",
						)}
					>
						Nợ {player.debt}
					</span>
				)}
			</div>

			{(player.challengeStreak > 0 ||
				player.stuckCard !== null ||
				player.supportCards.length > 0) && (
				<div className="mt-1.5 flex flex-wrap items-center gap-1">
					{player.challengeStreak > 0 && (
						<span className="rounded-full bg-primary-100/90 px-1.5 py-0.5 text-[10px] font-semibold text-primary-800">
							Chuỗi thử thách {player.challengeStreak}/{challengeStreakTarget}
						</span>
					)}
					{player.stuckCard && (
						<span className="rounded-full bg-complementary-100/90 px-1.5 py-0.5 text-[10px] font-semibold text-complementary-800">
							Kẹt ô {player.stuckCard.tile}: sai{" "}
							{player.stuckCard.failedLabels.join(", ")}
							{player.stuckCard.remainingLabels.length > 0
								? ` · còn ${player.stuckCard.remainingLabels.join(", ")}`
								: ""}
						</span>
					)}
					{player.supportCards.map((card) => (
						<span
							key={card.key}
							className="rounded-full bg-primary-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary-800"
						>
							{card.count > 1 ? `${card.name} ×${card.count}` : card.name}
						</span>
					))}
				</div>
			)}
		</li>
	);
}
