import { createFileRoute } from "@tanstack/react-router";
import {
	type ConversationLanguage,
	normalizeConversationLanguage,
} from "#/lib/conversation-language";
import { TTS_PROVIDER_HEADER } from "#/lib/speech-preferences";
import { getBackend } from "#/server/composition.server";

/** Longest text the endpoint reads aloud: far beyond a sentence, which is all the client sends. */
const MAX_TEXT_LENGTH = 5000;

/**
 * Reads a sentence of Lan's reply aloud. Takes `{ text, language? }` and answers with the encoded
 * audio, or `204` when the sentence has nothing to say. The player's TTS pick arrives in
 * `TTS_PROVIDER_HEADER`; the default provider reads when it is missing or unusable. The TTS key
 * stays here on the server.
 */
export const Route = createFileRoute("/api/speak")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				const parsed = parseSpeakRequest(
					await request.json().catch(() => null),
				);
				if (parsed === null) {
					return Response.json(
						{ error: "Yêu cầu không hợp lệ" },
						{ status: 400 },
					);
				}

				try {
					const audio = await getBackend().speak(
						parsed.text,
						request.headers.get(TTS_PROVIDER_HEADER),
						parsed.language,
					);
					if (!audio) return new Response(null, { status: 204 });
					return new Response(audio, {
						headers: {
							"Content-Type": audio.type || "application/octet-stream",
							"Cache-Control": "no-store",
						},
					});
				} catch (error) {
					console.error("TTS failed:", error);
					// The client just stays silent; don't leak provider details to it.
					return Response.json(
						{ error: "Lan không đọc được thành tiếng lúc này." },
						{ status: 502 },
					);
				}
			},
		},
	},
});

function parseSpeakRequest(
	body: unknown,
): { text: string; language: ConversationLanguage } | null {
	if (typeof body !== "object" || body === null || !("text" in body)) {
		return null;
	}
	const record = body as { text?: unknown; language?: unknown };
	if (typeof record.text !== "string" || record.text.length > MAX_TEXT_LENGTH) {
		return null;
	}
	return {
		text: record.text,
		language: normalizeConversationLanguage(record.language),
	};
}
