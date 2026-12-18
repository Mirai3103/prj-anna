import { createContext, useContext } from "react";
import type { ActiveStealState } from "#/game/types";

export type StealCountdownPhase =
	| "waiting_speech"
	| "running"
	| "paused"
	| "expiring";

export interface StealCountdownView {
	conversationId: string;
	stealKey: string;
	remainingMs: number;
	totalMs: number;
	phase: StealCountdownPhase;
	error: string | null;
	skip(): void;
}

interface StealCountdownContextValue {
	view: StealCountdownView | null;
	setView(view: StealCountdownView | null): void;
}

export const StealCountdownContext =
	createContext<StealCountdownContextValue | null>(null);

/** Khóa duy nhất cho mỗi lượt đếm ngược cướp câu hỏi; tăng `attempt` khi cướp sai sẽ tạo khóa mới. */
export function activeStealKey(
	steal: ActiveStealState | null | undefined,
): string | null {
	if (!steal || steal.status !== "open") return null;
	const base =
		steal.id ?? `${steal.tile}-${steal.difficulty}-${steal.originalPlayer}`;
	return `${base}:${steal.attempt ?? 1}`;
}

export function useStealCountdownView(
	conversationId: string,
): StealCountdownView | null {
	const ctx = useContext(StealCountdownContext);
	if (!ctx?.view || ctx.view.conversationId !== conversationId) return null;
	return ctx.view;
}

export function useStealCountdownReporter():
	| ((view: StealCountdownView | null) => void)
	| null {
	return useContext(StealCountdownContext)?.setView ?? null;
}
