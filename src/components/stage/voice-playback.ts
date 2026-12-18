import { analyserLevelSource, type VoiceLevelSource } from "./lip-sync";

export interface VoicePlayback {
	/** Live loudness of this playback. Give it to the Sân khấu to move the Character's mouth. */
	level: VoiceLevelSource;
	/** Resolves when the audio ends, either on its own or through `stop()`. */
	finished: Promise<void>;
	stop(): void;
}

let sharedContext: AudioContext | undefined;

function audioContext(): AudioContext {
	sharedContext ??= new AudioContext();
	return sharedContext;
}

/**
 * Decodes encoded audio (WAV, MP3…) so it is ready to play at once. Done as soon as a sentence's
 * audio arrives, while the sentence before it still plays, to keep the pause between them short.
 */
export function decodeVoice(audio: ArrayBuffer): Promise<AudioBuffer> {
	return audioContext().decodeAudioData(audio);
}

/**
 * Plays decoded audio through Web Audio and exposes its level for lip-sync.
 * The browser only lets the AudioContext start once the page has had a user gesture (a click,
 * a key press), which sending a message always is.
 */
export async function playVoice(buffer: AudioBuffer): Promise<VoicePlayback> {
	const context = audioContext();
	await context.resume();

	const source = new AudioBufferSourceNode(context, { buffer });
	const analyser = new AnalyserNode(context, { fftSize: 1024 });
	source.connect(analyser).connect(context.destination);

	const finished = new Promise<void>((resolve) => {
		source.addEventListener("ended", () => {
			source.disconnect();
			analyser.disconnect();
			resolve();
		});
	});
	source.start();

	return {
		level: analyserLevelSource(analyser),
		finished,
		stop: () => source.stop(),
	};
}

/**
 * Phát âm báo đếm ngược ngắn bằng Web Audio API (không cần file âm thanh ngoài).
 * Im lặng an toàn nếu môi trường không có `AudioContext` hoặc trình duyệt chặn autoplay.
 */
export function playCountdownSound(kind: "tick" | "expired"): void {
	if (typeof AudioContext === "undefined") return;
	try {
		const context = audioContext();
		if (context.state === "suspended") {
			void context.resume().catch(() => {});
		}
		const now = context.currentTime;
		const oscillator = context.createOscillator();
		const gain = context.createGain();
		oscillator.type = kind === "tick" ? "triangle" : "sine";

		if (kind === "tick") {
			oscillator.frequency.setValueAtTime(880, now);
			gain.gain.setValueAtTime(0.0001, now);
			gain.gain.linearRampToValueAtTime(0.11, now + 0.008);
			gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
			oscillator.connect(gain).connect(context.destination);
			oscillator.start(now);
			oscillator.stop(now + 0.08);
		} else {
			oscillator.frequency.setValueAtTime(520, now);
			oscillator.frequency.setValueAtTime(390, now + 0.11);
			gain.gain.setValueAtTime(0.0001, now);
			gain.gain.linearRampToValueAtTime(0.14, now + 0.012);
			gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
			oscillator.connect(gain).connect(context.destination);
			oscillator.start(now);
			oscillator.stop(now + 0.3);
		}

		oscillator.addEventListener("ended", () => {
			oscillator.disconnect();
			gain.disconnect();
		});
	} catch {
		// Bỏ qua lỗi âm thanh phụ để không ảnh hưởng luồng đếm ngược.
	}
}
