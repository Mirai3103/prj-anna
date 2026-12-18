import { describe, expect, it, vi } from "vitest";
import { settable } from "#/lib/settable";
import { createSpeechQueue } from "./speech-queue";

/** Lets every already-settled promise run its callbacks. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * A fake TTS service and speaker. Each sentence's audio arrives when the test says so, and each
 * playback lasts until the test ends it.
 */
function setup() {
	const requests = new Map<
		string,
		ReturnType<typeof settable<string | null>> & { signal: AbortSignal }
	>();
	const playing: { audio: string; end(): void; signal: AbortSignal }[] = [];
	const played: string[] = [];
	const playedTexts: string[] = [];

	const queue = createSpeechQueue<string>({
		synthesize(text, signal) {
			const request = { ...settable<string | null>(), signal };
			requests.set(text, request);
			return request.promise;
		},
		play(audio, signal, text) {
			played.push(audio);
			playedTexts.push(text);
			const done = settable<void>();
			playing.push({ audio, end: () => done.resolve(), signal });
			return done.promise;
		},
	});

	return {
		queue,
		requests,
		requested: () => [...requests.keys()],
		/** The TTS service answers `text` with its audio. */
		arrive: async (text: string) => {
			requests.get(text)?.resolve(`audio of ${text}`);
			await settle();
		},
		fail: async (text: string) => {
			requests.get(text)?.reject(new Error("HTTP 502"));
			await settle();
		},
		signalOf: (text: string) => requests.get(text)?.signal,
		/** The sentence playing right now finishes. */
		finishPlaying: async () => {
			playing.at(-1)?.end();
			await settle();
		},
		playing: () => playing.at(-1),
		played,
		playedTexts,
	};
}

describe("createSpeechQueue", () => {
	it("phát các câu đúng thứ tự, dù audio câu sau về trước", async () => {
		const { queue, arrive, finishPlaying, played } = setup();
		queue.add("Một.");
		queue.add("Hai.");

		await arrive("Hai.");
		expect(played).toEqual([]);

		await arrive("Một.");
		expect(played).toEqual(["audio of Một."]);

		await finishPlaying();
		expect(played).toEqual(["audio of Một.", "audio of Hai."]);
	});

	it("gửi TTS tối đa 2 câu cùng lúc, câu sau chờ có chỗ", async () => {
		const { queue, requested, arrive } = setup();
		queue.add("Một.");
		queue.add("Hai.");
		queue.add("Ba.");
		expect(requested()).toEqual(["Một.", "Hai."]);

		await arrive("Một.");
		expect(requested()).toEqual(["Một.", "Hai.", "Ba."]);
	});

	it("bỏ qua câu TTS lỗi hoặc không có gì để đọc, rồi đọc tiếp câu sau", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const { queue, requests, arrive, fail, played } = setup();
		queue.add("Một.");
		queue.add("**");
		queue.add("Ba.");

		await fail("Một.");
		requests.get("**")?.resolve(null);
		await arrive("Ba.");

		expect(played).toEqual(["audio of Ba."]);
		expect(warn).toHaveBeenCalledOnce();
		warn.mockRestore();
	});

	it("câu sau lỗi trong lúc câu trước đang phát thì vẫn chỉ bị bỏ qua", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const { queue, arrive, fail, finishPlaying, played } = setup();
		queue.add("Một.");
		queue.add("Hai.");
		queue.add("Ba.");
		await arrive("Một.");
		await fail("Hai.");
		await arrive("Ba.");

		await finishPlaying();

		expect(played).toEqual(["audio of Một.", "audio of Ba."]);
		warn.mockRestore();
	});

	it("cancel thì im ngay: dừng câu đang phát, hủy request, không đọc gì thêm", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const {
			queue,
			arrive,
			signalOf,
			playing,
			requested,
			finishPlaying,
			played,
		} = setup();
		queue.add("Một.");
		queue.add("Hai.");
		queue.add("Ba.");
		await arrive("Một.");

		queue.cancel();
		queue.add("Bốn.");
		await finishPlaying();
		await arrive("Hai.");

		expect(playing()?.signal.aborted).toBe(true);
		expect(signalOf("Hai.")?.aborted).toBe(true);
		expect(signalOf("Ba.")?.aborted).toBe(true);
		expect(requested()).toEqual(["Một.", "Hai.", "Ba."]);
		expect(played).toEqual(["audio of Một."]);
		expect(warn).not.toHaveBeenCalled();
		warn.mockRestore();
	});

	it("truyền đúng câu đang phát vào play theo thứ tự, bỏ qua câu lỗi hoặc rỗng", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const { queue, requests, arrive, fail, finishPlaying, playedTexts } =
			setup();
		queue.add("Một.");
		queue.add("**");
		queue.add("Hai.");
		queue.add("Ba.");

		await arrive("Một.");
		expect(playedTexts).toEqual(["Một."]);

		requests.get("**")?.resolve(null);
		await settle();
		await fail("Hai.");
		await arrive("Ba.");
		await finishPlaying();

		expect(playedTexts).toEqual(["Một.", "Ba."]);
		warn.mockRestore();
	});

	it("finish chờ toàn bộ câu đã xếp hàng phát xong và hoàn tất ngay khi cancel", async () => {
		const { queue, arrive, finishPlaying } = setup();
		queue.add("Một.");
		queue.add("Hai.");

		let done = false;
		const finished = queue.finish().then(() => {
			done = true;
		});
		await settle();
		expect(done).toBe(false);

		await arrive("Một.");
		await arrive("Hai.");
		await finishPlaying();
		await settle();
		expect(done).toBe(false);

		await finishPlaying();
		await finished;
		expect(done).toBe(true);

		const cancelled = setup();
		cancelled.queue.add("Đang chờ.");
		const cancelDone = cancelled.queue.finish();
		cancelled.queue.cancel();
		await cancelDone;
	});
});
