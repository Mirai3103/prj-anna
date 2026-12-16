import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function readEnvExampleKeys(): Map<string, string> {
	const text = readFileSync(
		new URL("../.env.example", import.meta.url),
		"utf8",
	);
	const entries = text
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line !== "" && !line.startsWith("#"))
		.map((line) => {
			const eq = line.indexOf("=");
			return [line.slice(0, eq), line.slice(eq + 1)] as const;
		});
	return new Map(entries);
}

describe(".env.example", () => {
	it("liệt kê đủ các biến cấu hình mà spec yêu cầu", () => {
		const keys = readEnvExampleKeys();

		expect([...keys.keys()]).toEqual(
			expect.arrayContaining([
				"LLM_BASE_URL",
				"LLM_API_KEY",
				"LLM_MODEL",
				"OPENAI_LIVE_API_KEY",
				"LIVE_MODEL",
				"LIVE_BACKEND_MODEL",
				"LIVE_VOICE",
				"STT_PROVIDER",
				"TTS_PROVIDER",
				"ELEVENLABS_API_KEY",
				"ELEVENLABS_VOICE_ID",
				"ELEVENLABS_TTS_MODEL",
				"ELEVENLABS_STT_MODEL",
				"GOOGLE_STT_API_KEY",
				"GOOGLE_STT_MODEL",
				"GEMINI_STT_API_KEY",
				"GEMINI_STT_MODEL",
				"OPENAI_STT_API_KEY",
				"FPT_STT_API_KEY",
				"VIENEU_ENGLISH_VOICE_ID",
				"DATABASE_URL",
			]),
		);
		expect(keys.get("VIENEU_ENGLISH_VOICE_ID")).toBe("emily");
	});

	it("không chứa giá trị bí mật nào", () => {
		const keys = readEnvExampleKeys();

		expect(keys.get("LLM_API_KEY")).toBe("");
		expect(keys.get("OPENAI_LIVE_API_KEY")).toBe("");
		expect(keys.get("ELEVENLABS_API_KEY")).toBe("");
		expect(keys.get("VIENEU_API_KEY")).toBe("");
		expect(keys.get("GOOGLE_STT_API_KEY")).toBe("");
		expect(keys.get("GEMINI_STT_API_KEY")).toBe("");
		expect(keys.get("OPENAI_STT_API_KEY")).toBe("");
		expect(keys.get("FPT_STT_API_KEY")).toBe("");
	});
});
