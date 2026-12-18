import { type RefObject, useEffect, useRef, useState } from "react";
import type { Character } from "#/character/character";
import { DIFFICULTY_LABELS } from "#/game/catalog";
import { cx } from "#/lib/cx";
import { loadCubismCore } from "./cubism-core";
import { createMouthFollower, type VoiceLevelSource } from "./lip-sync";
import type { Live2DRenderer } from "./live2d-renderer";
import type { StageQuestionIllustration } from "./stage-question";

interface StageProps {
	character: Character;
	/** The Character's voice while it speaks, `null` when silent. Its loudness moves the mouth. */
	voice: VoiceLevelSource | null;
	/** The sentence currently being spoken aloud, or `null` when silent. */
	speakingText?: string | null;
	/** Ảnh minh họa của câu hỏi đang hiện hành, hiển thị ở khoảng trống phía trên đầu Lan. */
	questionIllustration?: StageQuestionIllustration | null;
	/** Trang có thanh header trên desktop (ví dụ `/live`) để chừa khoảng top phù hợp. */
	hasDesktopHeader?: boolean;
	className?: string;
}

/**
 * Sân khấu: the full-screen area where the Character stands. Every other control floats over it.
 * Renders the Character's Live2D model with idle motions and volume-based lip-sync.
 */
export function Stage({
	character,
	voice,
	speakingText,
	questionIllustration,
	hasDesktopHeader = false,
	className,
}: StageProps) {
	const hostRef = useRef<HTMLDivElement>(null);
	const rendererRef = useRef<Live2DRenderer | undefined>(undefined);
	const illustrationRef = useRef<HTMLDivElement>(null);
	const clearanceRef = useRef(0);
	const voiceRef = useRef(voice);
	const [status, setStatus] = useState<"loading" | "ready" | "error">(
		"loading",
	);

	useEffect(() => {
		voiceRef.current = voice;
	}, [voice]);

	useEffect(() => {
		const host = hostRef.current;
		if (!host) return;

		let cancelled = false;
		let renderer: Live2DRenderer | undefined;
		const mouth = createMouthFollower();

		(async () => {
			await loadCubismCore();
			// Imported only now: pixi-live2d-display needs Cubism Core first, and Pixi needs a browser.
			const { mountLive2DRenderer } = await import("./live2d-renderer");
			if (cancelled) return;
			const mounted = await mountLive2DRenderer(host, {
				modelUrl: character.live2dModelUrl,
				mouthOpen: (dtMs) =>
					mouth.step(voiceRef.current?.readLevel() ?? 0, dtMs),
			});
			if (cancelled) {
				mounted.destroy();
				return;
			}
			renderer = mounted;
			rendererRef.current = mounted;
			mounted.setTopClearance(clearanceRef.current);
			setStatus("ready");
		})().catch((error: unknown) => {
			if (cancelled) return;
			console.error("Could not show the Character on the Stage:", error);
			setStatus("error");
		});

		return () => {
			cancelled = true;
			if (rendererRef.current === renderer) rendererRef.current = undefined;
			renderer?.destroy();
		};
	}, [character.live2dModelUrl]);

	// Push the Character below the question illustration so the image never covers the head.
	const illustrationUrl = questionIllustration?.imageUrl;
	useEffect(() => {
		const card = illustrationRef.current;
		const apply = () => {
			const clearance = card ? card.getBoundingClientRect().bottom + 8 : 0;
			clearanceRef.current = clearance;
			rendererRef.current?.setTopClearance(clearance);
		};
		apply();
		if (!card) return;
		const observer = new ResizeObserver(apply);
		observer.observe(card);
		window.addEventListener("resize", apply);
		return () => {
			observer.disconnect();
			window.removeEventListener("resize", apply);
		};
	}, [illustrationUrl]);

	return (
		<section
			aria-label="Sân khấu"
			className={cx(
				"z-0 overflow-hidden",
				"bg-[radial-gradient(60%_70%_at_50%_45%,var(--color-primary-50),white_70%),linear-gradient(160deg,var(--color-primary-100),var(--color-complementary-50))] bg-blend-multiply",
				className,
			)}
		>
			<div ref={hostRef} className="absolute inset-0" />
			{questionIllustration && (
				<QuestionIllustrationCard
					illustration={questionIllustration}
					hasDesktopHeader={hasDesktopHeader}
					cardRef={illustrationRef}
				/>
			)}
			{speakingText && <SpeechBubble text={speakingText} />}
			{status !== "ready" && (
				<div className="pointer-events-none absolute inset-0 flex items-center justify-center">
					<p className="animate-fade-in text-sm font-medium text-primary-700/70">
						{status === "loading"
							? `${character.name} đang lên sân khấu…`
							: `Không hiện được ${character.name}. Thử chạy lại bun install.`}
					</p>
				</div>
			)}
		</section>
	);
}

/** Ảnh minh họa câu hỏi đang hỏi/trả lời, đặt gọn ở vùng trống phía trên đầu Nhân vật. */
function QuestionIllustrationCard({
	illustration,
	hasDesktopHeader,
	cardRef,
}: {
	illustration: StageQuestionIllustration;
	hasDesktopHeader: boolean;
	cardRef: RefObject<HTMLDivElement | null>;
}) {
	const label = illustration.topic ?? illustration.theme;
	return (
		<div
			ref={cardRef}
			className={cx(
				"pointer-events-none absolute inset-x-3 z-10 flex justify-center md:right-[25.5rem] md:left-4 lg:left-[19.5rem]",
				hasDesktopHeader ? "top-[4.5rem] md:top-20" : "top-[4.5rem] md:top-4",
			)}
		>
			<figure className="surface-overlay w-full min-w-0 max-w-[min(36rem,100%)] animate-fade-in overflow-hidden rounded-2xl p-1.5 shadow-sm ring-1 ring-primary-200/70">
				<div className="overflow-hidden rounded-xl bg-primary-50/70">
					<img
						src={illustration.imageUrl}
						alt={label ?? "Ảnh minh họa câu hỏi"}
						className="block h-[min(12rem,24dvh)] w-full object-cover md:h-[min(16rem,30dvh)]"
					/>
				</div>
				{label && (
					<figcaption className="flex items-center justify-between gap-2 px-2 pt-1.5 pb-0.5 text-xs">
						<span className="truncate font-semibold text-primary-900">
							{label}
						</span>
						<span className="shrink-0 rounded-full bg-primary-100 px-2 py-0.5 text-[11px] font-semibold text-primary-700">
							{DIFFICULTY_LABELS[illustration.difficulty]}
						</span>
					</figcaption>
				)}
			</figure>
		</div>
	);
}

/** Live subtitle pill shown on the Stage while the Character is speaking aloud. */
function SpeechBubble({ text }: { text: string }) {
	return (
		<div
			aria-hidden="true"
			className="pointer-events-none absolute inset-x-3 bottom-22 flex justify-center md:right-[25.5rem] md:bottom-6 md:left-4 lg:left-[19.5rem]"
		>
			<div className="surface-overlay min-w-0 max-w-[min(28rem,100%)] animate-fade-in rounded-2xl px-4 py-2.5 text-center shadow-sm">
				<p className="line-clamp-4 text-sm leading-relaxed font-medium break-words text-primary-950 sm:text-base">
					{text}
				</p>
			</div>
		</div>
	);
}
