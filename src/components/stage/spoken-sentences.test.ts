import { describe, expect, it } from "vitest";
import { createSentenceReader, type ReplyPart } from "./spoken-sentences";

const text = (value: string, state: "streaming" | "done" = "streaming") =>
	({ type: "text", text: value, state }) satisfies ReplyPart;
const dice = { type: "tool-roll_dice" } satisfies ReplyPart;

/** Streams `chunks` into one text part, then ends it; the sentences ready after each step. */
function readStreamed(chunks: string[]): string[][] {
	const reader = createSentenceReader();
	let sofar = "";
	const steps = chunks.map((chunk) => {
		sofar += chunk;
		return reader.read([text(sofar)]);
	});
	steps.push(reader.read([text(sofar, "done")]));
	return steps;
}

/** All sentences of a reply streamed in one go, then ended. */
function sentencesOf(reply: string): string[] {
	return readStreamed([reply]).flat();
}

describe("createSentenceReader", () => {
	it("trả về một câu khi câu đó vừa xong, không sớm hơn", () => {
		expect(readStreamed(["Chào bạn", " nha! Hôm", " nay vui ghê."])).toEqual([
			[],
			["Chào bạn nha!"],
			[],
			["Hôm nay vui ghê."],
		]);
	});

	it("xuống dòng là hết câu", () => {
		expect(sentencesOf("Cần có\nbàn cờ\nxúc xắc")).toEqual([
			"Cần có",
			"bàn cờ",
			"xúc xắc",
		]);
	});

	it("bỏ hẳn khối code, kể cả khi dấu ``` đến rời rạc", () => {
		expect(
			readStreamed([
				"Gõ thế này\n`",
				"``ts\nroll_dice(",
				")\n``",
				"`\nXong rồi.",
			]).flat(),
		).toEqual(["Gõ thế này", "Xong rồi."]);
	});

	it("không cắt ở số, tên miền hay số thứ tự đầu dòng", () => {
		expect(
			sentencesOf("Giá 1.000 đồng, xem anna.vn nha.\n1. Cầm 3.5 viên lên"),
		).toEqual(["Giá 1.000 đồng, xem anna.vn nha.", "1. Cầm 3.5 viên lên"]);
	});

	it("bỏ đoạn không có chữ hay số nào", () => {
		expect(sentencesOf("Ừ! ... Được.\n😄\n---")).toEqual(["Ừ!", "Được."]);
	});

	it("câu đầu tiên cắt sớm ở dấu phẩy khi đã đủ 4 từ, để Anna lên tiếng nhanh", () => {
		expect(
			readStreamed(["Ừ, để mình xem nào, chắc", " được đó, đợi xíu nha."]),
		).toEqual([["Ừ, để mình xem nào,"], [], ["chắc được đó, đợi xíu nha."]]);
	});

	it("câu sau chỉ cắt ở dấu phẩy khi đã quá dài", () => {
		const long = Array.from({ length: 30 }, () => "à").join(" ");

		expect(
			sentencesOf(`Chào bạn nha. Ừ, vậy nhé, ${long}, xong rồi đó.`),
		).toEqual(["Chào bạn nha.", `Ừ, vậy nhé, ${long},`, "xong rồi đó."]);
	});

	it("câu trả lời kết thúc thì đọc nốt phần dư, dù part cuối chưa báo xong", () => {
		const reader = createSentenceReader();

		expect(reader.read([text("Xong rồi nha. Chơi tiếp")])).toEqual([
			"Xong rồi nha.",
		]);
		expect(
			reader.read([text("Xong rồi nha. Chơi tiếp")], { ended: true }),
		).toEqual(["Chơi tiếp"]);
	});

	it("đọc luôn phần dư của đoạn chữ khi tool call chen vào sau nó", () => {
		const reader = createSentenceReader();

		expect(reader.read([text("Để mình đổ xúc xắc nhé")])).toEqual([]);
		expect(reader.read([text("Để mình đổ xúc xắc nhé"), dice])).toEqual([
			"Để mình đổ xúc xắc nhé",
		]);
		expect(
			reader.read([text("Để mình đổ xúc xắc nhé"), dice, text("Ra 7 nè")]),
		).toEqual([]);
	});
});
