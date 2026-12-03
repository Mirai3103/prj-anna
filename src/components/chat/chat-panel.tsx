import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import {
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import { useAnnaVoice } from "#/components/stage/anna-voice";
import { Button } from "#/components/ui/button";
import {
	MicIcon,
	SendIcon,
	SpeakerIcon,
	SpeakerOffIcon,
} from "#/components/ui/icons";
import { cx } from "#/lib/cx";
import type { AnnaUIMessage, DiceRoll } from "#/server/anna-tools";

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
 * Translucent chat panel floating on the right of the Stage. Mount it with `key={conversationId}`
 * so switching Conversations starts a fresh chat. Each whole reply is read aloud once it has
 * streamed. Push-to-talk comes with the speech ticket.
 */
export function ChatPanel({
	conversationId,
	initialMessages,
	onConversationChange,
	className,
}: ChatPanelProps) {
	const [input, setInput] = useState("");
	const voice = useAnnaVoice();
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
			// A broken reply is shown as failed, not read aloud.
			if (isAbort || isDisconnect || isError) return;
			voice.say(spokenTextOf(message));
		},
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: notify once per reply, not per callback identity.
	useEffect(() => {
		if (status === "streaming") onConversationChange();
	}, [status]);

	const isReplying = status === "submitted" || status === "streaming";
	const canSend = !isReplying && input.trim() !== "";

	function send() {
		if (!canSend) return;
		sendMessage({ text: input.trim() });
		setInput("");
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
				"surface-panel flex animate-slide-up-and-fade flex-col rounded-xl",
				className,
			)}
		>
			<header className="flex items-center justify-between px-4 pt-3 pb-2">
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
				className="flex flex-1 flex-col gap-2 overflow-y-auto px-3 py-1"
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

				{status === "error" && (
					<div
						role="alert"
						className="flex items-center justify-between gap-2 self-start rounded-lg bg-complementary-100/80 px-3 py-2 text-sm text-complementary-800"
					>
						<span>Anna không trả lời được.</span>
						<Button size="sm" variant="secondary" onClick={() => regenerate()}>
							Gửi lại
						</Button>
					</div>
				)}
			</div>

			{/* The composer keeps a 0.5rem inset, so its radius is rounded-xl minus 0.5rem (rounded = 0.25rem). */}
			<form
				className="flex items-end gap-2 p-2"
				onSubmit={(event) => {
					event.preventDefault();
					send();
				}}
			>
				<div className="surface-composer relative flex-1 overflow-hidden rounded">
					<textarea
						aria-label="Tin nhắn"
						placeholder="Nhắn cho Anna…"
						rows={2}
						value={input}
						onChange={(event) => setInput(event.target.value)}
						onKeyDown={handleKeyDown}
						className="block max-h-[300px] min-h-[82px] w-full resize-none bg-transparent px-3 pt-2.5 pb-12 text-sm font-medium text-primary-600 outline-none placeholder:text-primary-500"
					/>
					<div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1.5 pl-1.5">
						<span className="text-xs text-primary-500">
							{isReplying ? "Anna đang trả lời…" : "Enter để gửi"}
						</span>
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

				<Button
					variant="secondary"
					shape="circle"
					size="lg"
					aria-label="Giữ để nói"
					disabled
				>
					<MicIcon className="size-6" />
				</Button>
			</form>
		</section>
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

/** What Anna says aloud for a reply: only her words, never the tool call cards between them. */
function spokenTextOf(message: AnnaUIMessage): string {
	return message.parts
		.flatMap((part) => (part.type === "text" ? [part.text.trim()] : []))
		.filter((text) => text !== "")
		.join("\n");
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
