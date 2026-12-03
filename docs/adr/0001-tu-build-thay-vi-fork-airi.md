# Tự build bản tối giản thay vì fork airi

Chúng ta tự viết một app TanStack Start + React tối giản (Live2D, khung chat, mic push-to-talk, toàn bộ dịch vụ cloud) và chỉ tham khảo code/design system của airi (MIT) khi cần, thay vì fork airi hoặc Open-LLM-VTuber. airi là monorepo Vue rất lớn (~86 package) và còn commit liên tục nên fork khó giữ đồng bộ; MCP của nó chỉ chạy trên bản Electron. Open-LLM-VTuber là Python và frontend có license hạn chế thương mại. Cả hai đều mang nhiều tính năng MVP không cần (model local, VRM, plugin, desktop pet).

## Consequences

- Phải tự làm lại những thứ airi có sẵn: render Live2D, lip-sync, ghi âm, gọi STT/TTS.
- Design system của airi (UnoCSS, palette Chromatic theo hue) được bắt chước, không import trực tiếp vì là component Vue.
- Nghiên cứu nền: `docs/research/vtuber-reference-comparison.md`.
