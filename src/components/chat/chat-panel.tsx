import { useChat } from "@ai-sdk/react";
import { useServerFn } from "@tanstack/react-start";
import { DefaultChatTransport } from "ai";
import {
	type ChangeEvent,
	type FormEvent,
	type KeyboardEvent,
	type ReactNode,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { mobileMenuTop, useMobileMenu } from "#/components/layout/mobile-menu";
import {
	type StealCountdownView,
	useStealCountdownReporter,
} from "#/components/match/steal-countdown";
import { useStealCountdown } from "#/components/match/use-steal-countdown";
import {
	type AnnaVoice,
	type SpokenReply,
	useAnnaVoice,
} from "#/components/stage/anna-voice";
import {
	createSentenceReader,
	type SentenceReader,
} from "#/components/stage/spoken-sentences";
import {
	extractStreamingQuestionIllustration,
	useStageQuestionReporter,
} from "#/components/stage/stage-question";
import { Button } from "#/components/ui/button";
import {
	MicIcon,
	SendIcon,
	SpeakerIcon,
	SpeakerOffIcon,
} from "#/components/ui/icons";
import { LanguageBadge, LanguagePicker } from "#/components/ui/language-picker";
import type { ActiveStealState } from "#/game/types";
import type { ConversationLanguage } from "#/lib/conversation-language";
import { cx } from "#/lib/cx";
import type { AnnaUIMessage } from "#/server/anna-tools";
import { expireStealFn } from "#/server/match.functions";
import { consumePendingFirstMessage } from "./pending-first-message";
import { type PushToTalk, usePushToTalk } from "./push-to-talk";
import { blocksOf, ToolSummaryCard } from "./tool-cards";

interface ChatPanelProps {
	/** `null` on `/` while drafting before the first message creates a Conversation row. */
	conversationId: string | null;
	/** Ngôn ngữ đã lưu cho Cuộc trò chuyện; chỉ đổi được trước khi gửi tin nhắn đầu tiên. */
	initialLanguage: ConversationLanguage;
	/** Messages already saved in the Conversation, shown before anything new. */
	initialMessages: AnnaUIMessage[];
	/** Cơ hội cướp câu hỏi đang mở của Ván chơi hiện tại (nếu có), dùng để chạy đồng hồ 5 giây. */
	activeSteal?: ActiveStealState | null;
	/** Lưu lựa chọn ngôn ngữ trước tin nhắn đầu tiên lên server (khi Cuộc trò chuyện đã tồn tại). */
	onLanguageChange?: (language: ConversationLanguage) => Promise<void>;
	/** Khởi tạo Cuộc trò chuyện với ngôn ngữ đã chọn khi người chơi gửi tin đầu tiên ở màn nháp `/`. */
	onStartConversation?: (
		text: string,
		language: ConversationLanguage,
	) => Promise<void>;
	/**
	 * Called when the saved Conversation has changed: once the reply starts (the player's message,
	 * and with it the title, is saved by then) and once the turn ends.
	 */
	onConversationChange: () => void;
	className?: string;
}

/**
 * Translucent chat panel floating on the right of the Stage. On a phone it shrinks to the composer
 * along the bottom, and the messages show only while the menu is on them (see `useMobileMenu`).
 * Mount it with `key={conversationId}`
 * so switching Conversations starts afresh. Lan reads each reply aloud while it streams, a
 * sentence at a time. Holding the mic button (or Space, unless typing) records the player, and
 * what they said is sent as their message.
 */
export function ChatPanel({
	conversationId,
	initialLanguage,
	initialMessages,
	activeSteal = null,
	onLanguageChange,
	onStartConversation,
	onConversationChange,
	className,
}: ChatPanelProps) {
	const [input, setInput] = useState("");
	const [language, setLanguage] =
		useState<ConversationLanguage>(initialLanguage);
	const [savingLanguage, setSavingLanguage] = useState(false);
	const [startingConversation, setStartingConversation] = useState(false);
	const [startError, setStartError] = useState<string | null>(null);
	const [languageError, setLanguageError] = useState<string | null>(null);
	const pendingLanguageRef = useRef<Promise<void> | null>(null);
	const sentPendingFirstRef = useRef(false);
	// Keep the initial snapshot stable across route invalidations (e.g. Match HUD refreshes).
	const [startingMessages] = useState(() => initialMessages);
	const voice = useAnnaVoice();
	const readAloud = useReadAloud(voice, language);
	const reportStageQuestion = useStageQuestionReporter();
	const reportStealCountdown = useStealCountdownReporter();
	const expireSteal = useServerFn(expireStealFn);
	const menu = useMobileMenu();
	const showMessages = menu.view === "chat";
	const { messages, setMessages, sendMessage, regenerate, status } =
		useChat<AnnaUIMessage>({
			id: conversationId ?? "draft",
			messages: startingMessages,
			transport: new DefaultChatTransport({
				api: "/api/chat",
				// The server keeps the Conversation, so only the newest message travels.
				prepareSendMessagesRequest: ({ id, messages }) => ({
					body: { id, message: messages.at(-1) },
				}),
			}),
			onFinish: ({ message, isAbort, isDisconnect, isError }) => {
				onConversationChange();
				// A broken reply is shown as failed: Lan stops where she is and says nothing more of it.
				if (isAbort || isDisconnect || isError) readAloud.stop();
				else readAloud.read(message, { ended: true });
			},
		});

	// Dispatch the first message handed off from the draft `/` route right after mount.
	// biome-ignore lint/correctness/useExhaustiveDependencies: fire once per newly created conversationId.
	useEffect(() => {
		if (!conversationId || sentPendingFirstRef.current) return;
		const first = consumePendingFirstMessage(conversationId);
		if (!first) return;
		sentPendingFirstRef.current = true;
		void sendMessage({ text: first });
	}, [conversationId]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: reads each new snapshot of the reply.
	useEffect(() => {
		const reply = messages.at(-1);
		if (status === "streaming" && reply?.role === "assistant") {
			readAloud.read(reply);
		}
	}, [messages, status]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: notify once per reply, not per callback identity.
	useEffect(() => {
		if (status === "streaming") onConversationChange();
	}, [status]);

	useEffect(() => {
		if (!reportStageQuestion || !conversationId) return;
		reportStageQuestion({
			conversationId,
			illustration: extractStreamingQuestionIllustration(messages),
		});
		return () => reportStageQuestion(null);
	}, [conversationId, messages, reportStageQuestion]);

	const isReplying =
		startingConversation || status === "submitted" || status === "streaming";
	const isLanguageLocked =
		startingConversation || messages.length > 0 || isReplying;
	const canSend = !isReplying && !savingLanguage && input.trim() !== "";

	useEffect(() => {
		if (!isLanguageLocked) setLanguage(initialLanguage);
	}, [initialLanguage, isLanguageLocked]);

	function handleSelectLanguage(next: ConversationLanguage) {
		if (isLanguageLocked || savingLanguage || next === language) return;
		if (!onLanguageChange) {
			setLanguage(next);
			setLanguageError(null);
			return;
		}
		const previous = language;
		setLanguage(next);
		setLanguageError(null);
		setSavingLanguage(true);
		const save = onLanguageChange(next)
			.catch(() => {
				setLanguage(previous);
				setLanguageError("Không đổi được ngôn ngữ lúc này.");
			})
			.finally(() => {
				if (pendingLanguageRef.current === save) {
					pendingLanguageRef.current = null;
				}
				setSavingLanguage(false);
			});
		pendingLanguageRef.current = save;
	}

	async function dispatchMessage(text: string, restoreOnFailure = false) {
		if (conversationId === null && onStartConversation) {
			setStartingConversation(true);
			setStartError(null);
			try {
				await onStartConversation(text, language);
			} catch {
				setStartingConversation(false);
				setStartError("Không bắt đầu được cuộc trò chuyện lúc này.");
				if (restoreOnFailure) setInput(text);
			}
			return;
		}
		sendMessage({ text });
	}

	/** What the player said by push-to-talk, waiting for Lan to finish the reply in progress. */
	const [spoken, setSpoken] = useState<string | null>(null);
	const talk = usePushToTalk({
		language,
		// The player cuts in: Lan falls silent at once.
		onStart: () => readAloud.stop(),
		// Said twice during one reply: both go, as one message.
		onTranscript: (text) =>
			setSpoken((waiting) => (waiting ? `${waiting} ${text}` : text)),
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: sends once the reply in progress is done.
	useEffect(() => {
		if (spoken === null || isReplying || savingLanguage) return;
		const nextText = spoken;
		setSpoken(null);
		void dispatchMessage(nextText);
	}, [spoken, isReplying, savingLanguage]);

	const handleExpireSteal = useCallback(
		async ({ stealId }: { stealId?: string }) => {
			if (!conversationId) return;
			const result = await expireSteal({ data: { conversationId, stealId } });
			if (result.closed) {
				setMessages((prev) =>
					prev.some((m) => m.id === result.message.id)
						? prev
						: [...prev, result.message],
				);
				readAloud.read(result.message, { ended: true });
			}
			onConversationChange();
		},
		[conversationId, expireSteal, onConversationChange, readAloud, setMessages],
	);

	const stealCountdown = useStealCountdown({
		conversationId,
		activeSteal,
		isReplying,
		isSpeaking: readAloud.isSpeaking,
		isUserBusy:
			talk.state !== "idle" || spoken !== null || input.trim().length > 0,
		muted: voice.muted,
		onExpire: handleExpireSteal,
	});

	useEffect(() => {
		if (!reportStealCountdown) return;
		reportStealCountdown(stealCountdown);
		return () => reportStealCountdown(null);
	}, [stealCountdown, reportStealCountdown]);

	/** Asks for the failed reply again. Whatever Lan was still saying stops first. */
	function retry() {
		readAloud.stop();
		regenerate();
	}

	function send() {
		if (!canSend) return;
		const text = input.trim();
		setInput("");
		void dispatchMessage(text, true);
	}

	const composerProps = {
		"aria-label": "Tin nhắn",
		value: input,
		onChange: (event: ChangeEvent<HTMLTextAreaElement>) =>
			setInput(event.target.value),
		onKeyDown: handleKeyDown,
	};
	function submit(event: FormEvent) {
		event.preventDefault();
		send();
	}

	function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
		// Vietnamese IMEs compose words with Enter too; only a plain Enter sends.
		if (
			event.key === "Enter" &&
			!event.shiftKey &&
			!event.nativeEvent.isComposing
		) {
			event.preventDefault();
			send();
		}
	}

	const scrollRef = useRef<HTMLDivElement>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: scroll whenever the transcript changes.
	useEffect(() => {
		scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
	}, [messages, status]);

	const visibleMessages = messages
		.map((message) => ({ message, blocks: blocksOf(message) }))
		.filter(({ blocks }) => blocks.length > 0);
	// A reply cut off by an LLM error is never saved; show it as failed until it is resent.
	const lastMessage = messages.at(-1);
	const failedReplyId =
		status === "error" && lastMessage?.role === "assistant"
			? lastMessage.id
			: undefined;

	return (
		<section
			aria-label="Trò chuyện với Lan"
			className={cx(
				"absolute inset-x-0 bottom-0 z-20 flex animate-slide-up-and-fade flex-col",
				showMessages && mobileMenuTop,
				// Another phone menu view (Conversation list or Match HUD) takes the screen.
				menu.view !== null && menu.view !== "chat" && "max-md:hidden",
				"md:surface-panel md:inset-y-3 md:right-3 md:left-auto md:w-[min(24rem,calc(100%-1.5rem))] md:rounded-xl",
				className,
			)}
		>
			<header className="flex items-center justify-between px-4 pt-3 pb-2 max-md:hidden">
				<div className="flex items-center gap-2">
					<h2 className="text-base font-semibold text-primary-900">Lan</h2>
					{isLanguageLocked && <LanguageBadge language={language} />}
				</div>
				<Button
					variant="ghost"
					shape="circle"
					size="sm"
					aria-label="Tắt tiếng"
					aria-pressed={voice.muted}
					title={voice.muted ? "Bật tiếng Lan" : "Tắt tiếng Lan"}
					onClick={() => voice.setMuted(!voice.muted)}
					className="-mr-2"
				>
					{voice.muted ? (
						<SpeakerOffIcon className="size-4" />
					) : (
						<SpeakerIcon className="size-4" />
					)}
				</Button>
			</header>

			<div
				ref={scrollRef}
				aria-live="polite"
				className={cx(
					"flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-1",
					!showMessages && "max-md:hidden",
				)}
			>
				{visibleMessages.length === 0 &&
					status === "ready" &&
					!startingConversation && (
						<div className="m-auto flex flex-col items-center gap-2.5 px-4 text-center">
							<LanguagePicker
								value={language}
								onChange={handleSelectLanguage}
								disabled={isLanguageLocked || savingLanguage}
							/>
							<p className="text-xs text-neutral-500">
								Chọn ngôn ngữ trước tin nhắn đầu tiên (cố định suốt cuộc trò
								chuyện).
							</p>
							{(languageError || startError) && (
								<p role="alert" className="text-xs text-complementary-700">
									{languageError ?? startError}
								</p>
							)}
							<p className="text-sm text-primary-700/80">
								Chào Lan một tiếng để bắt đầu nhé.
							</p>
						</div>
					)}

				{visibleMessages.map(({ message, blocks }) => {
					const failed = message.id === failedReplyId;
					return blocks.map((block) => {
						const key = `${message.id}-${block.key}`;
						return block.kind === "text" ? (
							<MessageBubble key={key} from={message.role} failed={failed}>
								{block.text}
							</MessageBubble>
						) : (
							<ToolSummaryCard key={key} card={block.card} failed={failed} />
						);
					});
				})}

				{(startingConversation || status === "submitted") && (
					<MessageBubble from="assistant">
						<span className="animate-pulse text-neutral-500">
							Lan đang nghĩ…
						</span>
					</MessageBubble>
				)}

				{status === "error" && <ReplyFailed onRetry={retry} />}
			</div>

			{/* With the messages hidden on a phone, a failed reply still needs saying. */}
			{status === "error" && !showMessages && (
				<ReplyFailed onRetry={retry} className="mx-3 mb-1 md:hidden" />
			)}

			{/* Trên điện thoại, hiện thanh đếm ngược cướp câu hỏi ngay trên ô nhập vì bảng Ván chơi nằm trong menu. */}
			{stealCountdown && (
				<StealCountdownPill
					countdown={stealCountdown}
					className="mx-3 mb-1 md:hidden"
				/>
			)}

			{/* Always there, so screen readers announce a notice when it appears. */}
			<output aria-live="polite" className="contents">
				{talk.notice && (
					<p className="mx-3 mb-1 animate-fade-in self-start rounded-lg bg-complementary-100/80 px-3 py-2 text-sm text-complementary-800">
						{talk.notice}
					</p>
				)}
			</output>

			{/* The composer keeps a 0.5rem inset, so its radius is rounded-xl minus 0.5rem (rounded = 0.25rem). */}
			<form
				className="flex items-end gap-2 p-2 max-md:hidden"
				onSubmit={submit}
			>
				<div className="surface-composer relative flex-1 overflow-hidden rounded">
					<textarea
						{...composerProps}
						placeholder="Nhắn cho Lan…"
						rows={2}
						className="block max-h-[300px] min-h-[82px] w-full resize-none bg-transparent px-3 pt-2.5 pb-12 text-sm font-medium text-primary-600 outline-none placeholder:text-primary-500"
					/>
					<div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1.5 pl-1.5">
						<ComposerStatus talk={talk} isReplying={isReplying} />
						<Button
							type="submit"
							variant="primary"
							shape="circle"
							size="sm"
							aria-label="Gửi"
							disabled={!canSend}
						>
							<SendIcon className="size-4" />
						</Button>
					</div>
				</div>

				<MicButton talk={talk} variant="secondary" size="lg" />
			</form>

			{/* Trên điện thoại, hiện thanh chọn ngôn ngữ ngay phía trên ô nhập trước tin nhắn đầu tiên. */}
			{!isLanguageLocked && !showMessages && (
				<div className="flex flex-col items-center gap-1 px-3 pb-1 md:hidden">
					<LanguagePicker
						value={language}
						onChange={handleSelectLanguage}
						disabled={savingLanguage}
					/>
					{(languageError || startError) && (
						<p role="alert" className="text-xs text-complementary-700">
							{languageError ?? startError}
						</p>
					)}
				</div>
			)}

			{/* A phone's composer: one line, with the mic inside it and send beside it. */}
			<form
				className={cx(
					"flex items-end gap-2 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden",
					// Lifts the composer off whatever part of Lan stands behind it.
					!showMessages &&
						"bg-linear-to-t from-primary-50/70 via-primary-50/40 to-transparent pt-8",
				)}
				onSubmit={submit}
			>
				<div className="surface-composer flex min-h-12 flex-1 items-end rounded-3xl pr-1 pl-4">
					<textarea
						{...composerProps}
						placeholder={composerStatus(talk, isReplying) ?? "Nói gì đó…"}
						rows={1}
						enterKeyHint="send"
						// 16px text keeps iOS from zooming in on focus.
						className="field-sizing-content block max-h-32 min-h-0 flex-1 resize-none bg-transparent py-3 text-base leading-6 font-medium text-primary-700 outline-none placeholder:text-primary-500"
					/>
					<MicButton talk={talk} variant="ghost" size="md" className="mb-1" />
				</div>
				<Button
					type="submit"
					variant="primary"
					shape="circle"
					size="lg"
					aria-label="Gửi"
					disabled={!canSend}
				>
					<SendIcon className="size-5" />
				</Button>
			</form>
		</section>
	);
}

/** Hold to talk. Turns warm while recording, and pulses while the words are being made out. */
function MicButton({
	talk,
	variant,
	size,
	className,
}: {
	talk: PushToTalk;
	variant: "secondary" | "ghost";
	size: "md" | "lg";
	className?: string;
}) {
	const recording = talk.state === "recording";
	const transcribing = talk.state === "transcribing";
	return (
		<Button
			{...talk.buttonProps}
			variant={variant}
			shape="circle"
			size={size}
			aria-label="Giữ để nói"
			aria-pressed={recording}
			aria-busy={transcribing || undefined}
			title="Giữ để nói (hoặc giữ phím Space)"
			className={cx(
				"touch-none select-none",
				recording &&
					"bg-complementary-500 text-white ring-4 ring-complementary-300/60 hover:bg-complementary-500 hover:text-white",
				transcribing && "animate-pulse",
				className,
			)}
		>
			<MicIcon className={size === "lg" ? "size-6" : "size-5"} />
		</Button>
	);
}

/** The line under the message box: what push-to-talk or Lan is doing, or how to send. */
function ComposerStatus({
	talk,
	isReplying,
}: {
	talk: PushToTalk;
	isReplying: boolean;
}) {
	if (talk.state === "recording") {
		return (
			<span className="flex items-center gap-1.5 text-xs font-semibold text-complementary-700">
				<span className="size-2 animate-pulse rounded-full bg-complementary-500" />
				{composerStatus(talk, false)}
			</span>
		);
	}
	const status = composerStatus(talk, isReplying);
	return (
		<span
			className={cx(
				"text-xs",
				talk.state === "transcribing"
					? "animate-pulse text-primary-600"
					: "text-primary-500",
			)}
		>
			{status ?? "Enter để gửi · giữ Space để nói"}
		</span>
	);
}

/** What push-to-talk or Lan is busy with, for the composer to show; `null` when neither is. */
function composerStatus(talk: PushToTalk, isReplying: boolean): string | null {
	if (talk.state === "recording") return "Đang nghe… thả ra để gửi";
	if (talk.state === "transcribing") return "Đang chuyển giọng nói…";
	if (isReplying) return "Lan đang trả lời…";
	return null;
}

function ReplyFailed({
	onRetry,
	className,
}: {
	onRetry: () => void;
	className?: string;
}) {
	return (
		<div
			role="alert"
			className={cx(
				"flex items-center justify-between gap-2 self-start rounded-lg bg-complementary-100/80 px-3 py-2 text-sm text-complementary-800",
				className,
			)}
		>
			<span>Lan không trả lời được.</span>
			<Button size="sm" variant="secondary" onClick={onRetry}>
				Gửi lại
			</Button>
		</div>
	);
}

function MessageBubble({
	from,
	failed = false,
	children,
}: {
	from: AnnaUIMessage["role"];
	/** The reply broke off with an error and was not saved. */
	failed?: boolean;
	children: ReactNode;
}) {
	const fromPlayer = from === "user";
	return (
		<div
			aria-invalid={failed || undefined}
			className={cx(
				"max-w-[85%] animate-fade-in rounded-lg px-3 py-2 text-sm whitespace-pre-wrap break-words",
				fromPlayer
					? "self-end bg-primary-500/85 text-white"
					: "self-start bg-white/70 text-neutral-800",
				failed && "border border-dashed border-complementary-300 opacity-60",
			)}
		>
			{children}
		</div>
	);
}

function StealCountdownPill({
	countdown,
	className,
}: {
	countdown: StealCountdownView;
	className?: string;
}) {
	const secondsLeft = Math.max(0, Math.ceil(countdown.remainingMs / 1000));
	const progressPct = Math.max(
		0,
		Math.min(100, (countdown.remainingMs / countdown.totalMs) * 100),
	);
	const label =
		countdown.phase === "waiting_speech"
			? "⚡ Mở cướp · chờ Lan đọc xong…"
			: countdown.phase === "expiring"
				? "⚡ Đang công bố đáp án…"
				: countdown.phase === "paused"
					? "⚡ Mở cướp · tạm dừng"
					: `⚡ Cướp câu hỏi · ${secondsLeft}s`;

	return (
		<output
			className={cx(
				"block animate-fade-in rounded-lg border border-complementary-300/80 bg-complementary-50/95 px-3 py-2 text-xs text-complementary-900 shadow-xs",
				className,
			)}
		>
			<div className="flex items-center justify-between gap-2">
				<span className="font-semibold text-complementary-800 tabular-nums">
					{label}
				</span>
				<button
					type="button"
					disabled={countdown.phase === "expiring"}
					onClick={countdown.skip}
					className="shrink-0 cursor-pointer font-semibold text-complementary-700 underline underline-offset-2 hover:text-complementary-900 disabled:cursor-not-allowed disabled:opacity-50"
				>
					Hiện đáp án
				</button>
			</div>
			<div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-complementary-200/80">
				<div
					className="h-full rounded-full bg-complementary-500 transition-[width] duration-100 ease-linear"
					style={{ width: `${progressPct}%` }}
				/>
			</div>
			{countdown.error && (
				<p role="alert" className="mt-1 text-[11px] text-complementary-700">
					{countdown.error}
				</p>
			)}
		</output>
	);
}

/**
 * Reads Lan's reply aloud while it streams: give `read` each snapshot of the reply, and every
 * sentence that has become whole goes to her voice. Only her words are read, never the tool call
 * cards between them.
 */
function useReadAloud(voice: AnnaVoice, language: ConversationLanguage) {
	const readingRef = useRef<{
		messageId: string;
		sentences: SentenceReader;
		spoken: SpokenReply;
	} | null>(null);
	const [isSpeaking, setIsSpeaking] = useState(false);
	const languageRef = useRef(language);
	languageRef.current = language;
	const voiceRef = useRef(voice);
	voiceRef.current = voice;

	// Switching Conversations unmounts the chat panel, and Lan stops mid-reply.
	useEffect(() => () => readingRef.current?.spoken.stop(), []);

	const read = useCallback((reply: AnnaUIMessage, { ended = false } = {}) => {
		let reading = readingRef.current;
		if (reading?.messageId !== reply.id) {
			reading = {
				messageId: reply.id,
				sentences: createSentenceReader(),
				spoken: voiceRef.current.startReply({ language: languageRef.current }),
			};
			readingRef.current = reading;
			if (!voiceRef.current.muted) {
				setIsSpeaking(true);
			}
		}
		for (const sentence of reading.sentences.read(reply.parts, { ended })) {
			reading.spoken.say(sentence);
		}
		if (ended) {
			const messageId = reply.id;
			void reading.spoken.whenDone().then(() => {
				if (readingRef.current?.messageId === messageId) {
					setIsSpeaking(false);
				}
			});
		}
	}, []);

	/** Lan stops reading the current reply, and says nothing more of it. */
	const stop = useCallback(() => {
		readingRef.current?.spoken.stop();
		setIsSpeaking(false);
	}, []);

	return { read, stop, isSpeaking };
}
