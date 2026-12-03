import { Button } from "#/components/ui/button";
import { ChatIcon, PlusIcon, SidebarIcon } from "#/components/ui/icons";
import { cx } from "#/lib/cx";

/**
 * Floating list of saved Conversations, on the left of the Stage.
 * Placeholder: listing, creating and collapsing come with the persistence ticket.
 */
export function ConversationSidebar({ className }: { className?: string }) {
	return (
		<aside
			aria-label="Cuộc trò chuyện"
			className={cx(
				"surface-panel flex animate-slide-up-and-fade flex-col gap-3 rounded-xl p-2",
				className,
			)}
		>
			<header className="flex items-center justify-between gap-2 pl-2">
				<h2 className="text-sm font-semibold text-primary-900">
					Cuộc trò chuyện
				</h2>
				<Button
					variant="ghost"
					shape="circle"
					size="sm"
					aria-label="Thu gọn sidebar"
					disabled
				>
					<SidebarIcon className="size-4" />
				</Button>
			</header>

			<Button variant="primary" className="w-full" disabled>
				<PlusIcon className="size-4" />
				Cuộc trò chuyện mới
			</Button>

			<div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg bg-white/40 px-4 py-8 text-center">
				<ChatIcon className="size-6 text-primary-400" />
				<p className="text-xs text-neutral-500">Chưa có cuộc trò chuyện nào.</p>
			</div>
		</aside>
	);
}
