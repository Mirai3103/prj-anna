import { createServerFn } from "@tanstack/react-start";
import { getBackend } from "./composition.server";

function validateConversationId(conversationId: string): string {
	if (typeof conversationId !== "string" || conversationId.trim() === "") {
		throw new Error("Thiếu mã Cuộc trò chuyện.");
	}
	return conversationId;
}

/** Tạm dừng đồng hồ Ván chơi đang chạy mà không cần gửi tin nhắn. */
export const pauseMatchTimerFn = createServerFn({ method: "POST" })
	.validator(validateConversationId)
	.handler(({ data: conversationId }) =>
		getBackend().pauseMatchTimer(conversationId),
	);

/** Tiếp tục chạy đồng hồ Ván chơi đang tạm dừng mà không cần gửi tin nhắn. */
export const resumeMatchTimerFn = createServerFn({ method: "POST" })
	.validator(validateConversationId)
	.handler(({ data: conversationId }) =>
		getBackend().resumeMatchTimer(conversationId),
	);

/**
 * Đóng cơ hội cướp câu hỏi khi hết 5 giây hoặc khi cả bàn chọn bỏ qua.
 * Tắt `strict.output` vì kết quả chứa `AnnaUIMessage` (cùng quy ước với `getConversationFn`).
 */
export const expireStealFn = createServerFn({
	method: "POST",
	strict: { output: false },
})
	.validator((data: { conversationId: string; stealId?: string }) => {
		if (!data || typeof data !== "object") {
			throw new Error("Thiếu dữ liệu đóng cướp câu hỏi.");
		}
		const conversationId = validateConversationId(data.conversationId);
		const stealId =
			typeof data.stealId === "string" && data.stealId.trim() !== ""
				? data.stealId.trim()
				: undefined;
		return { conversationId, stealId };
	})
	.handler(({ data }) =>
		getBackend().expireSteal(data.conversationId, data.stealId),
	);
