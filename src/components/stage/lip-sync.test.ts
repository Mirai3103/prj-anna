import { describe, expect, it } from "vitest";
import { createMouthFollower } from "./lip-sync";

/** Feeds the same level for `ms` milliseconds at 60 fps and returns the last mouth value. */
function hold(
	follower: ReturnType<typeof createMouthFollower>,
	level: number,
	ms: number,
) {
	const frame = 1000 / 60;
	let mouth = 0;
	for (let t = 0; t < ms; t += frame) mouth = follower.step(level, frame);
	return mouth;
}

describe("mouth follower", () => {
	it("keeps the mouth closed while there is silence", () => {
		const follower = createMouthFollower();
		expect(hold(follower, 0, 1000)).toBe(0);
	});

	it("ignores faint background noise", () => {
		const follower = createMouthFollower();
		expect(hold(follower, 0.01, 1000)).toBe(0);
	});

	it("opens the mouth wide for normal speech volume", () => {
		// RMS around 0.1 is ordinary speech from a TTS clip at full gain.
		const follower = createMouthFollower();
		expect(hold(follower, 0.1, 300)).toBeGreaterThan(0.5);
	});

	it("still opens for a quiet TTS clip", () => {
		// Vietnamese TTS from /api/speak peaks around RMS 0.04–0.07.
		const follower = createMouthFollower();
		expect(hold(follower, 0.04, 300)).toBeGreaterThan(0.3);
	});

	it("eases open instead of snapping on a single loud frame", () => {
		const follower = createMouthFollower();
		const afterOneFrame = follower.step(1, 1000 / 60);
		expect(afterOneFrame).toBeGreaterThan(0);
		expect(afterOneFrame).toBeLessThan(0.5);
	});

	it("closes the mouth completely soon after the voice stops", () => {
		const follower = createMouthFollower();
		hold(follower, 0.2, 500);
		expect(hold(follower, 0, 300)).toBe(0);
	});

	it("never opens past fully open, however loud the audio", () => {
		const follower = createMouthFollower();
		expect(hold(follower, 1, 1000)).toBeLessThanOrEqual(1);
	});
});
