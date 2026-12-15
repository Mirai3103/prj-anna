const STORAGE_KEY = "anna:live-voice";

/**
 * The GPT-Live voice this browser picked on the settings page, or `null` for the server default.
 * Stored per browser like the speech-provider picks; a session fixes its voice at start.
 */
export function readLiveVoice(): string | null {
	try {
		return localStorage.getItem(STORAGE_KEY) || null;
	} catch {
		return null;
	}
}

export function writeLiveVoice(id: string): void {
	try {
		localStorage.setItem(STORAGE_KEY, id);
	} catch {
		// The pick just does not stick.
	}
}
