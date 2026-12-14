import { createServerFn } from "@tanstack/react-start";
import { getBackend } from "./composition.server";

function validateConversationId(conversationId: string): string {
	if (typeof conversationId !== "string" || conversationId.trim() === "") {
		throw new Error("Thiếu mã Cuộc trò chuyện.");
	}
	return conversationId;
}

/** Tạm dừng đồng hồ Ván chơi đang chạy mà không cần gửi tin nhắn chat. */
export const pauseMatchTimerFn = createServerFn({ method: "POST" })
	.validator(validateConversationId)
	.handler(({ data: conversationId }) =>
		getBackend().pauseMatchTimer(conversationId),
	);

/** Tiếp tục chạy đồng hồ Ván chơi đang tạm dừng mà không cần gửi tin nhắn chat. */
export const resumeMatchTimerFn = createServerFn({ method: "POST" })
	.validator(validateConversationId)
	.handler(({ data: conversationId }) =>
		getBackend().resumeMatchTimer(conversationId),
	);
