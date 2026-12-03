import { createContext, use, useEffect, useRef, useState } from "react";
import type { VoiceLevelSource } from "./lip-sync";
import { playVoice, type VoicePlayback } from "./voice-playback";

export interface AnnaVoice {
	/** Muted: replies are not read aloud and the TTS service is never called. */
	muted: boolean;
	setMuted(muted: boolean): void;
	/** Reads a reply aloud, cutting off whatever Anna was saying. Failures only log: the text is already on screen. */
	say(text: string): void;
}

/** Survives reloads within the browser tab, not across visits. */
const MUTED_STORAGE_KEY = "anna:muted";

/**
 * Owns Anna's voice: fetches each reply's audio from `/api/speak` and plays it. Use it once, where
 * the Sân khấu lives: give `voice` to the Stage so the mouth follows the audio, and provide
 * `controls` through `AnnaVoiceContext` to whatever decides when Anna speaks.
 */
export function useAnnaVoiceController(): {
	voice: VoiceLevelSource | null;
	controls: AnnaVoice;
} {
	const [voice, setVoice] = useState<VoiceLevelSource | null>(null);
	const [muted, setMutedState] = useState(false);
	const mutedRef = useRef(false);
	/** The utterance in progress, from fetching its audio to the end of playback. */
	const currentRef = useRef<Utterance | null>(null);

	// Read after mount: the server has no sessionStorage, and the first render must match its HTML.
	useEffect(() => {
		const stored = readStoredMuted();
		mutedRef.current = stored;
		setMutedState(stored);
	}, []);

	// Leaving the page must not leave Anna talking.
	useEffect(() => () => cancel(currentRef.current), []);

	function silence() {
		cancel(currentRef.current);
		currentRef.current = null;
		setVoice(null);
	}

	async function say(text: string) {
		silence();
		if (mutedRef.current || text.trim() === "") return;

		const utterance: Utterance = { abort: new AbortController() };
		currentRef.current = utterance;
		const isCurrent = () => currentRef.current === utterance;
		try {
			const response = await fetch("/api/speak", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ text }),
				signal: utterance.abort.signal,
			});
			if (response.status === 204) return; // Nothing to say once markdown is gone.
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const audio = await response.arrayBuffer();
			if (!isCurrent()) return;

			const playback = await playVoice(audio);
			if (!isCurrent()) {
				playback.stop();
				return;
			}
			utterance.playback = playback;
			setVoice(playback.level);
			await playback.finished;
		} catch (error) {
			// No retry (spec): Anna just stays quiet this turn.
			if (!utterance.abort.signal.aborted) {
				console.warn("Anna could not read this reply aloud:", error);
			}
		} finally {
			if (isCurrent()) {
				currentRef.current = null;
				setVoice(null);
			}
		}
	}

	function setMuted(next: boolean) {
		mutedRef.current = next;
		setMutedState(next);
		storeMuted(next);
		if (next) silence();
	}

	return {
		voice,
		controls: {
			muted,
			setMuted,
			say: (text) => void say(text),
		},
	};
}

// Storage can be blocked (privacy settings); muting must still work, just not survive a reload.
function readStoredMuted(): boolean {
	try {
		return sessionStorage.getItem(MUTED_STORAGE_KEY) === "true";
	} catch {
		return false;
	}
}

function storeMuted(muted: boolean) {
	try {
		sessionStorage.setItem(MUTED_STORAGE_KEY, String(muted));
	} catch {}
}

interface Utterance {
	abort: AbortController;
	playback?: VoicePlayback;
}

function cancel(utterance: Utterance | null) {
	utterance?.abort.abort();
	utterance?.playback?.stop();
}

export const AnnaVoiceContext = createContext<AnnaVoice | null>(null);

/** Anna's voice controls. Only inside the Stage layout, which provides them. */
export function useAnnaVoice(): AnnaVoice {
	const voice = use(AnnaVoiceContext);
	if (!voice)
		throw new Error("useAnnaVoice needs an AnnaVoiceContext provider");
	return voice;
}
