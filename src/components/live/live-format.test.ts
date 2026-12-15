import { describe, expect, it } from "vitest";
import type { LiveEventView } from "#/server/live/types";
import {
	estimatedLiveCostUsd,
	formatLiveDuration,
	liveActivity,
} from "./live-format";

function event(
	partial: Partial<LiveEventView> & Pick<LiveEventView, "id" | "kind">,
): LiveEventView {
	return {
		text: null,
		payload: null,
		startMs: null,
		endMs: null,
		createdAt: new Date(),
		...partial,
	};
}

describe("formatLiveDuration", () => {
	it("định dạng mm:ss và h:mm:ss", () => {
		expect(formatLiveDuration(0)).toBe("00:00");
		expect(formatLiveDuration(61_000)).toBe("01:01");
		expect(formatLiveDuration(3_661_000)).toBe("1:01:01");
		expect(formatLiveDuration(-5)).toBe("00:00");
	});
});

describe("estimatedLiveCostUsd", () => {
	it("tính theo phút active của GPT-Live", () => {
		expect(estimatedLiveCostUsd(0)).toBe(0);
		expect(estimatedLiveCostUsd(60_000)).toBeCloseTo(0.05);
		expect(estimatedLiveCostUsd(120_000)).toBeCloseTo(0.1);
	});
});

describe("liveActivity", () => {
	it("gộp transcript cùng người nói và ghép tool call với result", () => {
		const events = [
			event({ id: 1, kind: "user_transcript", text: "Chào" }),
			event({ id: 2, kind: "assistant_transcript", text: "Ừm" }),
			event({ id: 3, kind: "assistant_transcript", text: "chào bạn" }),
			event({
				id: 4,
				kind: "tool_call",
				payload: { callId: "c1", name: "roll_dice", arguments: "{}" },
			}),
			event({
				id: 5,
				kind: "tool_call",
				payload: { callId: "c2", name: "get_game_state", arguments: "{}" },
			}),
			event({
				id: 6,
				kind: "tool_result",
				payload: {
					callId: "c1",
					name: "roll_dice",
					output: { dice: [2, 3], total: 5 },
				},
			}),
		];

		const blocks = liveActivity(events);

		expect(blocks[0]).toMatchObject({
			kind: "message",
			from: "user",
			text: "Chào",
		});
		expect(blocks[1]).toMatchObject({
			kind: "message",
			from: "assistant",
			text: "Ừm chào bạn",
		});
		expect(blocks[2]).toMatchObject({
			kind: "tool",
			card: {
				label: "Đổ xúc xắc: 2 + 3 = 5",
				pending: false,
			},
		});
		expect(blocks[3]).toMatchObject({
			kind: "tool",
			card: { pending: true },
		});
	});
});
