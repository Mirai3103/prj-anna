import { describe, expect, it } from "vitest";
import { TranscriptRecorder } from "./transcript-recorder";

function delta(text: string, startMs: number, endMs: number) {
	return { text, startMs, endMs };
}

describe("TranscriptRecorder", () => {
	it("gộp các delta liền nhau của cùng một người nói", () => {
		const recorder = new TranscriptRecorder();

		expect(recorder.push("user", delta("Chào ", 0, 300))).toEqual([]);
		expect(recorder.push("user", delta("Lan", 300, 600))).toEqual([]);
		expect(recorder.flush()).toEqual([
			{ speaker: "user", text: "Chào Lan", startMs: 0, endMs: 600 },
		]);
	});

	it("đóng đoạn cũ khi có khoảng lặng đủ dài", () => {
		const recorder = new TranscriptRecorder({ gapMs: 1000 });
		recorder.push("user", delta("Câu một", 0, 500));

		expect(recorder.push("user", delta("Câu hai", 1600, 2000))).toEqual([
			{ speaker: "user", text: "Câu một", startMs: 0, endMs: 500 },
		]);
		expect(recorder.flush()[0]?.text).toBe("Câu hai");
	});

	it("giữ đoạn của hai người nói độc lập khi họ nói chồng lên nhau", () => {
		const recorder = new TranscriptRecorder();
		recorder.push("user", delta("Tôi hỏi", 0, 500));
		recorder.push("assistant", delta("Lan đáp", 300, 800));

		expect(recorder.flush()).toEqual([
			{ speaker: "user", text: "Tôi hỏi", startMs: 0, endMs: 500 },
			{ speaker: "assistant", text: "Lan đáp", startMs: 300, endMs: 800 },
		]);
	});

	it("đóng đoạn khi dài quá giới hạn", () => {
		const recorder = new TranscriptRecorder({ maxChars: 5 });
		recorder.push("assistant", delta("12345", 0, 100));

		expect(recorder.push("assistant", delta("6", 100, 200))).toEqual([
			{ speaker: "assistant", text: "12345", startMs: 0, endMs: 100 },
		]);
	});

	it("bỏ qua delta rỗng", () => {
		const recorder = new TranscriptRecorder();

		expect(recorder.push("user", delta("", 0, 0))).toEqual([]);
		expect(recorder.flush()).toEqual([]);
	});
});
