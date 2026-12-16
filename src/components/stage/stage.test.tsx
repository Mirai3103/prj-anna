import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { anna } from "#/character/anna";
import type { MatchState } from "#/game/types";
import type { AnnaUIMessage } from "#/server/anna-tools";
import { Stage } from "./stage";
import {
	extractStreamingQuestionIllustration,
	resolveMatchQuestionIllustration,
} from "./stage-question";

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

describe("Stage question illustration", () => {
	it("hiển thị ảnh minh họa ở vùng trống phía trên Lan và chừa header trên /live", () => {
		const html = renderToStaticMarkup(
			<Stage
				character={anna}
				voice={null}
				questionIllustration={{
					imageUrl: "/questions/dt-son-my.jpeg",
					topic: "Khu chứng tích Sơn Mỹ",
					theme: "Di tích",
					difficulty: "easy",
				}}
				hasDesktopHeader
			/>,
		);

		expect(html).toContain('src="/questions/dt-son-my.jpeg"');
		expect(html).toContain("Khu chứng tích Sơn Mỹ");
		expect(html).toContain("Dễ");
		expect(html).toContain("md:top-20");
	});

	it("trích xuất đúng ảnh từ luồng chat đang stream và xóa khi chuyển lượt", () => {
		const drawnMessages = [
			{
				id: "a1",
				role: "assistant",
				parts: [
					{
						type: "tool-draw_question",
						toolCallId: "t1",
						state: "output-available",
						input: {},
						output: {
							ok: true,
							player: "Minh",
							tile: 8,
							tileName: "Khu chứng tích Sơn Mỹ",
							theme: "Di tích",
							topic: "Khu chứng tích Sơn Mỹ",
							imageUrl: "/questions/dt-son-my.jpeg",
							themeMatched: true,
							difficulty: "easy",
							reward: 1,
							questionId: "dt-son-my-easy",
							question: "Vụ thảm sát Sơn Mỹ xảy ra tại xã nào?",
							answer: "Xã Tịnh Khê",
							explanation: "Giải thích",
							remainingDifficulties: ["easy", "medium", "hard"],
							warnings: [],
						},
					},
				],
			},
		] as unknown as AnnaUIMessage[];

		expect(extractStreamingQuestionIllustration(drawnMessages)).toEqual({
			imageUrl: "/questions/dt-son-my.jpeg",
			topic: "Khu chứng tích Sơn Mỹ",
			theme: "Di tích",
			difficulty: "easy",
		});

		const movedMessages = [
			...drawnMessages,
			{
				id: "a2",
				role: "assistant",
				parts: [
					{
						type: "tool-record_move_and_tile",
						toolCallId: "t2",
						state: "output-available",
						input: {},
						output: { ok: true },
					},
				],
			},
		] as unknown as AnnaUIMessage[];

		expect(extractStreamingQuestionIllustration(movedMessages)).toBeNull();
	});

	it("lấy ảnh từ MatchState khi ván đang chạy và ẩn khi ván kết thúc", () => {
		const match: MatchState = {
			status: "active",
			startingCash: 0,
			durationMinutes: 20,
			elapsedMs: 0,
			timerRunning: true,
			timerStartedAt: 1000,
			createdAt: 1000,
			finishedAt: null,
			players: [],
			properties: {},
			activeSteal: null,
			currentQuestion: {
				questionId: "dt-son-my-easy",
				theme: "Di tích",
				topic: "Khu chứng tích Sơn Mỹ",
				difficulty: "easy",
				question: "Vụ thảm sát Sơn Mỹ xảy ra tại xã nào?",
				imageUrl: "/questions/dt-son-my.jpeg",
			},
			qaHistory: [],
			rankings: null,
		};

		expect(resolveMatchQuestionIllustration(match)).toEqual({
			imageUrl: "/questions/dt-son-my.jpeg",
			topic: "Khu chứng tích Sơn Mỹ",
			theme: "Di tích",
			difficulty: "easy",
		});

		expect(
			resolveMatchQuestionIllustration({ ...match, status: "finished" }),
		).toBeNull();
	});
});
