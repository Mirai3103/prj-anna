import { describe, expect, it } from "vitest";
import {
	executeFunctionTool,
	type RegisteredTool,
	toFunctionTools,
} from "./tools";

const tools: Record<string, RegisteredTool> = {
	roll_dice: {
		description: "Đổ xúc xắc",
		inputSchema: { jsonSchema: { type: "object", properties: {} } },
		execute: async () => ({ dice: [1, 2], total: 3 }),
	},
	explode: {
		description: "Luôn lỗi",
		inputSchema: { jsonSchema: { type: "object" } },
		execute: async () => {
			throw new Error("bùm");
		},
	},
};

describe("toFunctionTools", () => {
	it("giữ tên, mô tả và JSON schema của tool AI SDK", () => {
		const [tool] = toFunctionTools(tools);

		expect(tool).toMatchObject({
			type: "function",
			name: "roll_dice",
			description: "Đổ xúc xắc",
			parameters: { type: "object", properties: {} },
			strict: false,
		});
	});
});

describe("executeFunctionTool", () => {
	it("chạy tool và trả lại output thô", async () => {
		await expect(
			executeFunctionTool(tools, "roll_dice", "{}", "call_1"),
		).resolves.toEqual({
			ok: true,
			output: { dice: [1, 2], total: 3 },
		});
	});

	it("tên tool lạ hoặc JSON hỏng thành kết quả lỗi, không ném", async () => {
		await expect(
			executeFunctionTool(tools, "không_có", "{}", "call_2"),
		).resolves.toMatchObject({ ok: false });
		await expect(
			executeFunctionTool(tools, "roll_dice", "{", "call_3"),
		).resolves.toMatchObject({ ok: false });
	});

	it("tool ném lỗi thì trả lỗi đó cho backend", async () => {
		await expect(
			executeFunctionTool(tools, "explode", "{}", "call_4"),
		).resolves.toEqual({ ok: false, error: "bùm" });
	});
});
