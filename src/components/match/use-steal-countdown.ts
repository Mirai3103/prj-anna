import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { playCountdownSound } from "#/components/stage/voice-playback";
import { STEAL_WINDOW_MS } from "#/game/catalog";
import type { ActiveStealState } from "#/game/types";
import {
	activeStealKey,
	type StealCountdownPhase,
	type StealCountdownView,
} from "./steal-countdown";

interface UseStealCountdownOptions {
	conversationId: string | null;
	activeSteal: ActiveStealState | null | undefined;
	/** Đang gửi tin nhắn hoặc đang stream phản hồi từ Lan. */
	isReplying: boolean;
	/** Lan đang đọc câu trả lời qua TTS. */
	isSpeaking: boolean;
	/** Người chơi đang giữ mic, chờ STT, còn bản ghi chờ gửi hoặc đang gõ. */
	isUserBusy: boolean;
	muted: boolean;
	onExpire(input: { stealId?: string }): Promise<void>;
}

interface CountdownState {
	key: string;
	stealId: string | undefined;
	remainingMs: number;
	/** `true` nếu cơ hội cướp đã mở sẵn khi tải/F5 trang: không tự đếm và tự đọc TTS bất ngờ. */
	pausedOnMount: boolean;
	/** Đã từng bắt đầu đếm (sau khi Lan đọc xong lượt mở cướp/cướp sai). */
	started: boolean;
	expiring: boolean;
	error: string | null;
}

const TICK_INTERVAL_MS = 100;

/**
 * Điều phối đồng hồ đếm ngược 5 giây cho cơ hội cướp câu hỏi ở chế độ chat:
 * - Chỉ bắt đầu đếm sau khi Lan đọc xong lượt chấm sai (hoặc ngay lập tức nếu đang tắt tiếng).
 * - Tự đặt lại 5 giây khi người chơi khác cướp sai (`attempt` tăng).
 * - Tự tạm dừng khi người chơi đang nói/gõ/gửi tin nhắn.
 * - Phát tiếng tít nhẹ mỗi giây và âm hết giờ bằng Web Audio API khi không tắt tiếng.
 */
export function useStealCountdown({
	conversationId,
	activeSteal,
	isReplying,
	isSpeaking,
	isUserBusy,
	muted,
	onExpire,
}: UseStealCountdownOptions): StealCountdownView | null {
	const stealKey = activeStealKey(activeSteal);
	const stealId = activeSteal?.id;

	const initialKeyRef = useRef<string | null>(stealKey);
	const expiredKeyRef = useRef<string | null>(null);
	const lastBeepSecondRef = useRef<number | null>(null);
	const mutedRef = useRef(muted);
	mutedRef.current = muted;
	const onExpireRef = useRef(onExpire);
	onExpireRef.current = onExpire;

	const [state, setState] = useState<CountdownState | null>(() => {
		if (!stealKey) return null;
		return {
			key: stealKey,
			stealId,
			remainingMs: STEAL_WINDOW_MS,
			pausedOnMount: true,
			started: false,
			expiring: false,
			error: null,
		};
	});

	// Đồng bộ khi có cơ hội cướp mới, khi reset do cướp sai (`attempt` tăng), hoặc khi đóng cướp.
	useEffect(() => {
		if (!stealKey) {
			expiredKeyRef.current = null;
			lastBeepSecondRef.current = null;
			setState(null);
			return;
		}
		setState((prev) => {
			if (prev?.key === stealKey) return prev;
			expiredKeyRef.current = null;
			lastBeepSecondRef.current = null;
			return {
				key: stealKey,
				stealId,
				remainingMs: STEAL_WINDOW_MS,
				pausedOnMount: stealKey === initialKeyRef.current,
				started: false,
				expiring: false,
				error: null,
			};
		});
	}, [stealKey, stealId]);

	// Ghi nhận Lan đã kết thúc phát câu mở cướp / cướp sai để mở khóa đếm ngược.
	useEffect(() => {
		if (!state || state.pausedOnMount || state.started || state.expiring) {
			return;
		}
		if (isReplying || isSpeaking || isUserBusy) return;
		setState((prev) =>
			prev && prev.key === state.key && !prev.started
				? { ...prev, started: true }
				: prev,
		);
	}, [state, isReplying, isSpeaking, isUserBusy]);

	const triggerExpire = useCallback(
		async (
			targetKey: string,
			targetStealId: string | undefined,
			playSound: boolean,
		) => {
			if (expiredKeyRef.current === targetKey) return;
			expiredKeyRef.current = targetKey;
			setState((prev) =>
				prev && prev.key === targetKey
					? { ...prev, expiring: true, error: null }
					: prev,
			);
			if (playSound && !mutedRef.current) {
				playCountdownSound("expired");
			}
			try {
				await onExpireRef.current({ stealId: targetStealId });
			} catch {
				expiredKeyRef.current = null;
				setState((prev) =>
					prev && prev.key === targetKey
						? {
								...prev,
								expiring: false,
								error: "Không công bố được đáp án lúc này.",
							}
						: prev,
				);
			}
		},
		[],
	);

	const phase: StealCountdownPhase | null = useMemo(() => {
		if (!state || !conversationId) return null;
		if (state.expiring) return "expiring";
		if (state.pausedOnMount || state.error) return "paused";
		if (!state.started) return isUserBusy ? "paused" : "waiting_speech";
		if (isReplying || isSpeaking || isUserBusy || state.remainingMs <= 0) {
			return "paused";
		}
		return "running";
	}, [state, conversationId, isReplying, isSpeaking, isUserBusy]);

	const displaySecond = state ? Math.ceil(state.remainingMs / 1000) : 0;

	// Phát tiếng tít nhẹ khi bước sang từng giây mới trong lúc đang đếm ngược.
	useEffect(() => {
		if (!state || phase !== "running") return;
		if (displaySecond >= 1 && lastBeepSecondRef.current !== displaySecond) {
			lastBeepSecondRef.current = displaySecond;
			if (!mutedRef.current) {
				playCountdownSound("tick");
			}
		}
	}, [state, phase, displaySecond]);

	// Vòng lặp đếm ngược mỗi 100ms để thanh tiến trình mượt và không bị trôi đồng hồ.
	useEffect(() => {
		if (phase !== "running") return;
		const currentKey = stealKey;
		if (!currentKey) return;

		let lastTickAt = Date.now();
		const intervalId = window.setInterval(() => {
			const now = Date.now();
			const delta = Math.max(0, now - lastTickAt);
			lastTickAt = now;
			setState((prev) => {
				if (!prev || prev.key !== currentKey || prev.expiring) return prev;
				return { ...prev, remainingMs: Math.max(0, prev.remainingMs - delta) };
			});
		}, TICK_INTERVAL_MS);

		return () => window.clearInterval(intervalId);
	}, [phase, stealKey]);

	// Chốt hết giờ đúng 1 lần khi `remainingMs` chạm 0.
	useEffect(() => {
		if (
			!state ||
			state.pausedOnMount ||
			state.expiring ||
			state.error ||
			!state.started ||
			state.remainingMs > 0
		) {
			return;
		}
		void triggerExpire(state.key, state.stealId, true);
	}, [state, triggerExpire]);

	const skip = useCallback(() => {
		if (!state || state.expiring) return;
		void triggerExpire(state.key, state.stealId, false);
	}, [state, triggerExpire]);

	return useMemo(() => {
		if (!state || !phase || !conversationId) return null;
		return {
			conversationId,
			stealKey: state.key,
			remainingMs: state.remainingMs,
			totalMs: STEAL_WINDOW_MS,
			phase,
			error: state.error,
			skip,
		};
	}, [state, phase, conversationId, skip]);
}
