import { and, asc, desc, eq, gt, isNull } from "drizzle-orm";
import type { FunctionTool } from "openai/resources/responses/responses";
import type { Db } from "#/db";
import { conversations, liveEvents, liveSessions } from "#/db/schema";
import {
	type ConversationLanguage,
	normalizeConversationLanguage,
} from "#/lib/conversation-language";
import { titleFrom } from "#/lib/conversation-title";
import { isLiveVoice } from "#/lib/live-voices";
import { createAnnaTools } from "../anna-tools";
import { loadMatch } from "../match-store";
import {
	liveBackendInstructionsForLanguage,
	liveInstructionsForLanguage,
} from "./prompts";
import {
	executeFunctionTool,
	type RegisteredTool,
	toFunctionTools,
} from "./tools";
import {
	TranscriptRecorder,
	type TranscriptSegment,
} from "./transcript-recorder";
import type {
	LiveEventView,
	LiveSessionStatus,
	LiveSessionSummary,
	LiveSessionView,
	StartedLiveSession,
} from "./types";

export interface LiveSessionConfig {
	liveModel: string;
	backendModel: string;
	voice: string;
	instructions: string;
	backendInstructions: string;
	tools: FunctionTool[];
}

export interface LiveSidebandHandlers {
	onEvent(event: unknown): void;
	onError(error: Error): void;
	onClose(): void;
}

export interface LiveSidebandConnection {
	send(event: Record<string, unknown>): void;
	close(): void;
}

export interface LiveProvider {
	createSession(input: {
		sdp: string;
		config: LiveSessionConfig;
	}): Promise<{ providerSessionId: string; answerSdp: string }>;
	attachSideband(
		providerSessionId: string,
		handlers: LiveSidebandHandlers,
	): LiveSidebandConnection;
}

export interface LiveServiceDeps {
	db: Db;
	/** `null` when the live provider is not configured. */
	provider: LiveProvider | null;
	liveModel: string;
	backendModel: string;
	voice: string;
	random: () => number;
	now: () => Date;
}

export interface LiveService {
	readonly configured: boolean;
	/** The server's configured voice, used when the browser sends no valid pick. */
	readonly defaultVoice: string;
	start(
		sdp: string,
		voice?: string,
		language?: ConversationLanguage,
	): Promise<StartedLiveSession>;
	end(sessionId: string): Promise<void>;
	get(sessionId: string, after?: number): Promise<LiveSessionView | null>;
	list(): Promise<LiveSessionSummary[]>;
}

export class LiveUnavailableError extends Error {
	constructor() {
		super(
			"Trò chuyện trực tiếp chưa được cấu hình: thiếu OPENAI_LIVE_API_KEY.",
		);
		this.name = "LiveUnavailableError";
	}
}

interface LiveTurn {
	pending: number;
	submitted: boolean;
	completed: boolean;
	continued: boolean;
}

interface LiveRuntime {
	sessionId: string;
	conversationId: string;
	tools: Record<string, RegisteredTool>;
	recorder: TranscriptRecorder;
	connection: LiveSidebandConnection | null;
	closing: boolean;
	finished: boolean;
	processedEventIds: Set<string>;
	executedCallIds: Set<string>;
	/** Serializes DB writes and tool execution in the order the provider sent events. */
	queue: Promise<void>;
	transcriptTimer: ReturnType<typeof setTimeout> | undefined;
	turn: LiveTurn;
}

/**
 * Live talks: creates the provider session, owns the server sideband, persists transcript and
 * tool events, and reuses the chat mode's tools for the delegated backend. The browser only
 * carries audio and reads this service through server functions.
 */
export function createLiveService(deps: LiveServiceDeps): LiveService {
	const { db, provider, random, now } = deps;
	const runtimes = new Map<string, LiveRuntime>();

	async function start(
		sdp: string,
		requestedVoice?: string,
		requestedLanguage?: ConversationLanguage,
	): Promise<StartedLiveSession> {
		if (!provider) throw new LiveUnavailableError();
		if (sdp.trim() === "")
			throw new Error("Thiếu SDP offer cho phiên trực tiếp.");
		const voice =
			requestedVoice && isLiveVoice(requestedVoice)
				? requestedVoice
				: deps.voice;
		const language = normalizeConversationLanguage(requestedLanguage);

		const at = now();
		const conversationId = crypto.randomUUID();
		const sessionId = crypto.randomUUID();
		const tools = createAnnaTools({ conversationId, db, random, now });

		await db.insert(conversations).values({
			id: conversationId,
			title: null,
			mode: "live",
			language,
			createdAt: at,
			updatedAt: at,
		});
		await db.insert(liveSessions).values({
			id: sessionId,
			conversationId,
			status: "starting",
			startedAt: at,
		});

		const runtime: LiveRuntime = {
			sessionId,
			conversationId,
			tools,
			recorder: new TranscriptRecorder(),
			connection: null,
			closing: false,
			finished: false,
			processedEventIds: new Set(),
			executedCallIds: new Set(),
			queue: Promise.resolve(),
			transcriptTimer: undefined,
			turn: {
				pending: 0,
				submitted: false,
				completed: false,
				continued: false,
			},
		};
		runtimes.set(sessionId, runtime);

		try {
			const created = await provider.createSession({
				sdp,
				config: {
					liveModel: deps.liveModel,
					backendModel: deps.backendModel,
					voice,
					instructions: liveInstructionsForLanguage(language),
					backendInstructions: liveBackendInstructionsForLanguage(language),
					tools: toFunctionTools(tools),
				},
			});
			runtime.connection = provider.attachSideband(created.providerSessionId, {
				onEvent: (event) => enqueue(runtime, event),
				onError: (error) => console.error("Live sideband error:", error),
				onClose: () => {
					runtime.queue = runtime.queue.then(() =>
						finish(
							runtime,
							runtime.closing ? "ended" : "failed",
							runtime.closing ? null : "Phiên trực tiếp đã mất kết nối.",
						),
					);
				},
			});
			await db
				.update(liveSessions)
				.set({ providerSessionId: created.providerSessionId, status: "active" })
				.where(eq(liveSessions.id, sessionId));

			return {
				liveSessionId: sessionId,
				conversationId,
				answerSdp: created.answerSdp,
			};
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			await db
				.update(liveSessions)
				.set({ status: "failed", error: message, endedAt: now() })
				.where(eq(liveSessions.id, sessionId));
			runtime.connection?.close();
			runtimes.delete(sessionId);
			throw error;
		}
	}

	function enqueue(runtime: LiveRuntime, event: unknown) {
		if (runtime.finished) return;
		const eventId = record(event)?.event_id;
		if (typeof eventId === "string") {
			if (runtime.processedEventIds.has(eventId)) return;
			runtime.processedEventIds.add(eventId);
		}
		runtime.queue = runtime.queue
			.then(() => processEvent(runtime, event))
			.catch((error) => console.error("Live sideband event failed:", error));
	}

	async function processEvent(runtime: LiveRuntime, raw: unknown) {
		const event = record(raw);
		if (!event || typeof event.type !== "string") return;

		switch (event.type) {
			case "session.input_transcript.delta":
				await takeTranscript(runtime, "user", event);
				break;
			case "session.output_transcript.delta":
				await takeTranscript(runtime, "assistant", event);
				break;
			case "response.event":
				await takeResponseEvent(runtime, event);
				break;
			case "session.closed":
				await finish(runtime, "ended", null);
				break;
			case "error":
				console.error("Live provider error:", event);
				break;
		}
	}

	async function takeTranscript(
		runtime: LiveRuntime,
		speaker: "user" | "assistant",
		event: Record<string, unknown>,
	) {
		if (typeof event.delta !== "string" || event.delta === "") return;
		const startMs = typeof event.start_ms === "number" ? event.start_ms : 0;
		const endMs = typeof event.end_ms === "number" ? event.end_ms : startMs;
		const closed = runtime.recorder.push(speaker, {
			text: event.delta,
			startMs,
			endMs,
		});
		await persistSegments(runtime, closed);
		scheduleTranscriptFlush(runtime);
	}

	/** A pause with no new delta closes the open segment, so the panel can show it before the session ends. */
	function scheduleTranscriptFlush(runtime: LiveRuntime) {
		clearTimeout(runtime.transcriptTimer);
		const timer = setTimeout(() => {
			runtime.queue = runtime.queue
				.then(() => persistSegments(runtime, runtime.recorder.flush()))
				.catch((error) =>
					console.error("Could not flush live transcript:", error),
				);
		}, 1200);
		runtime.transcriptTimer = timer;
		// Node's Timeout has unref; the DOM timer type in this project does not.
		const unrefTimer = timer as { unref?: () => void };
		unrefTimer.unref?.();
	}

	async function takeResponseEvent(
		runtime: LiveRuntime,
		event: Record<string, unknown>,
	) {
		const inner = record(event.event);
		if (!inner || typeof inner.type !== "string") return;

		if (inner.type === "response.created") {
			runtime.turn = {
				pending: 0,
				submitted: false,
				completed: false,
				continued: false,
			};
			return;
		}

		if (inner.type === "response.output_item.done") {
			const item = record(inner.item);
			if (
				item?.type === "function_call" &&
				typeof item.call_id === "string" &&
				typeof item.name === "string"
			) {
				await takeFunctionCall(runtime, {
					callId: item.call_id,
					name: item.name,
					arguments: typeof item.arguments === "string" ? item.arguments : "{}",
				});
			}
			return;
		}

		if (inner.type === "response.completed") {
			runtime.turn.completed = true;
			continueIfReady(runtime);
		}
	}

	async function takeFunctionCall(
		runtime: LiveRuntime,
		call: { callId: string; name: string; arguments: string },
	) {
		if (runtime.executedCallIds.has(call.callId)) return;
		runtime.executedCallIds.add(call.callId);
		runtime.turn.pending += 1;

		await db.insert(liveEvents).values({
			sessionId: runtime.sessionId,
			kind: "tool_call",
			payload: call,
			createdAt: now(),
		});
		await touchConversation(runtime.conversationId);

		const result = await executeFunctionTool(
			runtime.tools,
			call.name,
			call.arguments,
			call.callId,
		);
		const output = result.ok
			? result.output
			: { ok: false, error: result.error };

		await db.insert(liveEvents).values({
			sessionId: runtime.sessionId,
			kind: "tool_result",
			payload: { ...call, output },
			createdAt: now(),
		});
		await touchConversation(runtime.conversationId);

		if (!runtime.closing) {
			runtime.connection?.send({
				type: "response.item.create",
				event_id: `tool_result_${call.callId}`,
				item: {
					type: "function_call_output",
					call_id: call.callId,
					output: JSON.stringify(output) ?? "null",
				},
			});
		}

		runtime.turn.pending -= 1;
		runtime.turn.submitted = true;
		continueIfReady(runtime);
	}

	function continueIfReady(runtime: LiveRuntime) {
		const turn = runtime.turn;
		if (
			!turn.completed ||
			turn.pending > 0 ||
			!turn.submitted ||
			turn.continued
		) {
			return;
		}
		turn.continued = true;
		if (runtime.closing) return;
		try {
			runtime.connection?.send({
				type: "response.create",
				event_id: `continue_${crypto.randomUUID()}`,
			});
		} catch (error) {
			console.error("Live response.create failed:", error);
		}
	}

	async function persistSegments(
		runtime: LiveRuntime,
		segments: TranscriptSegment[],
	) {
		for (const segment of segments) {
			const text = segment.text.trim();
			if (text === "") continue;
			await db.insert(liveEvents).values({
				sessionId: runtime.sessionId,
				kind:
					segment.speaker === "user"
						? "user_transcript"
						: "assistant_transcript",
				text,
				startMs: segment.startMs,
				endMs: segment.endMs,
				createdAt: now(),
			});
			if (segment.speaker === "user") {
				await db
					.update(conversations)
					.set({ title: titleFrom(text) })
					.where(
						and(
							eq(conversations.id, runtime.conversationId),
							isNull(conversations.title),
						),
					);
			}
		}
		if (segments.length > 0) await touchConversation(runtime.conversationId);
	}

	async function touchConversation(conversationId: string) {
		await db
			.update(conversations)
			.set({ updatedAt: now() })
			.where(eq(conversations.id, conversationId));
	}

	async function finish(
		runtime: LiveRuntime,
		status: LiveSessionStatus,
		error: string | null,
	) {
		if (runtime.finished) return;
		runtime.finished = true;
		clearTimeout(runtime.transcriptTimer);
		runtime.transcriptTimer = undefined;

		try {
			await persistSegments(runtime, runtime.recorder.flush());
		} catch (persistError) {
			console.error(
				"Could not persist the last live transcript:",
				persistError,
			);
		}

		await db
			.update(liveSessions)
			.set({ status, error, endedAt: now() })
			.where(eq(liveSessions.id, runtime.sessionId));
		runtime.connection?.close();
		runtimes.delete(runtime.sessionId);
	}

	async function end(sessionId: string) {
		const runtime = runtimes.get(sessionId);
		if (runtime) {
			runtime.closing = true;
			try {
				runtime.connection?.send({
					type: "session.close",
					event_id: `close_${sessionId}`,
				});
			} catch (error) {
				console.error("Live session.close failed:", error);
			}
			await runtime.queue;
			await finish(runtime, "ended", null);
			return;
		}

		const row = await db.query.liveSessions.findFirst({
			where: eq(liveSessions.id, sessionId),
		});
		if (!row) return;
		if (row.status === "active" || row.status === "starting") {
			await db
				.update(liveSessions)
				.set({ status: "ended", endedAt: now() })
				.where(eq(liveSessions.id, sessionId));
		}
	}

	async function get(
		sessionId: string,
		after = 0,
	): Promise<LiveSessionView | null> {
		const runtime = runtimes.get(sessionId);
		if (runtime) await runtime.queue;

		const rows = await db
			.select({
				id: liveSessions.id,
				conversationId: liveSessions.conversationId,
				title: conversations.title,
				language: conversations.language,
				status: liveSessions.status,
				error: liveSessions.error,
				startedAt: liveSessions.startedAt,
				endedAt: liveSessions.endedAt,
			})
			.from(liveSessions)
			.innerJoin(
				conversations,
				eq(conversations.id, liveSessions.conversationId),
			)
			.where(eq(liveSessions.id, sessionId))
			.limit(1);
		const row = rows[0];
		if (!row) return null;

		const session = await reconcile(row);
		const events = await db
			.select()
			.from(liveEvents)
			.where(and(eq(liveEvents.sessionId, sessionId), gt(liveEvents.id, after)))
			.orderBy(asc(liveEvents.id));
		const match = await loadMatch(db, row.conversationId);

		return {
			...session,
			events: events as LiveEventView[],
			match,
		};
	}

	async function list(): Promise<LiveSessionSummary[]> {
		const rows = await db
			.select({
				id: liveSessions.id,
				conversationId: liveSessions.conversationId,
				title: conversations.title,
				language: conversations.language,
				status: liveSessions.status,
				error: liveSessions.error,
				startedAt: liveSessions.startedAt,
				endedAt: liveSessions.endedAt,
			})
			.from(liveSessions)
			.innerJoin(
				conversations,
				eq(conversations.id, liveSessions.conversationId),
			)
			.where(eq(conversations.mode, "live"))
			.orderBy(desc(liveSessions.startedAt));
		return Promise.all(rows.map(reconcile));
	}

	/** A session left active by a restart or crash is not resumable: close it honestly. */
	async function reconcile(
		session: LiveSessionSummary,
	): Promise<LiveSessionSummary> {
		if (
			(session.status === "active" || session.status === "starting") &&
			!runtimes.has(session.id)
		) {
			const endedAt = now();
			const error = session.error ?? "Phiên trực tiếp đã mất kết nối.";
			await db
				.update(liveSessions)
				.set({ status: "failed", error, endedAt })
				.where(eq(liveSessions.id, session.id));
			return { ...session, status: "failed", error, endedAt };
		}
		return session;
	}

	return {
		configured: provider !== null,
		defaultVoice: deps.voice,
		start,
		end,
		get,
		list,
	};
}

function record(value: unknown): Record<string, unknown> | null {
	return typeof value === "object" && value !== null
		? (value as Record<string, unknown>)
		: null;
}
