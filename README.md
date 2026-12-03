# prj-anna

Anna: một Nhân vật Live2D trò chuyện bằng chữ và giọng nói, hướng tới vai Quản trò cho board game. Spec MVP: issue #1. Thuật ngữ: [GLOSSARY.md](GLOSSARY.md). Quyết định kiến trúc: [docs/adr](docs/adr).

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
| `bun run typecheck` | `tsc --noEmit` |
| `bun run test` | Vitest (chỉ `src/**/*.test.ts`) |
| `bun run check` | Biome lint + format |

## Giao diện

Tailwind v4. Token (màu Chromatic `primary`/`complementary`, font, bề mặt trong mờ) chuyển từ design system của airi, xem chú thích đầu `src/styles.css`. Chỉ light mode.

## `references/`

Repo tham khảo (airi, Open-LLM-VTuber), chỉ để đọc. Không commit, và bị loại khỏi typecheck, Tailwind, Vitest, Biome và file watcher của Vite.
