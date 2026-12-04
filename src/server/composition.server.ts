import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import {
	defaultSettingsMiddleware,
	type LanguageModelMiddleware,
	wrapLanguageModel,
} from "ai";
import { createDb } from "#/db";
import { type Backend, createBackend } from "./backend";
import { readEnv, readServerEnv } from "./server-env";
import { createElevenLabsTextToSpeech } from "./speech/elevenlabs-tts";
import type { TextToSpeech } from "./speech/text-to-speech";
import { createVieNeuTextToSpeech } from "./speech/vieneu-tts";

/**
 * Composition root: the only place that reads env and builds the real model, speech services,
 * database, randomness and clock.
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
		model: wrapLanguageModel({
			model: llm.chatModel(env.LLM_MODEL),
			middleware: reasoningMiddleware(process.env.LLM_REASONING),
		}),
		tts: buildTextToSpeech(env.TTS_PROVIDER),
		db: createDb(env.DATABASE_URL),
		random: Math.random,
		now: () => new Date(),
	});
}

/**
 * The optional `LLM_REASONING` env var, sent as `reasoning_effort` on every call
 * (e.g. `none` turns thinking off on Ollama). Unset leaves the provider's default.
 */
function reasoningMiddleware(
	reasoning: string | undefined,
): LanguageModelMiddleware[] {
	const effort = reasoning?.trim();
	if (!effort) return [];
	return [
		defaultSettingsMiddleware({
			settings: { providerOptions: { llm: { reasoningEffort: effort } } },
		}),
	];
}

/** A speech service adapter: the env vars it needs, and how to build it from them. */
interface Provider<Service> {
	env: readonly string[];
	create(env: Record<string, string>): Service;
}

function provider<const Key extends string, Service>(
	env: readonly Key[],
	create: (env: Record<Key, string>) => Service,
): Provider<Service> {
	return { env, create: create as Provider<Service>["create"] };
}

/** Every TTS adapter, by its `TTS_PROVIDER` name. A new service only needs an entry here. */
const TTS_PROVIDERS: Record<string, Provider<TextToSpeech>> = {
	elevenlabs: provider(
		["ELEVENLABS_API_KEY", "ELEVENLABS_VOICE_ID", "ELEVENLABS_TTS_MODEL"],
		(env) =>
			createElevenLabsTextToSpeech({
				apiKey: env.ELEVENLABS_API_KEY,
				voiceId: env.ELEVENLABS_VOICE_ID,
				modelId: env.ELEVENLABS_TTS_MODEL,
				fetch: globalThis.fetch,
			}),
	),
	vieneu: provider(["VIENEU_API_KEY", "VIENEU_VOICE_ID"], (env) =>
		createVieNeuTextToSpeech({
			apiKey: env.VIENEU_API_KEY,
			voiceId: env.VIENEU_VOICE_ID,
			fetch: globalThis.fetch,
		}),
	),
};

function buildTextToSpeech(name: string): TextToSpeech {
	const tts = TTS_PROVIDERS[name];
	if (!tts) {
		throw new Error(
			`TTS_PROVIDER không hỗ trợ "${name}". Chọn một trong: ${Object.keys(TTS_PROVIDERS).join(", ")}.`,
		);
	}
	return tts.create(readEnv(process.env, tts.env));
}
