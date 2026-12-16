import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import {
	defaultSettingsMiddleware,
	type LanguageModelMiddleware,
	wrapLanguageModel,
} from "ai";
import { createDb } from "#/db";
import { type Backend, createBackend } from "./backend";
import { createLiveService, type LiveService } from "./live/live-service";
import { createOpenAILiveProvider } from "./live/openai-provider";
import { readEnv, readServerEnv } from "./server-env";
import { createElevenLabsSpeechToText } from "./speech/elevenlabs-stt";
import { createElevenLabsTextToSpeech } from "./speech/elevenlabs-tts";
import { createFfmpegTranscoder } from "./speech/ffmpeg-audio";
import { createFptSpeechToText } from "./speech/fpt-stt";
import { createGeminiSpeechToText } from "./speech/gemini-stt";
import { createGoogleSpeechToText } from "./speech/google-stt";
import { createOpenAISpeechToText } from "./speech/openai-stt";
import {
	createSpeechServices,
	type SpeechServices,
} from "./speech/speech-services";
import type { SpeechToText } from "./speech/speech-to-text";
import type { TextToSpeech } from "./speech/text-to-speech";
import { createVieNeuTextToSpeech } from "./speech/vieneu-tts";

/**
 * Composition root: the only place that reads env and builds the real model, speech services,
 * database, randomness and clock.
 * Built on first use and kept on `globalThis` so dev hot reloads don't reopen the database.
 */
interface Composition {
	backend: Backend;
	live: LiveService;
}

const globalForBackend = globalThis as { annaComposition?: Composition };

export function getBackend(): Backend {
	return getComposition().backend;
}

export function getLiveService(): LiveService {
	return getComposition().live;
}

function getComposition(): Composition {
	globalForBackend.annaComposition ??= buildComposition();
	return globalForBackend.annaComposition;
}

function buildComposition(): Composition {
	const env = readServerEnv(process.env);
	const llm = createOpenAICompatible({
		name: "llm",
		baseURL: env.LLM_BASE_URL,
		apiKey: env.LLM_API_KEY,
	});
	const db = createDb(env.DATABASE_URL);
	const liveApiKey = process.env.OPENAI_LIVE_API_KEY?.trim();

	return {
		backend: createBackend({
			model: wrapLanguageModel({
				model: llm.chatModel(env.LLM_MODEL),
				middleware: reasoningMiddleware(process.env.LLM_REASONING),
			}),
			stt: buildSpeechServices("STT_PROVIDER", STT_PROVIDERS, env.STT_PROVIDER),
			tts: buildSpeechServices("TTS_PROVIDER", TTS_PROVIDERS, env.TTS_PROVIDER),
			db,
			random: Math.random,
			now: () => new Date(),
		}),
		live: createLiveService({
			db,
			provider: liveApiKey ? createOpenAILiveProvider(liveApiKey) : null,
			liveModel: process.env.LIVE_MODEL?.trim() || "gpt-live-1.1",
			backendModel: process.env.LIVE_BACKEND_MODEL?.trim() || "gpt-6-luna",
			voice: process.env.LIVE_VOICE?.trim() || "marin",
			random: Math.random,
			now: () => new Date(),
		}),
	};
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
	/** What the settings page calls it. */
	label: string;
	env: readonly string[];
	create(env: Record<string, string>): Service;
}

function provider<const Key extends string, Service>(
	label: string,
	env: readonly Key[],
	create: (env: Record<Key, string>) => Service,
): Provider<Service> {
	return { label, env, create: create as Provider<Service>["create"] };
}

/** Every TTS adapter, by its `TTS_PROVIDER` name. A new service only needs an entry here. */
const TTS_PROVIDERS: Record<string, Provider<TextToSpeech>> = {
	elevenlabs: provider(
		"ElevenLabs",
		["ELEVENLABS_API_KEY", "ELEVENLABS_VOICE_ID", "ELEVENLABS_TTS_MODEL"],
		(env) =>
			createElevenLabsTextToSpeech({
				apiKey: env.ELEVENLABS_API_KEY,
				voiceId: env.ELEVENLABS_VOICE_ID,
				modelId: env.ELEVENLABS_TTS_MODEL,
				fetch: globalThis.fetch,
			}),
	),
	vieneu: provider("VieNeu", ["VIENEU_API_KEY", "VIENEU_VOICE_ID"], (env) =>
		createVieNeuTextToSpeech({
			apiKey: env.VIENEU_API_KEY,
			voiceId: env.VIENEU_VOICE_ID,
			englishVoiceId: process.env.VIENEU_ENGLISH_VOICE_ID?.trim() || undefined,
			fetch: globalThis.fetch,
		}),
	),
};

/** Every STT adapter, by its `STT_PROVIDER` name. A new service only needs an entry here. */
const STT_PROVIDERS: Record<string, Provider<SpeechToText>> = {
	elevenlabs: provider(
		"ElevenLabs Scribe",
		["ELEVENLABS_API_KEY", "ELEVENLABS_STT_MODEL"],
		(env) =>
			createElevenLabsSpeechToText({
				apiKey: env.ELEVENLABS_API_KEY,
				modelId: env.ELEVENLABS_STT_MODEL,
				fetch: globalThis.fetch,
			}),
	),
	google: provider(
		"Google Cloud Speech-to-Text",
		["GOOGLE_STT_API_KEY", "GOOGLE_STT_MODEL"],
		(env) =>
			createGoogleSpeechToText({
				apiKey: env.GOOGLE_STT_API_KEY,
				modelId: env.GOOGLE_STT_MODEL,
				fetch: globalThis.fetch,
			}),
	),
	gemini: provider(
		"Gemini Transcribe",
		["GEMINI_STT_API_KEY", "GEMINI_STT_MODEL"],
		(env) =>
			createGeminiSpeechToText({
				apiKey: env.GEMINI_STT_API_KEY,
				modelId: env.GEMINI_STT_MODEL,
				fetch: globalThis.fetch,
			}),
	),
	openai: provider("OpenAI GPT-Transcribe", ["OPENAI_STT_API_KEY"], (env) =>
		createOpenAISpeechToText({
			apiKey: env.OPENAI_STT_API_KEY,
			fetch: globalThis.fetch,
		}),
	),
	fpt: provider("FPT Software", ["FPT_STT_API_KEY"], (env) =>
		createFptSpeechToText({
			apiKey: env.FPT_STT_API_KEY,
			fetch: globalThis.fetch,
			transcoder: createFfmpegTranscoder(),
		}),
	),
};

/**
 * Every adapter in `providers`, for the player to pick between. `defaultName` (the env var
 * `variable`) must be configured, and a missing env var of it stops the server at startup. The
 * others are offered only when all their env vars are set.
 */
function buildSpeechServices<Service>(
	variable: string,
	providers: Record<string, Provider<Service>>,
	defaultName: string,
): SpeechServices<Service> {
	if (!providers[defaultName]) {
		throw new Error(
			`${variable} không hỗ trợ "${defaultName}". Chọn một trong: ${Object.keys(providers).join(", ")}.`,
		);
	}
	return createSpeechServices({
		defaultId: defaultName,
		providers: Object.entries(providers).map(([id, entry]) => ({
			id,
			label: entry.label,
			service:
				id === defaultName || isConfigured(entry)
					? entry.create(readEnv(process.env, entry.env))
					: null,
		})),
	});
}

function isConfigured(entry: Provider<unknown>): boolean {
	return entry.env.every((key) => process.env[key]?.trim());
}
