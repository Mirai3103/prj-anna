export type TranscriptSpeaker = "user" | "assistant";

export interface TranscriptDelta {
	text: string;
	/** Session-relative start/end from the transcript event; approximate. */
	startMs: number;
	endMs: number;
}

export interface TranscriptSegment {
	speaker: TranscriptSpeaker;
	text: string;
	startMs: number;
	endMs: number;
}

export interface TranscriptRecorderOptions {
	/** A pause this long closes the speaker's current segment. */
	gapMs?: number;
	/** A segment this long closes too, so one long monologue is not one giant row. */
	maxChars?: number;
}

/**
 * Groups GPT-Live's transcript deltas into segments. The provider has no completed-turn event
 * and the two speakers can overlap, so each speaker keeps its own open segment; a gap or a
 * length cap closes it. `flush` closes whatever is open when the session ends.
 */
export class TranscriptRecorder {
	readonly #gapMs: number;
	readonly #maxChars: number;
	readonly #open = new Map<TranscriptSpeaker, TranscriptSegment>();

	constructor(options: TranscriptRecorderOptions = {}) {
		this.#gapMs = options.gapMs ?? 1500;
		this.#maxChars = options.maxChars ?? 600;
	}

	/** Adds a delta and returns any segments that the delta closed. */
	push(
		speaker: TranscriptSpeaker,
		delta: TranscriptDelta,
	): TranscriptSegment[] {
		if (delta.text === "") return [];

		const startMs = Math.max(0, Math.round(delta.startMs));
		const endMs = Math.max(startMs, Math.round(delta.endMs));
		const closed: TranscriptSegment[] = [];

		const current = this.#open.get(speaker);
		if (
			current &&
			(startMs - current.endMs > this.#gapMs ||
				current.text.length + delta.text.length > this.#maxChars)
		) {
			closed.push(current);
			this.#open.delete(speaker);
		}

		const segment = this.#open.get(speaker);
		if (segment) {
			segment.text += delta.text;
			segment.endMs = endMs;
		} else {
			this.#open.set(speaker, {
				speaker,
				text: delta.text,
				startMs,
				endMs,
			});
		}
		return closed;
	}

	/** Closes every open segment, e.g. when the session ends. */
	flush(): TranscriptSegment[] {
		const segments = [...this.#open.values()];
		this.#open.clear();
		return segments;
	}
}
