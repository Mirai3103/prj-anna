import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import type { UIMessage, UIMessageChunk } from "ai";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { createDb } from "#/db";
import { createBackend } from "./backend";
import { createSpeechServices } from "./speech/speech-services";
import type { SpeechToText } from "./speech/speech-to-text";
import type { TextToSpeech } from "./speech/text-to-speech";

/** Token usage for every mock model response; the tests never look at it. */
export const mockUsage = {
	inputTokens: {
		total: 1,
		noCache: 1,
		cacheRead: undefined,
		cacheWrite: undefined,
	},
	outputTokens: { total: 1, text: 1, reasoning: undefined },
};

/** A TextToSpeech that records what it was asked to read and answers with a fixed clip. */
export function fakeTextToSpeech() {
	const spoken: string[] = [];
	const tts: TextToSpeech & { spoken: string[] } = {
		spoken,
		async synthesize(text) {
			spoken.push(text);
			return new Blob([`audio of ${text}`], { type: "audio/mpeg" });
		},
	};
	return tts;
}

/**
 * A SpeechToText that hears `heard` in whatever it is given, and records the language it was
 * asked to listen for.
 */
export function fakeSpeechToText() {
	const stt: SpeechToText & { heard: string; languages: string[] } = {
		heard: "",
		languages: [],
		async transcribe(_audio, { language }) {
			stt.languages.push(language);
			return stt.heard;
		},
	};
	return stt;
}

/** A clock that moves forward one second on every reading, so saves never share a timestamp. */
export function tickingClock(startMs = Date.UTC(2026, 0, 1)) {
	let time = startMs;
	return () => {
		time += 1000;
		return new Date(time);
	};
}

/** A deterministic clock that can be advanced or set explicitly for timer/duration tests. */
export function controllableClock(initialMs = Date.UTC(2026, 5, 1, 9, 0, 0)) {
	let currentMs = initialMs;
	return {
		now: () => new Date(currentMs),
		advance(deltaMs: number) {
			currentMs += deltaMs;
		},
		set(ms: number) {
			currentMs = ms;
		},
		current: () => currentMs,
	};
}

/** Finds the `tool-output-available` chunk matching a given `toolCallId`. */
export function findToolOutput(
	chunks: readonly UIMessageChunk[],
	toolCallId: string,
) {
	return chunks.find(
		(chunk) =>
			chunk.type === "tool-output-available" && chunk.toolCallId === toolCallId,
	);
}

/** A random source that returns `values` in turn. */
export function sequence(...values: number[]) {
	let next = 0;
	return () => {
		const value = values[next++];
		if (value === undefined) throw new Error("random source ran out");
		return value;
	};
}

/** A Backend on a fresh in-memory database, with injectable model, randomness, and clock. */
export function setupBackend(
	model: MockLanguageModelV4,
	options: {
		random?: () => number;
		now?: () => Date;
	} = {},
) {
	const db = createDb(":memory:");
	const tts = fakeTextToSpeech();
	const stt = fakeSpeechToText();
	const backend = createBackend({
		model,
		stt: createSpeechServices({
			defaultId: "fake",
			providers: [{ id: "fake", label: "Fake", service: stt }],
		}),
		tts: createSpeechServices({
			defaultId: "fake",
			providers: [{ id: "fake", label: "Fake", service: tts }],
		}),
		db,
		random: options.random ?? Math.random,
		now: options.now ?? tickingClock(),
	});
	return { backend, db, model, stt, tts };
}

/** A Backend on a fresh in-memory database, with a model that streams `replies` in turn. */
export function setupWithReplies(...replies: string[]) {
	return setupBackend(
		new MockLanguageModelV4({
			doStream: replies.map((reply) => ({ stream: textStream(reply) })),
		}),
	);
}

/** A model response that streams `text` in two chunks. */
export function textStream(text: string) {
	const half = Math.ceil(text.length / 2);
	return simulateReadableStream<LanguageModelV4StreamPart>({
		chunks: [
			{ type: "text-start", id: "t" },
			{ type: "text-delta", id: "t", delta: text.slice(0, half) },
			{ type: "text-delta", id: "t", delta: text.slice(half) },
			{ type: "text-end", id: "t" },
			{
				type: "finish",
				finishReason: { unified: "stop", raw: "stop" },
				usage: mockUsage,
			},
		],
	});
}

/** A model response that invokes a single tool call with JSON input. */
export function toolCallStream(
	toolCallId: string,
	toolName: string,
	input: Record<string, unknown> = {},
) {
	return simulateReadableStream<LanguageModelV4StreamPart>({
		chunks: [
			{
				type: "tool-call",
				toolCallId,
				toolName,
				input: JSON.stringify(input),
			},
			{
				type: "finish",
				finishReason: { unified: "tool-calls", raw: "tool_calls" },
				usage: mockUsage,
			},
		],
	});
}

/** A model response that only calls `roll_dice`. */
export function rollDiceCall(toolCallId: string) {
	return toolCallStream(toolCallId, "roll_dice", {});
}

export async function readAll<T>(stream: ReadableStream<T>): Promise<T[]> {
	const chunks: T[] = [];
	for await (const chunk of stream) chunks.push(chunk);
	return chunks;
}

export function textOf(message: UIMessage) {
	return message.parts
		.map((part) => (part.type === "text" ? part.text : ""))
		.join("");
}
