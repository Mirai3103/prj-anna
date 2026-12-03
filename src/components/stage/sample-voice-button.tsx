import { useEffect, useRef, useState } from "react";
import { Button } from "#/components/ui/button";
import { cx } from "#/lib/cx";
import type { VoiceLevelSource } from "./lip-sync";
import { SAMPLE_VOICE_URL } from "./live2d-assets";
import { playVoice, type VoicePlayback } from "./voice-playback";

/**
 * Plays a sample voice clip so the Character's lip-sync can be checked by hand.
 * Stand-in until Anna speaks her own replies (TTS ticket).
 */
export function SampleVoiceButton({
	onVoiceChange,
	className,
}: {
	onVoiceChange: (voice: VoiceLevelSource | null) => void;
	className?: string;
}) {
	const [playing, setPlaying] = useState(false);
	const playbackRef = useRef<VoicePlayback | null>(null);

	// Leaving the page must not leave the clip playing.
	useEffect(() => () => playbackRef.current?.stop(), []);

	async function play() {
		setPlaying(true);
		try {
			const response = await fetch(SAMPLE_VOICE_URL);
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const playback = await playVoice(await response.arrayBuffer());
			playbackRef.current = playback;
			onVoiceChange(playback.level);
			await playback.finished;
		} catch (error) {
			console.error("Could not play the sample voice:", error);
		} finally {
			playbackRef.current = null;
			onVoiceChange(null);
			setPlaying(false);
		}
	}

	return (
		<Button
			variant="secondary"
			shape="rounded"
			size="sm"
			disabled={playing}
			onClick={play}
			className={cx("shadow-sm", className)}
		>
			{playing ? "Đang phát…" : "Phát thử"}
		</Button>
	);
}
