import { useEffect, useRef, useState } from "react";
import type { Character } from "#/character/character";
import { cx } from "#/lib/cx";
import { loadCubismCore } from "./cubism-core";
import { createMouthFollower, type VoiceLevelSource } from "./lip-sync";
import type { Live2DRenderer } from "./live2d-renderer";

interface StageProps {
	character: Character;
	/** The Character's voice while it speaks, `null` when silent. Its loudness moves the mouth. */
	voice: VoiceLevelSource | null;
	/** The sentence currently being spoken aloud, or `null` when silent. */
	speakingText?: string | null;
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
	className,
}: StageProps) {
	const hostRef = useRef<HTMLDivElement>(null);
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
			setStatus("ready");
		})().catch((error: unknown) => {
			if (cancelled) return;
			console.error("Could not show the Character on the Stage:", error);
			setStatus("error");
		});

		return () => {
			cancelled = true;
			renderer?.destroy();
		};
	}, [character.live2dModelUrl]);

	return (
		<section
			aria-label="Sân khấu"
			className={cx(
				"overflow-hidden",
				"bg-[radial-gradient(60%_70%_at_50%_45%,var(--color-primary-50),white_70%),linear-gradient(160deg,var(--color-primary-100),var(--color-complementary-50))] bg-blend-multiply",
				className,
			)}
		>
			<div ref={hostRef} className="absolute inset-0" />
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
