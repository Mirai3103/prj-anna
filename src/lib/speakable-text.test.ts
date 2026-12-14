import { describe, expect, it } from "vitest";
import { speakableText } from "./speakable-text";

describe("speakableText", () => {
	it("giữ nguyên văn nói tiếng Việt thuần túy", () => {
		expect(speakableText("Chính xác luôn, Minh nhận 2 tỏi nhé!")).toBe(
			"Chính xác luôn, Minh nhận 2 tỏi nhé!",
		);
	});

	it("lọc bỏ định dạng markdown nhưng giữ lại chữ", () => {
		expect(
			speakableText(
				"> # **Lưu ý**: xem [luật chơi](https://example.com) và `roll_dice`.",
			),
		).toBe("Lưu ý: xem luật chơi và roll_dice.");
	});

	it("giữ nguyên phép nhân và từ có gạch dưới bên trong", () => {
		expect(speakableText("Tính 2*3 và giữ roll_dice.")).toBe(
			"Tính 2*3 và giữ roll_dice.",
		);
	});

	it("bỏ qua đoạn gạch ngang và trả rỗng khi chỉ còn ký hiệu markdown", () => {
		expect(speakableText("~~nhầm rồi~~ **")).toBe("");
		expect(speakableText("---")).toBe("");
	});
});
