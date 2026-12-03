# So sánh hai reference cho AI quản trò Live2D: Open-LLM-VTuber và AIRI

> **Mục đích:** làm đầu vào cho buổi design interview. Tài liệu này **không** đưa ra quyết định cuối cùng.
> **Bài toán:** một nhân vật ảo Live2D làm quản trò cho board game kiểu Cờ Tỷ Phú chơi ngoài đời thật. Người chơi nói chuyện với quản trò qua micro bằng tiếng Việt. Quản trò phải nhớ và lưu trạng thái ván, trả lời câu hỏi luật, và điều khiển ván chơi qua tool call. Logic game dự kiến đóng gói thành MCP server.
> **Ngày khảo sát:** 2026-12-03.

## Quy ước trích dẫn và độ tin cậy

- **`OLV:`** là đường dẫn tương đối trong `references/Open-LLM-VTuber/`, checkout tại commit `992309c` (v1.2.1, commit cuối ngày 2026-05-15).
- **`OLV-Web:`** là repo frontend riêng `Open-LLM-VTuber/Open-LLM-VTuber-Web`.
  - Trong bản clone, submodule `frontend/` **chưa được init** (thư mục rỗng).
  - Mình đọc repo này trên GitHub ở nhánh `main`: commit `d176e7d`, ngày 2025-09-05.
  - Submodule thì pin commit `06a659b` trên nhánh `build` (`OLV:.gitmodules`), nên **có thể lệch** so với `main`.
- **`AIRI:`** là đường dẫn tương đối trong `references/airi/`, checkout tại commit `f38a671` (v0.15.4, commit ngày 2026-12-03).
- Số sau dấu `:` là số dòng.
- "**unverified**" nghĩa là chưa kiểm chứng được từ nguồn sơ cấp.
- Một số claim quan trọng đã được đối chiếu lại trực tiếp với source:
  - OLV chỉ dùng MCP qua stdio.
  - Vòng lặp tool của OLV là `while True`.
  - `mem0_llm.py` rỗng.
  - Policy `router-only` của AIRI.
  - Model Sherpaw tiếng Việt của AIRI.
  - Hàm `resolveTranscriptionProviderOptions` của AIRI.
  - Điều kiện barge-in của AIRI.

---

## Bảng so sánh tổng quan

| Trục | Open-LLM-VTuber (OLV) | AIRI |
|---|---|---|
| Ngôn ngữ / runtime | Backend Python 3.10–3.12 + FastAPI/uvicorn. Frontend React + Electron nằm ở repo riêng. | TypeScript monorepo (Vue 3 + Vite + Pinia). Chạy được dạng web, desktop Electron và mobile Capacitor. |
| Kích thước | Khoảng 107 file `.py`, khoảng 15.7k dòng trong `src/`. Có 913 commit. | Khoảng 86 package manifest, 3830 file `.ts` và 978 file `.vue`. Có 5218 commit. |
| Mức hoạt động | Commit backend cuối: 2026-05-15. Frontend `main` cuối: 2025-09-05. | Commit cuối: 2026-12-03, rất active. |
| License code | Backend: MIT. Frontend: **"Open-LLM-VTuber License 1.0"** (Apache 2.0 cộng thêm điều kiện hạn chế thương mại). | MIT |
| Render Live2D | Cubism SDK for Web (Core + Framework) nhúng trong frontend. | `pixi-live2d-display/cubism4`. Cubism Core 5-r.3 được tải về lúc build. Hỗ trợ thêm VRM, MMD, Spine. |
| Lip-sync | Theo âm lượng (RMS mỗi 20 ms do backend tính). | wLipSync: phân tích nguyên âm AEIOU trong AudioWorklet. |
| Đổi model | Chép thư mục vào `live2d-models/` rồi khai báo trong `model_dict.json`. | Upload file `.zip` / `.vrm` trên UI, lưu vào IndexedDB. |
| STT dùng được cho tiếng Việt | faster-whisper, whisper.cpp hoặc Groq Whisper (đặt `vi`); Azure (`vi-VN`). STT mặc định là sherpa SenseVoice, **không** hỗ trợ vi. | OpenAI `gpt-4o-transcribe`/`whisper-1` hoặc server tương thích OpenAI (gửi `language: 'vi'`); Sherpaw zipformer-multilingual có `vi` và chạy local. |
| TTS dùng được cho tiếng Việt | Edge TTS (miễn phí, chỉ cần đổi voice), Azure, Cartesia (`vi`), ElevenLabs. | Azure/Microsoft (qua unspeech), ElevenLabs (flash/turbo v2.5), MiniMax. **Không có Edge TTS.** |
| VAD / barge-in | VAD Silero chạy trên frontend (`@ricky0123/vad-web`). Interrupt cắt lịch sử tại đoạn người dùng thực sự đã nghe. | Silero chạy trong Web Worker. Barge-in tự động chỉ khi thiết bị có echo cancellation. Có always-on, push-to-talk và wake-word. |
| LLM | Họ OpenAI-compatible, Ollama, Claude (SDK Anthropic), llama.cpp, Letta, Hume. | Rất nhiều provider qua xsai: OpenAI, Anthropic, Ollama, OpenRouter, Gemini… |
| Tool calling | Có vòng lặp tool native cho cả định dạng OpenAI và Claude, **không giới hạn số vòng**. | `core-agent` chạy tối đa 30 vòng mặc định (`maxSteps`). |
| MCP | **stdio** qua `mcp_servers.json`. Bật theo từng nhân vật. Không cần sửa code. | Chỉ có trên **bản desktop Electron**, qua stdio hoặc Streamable HTTP. Server bên ngoài **mặc định ở chế độ `router-only`**, nên cần patch để model thấy tool trực tiếp. Bản web không có MCP. |
| Lưu lịch sử | Mỗi phiên là một file JSON, chỉ lưu text user/AI. **Không lưu tool call.** | IndexedDB phía trình duyệt. Có memory dạng fact do model tự ghi (key/description/body). |
| Trạng thái có cấu trúc | Không có | Không có store cho game. Có `context:update` (`replace-self`) để đẩy snapshot trạng thái từ module ngoài. |
| Persona | `persona_prompt` trong YAML, cộng các prompt util. Có thể đổi nhân vật bằng file trong `characters/`. | Character card chuẩn CCv3 ("AIRI card"). Persona mặc định đã có bản dịch tiếng Việt. |
| Chủ động lên tiếng | `ai-speak-signal` theo timer rảnh (frontend). Có thể đẩy `text-input` từ tiến trình ngoài qua `/proxy-ws`. | `spark:notify` từ module ngoài để nhân vật phản ứng và **nói**. Có thêm notice và automation. |
| Nhiều người nói | Không có diarization, chỉ một `human_name`. | Không gắn được người nói cho mic local. Voiceprint chỉ để trace. |
| UI tiếng Việt | Không có | Có locale `vi` (khoảng 3564 trên 4991 dòng so với `en`). |

---

## 1. Live2D

### Open-LLM-VTuber

- **Kiến trúc frontend:**
  - Frontend là git submodule trỏ tới `Open-LLM-VTuber-Web`, nhánh `build` (`OLV:.gitmodules:1-4`; `OLV:CLAUDE.md:115`).
  - Backend chỉ mount thư mục `frontend` làm static HTML (`OLV:src/open_llm_vtuber/server.py:144-148`).
  - `run_server.py` tự chạy `git submodule update --init` nếu thiếu `frontend/index.html` (`OLV:run_server.py:50-106`).
- **Công nghệ frontend** (đọc trên GitHub, nhánh `main`):
  - Electron + React + TypeScript, dùng electron-vite và Chakra UI (`OLV-Web:package.json`).
  - Cubism SDK for Web nhúng thẳng vào source: `src/renderer/WebSDK/Core/live2dcubismcore.min.js` (proprietary, kèm `Core/LICENSE.md`) và `src/renderer/WebSDK/Framework/src/*.ts` (cây file của repo `OLV-Web`, nhánh `main`).
- **Định dạng model:** Cubism 3 trở lên (`.model3.json`, `.moc3`).
  - Ví dụ: `OLV:live2d-models/mao_pro/runtime/mao_pro.model3.json:2`.
  - Mao Pro dùng tính năng của Cubism 5.0 (`OLV:live2d-models/mao_pro/ReadMe.txt:65`).
- **Cấu trúc `model_dict.json`** (`OLV:model_dict.json:2-30`):
  - Mỗi entry gồm `name`, `url`, `kScale`, offset, `idleMotionGroupName`, `emotionMap` và `tapMotions`.
  - Ví dụ `emotionMap`: `{"neutral":0,"anger":2,"joy":3,...}`.
- **Cơ chế biểu cảm:**
  1. Các key của `emotionMap` được chèn vào `prompts/utils/live2d_expression_prompt.txt` để LLM chèn tag kiểu `[joy]` vào câu trả lời (`OLV:src/open_llm_vtuber/live2d_model.py:48-51`; `OLV:src/open_llm_vtuber/service_context.py:457-460`).
  2. Khi stream, tag được tách ra thành `actions.expressions` (`OLV:src/open_llm_vtuber/agent/transformers.py:58-88`; `OLV:live2d_model.py:146-172`).
  3. Tag bị xóa khỏi text trước khi hiển thị và đọc TTS (`OLV:live2d_model.py:174-194`).
- **Lip-sync theo âm lượng:**
  - Backend gửi WAV dạng base64 kèm mảng `volumes`, là RMS của từng đoạn 20 ms đã chuẩn hóa (`OLV:src/open_llm_vtuber/utils/stream_audio.py:8-24,27-80`).
  - Không có dữ liệu phoneme/viseme.
- **Đổi model riêng:**
  1. Đặt model vào `live2d-models/<name>/<name>.model3.json` (`OLV:src/open_llm_vtuber/routes.py:96-139`).
  2. Thêm entry vào `model_dict.json`.
  3. Đặt `character_config.live2d_model_name` (`OLV:config_templates/conf.default.yaml:32`).

### AIRI

- **Render:**
  - Package `packages/stage-ui-live2d` dùng `pixi-live2d-display` ^0.4.0 (bản Cubism 4, có patch riêng) trên các package `@pixi/*` (`AIRI:packages/stage-ui-live2d/package.json:47-77`; `AIRI:pnpm-workspace.yaml:77,405`).
  - Import từ `pixi-live2d-display/cubism4` (`AIRI:packages/stage-ui-live2d/src/components/scenes/live2d/Model.vue:25`).
- **Cubism Core** không commit vào repo. Plugin Vite `DownloadLive2DSDK()` tải nó về lúc dev/build (`AIRI:apps/stage-web/vite.config.ts:34,403`). Sau đó Core được load bằng thẻ script `CubismSdkForWeb-5-r.3/Core/live2dcubismcore.min.js` (`AIRI:apps/stage-web/index.html:88`).
- **Các định dạng hỗ trợ** (`AIRI:packages/stage-ui/src/stores/display-models.ts:16-25`):
  - Live2D (zip hoặc thư mục)
  - VRM (dùng `@pixiv/three-vrm`, `AIRI:packages/stage-ui-three/package.json:30-38`)
  - MMD, Spine, Tachie
  - Đọc được Cubism 2 (`.moc`) hay không: **unverified**.
- **Biểu cảm và motion:**
  - LLM chèn token `<|ACT {"expression":...}|>` / `<|ACT {"motion":...}|>`.
  - Prompt mô tả các token này được sinh từ danh sách expression/motion thật của model (`AIRI:packages/stage-ui/src/constants/prompts/live2d-act.ts:12-45`) và nối vào system prompt (`AIRI:packages/stage-ui/src/stores/modules/airi-card.ts:140-159`).
- **Lip-sync bằng wLipSync:**
  - Phân tích nguyên âm AEIOUS trong AudioWorklet, map sang `ParamMouthOpenY`/`ParamMouthForm` (`AIRI:packages/model-driver-lipsync/README.md:5-12`; `AIRI:packages/model-driver-lipsync/src/live2d/index.ts:65-80`; `AIRI:packages/stage-ui-live2d/src/components/scenes/live2d/Model.vue:551-552`).
  - Kết quả tự nhiên hơn cách chỉ dựa vào âm lượng, và không phụ thuộc ngôn ngữ.
- **Đổi model:**
  - Dùng dialog import trên UI: `.zip` cho Live2D, `.vrm` cho VRM (`AIRI:packages/stage-ui/src/components/scenarios/dialogs/model-selector/model-import-menu.vue:156-160`).
  - File được lưu vào IndexedDB (`AIRI:packages/stage-ui/src/stores/display-models.ts:224-249`).
  - Zip loader tự dựng model settings nếu zip thiếu `.model3.json` (`AIRI:packages/stage-ui-live2d/src/utils/live2d-zip-loader.ts:178-214`).

### Ràng buộc license Live2D (áp dụng cho cả hai)

- **Cubism Core là phần mềm proprietary.** License là "Live2D Proprietary Software License Agreement" (https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html).
  - **Miễn license phát hành:** "General User" và "Small-Scale Enterprise" có doanh thu năm gần nhất **dưới 10 triệu yên** được miễn (§1.21, §1.22, §2.2).
  - **Phân phối lại:** chỉ được phân phối lại phần Redistributable Code, giữ "as is". Cấm reverse engineering và cấm sửa (§5, §6.1, §6.4).
  - **Doanh nghiệp lớn hơn:** cần ký "SDK Release License" **trước khi phát hành ít nhất 1 tháng** (https://www.live2d.com/en/sdk/license/).
  - **Expandable Applications** (ví dụ phần mềm tracking cho VTuber) cần review riêng (cùng URL trên).
- **OLV** nhúng Cubism Core trực tiếp trong source frontend (`OLV-Web:src/renderer/WebSDK/Core/`).
- **AIRI** tải Cubism Core lúc build và không ghi chú gì về license Live2D trong repo (grep không có kết quả, **unverified** ngoài điểm này).
- **Model mẫu (Mao, Shizuku trong OLV)** là "Live2D Original Characters":
  - Chỉ dùng thương mại tự do được khi doanh thu dưới 10 triệu yên (`OLV:LICENSE-Live2D.md:208-247`).
  - Bắt buộc ghi copyright notice (`OLV:LICENSE-Live2D.md:55-72`).
  - Shizuku không được đổi tên hay đổi thiết lập (`OLV:LICENSE-Live2D.md:30-32`).
  - `OLV:LICENSE:23` loại các model mẫu này ra khỏi phạm vi MIT.
  - Với quản trò riêng, nên dùng model tự đặt làm.

---

## 2. Voice loop (STT / TTS / VAD) và tiếng Việt

### Open-LLM-VTuber

**STT: có 7 provider** (`OLV:src/open_llm_vtuber/asr/asr_factory.py:8-62`; `OLV:config_templates/conf.default.yaml:175`)

| Provider | Tiếng Việt | Nguồn |
|---|---|---|
| `sherpa_onnx_asr` (**mặc định**) dùng model SenseVoice | Không. Model zh/en/ja/ko/yue. Muốn có vi phải đổi sang `model_type: whisper` hoặc dùng model vi khác (**unverified**). | `OLV:src/open_llm_vtuber/asr/sherpa_onnx_asr.py:165-193`; `conf.default.yaml:225,248-256` |
| `faster_whisper` (`large-v3-turbo`) | Có, nếu đặt `language: 'vi'`. Whisper có `"vi"` trong tokenizer (https://github.com/openai/whisper/blob/main/whisper/tokenizer.py, dòng 30). | `OLV:src/open_llm_vtuber/asr/faster_whisper_asr.py:34,42`; `conf.default.yaml:185-187` |
| `whisper_cpp` | Có (`language` có thể là `auto` hoặc `vi`) | `conf.default.yaml:198` |
| `groq_whisper_asr` | Có (`lang`) | `OLV:src/open_llm_vtuber/asr/groq_whisper_asr.py:13-17,52`; `conf.default.yaml:271` |
| `whisper` (OpenAI API) | Chỉ auto-detect, **không có tham số language** | `OLV:src/open_llm_vtuber/asr/openai_whisper_asr.py:7-27` |
| `azure_asr` | Có: thêm `vi-VN` vào `languages`. Azure hỗ trợ STT cho `vi-VN` (https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support). | `OLV:src/open_llm_vtuber/asr/azure_asr.py:19,37-40`; `conf.default.yaml:181` |
| `fun_asr` (SenseVoiceSmall) | Không | `conf.default.yaml:219` |

**Lưu ý về STT:**
- ASR **không streaming**: transcribe cả câu sau khi nhận `mic-audio-end` (`OLV:src/open_llm_vtuber/conversations/conversation_utils.py:146-158`).
- `faster-whisper`, `openai-whisper`, `pywhispercpp` và `funasr` không nằm trong dependency mặc định (`OLV:pyproject.toml:7-43`).

**TTS: khoảng 20 provider** (`OLV:src/open_llm_vtuber/tts/tts_factory.py:8-201`)

- **`edge_tts` (mặc định):**
  - Voice mặc định là `en-US-AvaMultilingualNeural` và chỉ có tham số `voice` (`OLV:config_templates/conf.default.yaml:292-295`; `OLV:src/open_llm_vtuber/tts/edge_tts.py:17,43-44`).
  - Bản Azure có voice `vi-VN-HoaiMyNeural` (nữ) và `vi-VN-NamMinhNeural` (nam) (https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support?tabs=tts).
  - Edge read-aloud có cùng tên voice đó không thì **unverified**. Cách kiểm tra theo repo hướng dẫn: `edge-tts --list-voices` (`conf.default.yaml:294`).
  - Cần internet (`edge_tts.py:47`).
- **`azure_tts`:** có `voice`, `pitch`, `rate` (`conf.default.yaml:282-287`).
- **`cartesia_tts`:** kiểu `CartesiaLanguages` có `"vi"` (`OLV:src/open_llm_vtuber/config_manager/tts.py:37`). Đây là **chỗ duy nhất trong repo OLV nhắc tới tiếng Việt** (grep `vi-VN|vietnam|"vi"|Việt`).
- **ElevenLabs** (`eleven_multilingual_v2`), **OpenAI-compatible TTS**, **piper** và **sherpa-onnx** (nhận model `.onnx` tùy ý): khả năng tiếng Việt **unverified** trong repo.

**Xử lý text tiếng Việt:**
- `pysbd` không hỗ trợ `vi`, nên OLV fallback sang tách câu bằng regex `. ! ?` (`OLV:src/open_llm_vtuber/utils/sentence_divider.py:30,49-73,213-256`).
- Ký tự tiếng Việt dựng sẵn vẫn giữ nguyên qua bước NFKC (`OLV:src/open_llm_vtuber/utils/tts_preprocessor.py:83-105`).
- `speakable_prompt.txt` chỉ chuẩn hóa số/ngày theo tiếng Anh (`OLV:prompts/utils/speakable_prompt.txt:1-13`).

**VAD:**
- **Mặc định chạy ở frontend:**
  - Dùng `MicVAD` từ `@ricky0123/vad-web` (`OLV-Web:src/renderer/src/context/vad-context.tsx:6,82-89`, với `positiveSpeechThreshold: 50`, `redemptionFrames: 35`).
  - Frontend stream `mic-audio-data` lên backend, rồi gửi `mic-audio-end` (`OLV:src/open_llm_vtuber/websocket_handler.py:478-487`).
- **Tùy chọn chạy ở backend:**
  - Silero (`vad_config.vad_model: null` theo mặc định), nhận `raw-audio-data` (`OLV:config_templates/conf.default.yaml:457-467`; `OLV:websocket_handler.py:489-511`).

**Interrupt (barge-in):**
1. Client gửi `interrupt-signal` kèm phần câu trả lời người dùng đã nghe.
2. Backend hủy task đang chạy.
3. Lịch sử bị cắt còn `heard_response + "..."`, và thêm `[Interrupted by user]` (`OLV:websocket_handler.py:369-392`; `OLV:src/open_llm_vtuber/conversations/conversation_handler.py:112-143`; `OLV:src/open_llm_vtuber/agent/agents/basic_memory_agent.py:195-223`).

**Latency:**
- TTS chạy theo từng câu, song song nhưng phát đúng thứ tự (`OLV:src/open_llm_vtuber/conversations/tts_manager.py:16-29,79-111`).
- `faster_first_response` cắt câu đầu tiên tại dấu phẩy để nói sớm hơn (`conf.default.yaml:62-64`).
- Không stream audio bên trong một câu (`OLV:utils/stream_audio.py:62-70`).
- Backend chờ `frontend-playback-complete` **không có timeout** (`OLV:conversation_utils.py:162-174`).

### AIRI

**STT** (`AIRI:packages/provider-inference/src/providers/...`)

| Provider | Tiếng Việt | Nguồn |
|---|---|---|
| OpenAI transcription (`gpt-4o-transcribe`, `gpt-4o-mini-transcribe`, `whisper-1`, `gpt-4o-transcribe-diarize`) và OpenAI-compatible (dùng được với server faster-whisper tự host) | Có. Gửi `language` lấy từ config, hoặc từ prefix locale UI (UI ở `vi` thì gửi `language: 'vi'`). | `cloud/openai-audio/index.ts:161-174,231-268`; `AIRI:packages/stage-ui/src/stores/modules/hearing.ts:256-279` |
| Sherpaw (sherpa-onnx WASM, local, streaming), model `zipformer-multilingual` | Có, `supportedLanguages` gồm `vi`. Đây là **STT local duy nhất có vi**. | `local/sherpaw-transcription/models.ts:50-59` |
| Browser Web Speech API | Có field `language` (mặc định `en-US`). Danh sách preset không có `vi-VN`. Nhập tự do được hay không: **unverified**. | `local/browser-web-speech-api/index.ts:6-11`; `AIRI:packages/stage-pages/src/pages/settings/providers/transcription/browser-web-speech-api.vue:71-84` |
| Aliyun NLS, Apple Speech, app-local (candle, chỉ desktop), AIRI official | **unverified** cho vi | `AIRI:packages/stage-ui/src/libs/providers/providers/index.ts:5-13` |

**TTS:**
- **Microsoft/Azure** qua proxy `unspeech`, base URL mặc định `https://unspeech.hyp3r.link/v1/`, có liệt kê voice theo ngôn ngữ (`cloud/unspeech/index.ts:23-26,152-180`). Tên voice vi cụ thể lấy từ catalog lúc chạy (**unverified**).
- **ElevenLabs** có `language_id: 'vi'` trên model flash/turbo v2.5 (`cloud/elevenlabs/list-models.ts:141,281-291`).
- **MiniMax** có `vietnamese` (`cloud/minimax-speech/index.ts:43`).
- **OpenAI TTS** khai báo voice với `languages: []`, nên chất lượng tiếng Việt **unverified** (`cloud/openai-audio/index.ts:139-159`).
- **Kokoro local** không hỗ trợ vi (`kokoro-local/index.ts:19-29`).
- **Không có provider Edge TTS** (grep `edge[-_ ]?tts` trong `packages`/`apps` không có kết quả).

**Lưu ý về đọc số và tiền:** bộ đọc toán học, đơn vị và tiền "$" chỉ có zh/en/ja/ko. Các ngôn ngữ khác rơi về từ tiếng Anh (`AIRI:packages/core-agent/README.md:365-366,387-388`). Với game kiểu Cờ Tỷ Phú, "$200" có thể bị đọc bằng tiếng Anh (**unverified** hành vi thực tế).

**VAD:**
- Silero chạy qua transformers.js trong Web Worker (`AIRI:packages/stage-ui/src/workers/vad/silero-vad-model.ts:18`).
- Ngưỡng 0.52, cần 1200 ms im lặng (`AIRI:packages/stage-ui/src/stores/ai/models/vad.ts:29-32`).

**Chế độ nghe:**
- `always-on` (mặc định), `push-to-talk` và `wake-word` (`AIRI:packages/stage-ui/src/stores/modules/hearing.ts:282-289,342`; `AIRI:packages/stage-ui/README.md:136-170`).
- Push-to-talk: desktop dùng phím tắt global, web dùng phím Space.
- Wake-word dùng KWS kiểu pinyin, nghiêng về tiếng Trung (`AIRI:packages/stage-ui/README.md:181-187`).

**Barge-in:**
- Chỉ tự động khi thiết bị báo có echo cancellation. Nếu không, hệ thống chờ phát xong (`AIRI:packages/stage-ui/src/stores/voice.ts:613-614`).
- Interrupt hủy cả generation, synth và playback (`AIRI:packages/core-agent/README.md:391`).

**Latency:**
- **End judge bằng LLM** (bật mặc định) cộng thêm 3 s im lặng (`AIRI:packages/stage-ui/src/stores/voice.ts:54`; `AIRI:packages/stage-ui/README.md:122`).
- **"Rephrase"** (thêm một lượt LLM cho mỗi transcript) bật mặc định, timeout 10 s (`AIRI:hearing.ts:347-349`).
- Cả hai cơ chế trên thêm lượt gọi LLM nên làm chậm phản hồi. Nên cân nhắc tắt cho quản trò.
- TTS bắt đầu sau câu đầu tiên nhờ `MarkdownSegmenter` (`AIRI:packages/core-agent/README.md:361-363`).
- Chưa có realtime speech-to-speech (`AIRI:packages/core-agent/README.md:111`).

---

## 3. LLM, tool calling và MCP

### Open-LLM-VTuber

**LLM provider** (`OLV:src/open_llm_vtuber/agent/stateless_llm_factory.py:25-78`):
- Họ OpenAI-compatible: openai, gemini, deepseek, groq, mistral, zhipu, lmstudio.
- `ollama_llm` (mặc định, chạy `qwen2.5:latest`).
- `claude_llm` qua SDK Anthropic.
- `llama_cpp_llm`.

**Agent** (`OLV:src/open_llm_vtuber/agent/agent_factory.py:39-132`):
- `basic_memory_agent` là agent **duy nhất hỗ trợ MCP**.
- Ngoài ra có `letta_agent` và `hume_ai_agent`.
- `mem0_agent` **bị hỏng**: `OLV:src/open_llm_vtuber/agent/agents/mem0_llm.py` dài 0 byte.

**MCP ("mcpp"):**
- **Config:**
  - `mcp_servers.json` ở thư mục chạy (`OLV:src/open_llm_vtuber/mcpp/server_registry.py:13,19-33`).
  - Mỗi server có `command`, `args`, và tùy chọn `env`, `cwd`, `timeout` (`server_registry.py:55-91`).
  - File mẫu khai báo server `time` (`uvx mcp-server-time --local-timezone=Asia/Shanghai`) và `ddg-search` (`OLV:mcp_servers.json:1-12`).
- **Transport:** **chỉ stdio** (`from mcp.client.stdio import stdio_client`, `OLV:src/open_llm_vtuber/mcpp/mcp_client.py:8-10,59-72`). Không có SSE hay Streamable HTTP. Timeout mặc định 30 s (`mcp_client.py:14`).
- **Bật theo nhân vật:** đặt `agent_settings.basic_memory_agent.use_mcpp: True` và `mcp_enabled_servers: [...]` (`OLV:config_templates/conf.default.yaml:67-70`). File YAML trong `characters/` có thể override.
- **Chuyển schema tool** (`OLV:src/open_llm_vtuber/mcpp/tool_adapter.py:162-212`):
  - Tool được chuyển sang cả hai định dạng OpenAI `function` và Claude `input_schema`.
  - **Bên OpenAI, schema bị làm phẳng:** mỗi property chỉ giữ `type`, `description`, `enum`, `items` (`tool_adapter.py:163-187`). Tham số tool nên phẳng và dùng kiểu nguyên thủy.
  - Tool được key theo tên trần, nên trùng tên giữa các server sẽ ghi đè nhau (`tool_adapter.py:56`).
- **Vòng lặp tool:**
  - Nhánh Claude (`OLV:src/open_llm_vtuber/agent/agents/basic_memory_agent.py:290-401`) gửi kết quả dạng `tool_result`.
  - Nhánh OpenAI (`basic_memory_agent.py:403-579`) gửi kết quả dạng `role: tool`.
  - Cả hai là `while True` **không có giới hạn số vòng** (`basic_memory_agent.py:301,414`).
  - Trạng thái tool được gửi cho frontend qua `tool_call_status` (`OLV:src/open_llm_vtuber/mcpp/tool_executor.py:206-215`).
- **Fallback prompt-mode cho model không có native tool:** khá mong manh.
  - `mcp_prompt.txt` bị bỏ qua khi dựng system prompt (`OLV:src/open_llm_vtuber/service_context.py:462-463`).
  - Hàm `json.loads(arguments)` không khớp với template (`OLV:src/open_llm_vtuber/mcpp/tool_executor.py:132-135`).
  - Vì vậy nên dùng model có tool calling native.
- **Vòng đời liên quan tới game:**
  - Agent được **dùng chung** giữa các client websocket (`OLV:src/open_llm_vtuber/websocket_handler.py:195`).
  - Mỗi kết nối mới lại liệt kê tool, và mỗi lần đó spawn rồi đóng tiến trình stdio (`OLV:service_context.py:111,127,139`; `OLV:mcpp/tool_adapter.py:34`).
  - Hệ quả: game server sẽ bị khởi động nhiều lần, nên **state phải nằm trong file hoặc DB**, không chỉ trong RAM.
- **Độ khó gắn MCP server "Monopoly": thấp.**
  - Viết một stdio server (SDK `mcp[cli]>=1.6.0` đã là dependency, `OLV:pyproject.toml:19`).
  - Thêm entry vào `mcp_servers.json` và `mcp_enabled_servers`. Không cần sửa code.
  - Chỉ phải sửa code nếu cần: transport HTTP, schema lồng nhau, giới hạn số vòng tool, hoặc nhớ kết quả tool giữa các lượt (xem mục 4).

### AIRI

**LLM provider:**
- Rất rộng: OpenAI (Chat Completions hoặc Responses), OpenAI-compatible, Anthropic (qua endpoint tương thích OpenAI), Ollama, LM Studio, OpenRouter, Gemini, DeepSeek, Groq, Azure, Bedrock… (`AIRI:packages/provider-inference/src/providers/*`; `AIRI:README.md:348-381`; Anthropic tại `cloud/anthropic/index.ts:13-47`).
- SDK là xsai.

**Vòng lặp tool:**
- `@proj-airi/core-agent` chạy tối đa `maxSteps` = 30 vòng quyết định (`AIRI:packages/core-agent/src/runtime/decision-budget.ts:4`; `AIRI:packages/core-agent/README.md:9-11`).
- Kết quả tool quay lại trong cùng `AssistantTurn`.
- Registry là store `useLlmToolsStore` (`AIRI:packages/stage-ui/src/stores/ai/chat-llm/tools.ts:47-130`). `resolveLlmTools` ghép các tool lại cho từng request (`tool-resolver.ts:184-213`).

**MCP: chỉ có trên desktop Electron (`stage-tamagotchi`):**
- **Transport:** dùng `@modelcontextprotocol/sdk` với stdio (`StdioClientTransport`) hoặc Streamable HTTP (`AIRI:apps/stage-tamagotchi/src/main/services/airi/mcp-servers/index.ts:224-242`).
- **Config:** file `mcp.json` trong Electron `userData`, có `mcpServers` và `toolExposure` (`mcp-servers/index.ts:191`; `AIRI:apps/stage-tamagotchi/src/shared/mcp-config.ts:56-102`).
- **Bản web và mobile không có MCP:** `AIRI:packages/stage-ui/src/tools/mcp.ts:336-338` ghi "shared code has no MCP transport".
- **Vấn đề lớn: model mặc định không thấy tool của server MCP bên ngoài.**
  - Mọi server không phải bundled bị ép về `router-only`. Người dùng có đặt `direct` cũng bị bỏ qua (`mcp-servers/index.ts:455-469`, đã kiểm chứng).
  - Tool ở chế độ router-only chỉ gọi được qua proxy `builtIn_mcpListTools` / `builtIn_mcpCallTool`.
  - Các proxy này được đăng ký với `proxy: 'explicit'` (`AIRI:apps/stage-tamagotchi/src/renderer/stores/tools/mcp.ts:181`). Do đó chúng có `requiresExplicitSelection` và bị loại khỏi `activeTools` (`AIRI:packages/stage-ui/src/tools/mcp.ts:286-290`; `AIRI:packages/stage-ui/src/stores/ai/chat-llm/tools.ts:63-65`).
  - Lý do thiết kế: `AIRI:docs/ai/adr/2026-11-08-notice-tool-selection.md:8-18`.
- **Độ khó gắn MCP server "Monopoly":**
  - **Desktop:** khai báo trong `mcp.json` thì dễ. Nhưng phải **patch vài dòng** (cho phép `direct` với tên server của mình, hoặc đổi `proxy` thành `'active'`) và theo kịp upstream đang thay đổi nhanh.
  - **Web:** phải tự viết client MCP qua Streamable HTTP chạy trong trình duyệt. Độ khó trung bình; vấn đề CORS **unverified**.
- **Hai đường thay thế MCP:**
  - **Plugin tool của Electron:** mặc định active (`AIRI:apps/stage-tamagotchi/src/renderer/stores/tools/plugins.ts:25-62`).
  - **Module ngoài qua server channel:** xem mục 7.

---

## 4. Memory và state

### Open-LLM-VTuber

- **Lịch sử chat:**
  - Lưu ở `chat_history/<conf_uid>/<timestamp>_<uuid>.json`. File bị ghi lại toàn bộ sau mỗi tin nhắn (`OLV:src/open_llm_vtuber/chat_history_manager.py:41-90,143-146`).
  - Chỉ lưu text user và text AI cuối cùng của mỗi lượt.
  - **Không lưu tool call hay tool result.** Bộ nhớ của agent cũng không giữ chúng sang lượt sau (`OLV:src/open_llm_vtuber/agent/agents/basic_memory_agent.py:244,366,400,545,578`).
- **Khi khởi động lại:**
  - Memory của agent nằm trong process.
  - Client phải gửi `fetch-and-set-history` để nạp lại lịch sử, chỉ phần text (`OLV:src/open_llm_vtuber/websocket_handler.py:404-430`; `OLV:basic_memory_agent.py:176-193`).
- **Long-term memory:**
  - README ghi "temporarily removed" (`OLV:README.md:51`).
  - Letta là server ngoài. mem0 bị hỏng (xem mục 3).
- **State có cấu trúc:** không có. State của game phải nằm trong MCP server.
  - Vì kết quả tool không được nhớ, tool nên thiết kế kiểu `get_game_state` để model gọi mỗi lượt, hoặc chèn state vào prompt.

### AIRI

- **Lưu trữ:**
  - Dùng unstorage với các mount IndexedDB `airi-local`, `airi-memory`… (`AIRI:packages/stage-ui/src/database/storage.ts:8-30`).
  - Session chat lưu ở `local:chat/sessions/<id>` (`AIRI:packages/stage-ui/src/database/repos/chat-sessions.repo.ts:8-9,50-62`).
  - Setting và card lưu trong localStorage (ví dụ `AIRI:packages/stage-ui/src/stores/modules/airi-card.ts:203`).
  - Toàn bộ nằm **trong trình duyệt hoặc Electron profile**.
- **Khi khởi động lại:**
  - Session được nạp lại.
  - Các task nền đang chạy bị đánh dấu `interrupted` (`AIRI:packages/stage-ui/src/stores/chat.ts:620-630`).
  - Notebook và scheduled task chỉ nằm trong RAM (`AIRI:packages/stage-ui/src/stores/character/notebook.ts:33-35`).
- **Long-term memory đang được dùng:**
  - Model tự ghi các fact qua `builtIn_readMemory`, `builtIn_writeMemory`, `builtIn_forgetMemory` (`AIRI:packages/stage-ui/src/tools/memory.ts:9-11`).
  - Index của memory được chèn vào mọi system prompt (`AIRI:packages/stage-ui/src/stores/chat.ts:311-319`).
  - Không có vector search.
- **Phần còn là stub:**
  - `packages/memory-pgvector` chỉ là skeleton 24 dòng (`AIRI:packages/memory-pgvector/src/index.ts:1-24`).
  - `duckdb-wasm` chỉ có README.
  - Roadmap "Memory" vẫn chưa được tick (`AIRI:README.md:248-250`).
- **Backend `server/`:** gồm Hono, Better Auth, Postgres và Redis, phục vụ tài khoản, sync và billing. **Không phải agent memory** (`AIRI:server/README.md:1-15`).
- **State có cấu trúc:** không có store cho game. Kênh gần nhất là `context:update` với `strategy: 'replace-self'`, cho module ngoài thay thế snapshot của nó trong context (`AIRI:packages/plugin-protocol/src/types/events.ts:464-498`). Snapshot này có được lưu lại khi restart không: **unverified**.

---

## 5. Persona

- **OLV:**
  - Persona đặt ở `character_config.persona_prompt` (`OLV:config_templates/conf.default.yaml:42-45`).
  - Có thể đổi nhân vật lúc chạy bằng các YAML trong `characters/` (deep-merge với config gốc, `OLV:characters/README.md:5-12`; `OLV:src/open_llm_vtuber/service_context.py:472-559`).
  - System prompt = persona + các file `prompts/utils/*.txt` được bật (`OLV:service_context.py:436-470`).
  - **Không có cài đặt ngôn ngữ.** Phải tự viết persona tiếng Việt và sửa các prompt util đang viết theo hướng tiếng Anh.
- **AIRI:**
  - Character card chuẩn CCv3, phần riêng nằm ở `extensions.airi` (`AIRI:packages/ccc/README.md:1-20`; `AIRI:packages/stage-ui/src/stores/modules/airi-card.ts:633-637`).
  - System prompt ghép từ `systemPrompt`, `description`, `personality`, `scenario`, artistry và ACT prompt (`airi-card.ts:140-159`), rồi thêm CHAT_FORMAT_RULES và memory index (`AIRI:packages/stage-ui/src/stores/chat/prompt-recipe.ts:4-22`; `AIRI:packages/stage-ui/src/stores/chat.ts:311-319`).
  - Persona mặc định "Iru" đã có bản tiếng Việt (`AIRI:packages/i18n/src/locales/vi/base.yaml:6-9`).
  - Mỗi nhân vật có thể chọn provider, model và voice riêng (`AIRI:packages/stage-ui/README.md:295-297`).

---

## 6. Khả năng fork

| | Open-LLM-VTuber | AIRI |
|---|---|---|
| Chạy local | `uv sync`, rồi `uv run run_server.py`. Lần đầu tự sinh `conf.yaml` từ template. Server chạy ở `localhost:12393` (`OLV:CLAUDE.md:12-14`; `OLV:config_templates/conf.default.yaml:4-5`). | `pnpm i && pnpm dev` cho bản web, `pnpm dev:tamagotchi` cho desktop (`AIRI:README.md:282-297`; `AIRI:package.json:26`). Cần Node 26.12.1 và pnpm 11.24.0 (`AIRI:.tool-versions`). |
| Windows | README khẳng định có hỗ trợ (`OLV:README.md:49`). pixi có platform `win-64` (`OLV:pyproject.toml:52-61`). | Có hướng dẫn qua scoop và mise (`AIRI:.github/CONTRIBUTING.md:14-30`). Khi chạy test cần `NODE_OPTIONS='--no-experimental-webstorage'` (`AIRI:.github/CONTRIBUTING.md:323-330`). |
| Cấu trúc | Backend gọn, các thành phần ASR/TTS/LLM/agent đều cắm được qua factory. Frontend là repo riêng. Sửa UI/Live2D nghĩa là fork thêm `OLV-Web` (React/Electron). | Khoảng 70 package; các mảng renderer, provider, core-agent, plugin protocol và server channel được tách rõ. Đường cong học tập dốc. `AGENTS.md:34` còn trỏ tới đường dẫn provider đã cũ. |
| Mức thay đổi upstream | Chậm lại: commit backend cuối 2026-05-15, frontend `main` cuối 2025-09-05. Fork ít phải đuổi theo upstream. | Rất nhanh: commit cuối 2026-12-03, có ADR mới tháng 11/2026. Fork khó theo kịp; patch MCP có nguy cơ conflict. |
| License | Backend MIT (`OLV:LICENSE`). **Frontend có license riêng:** Apache 2.0 cộng điều kiện. Dùng phi thương mại thì tự do. **Cần license thương mại** nếu thu phí truy cập hoặc hosting, đổi thương hiệu để bán, hoặc **nhúng vào sản phẩm phần cứng/vật lý đem bán** (`OLV-Web:LICENSE`). | MIT (`AIRI:LICENSE`). Không có ghi chú về license Live2D. |
| Bug hoặc nợ kỹ thuật đã thấy | `mem0` hỏng; vòng lặp tool không giới hạn; MCP client không được đóng khi client ngắt kết nối (`OLV:src/open_llm_vtuber/websocket_handler.py:302-313`); chờ playback không có timeout. | Các phần memory pgvector và duckdb mới là stub; README của module Minecraft ghi "deprecated"; `plugins/airi-plugin-game-chess` chỉ có `package.json`. |

---

## 7. Các điểm khác liên quan tới quản trò bằng giọng nói

- **Nhiều người chơi nói chung một micro:**
  - **OLV:**
    - Không có diarization, chỉ có một `human_name` (`OLV:config_templates/conf.default.yaml:35`).
    - "Group conversation" là **nhiều AI** nói luân phiên, không phải nhiều người (`OLV:src/open_llm_vtuber/conversations/group_conversation.py:29-145`).
  - **AIRI:**
    - Voiceprint chỉ để trace, "never changes an input" (`AIRI:packages/stage-ui/README.md:120`).
    - Mỗi lần chỉ enroll được một người (`AIRI:packages/stage-ui/README.md:198`).
    - Speaker tracker CAM++ "No feature acquires the tracker yet" (`AIRI:packages/stage-ui/src/stores/speaker-tracker.ts:16-22`).
    - Có model `gpt-4o-transcribe-diarize` trong danh sách (`AIRI:packages/provider-inference/src/providers/cloud/openai-audio/index.ts:166`), nhưng kết quả diarize có tới prompt không thì **unverified**.
  - **Hai repo đều phải tự làm phần gắn người nói.** Giải pháp đơn giản là người chơi xưng tên, hoặc push-to-talk kèm chọn người chơi.
- **Push-to-talk:**
  - **OLV:** có bật/tắt mic, `autoStopMic` và `micOn` (`OLV-Web:src/renderer/src/context/vad-context.tsx:36-39,114-118`). Có push-to-talk đúng nghĩa không: **unverified**.
  - **AIRI:** có sẵn chế độ push-to-talk (`AIRI:packages/stage-ui/README.md:136-170`).
- **Chủ động lên tiếng** (ví dụ báo hết lượt, nhắc người chơi):
  - **OLV:**
    - Frontend có `allowProactiveSpeak` (mặc định `false`) và `idleSecondsToSpeak: 5`, rồi gửi `ai-speak-signal` (`OLV-Web:src/renderer/src/context/proactive-speak-context.tsx:19-21,50-56`).
    - Backend dùng prompt chung "say something engaging" (`OLV:src/open_llm_vtuber/conversations/conversation_handler.py:35-64`).
    - Tiến trình ngoài, ví dụ game engine, có thể đẩy `text-input` qua `/proxy-ws` khi `enable_proxy: true` (`OLV:src/open_llm_vtuber/config_manager/system.py:15`; `OLV:src/open_llm_vtuber/proxy_handler.py:92-145`), hoặc kết nối thẳng vào `/client-ws`.
  - **AIRI:**
    - Module ngoài gửi `spark:notify` với `urgency: immediate`, nhân vật phản ứng và **nói** câu đó dưới dạng speech `'notification'` (`AIRI:packages/plugin-protocol/src/types/events.ts:1027-1040`; `AIRI:packages/stage-ui/src/stores/character/orchestrator/store.ts:42-48,122-168`; `AIRI:packages/stage-ui/src/stores/character/index.ts:68-110`).
    - Có thêm automation theo im lặng hoặc theo giờ (`AIRI:docs/ai/adr/2026-10-10-skills-automations-and-memory.md:33-42`).
- **Mẫu "game agent" sẵn có (AIRI):**
  - Module Minecraft là tiến trình riêng, kết nối bằng `@proj-airi/server-sdk` tới channel server ở `ws://localhost:6121/ws` (`AIRI:packages/stage-ui/src/stores/mods/api/channel-server.ts:72-73`; `AIRI:packages/server-sdk/README.md:14-40`).
  - Module này gửi `context:update` / `spark:notify` và nhận `spark:command` (`AIRI:integrations/minecraft/src/airi/airi-bridge.ts:101-181`).
  - Một "board game module" có thể làm theo đúng mẫu này. Hướng đó **không cần MCP** và chạy được cả trên bản web.
- **Livestream:**
  - **OLV:** chỉ có Bilibili (`OLV:src/open_llm_vtuber/live/bilibili_live.py`).
  - **AIRI:** có bot Discord, Telegram…
  - Không liên quan trực tiếp tới bài toán.

---

## Ý nghĩa cho dự án

### Các lựa chọn

**A. Fork Open-LLM-VTuber (backend Python + frontend OLV-Web)**
- *Ưu điểm:*
  - Đường cắm MCP ngắn nhất: stdio, chỉ cần config, có tool calling native cho cả Claude lẫn OpenAI.
  - Backend nhỏ, dễ đọc; giọng tiếng Việt chỉ cần config (faster-whisper `vi` cộng Edge/Azure `vi-VN`).
  - Có `/proxy-ws` để game engine đẩy sự kiện vào.
  - Upstream ít thay đổi, nên fork ổn định.
- *Nhược điểm:*
  - Frontend có **license hạn chế thương mại** (`OLV-Web:LICENSE`). Sản phẩm vật lý đem bán sẽ cần license.
  - Sửa UI phải fork thêm repo React/Electron.
  - Lip-sync chỉ theo âm lượng.
  - Không lưu tool call vào lịch sử; vòng lặp tool không giới hạn; một vài bug nhỏ.
  - Dự án có dấu hiệu chậm lại.

**B. Fork AIRI**
- *Ưu điểm:*
  - Stack hiện đại, rất active, MIT.
  - Live2D tốt hơn (wLipSync, ACT token theo model, import model bằng zip) và hỗ trợ cả VRM.
  - Có sẵn push-to-talk, UI tiếng Việt, STT tiếng Việt chạy local (Sherpaw).
  - Có giao thức module (`context:update` / `spark:notify`) rất hợp cho "game engine báo sự kiện, quản trò lên tiếng".
- *Nhược điểm:*
  - Codebase rất lớn và thay đổi nhanh.
  - MCP chỉ có trên desktop và bị chặn `router-only` theo thiết kế, nên phải patch hoặc đi đường plugin/server-sdk.
  - Không có Edge TTS miễn phí; TTS tiếng Việt cần Azure, ElevenLabs hoặc MiniMax (trả phí hoặc qua proxy unspeech).
  - Mặc định có thêm lượt LLM (end judge, rephrase) làm tăng độ trễ.
  - State nằm trong IndexedDB của trình duyệt.

**C. Tự xây, lấy từng mảnh**
- *Ví dụ ghép:*
  - Frontend: `pixi-live2d-display` cộng Cubism Core, có thể mượn `model-driver-lipsync` (MIT) của AIRI.
  - Backend Python với faster-whisper và Edge/Azure TTS.
  - LLM SDK có MCP client.
  - MCP game server tự viết.
- *Ưu điểm:*
  - Chỉ có đúng những gì cần.
  - Vòng lặp hội thoại thiết kế quanh state của game ngay từ đầu (lưu tool call, giới hạn số vòng, chèn snapshot state).
  - Tránh được license của OLV-Web.
- *Nhược điểm:*
  - Phải tự làm VAD, barge-in, TTS theo câu, lip-sync và UI. Hai repo kia mất nhiều công sức nhất chính ở những phần này.
- *Biến thể lai:* dùng backend OLV (MIT) với frontend tự viết theo giao thức websocket của OLV, hoặc dùng AIRI bản web với một "board game module" qua server-sdk thay cho MCP.

### Rủi ro chung, bất kể chọn hướng nào

- **License Cubism:** miễn phí nếu doanh thu dưới 10 triệu yên/năm; trên mức đó cần SDK Release License. Phải dùng **model Live2D tự đặt làm**, không dùng model mẫu.
- **Không repo nào có state game hay nhận diện người nói.** Cả hai phần này là việc mới, và nên nằm trong MCP/game server.
- **Chất lượng tiếng Việt trong repo chưa được kiểm chứng** (không có prompt, tài liệu hay test tiếng Việt). Cần prototype đo WER của STT và độ tự nhiên của TTS khi đọc số tiền, tên ô cờ.

### Câu hỏi cho design interview

1. **Mục đích sử dụng:** sản phẩm có bán hoặc thương mại hóa không (ảnh hưởng license OLV-Web và Live2D), hay là dự án cá nhân/phi lợi nhuận?
2. **Nền tảng chạy:** desktop Windows (Electron), trình duyệt trên tablet đặt cạnh bàn cờ, hay cả hai? AIRI có MCP chỉ trên desktop.
3. **Ngôn ngữ backend:** ưu tiên Python hay TypeScript? MCP game server viết bằng ngôn ngữ nào?
4. **Cloud hay local:** chấp nhận API trả phí (OpenAI STT, Azure/ElevenLabs TTS, Claude/GPT) hay cần chạy offline (faster-whisper, Ollama, Sherpaw)? Ngân sách độ trễ mỗi lượt là bao nhiêu?
5. **Nhận diện người chơi:** cần biết ai đang nói không (diarization), hay người chơi tự xưng tên / dùng push-to-talk theo lượt?
6. **Nguồn sự thật của state:** chỉ nằm trong MCP server (đề xuất), hay LLM cũng giữ một phần? Lưu bằng file/SQLite? Có cần resume ván sau khi restart không?
7. **Cách game đẩy sự kiện:** quản trò chỉ trả lời khi được hỏi, hay phải chủ động thông báo (đổ xúc xắc, tới lượt, phá sản)? Nếu cần chủ động thì đi bằng proxy-ws của OLV hay `spark:notify` của AIRI?
8. **Model nhân vật:** đã có model Live2D riêng chưa (Cubism 3, 4 hay 5)? Có cân nhắc VRM không?
9. **Khả năng bảo trì:** sẵn sàng theo một upstream thay đổi rất nhanh (AIRI), hay muốn một fork "đóng băng" (OLV), hay tự xây?
