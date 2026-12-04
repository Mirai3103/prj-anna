/*
 * Anna starts talking while her reply is still streaming: each sentence goes to TTS as soon as
 * it is whole, instead of waiting for the full reply.
 */

/** The parts of a streaming reply this reader cares about; other part types are skipped over. */
export interface ReplyPart {
	type: string;
	text?: string;
	state?: string;
}

/**
 * Where a sentence may end: a run of punctuation, with any closing quotes or brackets right
 * after it, then a space. `3.5`, `1.000` and `anna.vn` have no space, so they stay whole.
 * Group 1 is set for a full stop (`.!?…`); otherwise it is a pause (`,;:`).
 */
const SENTENCE_BREAK = /(?:([.!?…]+)|[,;:]+)["'”’)»\]]*(?=\s)/gu;
/** The first sentence may end at a pause once it has this many words, so Anna starts sooner. */
const FIRST_SENTENCE_WORDS = 4;
/** Any later sentence ends at a pause only once it is this long; a full stop ends it anyway. */
const LONG_SENTENCE_WORDS = 30;
/** Only text with a letter or a digit has anything to say; `...` or an emoji alone does not. */
const SAYABLE = /[\p{L}\p{N}]/u;
/** A numbered list item's `1.`: it starts the sentence, it does not end one. */
const LIST_NUMBER = /^\s*\d+\.$/;
/** A line that opens or closes a code block. Code is never read aloud. */
const CODE_FENCE = /^\s*(```|~~~)/;
/** The start of a line that may still turn out to be a code fence once more text arrives. */
const MAYBE_CODE_FENCE = /^\s*[`~]{0,2}$/;

export type SentenceReader = ReturnType<typeof createSentenceReader>;

/**
 * Reads one reply as it streams. Give `read` every snapshot of the reply's parts, oldest to
 * newest; it returns the sentences that became whole since the last call, ready to be spoken.
 */
export function createSentenceReader() {
	/** How much of each text part, by part index, has already been taken in. */
	const consumed = new Map<number, number>();
	/** Text parts, by index, that have ended and been said in full. */
	const ended = new Set<number>();
	/** Text taken in but not yet said: always within one line. */
	let pending = "";
	/** Whether `pending` starts at the beginning of its line, where a code fence can open. */
	let atLineStart = true;
	let inCode = false;
	/** Whether the first sentence is out; until then a pause may end it, so Anna starts sooner. */
	let firstSentenceCut = false;

	/** Cuts the whole sentences off the front of `text`; returns them and what is left. */
	function cutSentences(text: string): [string[], string] {
		const sentences: string[] = [];
		let start = 0;
		for (const match of text.matchAll(SENTENCE_BREAK)) {
			const end = match.index + match[0].length;
			const sentence = text.slice(start, end);
			const fullStop = match[1] !== undefined;
			const minimumWords = firstSentenceCut
				? LONG_SENTENCE_WORDS
				: FIRST_SENTENCE_WORDS;
			if (
				fullStop
					? LIST_NUMBER.test(sentence)
					: wordCount(sentence) < minimumWords
			) {
				continue;
			}
			sentences.push(sentence);
			firstSentenceCut = true;
			start = end;
		}
		return [sentences, text.slice(start)];
	}

	/** A line is complete: everything in it is said, unless it is code. */
	function endLine(line: string): string[] {
		const fence = atLineStart && CODE_FENCE.test(line);
		atLineStart = true;
		if (fence) {
			inCode = !inCode;
			return [];
		}
		if (inCode) return [];
		const [sentences, rest] = cutSentences(line);
		if (rest.trim() !== "") firstSentenceCut = true;
		return [...sentences, rest];
	}

	/** More of the current part has streamed in: returns the sentences it completes. */
	function takeText(text: string): string[] {
		const sentences: string[] = [];
		pending += text;
		let newline = pending.indexOf("\n");
		while (newline !== -1) {
			sentences.push(...endLine(pending.slice(0, newline)));
			pending = pending.slice(newline + 1);
			newline = pending.indexOf("\n");
		}
		if (inCode) return sentences;
		const mayBeFence =
			atLineStart &&
			(MAYBE_CODE_FENCE.test(pending) || CODE_FENCE.test(pending));
		if (mayBeFence) return sentences;

		const [whole, rest] = cutSentences(pending);
		if (whole.length > 0) {
			sentences.push(...whole);
			pending = rest;
			atLineStart = false;
		}
		return sentences;
	}

	/** The part has nothing more to say: its unfinished last line is said as it is. */
	function endPart(): string[] {
		const sentences = endLine(pending);
		pending = "";
		inCode = false;
		return sentences;
	}

	return {
		/** `ended`: the whole reply is over, so every part has nothing more to say. */
		read(
			parts: readonly ReplyPart[],
			options: { ended?: boolean } = {},
		): string[] {
			const sentences: string[] = [];
			parts.forEach((part, index) => {
				if (part.type !== "text" || part.text === undefined) return;
				if (ended.has(index)) return;
				sentences.push(...takeText(part.text.slice(consumed.get(index) ?? 0)));
				consumed.set(index, part.text.length);
				// Anything after it (a dice roll, more text) means this part has nothing more to say.
				const isLast = index === parts.length - 1;
				if (part.state === "done" || !isLast || options.ended) {
					sentences.push(...endPart());
					ended.add(index);
				}
			});
			return sentences.map((s) => s.trim()).filter((s) => SAYABLE.test(s));
		},
	};
}

function wordCount(text: string): number {
	return text.split(/\s+/).filter((word) => word !== "").length;
}
