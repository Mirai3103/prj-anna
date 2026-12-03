import { analyserLevelSource, type VoiceLevelSource } from "./lip-sync";

export interface VoicePlayback {
	/** Live loudness of this playback. Give it to the Sân khấu to move the Character's mouth. */
	level: VoiceLevelSource;
	/** Resolves when the audio ends, either on its own or through `stop()`. */
	finished: Promise<void>;
	stop(): void;
}

let sharedContext: AudioContext | undefined;

/**
 * Plays encoded audio (WAV, MP3…) through Web Audio and exposes its level for lip-sync.
 * Call it from a user gesture the first time, so the browser lets the AudioContext start.
 */
export async function playVoice(audio: ArrayBuffer): Promise<VoicePlayback> {
	sharedContext ??= new AudioContext();
	const context = sharedContext;
	await context.resume();

	const buffer = await context.decodeAudioData(audio);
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
