/* What the ElevenLabs adapters (TTS and Scribe STT) share. */

export const ELEVENLABS_API_BASE_URL = "https://api.elevenlabs.io/v1";

/** ElevenLabs explains errors as `{ detail: { message } }` or `{ detail: "…" }`; anything else is dropped. */
export async function elevenLabsErrorReason(
	response: Response,
): Promise<string | undefined> {
	const body: unknown = await response.json().catch(() => undefined);
	if (!isRecord(body)) return undefined;
	const { detail } = body;
	if (typeof detail === "string") return detail;
	if (isRecord(detail) && typeof detail.message === "string") {
		return detail.message;
	}
	return undefined;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}
