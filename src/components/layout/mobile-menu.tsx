import { createContext, useContext } from "react";

/**
 * What the phone menu shows over the Stage: the open Conversation's messages, or the list of
 * Conversations. `null` while it is closed, when a phone shows only the Stage and the composer.
 * Wider screens ignore it and always show both panels.
 */
export type MobileMenuView = "chat" | "history";

export interface MobileMenu {
	view: MobileMenuView | null;
	setView(view: MobileMenuView | null): void;
}

export const MobileMenuContext = createContext<MobileMenu>({
	view: null,
	setView: () => {},
});

export function useMobileMenu(): MobileMenu {
	return useContext(MobileMenuContext);
}

/**
 * Where an open menu's content starts on a phone, below the header and its tabs. Keep it in step
 * with the header in the Stage layout.
 */
export const mobileMenuTop = "top-28";
