# Trò chuyện trực tiếp dùng GPT-Live-1.1 qua trang riêng, tool do backend Responses chạy

Chúng ta thêm **Trò chuyện trực tiếp** thành một chế độ riêng ở route `/live`, tách khỏi pipeline chat hiện tại (push-to-talk STT → LLM chat completions → TTS). Chế độ này dùng `gpt-live-1.1` qua `/v1/live/sessions` (WebRTC cho browser, sideband WebSocket phía server), uỷ thác suy luận và gọi tool cho backend `gpt-6-luna` qua Responses delegation; server vẫn chạy các tool trong `createAnnaTools` khi nhận `function_call`, gửi `function_call_output` rồi `response.create` để tiếp tục. Lý do: `gpt-live-1.1` chỉ có endpoint Live và không hỗ trợ `/v1/chat/completions` hay `/v1/responses`, nên không thể chỉ thay `LLM_MODEL`; Responses delegation cho phép tái dùng engine và tool của **Quản trò** mà không tự dựng vòng lặp agent.

## Considered Options

- **Thay `LLM_MODEL` trong pipeline chat**: không khả thi vì GPT-Live không phục vụ chat completions/responses; muốn dùng phải viết transport mới và đổi cả vòng đời tin nhắn.
- **Client delegation với agent tự viết**: kiểm soát nhiều hơn nhưng phải tự dựng lại vòng lặp model/tool; Responses delegation đã làm việc đó với `gpt-6-luna`.
- **Gắn chặt vào chat hiện tại (cùng `messages`)**: transcript full-duplex không chia theo lượt như message hiện tại; trộn vào `messages` làm hỏng cách chat đọc/ghi.

## Consequences

- Cần thêm package `openai` (repo chưa có) và cấu hình API key cho GPT-Live; key chỉ nằm ở server.
- Tool call đến từ backend qua `response.event` → `response.output_item.done`, không đến trực tiếp từ model giọng nói; server xử lý event và execute tool, browser chỉ nhận audio, transcript và trạng thái tool card.
- Mỗi **Phiên trực tiếp** tạo một **Cuộc trò chuyện** để dùng chung `conversations`/`matches` và cho tool có `conversationId`; transcript và sự kiện live lưu ở bảng riêng, không ghi vào `messages`.
- Chat hiện tại ở `/` không đổi hành vi; hai mode dùng hai transport khác nhau. GPT-Live không có event kết thúc lượt nói tương đương `response.done`, nên trạng thái đang nói phải theo dõi từ audio player và transcript.
- Chi phí live tính theo thời lượng phiên (active/standby) cộng tiền backend model và tool.
