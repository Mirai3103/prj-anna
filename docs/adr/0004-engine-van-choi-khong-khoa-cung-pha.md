# Engine Ván chơi tính luật chuẩn xác nhưng không khóa cứng thứ tự pha

Bộ tool của **Quản trò** tự tính chính xác các công thức của **Ván chơi** (đi qua ô 0, tiền thuê, thưởng câu hỏi, mua/bán nhà, vay nợ, tự động phá sản khi nợ vượt 9 tỏi, chuỗi thử thách, cướp câu hỏi và vào Trường học sau 3 mức sai), nhưng không ép một state machine khóa cứng thứ tự lượt hay từng pha, và cung cấp tool điều chỉnh thủ công (`adjust_game_state`). Lý do: board game được chơi trên bàn cờ và bộ thẻ giấy ngoài đời thật, nơi **Người điều phối** thường tung xúc xắc thật rồi tường thuật gộp nhiều hành động trong một câu, hoặc cần sửa nhanh khi nhận diện giọng nói bị nhầm.

## Considered Options

- **State machine khóa cứng pha** (bắt buộc đúng tuần tự tung xúc xắc → di chuyển → trả thuê → chọn độ khó → trả lời → mua nhà → kết lượt): đảm bảo không bao giờ rơi vào trạng thái lệch luật, nhưng gây ma sát nặng khi chơi bàn giấy ngoài đời và buộc Người điều phối phải báo lại cả những bước đã làm trên bàn thật.

## Consequences

- Khi phát hiện hành động bất thường so với luật (ví dụ **Người chơi** đang bị phạt ở Trường học mà lại báo di chuyển tới ô khác), tool trả kèm cảnh báo mềm để **Quản trò** nhắc **Người điều phối** xác nhận thay vì từ chối cứng.
- Không nên "sửa chặt lại" thành state machine chặn cứng bước nếu chưa thay đổi giả định chơi trên bàn cờ vật lý ngoài đời.
