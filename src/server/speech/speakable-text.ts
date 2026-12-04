/*
 * Anna's persona asks for plain spoken text, but models still slip into markdown now and then.
 * Read aloud, `**`, `#` and bullets come out as noise, so they are dropped before TTS and only
 * the words they decorate are kept.
 */

const CODE_FENCE = /^\s*(```|~~~)/;
const HORIZONTAL_RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const LINE_PREFIXES = [
	/^\s*(>\s?)+/, // blockquote
	/^\s*#{1,6}\s+/, // heading
	/^\s*[-*+]\s+/, // bullet
];
/** Letters, digits and `_` in any script, so `roll_dice` is a word, not an italic. */
const WORD = "\\p{L}\\p{N}_";
const INLINE: [RegExp, string][] = [
	[/!\[([^\]]*)\]\([^)]*\)/g, "$1"], // image → alt text
	[/\[([^\]]*)\]\([^)]*\)/g, "$1"], // link → its text
	[/`([^`]*)`/g, "$1"], // inline code
	[/~~.+?~~/g, ""], // struck-out words were taken back: not said at all
	[/(\*\*|__)(.+?)\1/g, "$2"], // bold
	[emphasis("\\*"), "$1$2"], // *italic*
	[emphasis("_"), "$1$2"], // _italic_
];

/**
 * Replies are read one sentence at a time, so a styled run can be cut in two and leave a marker
 * with no partner. A lone backtick, or a run of `*`/`_` that is not inside a word (letters or
 * digits on both sides), is such a leftover; `2*3` and `roll_dice` keep theirs.
 */
const STRAY_MARKERS: [RegExp, string][] = [
	[/`/g, ""],
	[new RegExp(`(?<![${WORD}])[*_]+|[*_]+(?![${WORD}])`, "gu"), ""],
];

/** Italics wrapped in `marker`, only at word edges, so `2*3*4` and `roll_dice` keep their marks. */
function emphasis(marker: string): RegExp {
	return new RegExp(
		`(^|[^${WORD}])${marker}(\\S(?:.*?\\S)?)${marker}(?![${WORD}])`,
		"gu",
	);
}

/** `markdown` as plain text to read aloud: markup removed, one non-empty line per line. */
export function speakableText(markdown: string): string {
	return markdown
		.split(/\r?\n/)
		.filter((line) => !CODE_FENCE.test(line))
		.map((line) => {
			if (HORIZONTAL_RULE.test(line)) return "";
			let text = line;
			for (const prefix of LINE_PREFIXES) text = text.replace(prefix, "");
			for (const [pattern, replacement] of [...INLINE, ...STRAY_MARKERS]) {
				text = text.replace(pattern, replacement);
			}
			return text.replace(/\s{2,}/g, " ").trim();
		})
		.filter((line) => line !== "")
		.join("\n");
}
