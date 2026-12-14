import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { anna } from "#/character/anna";
import { Stage } from "./stage";

describe("Stage speech bubble", () => {
	it("chừa khoảng cho ChatPanel và panel trái trên desktop và co vừa hành lang hẹp", () => {
		const html = renderToStaticMarkup(
			<Stage
				character={anna}
				voice={null}
				speakingText="Chính xác luôn, Minh nhận 2 tỏi nhé!"
			/>,
		);

		expect(html).toContain("md:right-[25.5rem]");
		expect(html).toContain("lg:left-[19.5rem]");
		expect(html).toContain("min-w-0");
		expect(html).toContain("max-w-[min(28rem,100%)]");
		expect(html).toContain("Chính xác luôn, Minh nhận 2 tỏi nhé!");
	});

	it("không render bubble khi chưa có câu đang nói", () => {
		const html = renderToStaticMarkup(
			<Stage character={anna} voice={null} speakingText={null} />,
		);

		expect(html).not.toContain("surface-overlay");
	});
});
