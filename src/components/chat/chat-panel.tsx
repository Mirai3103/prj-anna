import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import {
	type ChangeEvent,
	type FormEvent,
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import { mobileMenuTop, useMobileMenu } from "#/components/layout/mobile-menu";
import {
	type AnnaVoice,
	type SpokenReply,
	useAnnaVoice,
} from "#/components/stage/anna-voice";
import {
	createSentenceReader,
	type SentenceReader,
} from "#/components/stage/spoken-sentences";
import { Button } from "#/components/ui/button";
import {
	MicIcon,
	SendIcon,
	SpeakerIcon,
	SpeakerOffIcon,
} from "#/components/ui/icons";
import { cx } from "#/lib/cx";
import type { AnnaUIMessage, DiceRoll } from "#/server/anna-tools";
import { type PushToTalk, usePushToTalk } from "./push-to-talk";

interface ChatPanelProps {
	conversationId: string;
	/** Messages already saved in the Conversation, shown before anything new. */
	initialMessages: AnnaUIMessage[];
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
 * so switching Conversations starts afresh. Anna reads each reply aloud while it streams, a
 * sentence at a time. Holding the mic button (or Space, unless typing) records the player, and
 * what they said is sent as their message.
 */
export function ChatPanel({
	conversationId,
	initialMessages,
	onConversationChange,
	className,
}: ChatPanelProps) {
	const [input, setInput] = useState("");
	const voice = useAnnaVoice();
	const readAloud = useReadAloud(voice);
	const menu = useMobileMenu();
	const showMessages = menu.view === "chat";
	const { messages, sendMessage, regenerate, status } = useChat<AnnaUIMessage>({
		id: conversationId,
		messages: initialMessages,
		transport: new DefaultChatTransport({
			api: "/api/chat",
			// The server keeps the Conversation, so only the newest message travels.
			prepareSendMessagesRequest: ({ id, messages }) => ({
				body: { id, message: messages.at(-1) },
			}),
		}),
		onFinish: ({ message, isAbort, isDisconnect, isError }) => {
			onConversationChange();
			// A broken reply is shown as failed: Anna stops where she is and says nothing more of it.
			if (isAbort || isDisconnect || isError) readAloud.stop();
			else readAloud.read(message, { ended: true });
		},
	});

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

	const isReplying = status === "submitted" || status === "streaming";
	const canSend = !isReplying && input.trim() !== "";

	/** What the player said by push-to-talk, waiting for Anna to finish the reply in progress. */
	const [spoken, setSpoken] = useState<string | null>(null);
	const talk = usePushToTalk({
		// The player cuts in: Anna falls silent at once.
		onStart: () => readAloud.stop(),
		// Said twice during one reply: both go, as one message.
		onTranscript: (text) =>
			setSpoken((waiting) => (waiting ? `${waiting} ${text}` : text)),
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: sends once the reply in progress is done.
	useEffect(() => {
		if (spoken === null || isReplying) return;
		sendMessage({ text: spoken });
		setSpoken(null);
	}, [spoken, isReplying]);

	/** Asks for the failed reply again. Whatever Anna was still saying stops first. */
	function retry() {
		readAloud.stop();
		regenerate();
	}

	function send() {
		if (!canSend) return;
		sendMessage({ text: input.trim() });
		setInput("");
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
			aria-label="Trò chuyện với Anna"
			className={cx(
				"absolute inset-x-0 bottom-0 z-20 flex animate-slide-up-and-fade flex-col",
				showMessages && mobileMenuTop,
				// The Conversation list takes the phone screen; only wider screens show both.
				menu.view === "history" && "max-md:hidden",
				"md:surface-panel md:inset-y-3 md:right-3 md:left-auto md:w-[min(24rem,calc(100%-1.5rem))] md:rounded-xl",
				className,
			)}
		>
			<header className="flex items-center justify-between px-4 pt-3 pb-2 max-md:hidden">
				<h2 className="text-base font-semibold text-primary-900">Anna</h2>
				<Button
					variant="ghost"
					shape="circle"
					size="sm"
					aria-label="Tắt tiếng"
					aria-pressed={voice.muted}
					title={voice.muted ? "Bật tiếng Anna" : "Tắt tiếng Anna"}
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
				{visibleMessages.length === 0 && status === "ready" && (
					<p className="m-auto text-sm text-primary-700/80">
						Chào Anna một tiếng để bắt đầu nhé.
					</p>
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
							<DiceCard key={key} roll={block.roll} failed={failed} />
						);
					});
				})}

				{status === "submitted" && (
					<MessageBubble from="assistant">
						<span className="animate-pulse text-neutral-500">
							Anna đang nghĩ…
						</span>
					</MessageBubble>
				)}

				{status === "error" && <ReplyFailed onRetry={retry} />}
			</div>

			{/* With the messages hidden on a phone, a failed reply still needs saying. */}
			{status === "error" && !showMessages && (
				<ReplyFailed onRetry={retry} className="mx-3 mb-1 md:hidden" />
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
						placeholder="Nhắn cho Anna…"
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

			{/* A phone's composer: one line, with the mic inside it and send beside it. */}
			<form
				className={cx(
					"flex items-end gap-2 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden",
					// Lifts the composer off whatever part of Anna stands behind it.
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

/** The line under the message box: what push-to-talk or Anna is doing, or how to send. */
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

/** What push-to-talk or Anna is busy with, for the composer to show; `null` when neither is. */
function composerStatus(talk: PushToTalk, isReplying: boolean): string | null {
	if (talk.state === "recording") return "Đang nghe… thả ra để gửi";
	if (talk.state === "transcribing") return "Đang chuyển giọng nói…";
	if (isReplying) return "Anna đang trả lời…";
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
			<span>Anna không trả lời được.</span>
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

/** A roll_dice call, shown as a small card between Anna's words. `roll` is null while it runs. */
function DiceCard({
	roll,
	failed = false,
}: {
	roll: DiceRoll | null;
	/** The reply this roll belongs to broke off and was not saved, so the roll is not kept either. */
	failed?: boolean;
}) {
	return (
		<div
			aria-invalid={failed || undefined}
			className={cx(
				"animate-fade-in self-start rounded-lg border border-primary-200/70 bg-primary-50/80 px-3 py-1.5 text-sm font-semibold text-primary-800",
				failed && "border-dashed border-complementary-300 opacity-60",
			)}
		>
			{roll ? (
				<>
					🎲 Đổ xúc xắc: {roll.dice[0]} + {roll.dice[1]} = {roll.total}
				</>
			) : (
				<span className="animate-pulse">🎲 Đang đổ xúc xắc…</span>
			)}
		</div>
	);
}

/**
 * Reads Anna's reply aloud while it streams: give `read` each snapshot of the reply, and every
 * sentence that has become whole goes to her voice. Only her words are read, never the tool call
 * cards between them.
 */
function useReadAloud(voice: AnnaVoice) {
	const readingRef = useRef<{
		messageId: string;
		sentences: SentenceReader;
		spoken: SpokenReply;
	} | null>(null);

	// Switching Conversations unmounts the chat panel, and Anna stops mid-reply.
	useEffect(() => () => readingRef.current?.spoken.stop(), []);

	return {
		read(reply: AnnaUIMessage, { ended = false } = {}) {
			let reading = readingRef.current;
			if (reading?.messageId !== reply.id) {
				reading = {
					messageId: reply.id,
					sentences: createSentenceReader(),
					spoken: voice.startReply(),
				};
				readingRef.current = reading;
			}
			for (const sentence of reading.sentences.read(reply.parts, { ended })) {
				reading.spoken.say(sentence);
			}
		},
		/** Anna stops reading the current reply, and says nothing more of it. */
		stop() {
			readingRef.current?.spoken.stop();
		},
	};
}

type Block =
	| { kind: "text"; key: string; text: string }
	| { kind: "dice"; key: string; roll: DiceRoll | null };

/**
 * What to show for a message, in order: runs of text become one bubble, each roll_dice call becomes
 * a card. Other parts (step boundaries, failed tool calls) show nothing.
 */
function blocksOf(message: AnnaUIMessage): Block[] {
	const blocks: Block[] = [];
	message.parts.forEach((part, index) => {
		const last = blocks.at(-1);
		if (part.type === "text") {
			if (last?.kind === "text") last.text += part.text;
			else blocks.push({ kind: "text", key: `t${index}`, text: part.text });
		} else if (part.type === "tool-roll_dice") {
			if (part.state === "output-available") {
				blocks.push({ kind: "dice", key: part.toolCallId, roll: part.output });
			} else if (
				part.state === "input-streaming" ||
				part.state === "input-available"
			) {
				blocks.push({ kind: "dice", key: part.toolCallId, roll: null });
			}
		}
	});
	return blocks.filter((block) => block.kind !== "text" || block.text !== "");
}
