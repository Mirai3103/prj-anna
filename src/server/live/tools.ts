import type { FunctionTool } from "openai/resources/responses/responses";

/** The shape of the AI SDK tools this module forwards to the Responses backend. */
export interface RegisteredTool {
	/** AI SDK v7 allows a function here; the Responses tool only gets a plain string. */
	description?: string | ((options: never) => string);
	/** AI SDK's FlexibleSchema union; the JSON schema is read at runtime. */
	inputSchema?: unknown;
	execute?: unknown;
}

export type ToolExecution =
	| { ok: true; output: unknown }
	| { ok: false; error: string };

/**
 * Converts the existing AI SDK tools into Responses function tools. The schemas stay the same
 * objects the chat mode uses, so a new tool only needs adding to `createAnnaTools`.
 */
export function toFunctionTools(
	tools: Record<string, RegisteredTool>,
): FunctionTool[] {
	return Object.entries(tools).map(([name, tool]) => {
		const schema = tool.inputSchema as { jsonSchema?: unknown } | undefined;
		return {
			type: "function",
			name,
			description:
				typeof tool.description === "string" ? tool.description : null,
			parameters:
				(schema?.jsonSchema as Record<string, unknown> | null) ?? null,
			strict: false,
		};
	});
}

/**
 * Runs one function call from the delegated backend. A bad name or arguments become a tool
 * result too, so the backend can explain the failure instead of the whole turn dying.
 */
export async function executeFunctionTool(
	tools: Record<string, RegisteredTool>,
	name: string,
	argumentsJson: string,
	callId: string,
): Promise<ToolExecution> {
	const tool = tools[name];
	if (!tool) return { ok: false, error: `Không có tool tên ${name}` };
	if (typeof tool.execute !== "function") {
		return { ok: false, error: `Tool ${name} không chạy được` };
	}

	let input: unknown;
	try {
		input = argumentsJson.trim() === "" ? {} : JSON.parse(argumentsJson);
	} catch {
		return { ok: false, error: `Tham số của ${name} không phải JSON hợp lệ` };
	}

	try {
		const output = await (
			tool.execute as (
				input: unknown,
				options: { toolCallId: string; messages: never[] },
			) => Promise<unknown>
		)(input, { toolCallId: callId, messages: [] });
		return { ok: true, output };
	} catch (error) {
		return {
			ok: false,
			error: error instanceof Error ? error.message : String(error),
		};
	}
}
