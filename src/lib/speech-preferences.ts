/** Which kind of speech service a preference is for. */
export type SpeechKind = "stt" | "tts";

/** Request headers that carry the player's pick to `/api/transcribe` and `/api/speak`. */
export const STT_PROVIDER_HEADER = "x-stt-provider";
export const TTS_PROVIDER_HEADER = "x-tts-provider";

const STORAGE_KEYS: Record<SpeechKind, string> = {
	stt: "anna:stt-provider",
	tts: "anna:tts-provider",
};

const HEADERS: Record<SpeechKind, string> = {
	stt: STT_PROVIDER_HEADER,
	tts: TTS_PROVIDER_HEADER,
};

/**
 * The provider this browser picked on the settings page, or `null` for the server's default.
 * Stored per browser (`localStorage`), not on the server: the app has no login, so a server-wide
 * pick would be everyone's pick. The server ignores a pick it cannot use.
 */
export function readSpeechProvider(kind: SpeechKind): string | null {
	try {
		return localStorage.getItem(STORAGE_KEYS[kind]) || null;
	} catch {
		return null; // Storage blocked, e.g. private mode.
	}
}

export function writeSpeechProvider(kind: SpeechKind, id: string): void {
	try {
		localStorage.setItem(STORAGE_KEYS[kind], id);
	} catch {
		// The pick just does not stick.
	}
}

/** The request header with the saved pick for `kind`; empty when the server's default stands. */
export function speechProviderHeader(kind: SpeechKind): Record<string, string> {
	const id = readSpeechProvider(kind);
	return id ? { [HEADERS[kind]]: id } : {};
}
