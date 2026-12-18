/*
 * Lan's sentences, from text to sound: each one is sent to TTS as soon as it is added, a few at
 * a time, and played strictly in the order it was added.
 */

import { type Settable, settable } from "#/lib/settable";

export interface SpeechQueueOptions<Audio> {
	/** Turns a sentence into audio ready to play; `null` when there is nothing to say. */
	synthesize(text: string, signal: AbortSignal): Promise<Audio | null>;
	/** Plays the audio; resolves when it ends. Stops early once `signal` aborts. */
	play(audio: Audio, signal: AbortSignal, text: string): Promise<void>;
}

/** TTS requests in flight at once: enough to keep ahead of playback, gentle on the TTS service. */
const MAX_IN_FLIGHT = 2;

export interface SpeechQueue {
	/** Queues a sentence to be said after every sentence added before it. */
	add(text: string): void;
	/**
	 * Silences this reply for good: stops what is playing, aborts the TTS requests in flight and
	 * drops the rest. Sentences added afterwards are ignored.
	 */
	cancel(): void;
	/** Resolves once every sentence queued so far has finished playing (or been cancelled/skipped). */
	finish(): Promise<void>;
}

/** One reply's worth of speech. */
export function createSpeechQueue<Audio>({
	synthesize,
	play,
}: SpeechQueueOptions<Audio>): SpeechQueue {
	const abort = new AbortController();
	/** Sentences added but not yet sent to TTS. */
	const waiting: { text: string; audio: Settable<Audio | null> }[] = [];
	let inFlight = 0;
	/** Each sentence's playback starts once the one before it has finished. */
	let lastPlayback: Promise<void> = Promise.resolve();

	function sendWaiting() {
		while (inFlight < MAX_IN_FLIGHT && waiting.length > 0) {
			const next = waiting.shift();
			if (!next) return;
			inFlight++;
			synthesize(next.text, abort.signal)
				.then(next.audio.resolve, next.audio.reject)
				.finally(() => {
					inFlight--;
					sendWaiting();
				});
		}
	}

	return {
		add(text) {
			if (abort.signal.aborted) return;
			const audio = settable<Audio | null>();
			// Its failure is reported when its turn comes, not while an earlier sentence still plays.
			audio.promise.catch(() => {});
			waiting.push({ text, audio });
			sendWaiting();
			lastPlayback = lastPlayback.then(async () => {
				try {
					const ready = await audio.promise;
					if (ready !== null && !abort.signal.aborted) {
						await play(ready, abort.signal, text);
					}
				} catch (error) {
					// No retry (spec): this sentence is skipped and Lan carries on with the next.
					if (!abort.signal.aborted) {
						console.warn(`Lan could not say "${text}":`, error);
					}
				}
			});
		},
		cancel() {
			abort.abort();
			// Never sent, so never heard: settle them so the playback chain winds down.
			for (const { audio } of waiting.splice(0)) audio.resolve(null);
		},
		finish() {
			if (abort.signal.aborted) return Promise.resolve();
			return new Promise<void>((resolve) => {
				const onAbort = () => resolve();
				abort.signal.addEventListener("abort", onAbort, { once: true });
				void lastPlayback.finally(() => {
					abort.signal.removeEventListener("abort", onAbort);
					resolve();
				});
			});
		},
	};
}
