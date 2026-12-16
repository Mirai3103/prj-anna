import { createServerFn } from "@tanstack/react-start";
import {
	type ConversationLanguage,
	normalizeConversationLanguage,
} from "#/lib/conversation-language";
import { LIVE_VOICES } from "#/lib/live-voices";
import { getLiveService } from "./composition.server";

/** Every Phiên trực tiếp, most recent first, plus whether this server can start one. */
export const listLiveSessionsFn = createServerFn({ method: "GET" }).handler(
	async () => {
		const live = getLiveService();
		return {
			configured: live.configured,
			sessions: await live.list(),
		};
	},
);

/** One Phiên trực tiếp with its events after `after` and its current Ván chơi. */
export const getLiveSessionFn = createServerFn({
	method: "GET",
	// Tool payloads are plain JSON from SQLite; the UI types them as `unknown`.
	strict: { output: false },
})
	.validator((data: { sessionId: string; after?: number }) => {
		if (!data || typeof data.sessionId !== "string") {
			throw new Error("Thiếu mã Phiên trực tiếp.");
		}
		return {
			sessionId: data.sessionId,
			after: typeof data.after === "number" ? data.after : 0,
		};
	})
	.handler(({ data }) => getLiveService().get(data.sessionId, data.after));

/** Built-in GPT-Live voices for the settings page, plus the server's default. */
export const getLiveVoiceSettingsFn = createServerFn({ method: "GET" }).handler(
	() => {
		const live = getLiveService();
		return {
			options: LIVE_VOICES,
			defaultId: live.defaultVoice,
		};
	},
);

/** Creates the provider session and returns the SDP answer the browser applies. */
export const startLiveSessionFn = createServerFn({ method: "POST" })
	.validator(
		(data: {
			sdp: string;
			voice?: string;
			language?: ConversationLanguage;
		}) => {
			if (!data || typeof data.sdp !== "string" || data.sdp.trim() === "") {
				throw new Error("Thiếu SDP offer cho phiên trực tiếp.");
			}
			return {
				sdp: data.sdp,
				voice: typeof data.voice === "string" ? data.voice : undefined,
				language: normalizeConversationLanguage(data.language),
			};
		},
	)
	.handler(({ data }) =>
		getLiveService().start(data.sdp, data.voice, data.language),
	);

/** Ends a Phiên trực tiếp and flushes its last transcript segment. */
export const endLiveSessionFn = createServerFn({ method: "POST" })
	.validator((data: { sessionId: string }) => {
		if (!data || typeof data.sessionId !== "string") {
			throw new Error("Thiếu mã Phiên trực tiếp.");
		}
		return data;
	})
	.handler(async ({ data }) => {
		await getLiveService().end(data.sessionId);
		return { ok: true as const };
	});
