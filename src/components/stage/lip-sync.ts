/*
 * Lip-sync by volume: the louder the Character's voice right now, the wider its mouth.
 * The Sân khấu reads a VoiceLevelSource every frame and feeds it to a mouth follower,
 * which turns raw levels into a steady Live2D mouth-open value.
 */

/**
 * Anything that can tell how loud the Character's voice is right now, as RMS amplitude
 * (0 = silent, 1 = full scale). Any audio can drive the mouth by providing one of these.
 */
export interface VoiceLevelSource {
	readLevel(): number;
}

/** Reads the level of whatever audio flows through a Web Audio AnalyserNode. */
export function analyserLevelSource(analyser: AnalyserNode): VoiceLevelSource {
	const samples = new Float32Array(analyser.fftSize);
	return {
		readLevel() {
			analyser.getFloatTimeDomainData(samples);
			let sumOfSquares = 0;
			for (const sample of samples) sumOfSquares += sample * sample;
			return Math.sqrt(sumOfSquares / samples.length);
		},
	};
}

/** Levels under this are background noise and keep the mouth shut. */
const NOISE_FLOOR = 0.01;
/**
 * Ordinary speech (RMS ≈ 0.1) opens the mouth all the way. TTS clips are often quieter:
 * the Vietnamese voice arrives around RMS 0.02–0.07, which this gain still lifts to a
 * clearly visible opening.
 */
const GAIN = 20;
/** Time constant of the easing, so the mouth does not flicker frame to frame. */
const SMOOTHING_MS = 60;
/** Below this, a closing mouth snaps fully shut instead of easing forever. */
const CLOSED_EPSILON = 0.01;

/**
 * Turns a stream of voice levels into a mouth-open value for Live2D's `ParamMouthOpenY` (0..1).
 * Call `step` once per frame with the current level and the frame's duration.
 */
export function createMouthFollower() {
	let mouth = 0;
	return {
		step(level: number, dtMs: number): number {
			const target =
				level < NOISE_FLOOR ? 0 : Math.min(1, (level - NOISE_FLOOR) * GAIN);
			const blend = 1 - Math.exp(-dtMs / SMOOTHING_MS);
			mouth += (target - mouth) * blend;
			if (target === 0 && mouth < CLOSED_EPSILON) mouth = 0;
			return mouth;
		},
	};
}
