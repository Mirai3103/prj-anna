import { createContext, use, useEffect, useRef, useState } from "react";
import type { ConversationLanguage } from "#/lib/conversation-language";
import { speakableText } from "#/lib/speakable-text";
import { speechProviderHeader } from "#/lib/speech-preferences";
import type { VoiceLevelSource } from "./lip-sync";
import { createSpeechQueue, type SpeechQueue } from "./speech-queue";
import { decodeVoice, playVoice } from "./voice-playback";

export interface AnnaVoice {
	/** Muted: replies are not read aloud and the TTS service is never called. */
	muted: boolean;
	setMuted(muted: boolean): void;
	/**
	 * Starts reading a new reply aloud, cutting off whatever Lan was saying. Give the reply its
	 * sentences as they become whole. Failures only log: the text is already on screen.
	 */
	startReply(options?: { language?: ConversationLanguage }): SpokenReply;
}

/** One reply as Lan reads it aloud. */
export interface SpokenReply {
	/** Says this sentence after the ones given before it. */
	say(sentence: string): void;
	/**
	 * Lan stops reading this reply now and says nothing more of it. Only ever silences this
	 * reply, so a late call cannot cut off a newer one.
	 */
	stop(): void;
	/** Resolves once every sentence passed to `say` so far has finished playing or been stopped. */
	whenDone(): Promise<void>;
}

/** Survives reloads within the browser tab, not across visits. */
const MUTED_STORAGE_KEY = "anna:muted";

/**
 * Owns Lan's voice: fetches each sentence's audio from `/api/speak` and plays them in turn. Use
 * it once, where the Sân khấu lives: give `voice` to the Stage so the mouth follows the audio,
 * and provide `controls` through `AnnaVoiceContext` to whatever decides when Lan speaks.
 */
export function useAnnaVoiceController(): {
	voice: VoiceLevelSource | null;
	speakingText: string | null;
	controls: AnnaVoice;
} {
	const [voice, setVoice] = useState<VoiceLevelSource | null>(null);
	const [speakingText, setSpeakingText] = useState<string | null>(null);
	const [muted, setMutedState] = useState(false);
	const mutedRef = useRef(false);
	/** The reply being read aloud, from its first sentence to the end of its playback. */
	const currentRef = useRef<SpeechQueue | null>(null);

	// Read after mount: the server has no sessionStorage, and the first render must match its HTML.
	useEffect(() => {
		const stored = readStoredMuted();
		mutedRef.current = stored;
		setMutedState(stored);
	}, []);

	// Leaving the page must not leave Lan talking.
	useEffect(() => () => currentRef.current?.cancel(), []);

	function silence() {
		currentRef.current?.cancel();
		currentRef.current = null;
		setVoice(null);
		setSpeakingText(null);
	}

	function startReply(options?: {
		language?: ConversationLanguage;
	}): SpokenReply {
		silence();
		// Unmuting halfway through does not pick this reply up: only the next one is read.
		if (mutedRef.current) {
			return { say() {}, stop() {}, whenDone: () => Promise.resolve() };
		}

		const language = options?.language;
		const queue: SpeechQueue = createSpeechQueue<AudioBuffer>({
			synthesize: (text, signal) => fetchVoice(text, signal, language),
			async play(audio, signal, text) {
				const playback = await playVoice(audio);
				if (signal.aborted) {
					playback.stop();
					return;
				}
				const stop = () => playback.stop();
				signal.addEventListener("abort", stop);
				setVoice(playback.level);
				const caption = speakableText(text);
				setSpeakingText(caption !== "" ? caption : null);
				try {
					await playback.finished;
				} finally {
					signal.removeEventListener("abort", stop);
					if (currentRef.current === queue) {
						setVoice(null);
						setSpeakingText(null);
					}
				}
			},
		});
		currentRef.current = queue;
		return {
			say: (sentence) => queue.add(sentence),
			stop() {
				queue.cancel();
				if (currentRef.current === queue) silence();
			},
			whenDone: () => queue.finish(),
		};
	}

	function setMuted(next: boolean) {
		mutedRef.current = next;
		setMutedState(next);
		storeMuted(next);
		if (next) silence();
	}

	return {
		voice,
		speakingText,
		controls: { muted, setMuted, startReply },
	};
}

/** One sentence's audio, decoded and ready to play; `null` when there is nothing to say. */
async function fetchVoice(
	text: string,
	signal: AbortSignal,
	language?: ConversationLanguage,
): Promise<AudioBuffer | null> {
	const response = await fetch("/api/speak", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			...speechProviderHeader("tts"),
		},
		body: JSON.stringify(language ? { text, language } : { text }),
		signal,
	});
	if (response.status === 204) return null; // Nothing to say once markdown is gone.
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return decodeVoice(await response.arrayBuffer());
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

export const AnnaVoiceContext = createContext<AnnaVoice | null>(null);

/** Lan's voice controls. Only inside the Stage layout, which provides them. */
export function useAnnaVoice(): AnnaVoice {
	const voice = use(AnnaVoiceContext);
	if (!voice)
		throw new Error("useAnnaVoice needs an AnnaVoiceContext provider");
	return voice;
}
