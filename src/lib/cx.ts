/** Joins class names, skipping empty and falsy values. */
export function cx(...classes: Array<string | false | null | undefined>) {
	return classes.filter(Boolean).join(" ");
}
