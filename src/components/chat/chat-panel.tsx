import { Button } from "#/components/ui/button";
import { MicIcon, SendIcon } from "#/components/ui/icons";
import { cx } from "#/lib/cx";

/**
 * Translucent chat panel floating on the right of the Stage.
 * Placeholder: messages, sending and push-to-talk come with the chat and speech tickets.
 */
export function ChatPanel({ className }: { className?: string }) {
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

			<div className="flex flex-1 items-center justify-center overflow-y-auto px-4">
				<p className="text-sm text-primary-700/80">
					Chào Anna một tiếng để bắt đầu nhé.
				</p>
			</div>

			{/* The composer keeps a 0.5rem inset, so its radius is rounded-xl minus 0.5rem (rounded = 0.25rem). */}
			<div className="flex items-end gap-2 p-2">
				<div className="surface-composer relative flex-1 overflow-hidden rounded">
					<textarea
						aria-label="Tin nhắn"
						placeholder="Nhắn cho Anna…"
						rows={2}
						disabled
						className="block max-h-[300px] min-h-[82px] w-full resize-none bg-transparent px-3 pt-2.5 pb-12 text-sm font-medium text-primary-600 outline-none placeholder:text-primary-500 disabled:cursor-not-allowed"
					/>
					<div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1.5 pl-1.5">
						<span className="text-xs text-primary-500">Giữ Space để nói</span>
						<Button
							variant="primary"
							shape="circle"
							size="sm"
							aria-label="Gửi"
							disabled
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
			</div>
		</section>
	);
}
