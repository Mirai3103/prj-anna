import { createFileRoute } from "@tanstack/react-router";
import {
	CONVERSATION_LANGUAGE_HEADER,
	normalizeConversationLanguage,
} from "#/lib/conversation-language";
import { STT_PROVIDER_HEADER } from "#/lib/speech-preferences";
import { getBackend } from "#/server/composition.server";

/** Largest recording accepted: about ten minutes of MediaRecorder's Opus, far beyond a push-to-talk. */
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

/**
 * Hears a push-to-talk recording. Takes the audio as recorded by MediaRecorder (the raw body,
 * typed with its MIME type) and answers `{ text }`, trimmed; empty when nothing was recognised.
 * The player's STT pick arrives in `STT_PROVIDER_HEADER`; the Conversation's locked language
 * arrives in `CONVERSATION_LANGUAGE_HEADER`. The STT key stays here on the server.
 */
export const Route = createFileRoute("/api/transcribe")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				const audio = await request.blob().catch(() => null);
				if (!audio || audio.size === 0 || audio.size > MAX_AUDIO_BYTES) {
					return Response.json(
						{ error: "Yêu cầu không hợp lệ" },
						{ status: 400 },
					);
				}

				try {
					const text = await getBackend().transcribe(
						audio,
						request.headers.get(STT_PROVIDER_HEADER),
						normalizeConversationLanguage(
							request.headers.get(CONVERSATION_LANGUAGE_HEADER),
						),
					);
					return Response.json(
						{ text },
						{ headers: { "Cache-Control": "no-store" } },
					);
				} catch (error) {
					console.error("STT failed:", error);
					// The client shows its own short notice; don't leak provider details to it.
					return Response.json(
						{ error: "Không nghe được lúc này." },
						{ status: 502 },
					);
				}
			},
		},
	},
});
