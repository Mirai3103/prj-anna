import { useEffect, useRef, useState } from "react";
import {
	CONVERSATION_LANGUAGE_HEADER,
	type ConversationLanguage,
} from "#/lib/conversation-language";
import { speechProviderHeader } from "#/lib/speech-preferences";

/** Recording: the mic is on. Transcribing: released, waiting for the words. */
export type PushToTalkState = "idle" | "recording" | "transcribing";

/** A press shorter than this is a slip: dropped without calling STT. */
const MIN_RECORDING_MS = 300;

/** Waiting longer than this for the mic means the browser asked the player for it. */
const MIC_PROMPT_MS = 500;

/** How long a notice (nothing heard, STT failed, no mic) stays up. */
const NOTICE_MS = 5000;

interface PushToTalkOptions {
	/** Ngôn ngữ đã chọn của Cuộc trò chuyện, truyền lên STT khi nhận diện giọng nói. */
	language: ConversationLanguage;
	/** The player started talking: Lan falls silent. */
	onStart(): void;
	/** What the player said, trimmed and never empty. */
	onTranscript(text: string): void;
}

export interface PushToTalk {
	state: PushToTalkState;
	/** A short message for the player when the last press came to nothing; `null` otherwise. */
	notice: string | null;
	/** Handlers for a hold-to-talk button. */
	buttonProps: {
		"data-push-to-talk": true;
		onPointerDown(event: React.PointerEvent<HTMLElement>): void;
		onPointerUp(): void;
		onPointerCancel(): void;
		onLostPointerCapture(): void;
		onContextMenu(event: React.MouseEvent): void;
	};
}

/** One press, from pressing to the transcript. */
interface Press {
	/** Still held down: releasing has not happened yet. */
	held: boolean;
	stream?: MediaStream;
	recorder?: MediaRecorder;
	/** When the recorder really started, which can be well after the press on the first mic prompt. */
	recordingSince?: number;
	chunks: Blob[];
}

/**
 * Push-to-talk: hold the button (or Space, unless typing) to record, release to have it heard by
 * `/api/transcribe`. A slip of a press is dropped; nothing heard, a failed STT or a refused mic
 * leave a `notice` and send nothing.
 */
export function usePushToTalk(options: PushToTalkOptions): PushToTalk {
	const [state, setState] = useState<PushToTalkState>("idle");
	const [notice, setNotice] = useState<string | null>(null);
	const pressRef = useRef<Press | null>(null);
	// Presses outlive renders; they always reach the latest callbacks through this.
	const optionsRef = useRef(options);
	useEffect(() => {
		optionsRef.current = options;
	});

	function finish(press: Press) {
		releaseMic(press);
		if (pressRef.current !== press) return;
		pressRef.current = null;
		setState("idle");
	}

	async function press() {
		if (pressRef.current) return;
		const current: Press = { held: true, chunks: [] };
		pressRef.current = current;
		setNotice(null);
		setState("recording");
		optionsRef.current.onStart();

		const askedAt = performance.now();
		try {
			current.stream = await navigator.mediaDevices.getUserMedia({
				audio: true,
			});
			if (pressRef.current !== current) {
				finish(current); // Unmounted meanwhile.
				return;
			}
			if (!current.held) {
				finish(current);
				// Letting go to answer the browser's mic prompt: say why nothing was heard.
				if (performance.now() - askedAt > MIC_PROMPT_MS) {
					setNotice(
						"Micro đã sẵn sàng. Giữ nút (hoặc Space) trong lúc nói nhé.",
					);
				}
				return;
			}
			const recorder = new MediaRecorder(current.stream);
			recorder.addEventListener("dataavailable", (event) => {
				if (event.data.size > 0) current.chunks.push(event.data);
			});
			recorder.start();
			current.recorder = recorder;
			current.recordingSince = performance.now();
		} catch (error) {
			finish(current);
			setNotice(micNotice(error));
		}
	}

	async function release() {
		const current = pressRef.current;
		if (!current?.held) return;
		current.held = false;
		const { recorder, recordingSince } = current;
		// Still waiting for the mic: `press` winds this one down once it arrives.
		if (!recorder || recordingSince === undefined) return;

		const stopped = new Promise<void>((resolve) =>
			recorder.addEventListener("stop", () => resolve(), { once: true }),
		);
		recorder.stop();
		const tooShort = performance.now() - recordingSince < MIN_RECORDING_MS;
		if (tooShort) {
			finish(current);
			return;
		}

		setState("transcribing");
		await stopped;
		releaseMic(current);
		if (pressRef.current !== current) return; // Unmounted meanwhile: no STT call to pay for.
		const audio = new Blob(current.chunks, {
			type: recorder.mimeType || "audio/webm",
		});
		if (audio.size === 0) {
			finish(current);
			setNotice(NOTHING_HEARD);
			return;
		}
		let text: string;
		try {
			text = await transcribe(audio, optionsRef.current.language);
		} catch (error) {
			console.error("Push-to-talk STT failed:", error);
			if (pressRef.current === current) {
				setNotice("Không chuyển được giọng nói. Bạn thử nói lại nhé.");
			}
			finish(current);
			return;
		}
		if (pressRef.current !== current) return; // Unmounted meanwhile.
		finish(current);
		if (text) optionsRef.current.onTranscript(text);
		else setNotice(NOTHING_HEARD);
	}

	// Space works like the button, except where it already means something: typing, or pressing a
	// focused button or link.
	// biome-ignore lint/correctness/useExhaustiveDependencies: press and release only touch refs and state setters, so the first ones serve for good.
	useEffect(() => {
		let heldByKey = false;
		function onKeyDown(event: KeyboardEvent) {
			if (!isSpace(event) || spaceHasAJob(event.target)) return;
			// Also keeps Space from scrolling the page.
			event.preventDefault();
			if (event.repeat || heldByKey) return;
			heldByKey = true;
			void press();
		}
		function onKeyUp(event: KeyboardEvent) {
			if (!isSpace(event) || !heldByKey) return;
			event.preventDefault();
			heldByKey = false;
			void release();
		}
		// Switching windows mid-press loses the keyup: treat it as a release.
		function onBlur() {
			if (!heldByKey) return;
			heldByKey = false;
			void release();
		}
		window.addEventListener("keydown", onKeyDown);
		window.addEventListener("keyup", onKeyUp);
		window.addEventListener("blur", onBlur);
		return () => {
			window.removeEventListener("keydown", onKeyDown);
			window.removeEventListener("keyup", onKeyUp);
			window.removeEventListener("blur", onBlur);
		};
	}, []);

	// Leaving the Conversation turns the mic off, and whatever was said is dropped.
	useEffect(
		() => () => {
			const current = pressRef.current;
			pressRef.current = null;
			if (!current) return;
			current.held = false;
			if (current.recorder?.state === "recording") current.recorder.stop();
			releaseMic(current);
		},
		[],
	);

	useEffect(() => {
		if (!notice) return;
		const timer = setTimeout(() => setNotice(null), NOTICE_MS);
		return () => clearTimeout(timer);
	}, [notice]);

	return {
		state,
		notice,
		buttonProps: {
			"data-push-to-talk": true,
			onPointerDown(event) {
				if (event.button !== 0) return;
				// Keeps the release coming to this button even if the finger slides off it.
				event.currentTarget.setPointerCapture(event.pointerId);
				void press();
			},
			onPointerUp: () => void release(),
			onPointerCancel: () => void release(),
			onLostPointerCapture: () => void release(),
			// A long press on a phone would otherwise open the context menu.
			onContextMenu: (event) => event.preventDefault(),
		},
	};
}

const NOTHING_HEARD = "Lan chưa nghe rõ. Bạn nói lại nhé.";

/** What the player said in `audio`, trimmed; empty when nothing was recognised. */
async function transcribe(
	audio: Blob,
	language: ConversationLanguage,
): Promise<string> {
	const response = await fetch("/api/transcribe", {
		method: "POST",
		headers: {
			"Content-Type": audio.type,
			[CONVERSATION_LANGUAGE_HEADER]: language,
			...speechProviderHeader("stt"),
		},
		body: audio,
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	const { text } = (await response.json()) as { text: string };
	return text;
}

function releaseMic(press: Press) {
	for (const track of press.stream?.getTracks() ?? []) track.stop();
}

function micNotice(error: unknown): string {
	const name = error instanceof DOMException ? error.name : undefined;
	if (name === "NotAllowedError" || name === "SecurityError") {
		return "Lan cần quyền dùng micro để nghe bạn. Hãy cho phép micro trong trình duyệt, hoặc cứ nhắn chữ nhé.";
	}
	if (name === "NotFoundError") {
		return "Không tìm thấy micro nào. Bạn cứ nhắn chữ nhé.";
	}
	return "Không bật được micro. Bạn cứ nhắn chữ nhé.";
}

function isSpace(event: KeyboardEvent) {
	return (
		event.code === "Space" && !event.ctrlKey && !event.metaKey && !event.altKey
	);
}

/**
 * Focus is somewhere Space already does something: typing a space, or pressing a control. The
 * hold-to-talk buttons themselves are the exception.
 */
function spaceHasAJob(target: EventTarget | null) {
	if (!(target instanceof HTMLElement)) return false;
	if (target.closest("[data-push-to-talk]")) return false;
	return (
		target.isContentEditable ||
		target.closest(
			'input, textarea, select, button, a[href], summary, [role="button"], [role="checkbox"], [role="switch"], [role="tab"], [role="menuitem"]',
		) !== null
	);
}
