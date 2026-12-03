import type { ButtonHTMLAttributes } from "react";
import { cx } from "#/lib/cx";

/*
 * Port of airi's Button / GhostButton (references/airi/packages/ui/src/components/misc).
 * - primary: solid primary action.
 * - secondary: soft tinted action.
 * - ghost: toolbar and low-emphasis action, transparent at rest.
 */
type ButtonVariant = "primary" | "secondary" | "ghost";
type ButtonShape = "rect" | "rounded" | "circle";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
	variant?: ButtonVariant;
	shape?: ButtonShape;
	size?: ButtonSize;
}

const base =
	"inline-flex shrink-0 items-center justify-center gap-2 font-semibold transition-all duration-200 ease-in-out active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";

const variantClasses: Record<ButtonVariant, string> = {
	primary:
		"bg-primary-500/85 text-white backdrop-blur-lg outline-2 outline-offset-0 outline-transparent hover:outline-offset-2 hover:outline-primary-300/75 focus-visible:outline-offset-2 focus-visible:outline-primary-300/75 active:bg-primary-500",
	secondary:
		"bg-primary-200/75 text-primary-900 backdrop-blur-lg outline-2 outline-offset-0 outline-transparent hover:outline-offset-2 hover:outline-primary-300/75 focus-visible:outline-offset-2 focus-visible:outline-primary-300/75 active:bg-primary-200",
	ghost:
		"bg-transparent text-neutral-700 outline-none hover:bg-primary-500/10 hover:text-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-300 active:bg-primary-500/20 active:text-primary-800",
};

const paddingClasses: Record<ButtonSize, string> = {
	sm: "px-3 py-1.5 text-xs",
	md: "px-4 py-2 text-sm",
	lg: "px-5 py-3 text-base",
};

const circleClasses: Record<ButtonSize, string> = {
	sm: "size-8 text-xs",
	md: "size-10 text-sm",
	lg: "size-12 text-base",
};

export function Button({
	variant = "secondary",
	shape = "rect",
	size = "md",
	type = "button",
	className,
	...props
}: ButtonProps) {
	const shapeClasses =
		shape === "circle"
			? `rounded-full ${circleClasses[size]}`
			: `${shape === "rounded" ? "rounded-full" : "rounded-lg"} ${paddingClasses[size]}`;

	return (
		<button
			type={type}
			className={cx(base, variantClasses[variant], shapeClasses, className)}
			{...props}
		/>
	);
}
