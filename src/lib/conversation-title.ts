/** Longest Conversation title, in characters, ellipsis included. */
export const MAX_TITLE_LENGTH = 50;

/**
 * The message on one line, cut to `MAX_TITLE_LENGTH` with an ellipsis. Counts code points of the
 * NFC form, so a cut never splits a Vietnamese letter from its tone mark.
 */
export function titleFrom(text: string): string {
	const chars = [...text.normalize("NFC").replace(/\s+/g, " ").trim()];
	if (chars.length <= MAX_TITLE_LENGTH) return chars.join("");
	return `${chars
		.slice(0, MAX_TITLE_LENGTH - 1)
		.join("")
		.trimEnd()}…`;
}
