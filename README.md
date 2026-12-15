# Quảng Ngãi Ký: Khám phá di sản - xây dựng cơ ngơi

Quảng Ngãi Ký: Khám phá di sản - xây dựng cơ ngơi, với Quản trò Lan, một Nhân vật Live2D trò chuyện bằng chữ và giọng nói, hướng tới vai Quản trò cho board game. Spec MVP: issue #1. Thuật ngữ: [GLOSSARY.md](GLOSSARY.md). Quyết định kiến trúc: [docs/adr](docs/adr).

## Chạy

Cần [Bun](https://bun.sh).

```bash
bun install
cp .env.example .env   # rồi điền giá trị
bun run dev            # http://localhost:3000
```

## Lệnh

| Lệnh | Việc |
| --- | --- |
| `bun run dev` | Dev server |
| `bun run build` | Build production (`.output/`) |
| `bun run typecheck` | `tsc --noEmit` cho `src/` và `scripts/` |
| `bun run live2d:fetch` | Tải lại Cubism Core + model mẫu vào `public/live2d/` (tự chạy khi `bun install`) |
| `bun run test` | Vitest (chỉ `src/**/*.test.ts`) |
| `bun run check` | Biome lint + format |

## Live2D

Sân khấu dùng `pixi-live2d-display` (entry `cubism4`) trên `@pixi/*` v6 (ADR-0002). Đừng nâng Pixi.

- `bun install` tự chạy `scripts/fetch-live2d.ts` (postinstall): tải Cubism SDK for Web 5-r.3 (cache ở `.cache/`) rồi chép Cubism Core và model mẫu Hiyori vào `public/live2d/`. Cả hai thư mục bị git ignore. Chạy lại bằng tay: `bun run live2d:fetch`.
- Bản patch airi dùng cho `pixi-live2d-display` nằm ở `patches/`, áp qua `patchedDependencies` của Bun (spec ghi `pnpm patch`, nhưng repo dùng Bun). Chỉ giữ phần `dist/` của patch gốc.
- Đường dẫn model khai báo trong định nghĩa Nhân vật: `src/character/anna.ts`.
- Lip-sync theo âm lượng: Sân khấu nhận một `VoiceLevelSource` bất kỳ (`src/components/stage/lip-sync.ts`). `playVoice()` trong `voice-playback.ts` phát audio qua Web Audio và trả về nguồn đó. `anna-voice.tsx` dùng nó để đọc câu trả lời của Lan.

## Backend và lưu trữ

- Mọi logic server nằm trong `createBackend({ model, tts, db })` (`src/server/backend.ts`). Route `/api/chat` và server function trong `src/server/conversations.functions.ts` chỉ là vỏ mỏng gọi nó. `src/server/composition.server.ts` là nơi duy nhất đọc env. `src/server.ts` dựng Backend ngay khi server khởi động, nên thiếu biến bắt buộc là báo tên từng biến ngay.
- SQLite qua Drizzle + better-sqlite3. Sửa `src/db/schema.ts` rồi `bun run db:generate` để sinh migration vào `drizzle/` (commit thư mục này). App tự chạy migration khi mở database, test dùng cùng migration trên SQLite in-memory.
- LLM: dịch vụ tương thích OpenAI qua `@ai-sdk/openai-compatible`. Không retry tự động; câu trả lời lỗi hoặc đứt giữa chừng không được lưu.
- Giọng nói của Lan: interface `TextToSpeech` và `SpeechToText` (`src/server/speech/`), adapter chọn qua `TTS_PROVIDER` (hiện có `elevenlabs`, `vieneu`) và `STT_PROVIDER` (hiện có `elevenlabs`, `google`, `gemini`, `openai`, `fpt`). Google STT dùng Speech-to-Text v1, chỉ đọc được WebM/Ogg Opus nên push-to-talk trên iPhone/Safari (ghi MP4) báo lỗi. Gemini STT gọi `generateContent` trên model transcribe (chế độ SMART), đọc WebM/Ogg và gửi MP4 của Safari dưới nhãn `audio/m4a` (chưa kiểm trên iPhone thật). OpenAI STT gọi `/v1/audio/transcriptions` với model `gpt-transcribe` (cố định trong code, chỉ cần `OPENAI_STT_API_KEY`), gửi `languages[]=vi`; WebM/Ogg/MP4 gửi kèm đuôi file tương ứng (tên field `languages[]` và MP4 của Safari chưa kiểm bằng key thật). FPT STT gọi gateway `/audio/transcriptions` với model `MAI-Transcribe-1.5` (cố định trong code, chỉ cần `FPT_STT_API_KEY`), gửi `language=vi`; gateway chỉ đọc Ogg nên server chuyển WebM sang Ogg (giữ nguyên Opus) và MP4 sang WAV bằng `ffmpeg` trước khi gửi, vì vậy máy chạy server (và image Docker) cần có `ffmpeg`. `STT_PROVIDER`/`TTS_PROVIDER` chỉ là provider mặc định: nút bánh răng mở `/settings` cho từng trình duyệt chọn provider khác trong số những cái đã điền đủ env (lưu `localStorage`, gửi qua header `x-stt-provider`/`x-tts-provider`, provider lạ hoặc chưa cấu hình thì rơi về mặc định; xem `docs/adr/0003`). Thêm dịch vụ mới: viết một adapter rồi đăng ký vào `TTS_PROVIDERS` hoặc `STT_PROVIDERS` trong composition root, kèm các biến env nó cần. Câu trả lời đã stream xong được gửi lên `/api/speak`; `Backend.speak` lọc markdown rồi mới gọi TTS. TTS lỗi thì chỉ mất tiếng, chữ vẫn hiện. Nút loa trên khung chat tắt tiếng (giữ trong tab, tắt thì không gọi TTS).

## Trò chuyện trực tiếp

- Trang `/live` là chế độ nói chuyện hai chiều liên tục với Lan, tách khỏi chat thường: mic mở trong suốt phiên, không cần giữ nút. Mỗi phiên tạo một **Cuộc trò chuyện** riêng, dùng chung engine **Ván chơi** và bộ tool của **Quản trò**.
- Dùng `gpt-live-1.1` qua `/v1/live/sessions` (WebRTC) và Responses delegation sang `gpt-6-luna`; server giữ sideband để chạy tool và lưu transcript/tool event vào `live_sessions`/`live_events`. Chat thường vẫn dùng `LLM_*` như cũ.
- Cấu hình trong `.env`: `OPENAI_LIVE_API_KEY`, `LIVE_MODEL` (mặc định `gpt-live-1.1`), `LIVE_BACKEND_MODEL` (mặc định `gpt-6-luna`) và `LIVE_VOICE` (mặc định `marin`). Thiếu key thì `/live` báo chưa cấu hình, chat vẫn chạy.
- Chọn giọng GPT-Live trong trang **Cài đặt** (lưu theo trình duyệt); giọng được gửi khi bắt đầu phiên mới, vì GPT-Live cố định giọng cho cả phiên. Danh sách built-in chưa có voice tiếng Việt; chưa có audio xem trước từ OpenAI cho các voice này nên cần bắt đầu phiên để nghe thử.
- Giới hạn MVP: mất kết nối hoặc refresh kết thúc phiên (không resume); bảng voice có sẵn chưa có tiếng Việt nên model được dặn nói tiếng Việt, cần nghe thử bằng key thật. Chi phí phiên tính theo phút active, cộng tiền backend model và tool.

## Giao diện

Tailwind v4. Token (màu Chromatic `primary`/`complementary`, font, bề mặt trong mờ) chuyển từ design system của airi, xem chú thích đầu `src/styles.css`. Chỉ light mode.

## `references/`

Repo tham khảo (airi, Open-LLM-VTuber), chỉ để đọc. Không commit, và bị loại khỏi typecheck, Tailwind, Vitest, Biome và file watcher của Vite.
