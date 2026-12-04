import { createFileRoute } from "@tanstack/react-router";
import { getBackend } from "#/server/composition.server";

/** Longest text the endpoint reads aloud: far beyond a sentence, which is all the client sends. */
const MAX_TEXT_LENGTH = 5000;

/**
 * Reads a sentence of Anna's reply aloud. Takes `{ text }` and answers with the encoded audio, or
 * `204` when the sentence has nothing to say. The TTS key stays here on the server.
 */
export const Route = createFileRoute("/api/speak")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				const text = parseSpeakRequest(await request.json().catch(() => null));
				if (text === null) {
					return Response.json(
						{ error: "Yêu cầu không hợp lệ" },
						{ status: 400 },
					);
				}

				try {
					const audio = await getBackend().speak(text);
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
						{ error: "Anna không đọc được thành tiếng lúc này." },
						{ status: 502 },
					);
				}
			},
		},
	},
});

function parseSpeakRequest(body: unknown): string | null {
	if (typeof body !== "object" || body === null || !("text" in body)) {
		return null;
	}
	const { text } = body;
	if (typeof text !== "string" || text.length > MAX_TEXT_LENGTH) return null;
	return text;
}
