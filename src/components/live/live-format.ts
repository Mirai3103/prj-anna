import type { ToolCardView } from "#/components/chat/tool-cards";
import { liveToolCard } from "#/components/chat/tool-cards";
import type { LiveEventView, LiveToolResultPayload } from "#/server/live/types";

/** GPT-Live's active-session price, in USD per minute. */
export const LIVE_USD_PER_MINUTE = 0.05;

/** `mm:ss`, or `h:mm:ss` once the session passes an hour. */
export function formatLiveDuration(ms: number): string {
	const totalSeconds = Math.max(0, Math.floor(ms / 1000));
	const seconds = totalSeconds % 60;
	const minutes = Math.floor(totalSeconds / 60) % 60;
	const hours = Math.floor(totalSeconds / 3600);
	const pad = (value: number) => String(value).padStart(2, "0");
	return hours > 0
		? `${hours}:${pad(minutes)}:${pad(seconds)}`
		: `${pad(minutes)}:${pad(seconds)}`;
}

/** The active-session portion only; backend model and tool usage are billed separately. */
export function estimatedLiveCostUsd(ms: number): number {
	return (Math.max(0, ms) / 60_000) * LIVE_USD_PER_MINUTE;
}

export type LiveActivityBlock =
	| { kind: "message"; key: string; from: "user" | "assistant"; text: string }
	| { kind: "tool"; key: string; card: ToolCardView };

/**
 * Turns the stored event stream into the transcript the live panel shows: transcript segments
 * become bubbles, and each tool call pairs with its later result.
 */
export function liveActivity(events: LiveEventView[]): LiveActivityBlock[] {
	const results = new Map<string, LiveToolResultPayload>();
	for (const event of events) {
		if (event.kind !== "tool_result") continue;
		const payload = asRecord(event.payload);
		if (typeof payload?.callId === "string") {
			results.set(payload.callId, {
				callId: payload.callId,
				name: typeof payload.name === "string" ? payload.name : "",
				output: payload.output,
			});
		}
	}

	const blocks: LiveActivityBlock[] = [];
	const renderedResults = new Set<string>();

	for (const event of events) {
		if (
			(event.kind === "user_transcript" ||
				event.kind === "assistant_transcript") &&
			event.text
		) {
			const from = event.kind === "user_transcript" ? "user" : "assistant";
			const last = blocks.at(-1);
			if (last?.kind === "message" && last.from === from) {
				last.text += ` ${event.text}`;
			} else {
				blocks.push({
					kind: "message",
					key: `event-${event.id}`,
					from,
					text: event.text,
				});
			}
			continue;
		}

		if (event.kind === "tool_call") {
			const payload = asRecord(event.payload);
			if (
				typeof payload?.callId !== "string" ||
				typeof payload.name !== "string"
			) {
				continue;
			}
			const result = results.get(payload.callId);
			const card = liveToolCard({
				name: payload.name,
				callId: payload.callId,
				output: result?.output,
				pending: result === undefined,
			});
			if (result) renderedResults.add(payload.callId);
			if (card) {
				blocks.push({ kind: "tool", key: card.key, card: card.card });
			}
			continue;
		}

		if (event.kind === "tool_result") {
			const payload = asRecord(event.payload);
			if (
				typeof payload?.callId !== "string" ||
				typeof payload.name !== "string" ||
				renderedResults.has(payload.callId)
			) {
				continue;
			}
			const card = liveToolCard({
				name: payload.name,
				callId: payload.callId,
				output: payload.output,
				pending: false,
			});
			if (card) {
				blocks.push({ kind: "tool", key: card.key, card: card.card });
			}
		}
	}

	return blocks;
}

function asRecord(value: unknown): Record<string, unknown> | null {
	return typeof value === "object" && value !== null
		? (value as Record<string, unknown>)
		: null;
}
