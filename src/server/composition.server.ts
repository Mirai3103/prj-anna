import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createDb } from "#/db";
import { type Backend, createBackend } from "./backend";
import { readServerEnv } from "./server-env";

/**
 * Composition root: the only place that reads env and builds the real model, database,
 * randomness and clock.
 * Built on first use and kept on `globalThis` so dev hot reloads don't reopen the database.
 */
const globalForBackend = globalThis as { annaBackend?: Backend };

export function getBackend(): Backend {
	globalForBackend.annaBackend ??= buildBackend();
	return globalForBackend.annaBackend;
}

function buildBackend(): Backend {
	const env = readServerEnv(process.env);
	const llm = createOpenAICompatible({
		name: "llm",
		baseURL: env.LLM_BASE_URL,
		apiKey: env.LLM_API_KEY,
	});
	return createBackend({
		model: llm.chatModel(env.LLM_MODEL),
		db: createDb(env.DATABASE_URL),
		random: Math.random,
		now: () => new Date(),
	});
}
