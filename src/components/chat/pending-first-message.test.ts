import { describe, expect, it } from "vitest";
import {
	consumePendingFirstMessage,
	setPendingFirstMessage,
} from "./pending-first-message";

describe("pending-first-message", () => {
	it("trả về tin nhắn đầu tiên đúng một lần rồi xóa ngay để tránh gửi trùng", () => {
		setPendingFirstMessage("conv-1", "Chào Lan");

		expect(consumePendingFirstMessage("conv-1")).toBe("Chào Lan");
		expect(consumePendingFirstMessage("conv-1")).toBeNull();
		expect(consumePendingFirstMessage("conv-other")).toBeNull();
	});
});
