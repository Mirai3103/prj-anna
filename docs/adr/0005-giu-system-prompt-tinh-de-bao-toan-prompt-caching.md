# Giữ system prompt tĩnh và truyền trạng thái Ván chơi qua tool để bảo toàn prompt caching

Chúng ta không nhúng bản tóm tắt trạng thái **Ván chơi** động vào `system` prompt ở mỗi lượt gọi LLM. Thay vào đó, `system` prompt giữ nguyên hoàn toàn tĩnh, mọi tool cập nhật state trả về kèm bản tóm tắt gọn trạng thái mới nhất trong kết quả tool (được lưu cố định vào lịch sử **Cuộc trò chuyện**), và có thêm tool đọc (`get_game_state`) khi **Quản trò** cần tra cứu toàn bộ trạng thái hiện tại. Lý do: một **Ván chơi** kéo dài 15–30 phút với hàng chục lượt chat; nếu chèn dữ liệu biến đổi liên tục vào `system` prompt sẽ phá vỡ prefix prompt caching ở mọi lượt, làm tăng mạnh độ trễ phản hồi giọng nói và chi phí token.

## Considered Options

- **Chèn snapshot trạng thái vào `system` prompt mỗi lượt**: Quản trò luôn thấy state mới nhất mà không cần gọi tool đọc, nhưng vô hiệu hóa hoàn toàn prompt cache của phần prefix ở mọi lượt.
- **Chèn snapshot tạm thời vào cuối tin nhắn user mới nhất lúc gọi LLM**: giữ được cache cho `system` prompt và các lượt cũ hơn, nhưng vẫn mất cache ở lượt gần nhất và tạo độ lệch giữa dữ liệu lưu trong DB với dữ liệu gửi cho LLM.

## Consequences

- Tiền tố gồm `system` prompt và toàn bộ các lượt lịch sử trước đó giữ bất biến tuyệt đối qua từng lượt, đạt tỷ lệ hit prompt cache tối đa.
- Một số câu hỏi thuần tra cứu (như *"giờ ai đang nhiều nhà nhất?"*) có thể cần thêm 1 bước gọi tool đọc trước khi trả lời; vì vậy `MAX_STEPS_PER_TURN` cần đủ rộng (8 bước) để không bị cắt ngang lượt.
