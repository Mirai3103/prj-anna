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
