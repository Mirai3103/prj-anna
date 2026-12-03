import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import { Button } from "#/components/ui/button";
import { MicIcon, SendIcon } from "#/components/ui/icons";
import { cx } from "#/lib/cx";

interface ChatPanelProps {
	conversationId: string;
	/** Messages already saved in the Conversation, shown before anything new. */
	initialMessages: UIMessage[];
	className?: string;
}

/**
 * Translucent chat panel floating on the right of the Stage. Mount it with `key={conversationId}`
 * so switching Conversations starts a fresh chat. Push-to-talk comes with the speech ticket.
 */
export function ChatPanel({
	conversationId,
	initialMessages,
	className,
}: ChatPanelProps) {
	const [input, setInput] = useState("");
	const { messages, sendMessage, regenerate, status } = useChat({
		id: conversationId,
		messages: initialMessages,
		transport: new DefaultChatTransport({
			api: "/api/chat",
			// The server keeps the Conversation, so only the newest message travels.
			prepareSendMessagesRequest: ({ id, messages }) => ({
				body: { id, message: messages.at(-1) },
			}),
		}),
	});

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

	const visibleMessages = messages.filter((message) => textOf(message) !== "");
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
			<header className="px-4 pt-3 pb-2">
				<h2 className="text-base font-semibold text-primary-900">Anna</h2>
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

				{visibleMessages.map((message) => (
					<MessageBubble
						key={message.id}
						from={message.role}
						failed={message.id === failedReplyId}
					>
						{textOf(message)}
					</MessageBubble>
				))}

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
	from: UIMessage["role"];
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

function textOf(message: UIMessage) {
	return message.parts
		.map((part) => (part.type === "text" ? part.text : ""))
		.join("");
}
