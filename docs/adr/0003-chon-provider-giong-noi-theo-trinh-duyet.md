# Provider giọng nói do từng trình duyệt chọn, env chỉ là mặc định

Trang Cài đặt cho người chơi chọn provider STT và TTS, lưu trong `localStorage` của trình duyệt và gửi kèm từng request (header `x-stt-provider`, `x-tts-provider`); `STT_PROVIDER` và `TTS_PROVIDER` trong env thành provider mặc định khi trình duyệt chưa chọn. Lưu chung trong database thì đơn giản hơn, nhưng app không có đăng nhập nên ai mở link cũng đổi được provider cho mọi người (và tiêu API key của chủ server).

## Consequences

- Mỗi thiết bị chọn riêng, ví dụ điện thoại dùng Gemini (đọc được MP4 của Safari), laptop dùng ElevenLabs.
- Server dựng mọi provider đã điền đủ env, không chỉ provider mặc định. Chỉ provider mặc định thiếu env mới làm server dừng lúc khởi động.
- Server không tin tên provider từ client: tên lạ hoặc provider chưa cấu hình thì rơi về mặc định, không báo lỗi.
- Nếu sau này có đăng nhập, lựa chọn nên chuyển sang lưu theo tài khoản trong database.
