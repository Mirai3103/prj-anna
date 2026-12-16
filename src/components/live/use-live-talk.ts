import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceLevelSource } from "#/components/stage/lip-sync";
import { analyserLevelSource } from "#/components/stage/lip-sync";
import type { MatchState } from "#/game/types";
import {
	type ConversationLanguage,
	DEFAULT_CONVERSATION_LANGUAGE,
} from "#/lib/conversation-language";
import { readLiveVoice } from "#/lib/live-voice-preference";
import type { LiveEventView, LiveSessionStatus } from "#/server/live/types";
import {
	endLiveSessionFn,
	getLiveSessionFn,
	startLiveSessionFn,
} from "#/server/live.functions";

export type LiveTalkStatus =
	| "idle"
	| "connecting"
	| "active"
	| "ending"
	| "ended"
	| "error";

export interface LiveTalkOptions {
	/** Called after a session starts or ends so the page can refresh its history. */
	onSessionsChanged?: () => void;
}

export interface LiveTalk {
	status: LiveTalkStatus;
	language: ConversationLanguage;
	sessionId: string | null;
	conversationId: string | null;
	title: string | null;
	events: LiveEventView[];
	match: MatchState | null;
	error: string | null;
	muted: boolean;
	speakingText: string | null;
	voice: VoiceLevelSource | null;
	elapsedMs: number;
	setLanguage(language: ConversationLanguage): void;
	start(): Promise<void>;
	end(): Promise<void>;
	toggleMuted(): void;
	openSession(sessionId: string): Promise<void>;
	reset(): void;
}

/**
 * Owns one Trò chuyện trực tiếp in the browser: microphone, WebRTC audio, the server session,
 * transcript polling, mute, and the bubble text from the provider's output transcript.
 */
export function useLiveTalk(options: LiveTalkOptions = {}): LiveTalk {
	const changedRef = useRef(options.onSessionsChanged);
	changedRef.current = options.onSessionsChanged;
	const [status, setStatus] = useState<LiveTalkStatus>("idle");
	const [language, setLanguageState] = useState<ConversationLanguage>(
		DEFAULT_CONVERSATION_LANGUAGE,
	);
	const languageRef = useRef<ConversationLanguage>(
		DEFAULT_CONVERSATION_LANGUAGE,
	);
	const [sessionId, setSessionId] = useState<string | null>(null);
	const [conversationId, setConversationId] = useState<string | null>(null);
	const [title, setTitle] = useState<string | null>(null);
	const [events, setEvents] = useState<LiveEventView[]>([]);
	const [match, setMatch] = useState<MatchState | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [muted, setMuted] = useState(false);
	const [speakingText, setSpeakingText] = useState<string | null>(null);
	const [voice, setVoice] = useState<VoiceLevelSource | null>(null);
	const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
	const [endedAtMs, setEndedAtMs] = useState<number | null>(null);
	const [nowMs, setNowMs] = useState(() => Date.now());

	const peerRef = useRef<RTCPeerConnection | null>(null);
	const micRef = useRef<MediaStream | null>(null);
	const dataRef = useRef<RTCDataChannel | null>(null);
	const audioContextRef = useRef<AudioContext | null>(null);
	const audioElementRef = useRef<HTMLAudioElement | null>(null);
	const usingWebAudioOutputRef = useRef(false);
	const gainRef = useRef<GainNode | null>(null);
	const mutedRef = useRef(false);
	const sessionIdRef = useRef<string | null>(null);
	const cursorRef = useRef(0);
	const pollGenerationRef = useRef(0);
	const pollTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
		undefined,
	);
	const bubbleRef = useRef("");
	const bubbleTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
		undefined,
	);

	useEffect(() => {
		if (status !== "active" && status !== "connecting") return;
		const timer = setInterval(() => setNowMs(Date.now()), 500);
		return () => clearInterval(timer);
	}, [status]);

	const elapsedMs =
		startedAtMs === null ? 0 : (endedAtMs ?? nowMs) - startedAtMs;

	const clearBubble = useCallback(() => {
		clearTimeout(bubbleTimerRef.current);
		bubbleTimerRef.current = undefined;
		bubbleRef.current = "";
		setSpeakingText(null);
	}, []);

	const showBubble = useCallback(
		(delta: string) => {
			bubbleRef.current += delta;
			const text = bubbleRef.current.trim();
			setSpeakingText(text === "" ? null : text);
			clearTimeout(bubbleTimerRef.current);
			bubbleTimerRef.current = setTimeout(clearBubble, 1600);
		},
		[clearBubble],
	);

	const stopPolling = useCallback(() => {
		pollGenerationRef.current += 1;
		clearTimeout(pollTimerRef.current);
		pollTimerRef.current = undefined;
	}, []);

	const cleanupConnection = useCallback(() => {
		stopPolling();
		if (dataRef.current) {
			dataRef.current.close();
			dataRef.current = null;
		}
		peerRef.current?.close();
		peerRef.current = null;
		for (const track of micRef.current?.getTracks() ?? []) track.stop();
		micRef.current = null;
		if (audioElementRef.current) {
			audioElementRef.current.pause();
			audioElementRef.current.srcObject = null;
			audioElementRef.current = null;
		}
		usingWebAudioOutputRef.current = false;
		gainRef.current = null;
		void audioContextRef.current?.close().catch(() => undefined);
		audioContextRef.current = null;
		clearBubble();
		setVoice(null);
	}, [clearBubble, stopPolling]);

	const fail = useCallback(
		(message: string) => {
			cleanupConnection();
			sessionIdRef.current = null;
			setError(message);
			setStatus("error");
		},
		[cleanupConnection],
	);

	const handleData = useCallback(
		(data: unknown) => {
			if (typeof data !== "string") return;
			let event: Record<string, unknown>;
			try {
				event = JSON.parse(data) as Record<string, unknown>;
			} catch {
				return;
			}
			if (event.type === "session.output_transcript.delta") {
				if (typeof event.delta === "string") showBubble(event.delta);
				return;
			}
			if (event.type === "error") {
				const inner = event.error;
				const message =
					typeof inner === "object" &&
					inner !== null &&
					"message" in inner &&
					typeof inner.message === "string"
						? inner.message
						: "Phiên trực tiếp gặp lỗi.";
				setError(message);
			}
		},
		[showBubble],
	);

	const startPolling = useCallback(
		(id: string) => {
			stopPolling();
			const generation = pollGenerationRef.current;
			let stopped = false;

			const poll = async () => {
				if (stopped || generation !== pollGenerationRef.current) return;
				try {
					const view = await getLiveSessionFn({
						data: { sessionId: id, after: cursorRef.current },
					});
					if (stopped || generation !== pollGenerationRef.current) return;
					if (!view) {
						fail("Không tìm thấy Phiên trực tiếp.");
						return;
					}
					if (view.events.length > 0) {
						cursorRef.current = view.events.at(-1)?.id ?? cursorRef.current;
						setEvents((current) => [...current, ...view.events]);
					}
					setTitle(view.title);
					setMatch(view.match);
					setStartedAtMs(new Date(view.startedAt).getTime());
					if (view.endedAt) {
						setEndedAtMs(new Date(view.endedAt).getTime());
					}
					if (view.status === "failed") {
						fail(view.error ?? "Phiên trực tiếp đã mất kết nối.");
						changedRef.current?.();
						return;
					}
					if (view.status === "ended") {
						sessionIdRef.current = null;
						cleanupConnection();
						setStatus("ended");
						changedRef.current?.();
						return;
					}
				} catch (pollError) {
					console.error("Live session poll failed:", pollError);
				}
				if (!stopped && generation === pollGenerationRef.current) {
					pollTimerRef.current = setTimeout(poll, 750);
				}
			};

			void poll();
			// The cleanup callback is kept in a closure; `stopped` guards in-flight work.
			return () => {
				stopped = true;
			};
		},
		[cleanupConnection, fail, stopPolling],
	);

	useEffect(() => {
		if (status !== "active" && status !== "connecting") return;
		const resumeAudio = () => {
			const context = audioContextRef.current;
			if (!context) return;
			void context
				.resume()
				.then(() => {
					if (usingWebAudioOutputRef.current && gainRef.current) {
						gainRef.current.gain.value = mutedRef.current ? 0 : 1;
					}
				})
				.catch(() => undefined);
		};
		window.addEventListener("pointerdown", resumeAudio);
		return () => window.removeEventListener("pointerdown", resumeAudio);
	}, [status]);

	const attachAudio = useCallback((stream: MediaStream) => {
		const context = audioContextRef.current;
		if (!context || gainRef.current) return;

		// Play through an audio element first, like OpenAI's WebRTC example. If autoplay
		// blocks it, fall back to Web Audio output; the analyser path stays zero-gain for
		// lip-sync so the two paths never double the sound.
		const audio = audioElementRef.current;
		if (audio) {
			audio.srcObject = stream;
			audio.muted = mutedRef.current;
			void audio
				.play()
				.then(() => {
					usingWebAudioOutputRef.current = false;
					if (gainRef.current) gainRef.current.gain.value = 0;
				})
				.catch(() => {
					usingWebAudioOutputRef.current = true;
					audio.muted = true;
					void context
						.resume()
						.then(() => {
							if (gainRef.current) {
								gainRef.current.gain.value = mutedRef.current ? 0 : 1;
							}
						})
						.catch(() => {
							setError(
								"Trình duyệt đang chặn âm thanh. Bấm vào trang để bật loa.",
							);
						});
				});
		}

		try {
			const source = new MediaStreamAudioSourceNode(context, {
				mediaStream: stream,
			});
			const analyser = new AnalyserNode(context, { fftSize: 1024 });
			const gain = new GainNode(context, { gain: 0 });
			source.connect(analyser).connect(gain).connect(context.destination);
			gainRef.current = gain;
			setVoice(analyserLevelSource(analyser));
		} catch (audioError) {
			console.error("Could not attach the live audio analyser:", audioError);
		}
	}, []);

	const start = useCallback(async () => {
		if (status === "connecting" || status === "active" || status === "ending") {
			return;
		}
		if (!navigator.mediaDevices?.getUserMedia) {
			fail("Trình duyệt này không cho phép dùng micro.");
			return;
		}

		setStatus("connecting");
		setError(null);
		setEvents([]);
		setMatch(null);
		setTitle(null);
		setSessionId(null);
		setConversationId(null);
		setStartedAtMs(null);
		setEndedAtMs(null);
		cursorRef.current = 0;
		clearBubble();

		let createdSessionId: string | null = null;
		try {
			// Created synchronously inside the click that starts the session, so the browser
			// allows it to play later when the remote track arrives.
			const context = new AudioContext();
			audioContextRef.current = context;
			void context.resume().catch(() => undefined);
			const audio = new Audio();
			audio.autoplay = true;
			audioElementRef.current = audio;

			const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
			micRef.current = mic;

			const peer = new RTCPeerConnection();
			peerRef.current = peer;

			peer.addEventListener("track", (event) => {
				if (event.track.kind !== "audio") return;
				const stream = event.streams[0] ?? new MediaStream([event.track]);
				attachAudio(stream);
			});
			peer.addEventListener("connectionstatechange", () => {
				if (peer.connectionState === "failed") {
					fail("Kết nối trực tiếp bị lỗi.");
				}
			});

			const data = peer.createDataChannel("oai-events");
			dataRef.current = data;
			data.addEventListener("message", (event) => handleData(event.data));

			for (const track of mic.getAudioTracks()) peer.addTrack(track, mic);

			const offer = await peer.createOffer();
			await peer.setLocalDescription(offer);
			await waitForIce(peer);
			const sdp = peer.localDescription?.sdp;
			if (!sdp) throw new Error("Không tạo được SDP offer.");

			const voice = readLiveVoice();
			const started = await startLiveSessionFn({
				data: { sdp, voice: voice ?? undefined, language: languageRef.current },
			});
			createdSessionId = started.liveSessionId;
			sessionIdRef.current = started.liveSessionId;
			setSessionId(started.liveSessionId);
			setConversationId(started.conversationId);
			await peer.setRemoteDescription({
				type: "answer",
				sdp: started.answerSdp,
			});
			const startMs = Date.now();
			setStartedAtMs(startMs);
			setNowMs(startMs);
			setStatus("active");
			startPolling(started.liveSessionId);
			changedRef.current?.();
		} catch (startError) {
			const message =
				startError instanceof Error ? startError.message : String(startError);
			if (createdSessionId) {
				void endLiveSessionFn({
					data: { sessionId: createdSessionId },
				}).catch(() => undefined);
			}
			fail(message);
		}
	}, [attachAudio, clearBubble, fail, handleData, startPolling, status]);

	const end = useCallback(async () => {
		const id = sessionIdRef.current;
		if (!id || status === "ending") return;
		sessionIdRef.current = null;
		setStatus("ending");
		cleanupConnection();
		setEndedAtMs(Date.now());
		try {
			await endLiveSessionFn({ data: { sessionId: id } });
			setStatus("ended");
			changedRef.current?.();
		} catch (endError) {
			fail(endError instanceof Error ? endError.message : String(endError));
		}
	}, [cleanupConnection, fail, status]);

	const openSession = useCallback(
		async (id: string) => {
			if (
				status === "connecting" ||
				status === "active" ||
				status === "ending"
			) {
				return;
			}
			cleanupConnection();
			setError(null);
			setEvents([]);
			setMatch(null);
			setTitle(null);
			setStartedAtMs(null);
			setEndedAtMs(null);
			cursorRef.current = 0;
			try {
				const view = await getLiveSessionFn({ data: { sessionId: id } });
				if (!view) {
					fail("Không tìm thấy Phiên trực tiếp.");
					return;
				}
				setSessionId(view.id);
				setConversationId(view.conversationId);
				languageRef.current = view.language;
				setLanguageState(view.language);
				setTitle(view.title);
				setEvents(view.events);
				setMatch(view.match);
				setStartedAtMs(new Date(view.startedAt).getTime());
				if (view.endedAt) {
					setEndedAtMs(new Date(view.endedAt).getTime());
				}
				cursorRef.current = view.events.at(-1)?.id ?? 0;
				sessionIdRef.current = view.status === "active" ? view.id : null;
				setStatus(mapStatus(view.status));
			} catch (openError) {
				fail(
					openError instanceof Error ? openError.message : String(openError),
				);
			}
		},
		[cleanupConnection, fail, status],
	);

	const reset = useCallback(() => {
		if (status === "active" || status === "connecting" || status === "ending") {
			return;
		}
		cleanupConnection();
		sessionIdRef.current = null;
		setStatus("idle");
		setSessionId(null);
		setConversationId(null);
		setTitle(null);
		setEvents([]);
		setMatch(null);
		setError(null);
		setStartedAtMs(null);
		setEndedAtMs(null);
		cursorRef.current = 0;
	}, [cleanupConnection, status]);

	const setLanguage = useCallback(
		(next: ConversationLanguage) => {
			// Chỉ cho đổi ngôn ngữ trước khi bắt đầu Phiên trực tiếp mới.
			if (status !== "idle") return;
			languageRef.current = next;
			setLanguageState(next);
		},
		[status],
	);

	const toggleMuted = useCallback(() => {
		const next = !mutedRef.current;
		mutedRef.current = next;
		setMuted(next);
		if (audioElementRef.current) audioElementRef.current.muted = next;
		if (usingWebAudioOutputRef.current && gainRef.current) {
			gainRef.current.gain.value = next ? 0 : 1;
		}
		if (next) clearBubble();
	}, [clearBubble]);

	// Leaving the page ends a running Phiên trực tiếp; history stays read-only.
	useEffect(() => {
		return () => {
			stopPolling();
			const id = sessionIdRef.current;
			if (id) {
				void endLiveSessionFn({ data: { sessionId: id } }).catch(
					() => undefined,
				);
			}
			cleanupConnection();
		};
	}, [cleanupConnection, stopPolling]);

	return {
		status,
		language,
		sessionId,
		conversationId,
		title,
		events,
		match,
		error,
		muted,
		speakingText,
		voice,
		elapsedMs,
		setLanguage,
		start,
		end,
		toggleMuted,
		openSession,
		reset,
	};
}

function mapStatus(status: LiveSessionStatus): LiveTalkStatus {
	switch (status) {
		case "active":
		case "starting":
			return "active";
		case "failed":
			return "error";
		default:
			return "ended";
	}
}

function waitForIce(peer: RTCPeerConnection): Promise<void> {
	if (peer.iceGatheringState === "complete") return Promise.resolve();
	return new Promise((resolve, reject) => {
		const timeout = setTimeout(() => {
			peer.removeEventListener("icegatheringstatechange", onState);
			reject(new Error("Hết thời gian chờ ICE candidate."));
		}, 10_000);
		function onState() {
			if (peer.iceGatheringState !== "complete") return;
			clearTimeout(timeout);
			peer.removeEventListener("icegatheringstatechange", onState);
			resolve();
		}
		peer.addEventListener("icegatheringstatechange", onState);
		onState();
	});
}
