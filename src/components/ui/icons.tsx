import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps) {
	return (
		<svg
			viewBox="0 0 24 24"
			width="1em"
			height="1em"
			fill="none"
			stroke="currentColor"
			strokeWidth={1.8}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			{...props}
		>
			{children}
		</svg>
	);
}

export function PlusIcon(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M12 5v14M5 12h14" />
		</Icon>
	);
}

export function MicIcon(props: IconProps) {
	return (
		<Icon {...props}>
			<rect x="9" y="3" width="6" height="11" rx="3" />
			<path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
		</Icon>
	);
}

export function SendIcon(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M12 19V5M6 11l6-6 6 6" />
		</Icon>
	);
}

export function ChatIcon(props: IconProps) {
	return (
		<Icon {...props}>
			<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l.9-4.4A8 8 0 1 1 20 12Z" />
		</Icon>
	);
}

export function SidebarIcon(props: IconProps) {
	return (
		<Icon {...props}>
			<rect x="3.5" y="4.5" width="17" height="15" rx="3" />
			<path d="M9.5 4.5v15" />
		</Icon>
	);
}
