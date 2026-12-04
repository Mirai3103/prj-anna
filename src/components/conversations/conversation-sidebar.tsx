import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { ChatIcon, PlusIcon, SidebarIcon } from "#/components/ui/icons";
import { cx } from "#/lib/cx";
import type { ConversationSummary } from "#/server/backend";
import { createConversationFn } from "#/server/conversations.functions";

/** Shown for a Conversation that has no title yet, before the player's first message. */
export const UNTITLED = "Cuộc trò chuyện mới";

interface ConversationSidebarProps {
	/** Saved Conversations, in the order to show them. */
	conversations: Pick<ConversationSummary, "id" | "title">[];
	/** Offer a button that folds the list into a single button. On by default. */
	collapsible?: boolean;
	className?: string;
}

/**
 * Floating list of saved Conversations, on the left of the Stage. The open one is highlighted.
 * Collapses to a single button so the Stage gets the room. Fills the height of a flex column, and
 * its width on a phone; wider screens get a fixed-width column.
 */
export function ConversationSidebar({
	conversations,
	collapsible = true,
	className,
}: ConversationSidebarProps) {
	const [collapsed, setCollapsed] = useState(false);

	if (collapsed) {
		return (
			<Button
				variant="ghost"
				shape="circle"
				aria-label="Mở sidebar Cuộc trò chuyện"
				aria-expanded={false}
				onClick={() => setCollapsed(false)}
				className={cx("surface-overlay animate-fade-in", className)}
			>
				<SidebarIcon className="size-5" />
			</Button>
		);
	}

	return (
		<aside
			aria-label="Cuộc trò chuyện"
			className={cx(
				"surface-panel flex min-h-0 w-full flex-1 animate-slide-up-and-fade flex-col md:w-64 gap-3 rounded-xl p-2",
				className,
			)}
		>
			<header className="flex min-h-8 items-center justify-between gap-2 pl-2">
				<h2 className="text-sm font-semibold text-primary-900">
					Cuộc trò chuyện
				</h2>
				{collapsible && (
					<Button
						variant="ghost"
						shape="circle"
						size="sm"
						aria-label="Thu gọn sidebar"
						aria-expanded={true}
						onClick={() => setCollapsed(true)}
					>
						<SidebarIcon className="size-4" />
					</Button>
				)}
			</header>

			<NewConversationButton />

			{conversations.length === 0 ? (
				<div className="flex flex-col items-center justify-center gap-2 rounded-lg bg-white/40 px-4 py-8 text-center">
					<ChatIcon className="size-6 text-primary-400" />
					<p className="text-xs text-neutral-500">
						Chưa có cuộc trò chuyện nào.
					</p>
				</div>
			) : (
				<nav className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
					<ul className="flex flex-col gap-0.5">
						{conversations.map((conversation) => (
							<li key={conversation.id}>
								<Link
									to="/c/$conversationId"
									params={{ conversationId: conversation.id }}
									title={conversation.title ?? UNTITLED}
									className="block truncate rounded-lg px-3 py-2 text-sm transition-colors"
									activeProps={{
										className:
											"bg-primary-500/15 font-semibold text-primary-800",
									}}
									inactiveProps={{
										className:
											"text-neutral-700 hover:bg-primary-500/10 hover:text-primary-700",
									}}
								>
									{conversation.title ?? (
										<span className="italic text-neutral-500">{UNTITLED}</span>
									)}
								</Link>
							</li>
						))}
					</ul>
				</nav>
			)}
		</aside>
	);
}

/** Creates an empty Conversation and opens it. */
function NewConversationButton() {
	const navigate = useNavigate();
	const [creating, setCreating] = useState(false);

	async function create() {
		setCreating(true);
		try {
			const { id } = await createConversationFn();
			await navigate({
				to: "/c/$conversationId",
				params: { conversationId: id },
			});
		} finally {
			setCreating(false);
		}
	}

	return (
		<Button
			variant="primary"
			className="w-full"
			disabled={creating}
			onClick={create}
		>
			<PlusIcon className="size-4" />
			Cuộc trò chuyện mới
		</Button>
	);
}
