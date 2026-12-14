# Thiết kế: Bubble câu đang nói trên Sân khấu

**Quy mô:** Thay đổi nhỏ.

## Mục tiêu & Lý do
- **Ý định:** Hiện câu Lan đang nói trực tiếp trên Sân khấu để người chơi đọc ngay khi nghe chưa rõ, chỉ xuất hiện như một trợ giúp trong lúc Lan đang phát tiếng.
- **Mục tiêu:**
  - Hiển thị đúng câu đang được phát âm thanh theo thời gian thực và biến mất ngay khi dứt câu, tắt tiếng (`muted`), hoặc bị ngắt lời.
  - Đặt gọn ở vùng dưới-giữa Sân khấu để đọc thoải mái trên cả desktop lẫn điện thoại mà không che mặt Lan hay đè lên panel / ô nhập liệu.
- **Không làm (Non-goals):** Không thay thế khung chat, không giữ phụ đề sau khi nói xong, không giả lập chạy chữ khi đang tắt tiếng hoặc khi TTS lỗi.
- **Tránh (Anti-goals):** Không hiện lệch câu (câu đang chờ hoặc đang tổng hợp), không lộ ký tự markdown thô, không chặn thao tác chạm/nhấp lên Sân khấu.

## Ràng buộc
- Giữ ngôn ngữ giao diện đồng bộ với `src/styles.css` (`surface-overlay`, bo tròn, font Nunito).
- Tôn trọng bố cục hiện tại của `_stage.tsx` (trên desktop có panel trái và `ChatPanel` phải; trên điện thoại có `MobileHeader` phía trên và thanh nhập liệu phía dưới) và vùng hiển thị đầu của Live2D (`TOP_GAP = 0.06`, `ZOOM = 3` trong `live2d-renderer.ts`).
- Không chặn tương tác (`pointer-events-none`).

## Các hướng đã cân nhắc
1. **Bubble gọn ở vùng dưới-giữa Sân khấu (Đã chọn):** Nằm giữa hai cột panel trên desktop và ngay phía trên thanh nhập liệu trên điện thoại. Giữ toàn bộ phần đầu/biểu cảm của Lan luôn thoáng và đủ chỗ cho câu 2–3 dòng.
2. **Bong bóng có đuôi chỉ đặt cạnh đầu/vai Lan:** Tự nhiên trên màn hình rộng nhưng dễ che mặt Lan hoặc đụng `MobileHeader` / `ChatPanel` trên màn hình hẹp do model zoom sát mép trên.

## Thiết kế chi tiết
- **Tái sử dụng làm sạch văn bản:** Đưa `speakableText` từ `src/server/speech/speakable-text.ts` sang `src/lib/speakable-text.ts` (giữ re-export ở đường dẫn cũ nếu cần cho test/server) để client dùng chung logic lọc markdown với `/api/speak`.
- **Hàng đợi phát (`src/components/stage/speech-queue.ts`):** Callback `play(audio, signal, text)` nhận thêm `text` của câu đang tới lượt phát.
- **Bộ điều khiển giọng (`src/components/stage/anna-voice.tsx`):** `useAnnaVoiceController()` quản lý thêm `speakingText: string | null`. Chỉ gán `speakableText(text)` khi `playVoice(audio)` bắt đầu phát (và chưa bị abort); xóa về `null` khi phát xong (`finally`), khi `silence()`, hoặc khi `muted` được bật.
- **Hiển thị trên Sân khấu (`src/components/stage/stage.tsx` & `src/routes/_stage.tsx`):**
  - Truyền `speakingText` từ `useAnnaVoiceController()` vào `Stage` (hoặc component bubble bên trong `Stage`).
  - Khi `speakingText` khác rỗng, render một khối `surface-overlay` ở vùng dưới-giữa Sân khấu, căn khoảng trống an toàn phía trên thanh nhập liệu trên điện thoại (`max-md`) và lọt gọn giữa panel trái/phải trên desktop (`md+`), có hiệu ứng `animate-fade-in`.
  - Dùng `aria-hidden="true"` hoặc tránh `aria-live` vì nội dung đầy đủ đã được khung chat thông báo, tránh trình đọc màn hình đọc trùng khi câu đang phát.

## Phần dành cho bước triển khai
- Tinh chỉnh khoảng cách cụ thể (`bottom`, `max-w`, `line-clamp` hoặc cuộn/cắt gọn hợp lý nếu câu đặc biệt dài) theo kích thước panel thực tế.
- Kiểm tra trên cả trạng thái đang mở menu điện thoại (`menuView !== null`, khi đó `surface-sheet` phủ phía trên Sân khấu) để bubble không lọt đè lên menu.
- Bổ sung unit test cho tham số `text` trong `speech-queue.test.ts` và kiểm tra các case dừng/tắt tiếng.
