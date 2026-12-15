# Quảng Ngãi Ký: Khám phá di sản - xây dựng cơ ngơi

Quản trò Lan: một nhân vật AI Live2D trò chuyện với người chơi qua chữ hoặc giọng nói, hướng tới vai quản trò cho board game kiểu Cờ Tỷ Phú chơi ngoài đời thật.

## Language

**Nhân vật (Character)**:
Danh tính AI mà người chơi trò chuyện cùng: gồm persona (tính cách, cách nói) và model Live2D thể hiện nó.
_Avoid_: Model (dễ nhầm với model LLM), avatar, bot

**Cuộc trò chuyện (Conversation)**:
Một chuỗi tương tác liên tục giữa **Người chơi** và **Nhân vật**, gồm tin nhắn hoặc lời nói, được lưu lại để mở tiếp về sau.
_Avoid_: Session, phiên, chat

**Trò chuyện trực tiếp (Live talk)**:
Chế độ trò chuyện bằng giọng nói hai chiều liên tục giữa **Người chơi** và **Nhân vật**, trong đó hai bên có thể nghe và nói cùng lúc.
_Avoid_: Voice mode, realtime, gọi điện, chat thoại

**Phiên trực tiếp (Live session)**:
Một lần kết nối liên tục của **Trò chuyện trực tiếp**, thuộc về một **Cuộc trò chuyện** và kết thúc khi **Người chơi** dừng hoặc kết nối bị đóng.
_Avoid_: Cuộc gọi, room, meeting

**Sân khấu (Stage)**:
Vùng màn hình dành cho Nhân vật hiện diện; mọi điều khiển khác nổi quanh nó chứ không chiếm chỗ của nó.
_Avoid_: Canvas, viewport

**Quản trò (Game Master)**:
Vai mà Nhân vật đảm nhận khi điều phối một ván board game: giữ luật, trả lời câu hỏi, thực hiện hành động game.
_Avoid_: Host, MC, dealer

**Ván chơi (Match)**:
Trạng thái và diễn biến của một trận board game gắn với tối đa một **Cuộc trò chuyện**.
_Avoid_: Game session, trận đấu, bàn chơi

**Người chơi (Player)**:
Thành viên tham gia trên bàn cờ của một **Ván chơi**, sở hữu vị trí ô, tiền, nợ, nhà và thẻ riêng.
_Avoid_: User, thí sinh, nhân vật

**Người điều phối (Operator)**:
Người trực tiếp tương tác với **Quản trò** thay mặt cả bàn để tường thuật diễn biến của **Ván chơi**.
_Avoid_: Admin, trọng tài, thư ký
