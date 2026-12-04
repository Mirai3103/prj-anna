/** A promise together with the functions that settle it, so it can be settled from outside. */
export interface Settable<T> {
	promise: Promise<T>;
	resolve(value: T): void;
	reject(reason: unknown): void;
}

/** Like `Promise.withResolvers`, which is newer than our ES2022 lib. */
export function settable<T>(): Settable<T> {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}
