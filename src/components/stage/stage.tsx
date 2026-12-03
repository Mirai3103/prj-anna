import { cx } from "#/lib/cx";

/**
 * Sân khấu: the full-screen area where the Character stands. Every other control floats over it.
 * Placeholder until the Live2D renderer lands (ADR-0002).
 */
export function Stage({ className }: { className?: string }) {
	return (
		<section
			aria-label="Sân khấu"
			className={cx(
				"flex items-center justify-center overflow-hidden",
				"bg-[radial-gradient(60%_70%_at_50%_45%,var(--color-primary-50),white_70%),linear-gradient(160deg,var(--color-primary-100),var(--color-complementary-50))] bg-blend-multiply",
				className,
			)}
		>
			<div className="flex animate-fade-in flex-col items-center gap-3 text-center">
				<div className="h-72 w-40 rounded-full bg-primary-200/40" />
				<p className="text-sm font-medium text-primary-700/70">
					Anna sẽ đứng ở đây
				</p>
			</div>
		</section>
	);
}
