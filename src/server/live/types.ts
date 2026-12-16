import type { MatchState } from "#/game/types";
import type { ConversationLanguage } from "#/lib/conversation-language";

export type LiveSessionStatus = "starting" | "active" | "ended" | "failed";

export type LiveEventKind =
	| "user_transcript"
	| "assistant_transcript"
	| "tool_call"
	| "tool_result";

/** What a `tool_call` live event stores. */
export interface LiveToolCallPayload {
	callId: string;
	name: string;
	/** The function arguments exactly as the backend model sent them. */
	arguments: string;
}

/** What a `tool_result` live event stores. */
export interface LiveToolResultPayload {
	callId: string;
	name: string;
	/** The raw tool output, or `{ ok: false, error }` when execution failed. */
	output: unknown;
}

export type LiveToolPayload = LiveToolCallPayload | LiveToolResultPayload;

/** One stored live event as the page receives it. */
export interface LiveEventView {
	id: number;
	kind: LiveEventKind;
	text: string | null;
	payload: unknown;
	startMs: number | null;
	endMs: number | null;
	createdAt: Date;
}

/** A live session row joined with the title and locked language of its Conversation. */
export interface LiveSessionSummary {
	id: string;
	conversationId: string;
	title: string | null;
	language: ConversationLanguage;
	status: LiveSessionStatus;
	error: string | null;
	startedAt: Date;
	endedAt: Date | null;
}

/** Everything the live page needs to render one session and its Match. */
export interface LiveSessionView extends LiveSessionSummary {
	events: LiveEventView[];
	match: MatchState | null;
}

/** The SDP answer plus the ids the browser needs after starting a session. */
export interface StartedLiveSession {
	liveSessionId: string;
	conversationId: string;
	answerSdp: string;
}
