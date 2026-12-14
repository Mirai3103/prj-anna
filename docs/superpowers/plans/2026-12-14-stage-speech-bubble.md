# Stage Speech Bubble Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show a live speech bubble on the Stage displaying the exact sentence Lan is currently speaking aloud, clearing automatically as soon as she finishes, mutes, or is interrupted.

**Architecture:** Share `speakableText` in `src/lib/speakable-text.ts` so client captions match what `/api/speak` reads aloud. Pass each sentence's `text` to `play` in `createSpeechQueue`, expose `speakingText: string | null` from `useAnnaVoiceController`, and render a `pointer-events-none` `surface-overlay` bubble at the bottom-center of `Stage` (under `_stage.tsx`'s `z-10` mobile menu sheet and `z-20` panels).

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4 (`surface-overlay`, `animate-fade-in`), TanStack Start/Router, Vitest (Node environment), Biome.

**Spec:** `docs/superpowers/specs/2026-12-14-stage-speech-bubble-design.md`

## Global Constraints

- Bubble appears only while `playVoice` is actively playing a sentence; never show when muted, idle, or while waiting on TTS.
- Reuse `surface-overlay`, `animate-fade-in`, and existing Tailwind/Nunito design tokens from `src/styles.css`.
- Bubble must be `pointer-events-none` so Stage interactions remain unobstructed.
- Strip any stray markdown via `speakableText` before displaying; never render an empty bubble.
- Position at bottom-center of `Stage`: above the mobile composer (`max-md`) and centered between floating panels (`md+`), below `_stage.tsx`'s `z-10` `surface-sheet` and `z-20` panels, without covering Lan's face (`TOP_GAP = 0.06`, `ZOOM = 3`).
- Mark bubble `aria-hidden="true"` so screen readers do not double-announce messages already read by `ChatPanel`.

## Review Focus

- **Skipped or failed TTS sentence (`null` / HTTP error):** `play` is not invoked for that sentence, and the following sentence still receives its own `text` — pinned in Task 2.
- **Markdown-only / unpronounceable sentence (e.g. `**` or `~~dropped~~`):** `speakableText` returns `""` so no empty bubble is rendered — pinned in Task 1 and guarded in Task 3.
- **Out-of-order TTS responses:** Sentence 2 arriving before sentence 1 still plays and displays `"Một."` then `"Hai."` strictly in order — pinned in Task 2.
- **Interruption mid-reply (`cancel` / `silence` / `muted` / route unmount):** Active playback aborts and `speakingText` immediately resets to `null` (including if `silence()` happens while `playVoice` is resuming `AudioContext`) — pinned in Task 2 and guarded in Task 3.
- **Long sentences and small/mobile viewports:** Clamped (`line-clamp-4`) with safe bottom clearance above the mobile composer and no `z-index` on the bubble inside `Stage` so mobile menu sheets (`z-10`) and desktop panels (`z-20`) sit cleanly above it — verified in Task 3.

---

### Task 1: Share `speakableText` in `src/lib/speakable-text.ts`

**Files:**
- Create: `src/lib/speakable-text.ts`
- Delete: `src/server/speech/speakable-text.ts`
- Modify: `src/server/backend.ts:17`
- Test: `src/lib/speakable-text.test.ts`

**Interfaces:**
- Produces: `export function speakableText(markdown: string): string` in `src/lib/speakable-text.ts`.

- [ ] **Step 1: Write the failing test**

Create `src/lib/speakable-text.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { speakableText } from "./speakable-text";

describe("speakableText", () => {
	it("giữ nguyên văn nói tiếng Việt thuần túy", () => {
		expect(speakableText("Chính xác luôn, Minh nhận 2 tỏi nhé!")).toBe(
			"Chính xác luôn, Minh nhận 2 tỏi nhé!",
		);
	});

	it("lọc bỏ định dạng markdown nhưng giữ lại chữ", () => {
		expect(
			speakableText("> # **Lưu ý**: xem [luật chơi](https://example.com) và `roll_dice`."),
		).toBe("Lưu ý: xem luật chơi và roll_dice.");
	});

	it("giữ nguyên phép nhân và từ có gạch dưới bên trong", () => {
		expect(speakableText("Tính 2*3 và giữ roll_dice.")).toBe(
			"Tính 2*3 và giữ roll_dice.",
		);
	});

	it("bỏ qua đoạn gạch ngang và trả rỗng khi chỉ còn ký hiệu markdown", () => {
		expect(speakableText("~~nhầm rồi~~ **")).toBe("");
		expect(speakableText("---")).toBe("");
	});
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun run test src/lib/speakable-text.test.ts`
Expected: FAIL with module not found error for `./speakable-text`.

- [ ] **Step 3: Move `speakableText` to `src/lib/speakable-text.ts` and update `src/server/backend.ts`**

Move `src/server/speech/speakable-text.ts` to `src/lib/speakable-text.ts` unchanged (preserving its docstrings and comments), delete `src/server/speech/speakable-text.ts`, and update line 17 of `src/server/backend.ts` to:
```ts
import { speakableText } from "#/lib/speakable-text";
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `bun run test src/lib/speakable-text.test.ts src/server/backend.test.ts`
Expected: PASS on all cases in both files.

- [ ] **Step 5: Commit**

```bash
git add src/lib/speakable-text.ts src/lib/speakable-text.test.ts src/server/backend.ts
git rm src/server/speech/speakable-text.ts
git commit -m "refactor: share speakableText helper for stage captions"
```

---

### Task 2: Pass sentence `text` to `play` in `createSpeechQueue`

**Files:**
- Modify: `src/components/stage/speech-queue.ts:8-13,64-67`
- Test: `src/components/stage/speech-queue.test.ts:17-31,58-145`

**Interfaces:**
- Consumes: nothing from Task 1.
- Produces: `SpeechQueueOptions<Audio>.play(audio: Audio, signal: AbortSignal, text: string): Promise<void>` in `src/components/stage/speech-queue.ts`.

- [ ] **Step 1: Write the failing test assertions in `src/components/stage/speech-queue.test.ts`**

Update `setup()` in `src/components/stage/speech-queue.test.ts` to record `(audio, text)` in `played` (or a `playedTexts: string[]` array) when `play(audio, signal, text)` is called, and add/update assertions:

```ts
it("truyền đúng câu đang phát vào play theo thứ tự, bỏ qua câu lỗi hoặc rỗng", async () => {
	const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
	const { queue, requests, arrive, fail, finishPlaying, playedTexts } = setup();
	queue.add("Một.");
	queue.add("**");
	queue.add("Hai.");
	queue.add("Ba.");

	await arrive("Ba.");
	await arrive("Một.");
	expect(playedTexts).toEqual(["Một."]);

	requests.get("**")?.resolve(null);
	await fail("Hai.");
	await finishPlaying();

	expect(playedTexts).toEqual(["Một.", "Ba."]);
	warn.mockRestore();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun run test src/components/stage/speech-queue.test.ts`
Expected: FAIL (`playedTexts` receives `undefined` because `play` is only called with `(ready, abort.signal)`).

- [ ] **Step 3: Pass `text` to `play` in `src/components/stage/speech-queue.ts`**

Update `SpeechQueueOptions<Audio>` signature to:
```ts
play(audio: Audio, signal: AbortSignal, text: string): Promise<void>;
```
And pass `text` when invoking `await play(ready, abort.signal, text);`.

- [ ] **Step 4: Run test to verify it passes**

Run: `bun run test src/components/stage/speech-queue.test.ts`
Expected: PASS on all cases in `speech-queue.test.ts`.

- [ ] **Step 5: Commit**

```bash
git add src/components/stage/speech-queue.ts src/components/stage/speech-queue.test.ts
git commit -m "feat: pass sentence text to speech queue playback callback"
```

---

### Task 3: Expose `speakingText` and render the Stage speech bubble

**Files:**
- Modify: `src/components/stage/anna-voice.tsx:37-95,104-108`
- Modify: `src/components/stage/stage.tsx:8-20,66-86`
- Modify: `src/routes/_stage.tsx:55,88`

**Interfaces:**
- Consumes: `speakableText` from `src/lib/speakable-text.ts` (Task 1) and `play(audio, signal, text)` from `src/components/stage/speech-queue.ts` (Task 2).
- Produces:
  - `useAnnaVoiceController(): { voice: VoiceLevelSource | null; speakingText: string | null; controls: AnnaVoice }` in `src/components/stage/anna-voice.tsx`
  - `Stage({ character, voice, speakingText, className }: StageProps)` in `src/components/stage/stage.tsx`

- [ ] **Step 1: Update `useAnnaVoiceController` in `src/components/stage/anna-voice.tsx`**

Import `speakableText` from `#/lib/speakable-text`. Add `const [speakingText, setSpeakingText] = useState<string | null>(null);`.
- In `silence()`, also call `setSpeakingText(null)`.
- In `play(audio, signal, text)`, after checking `if (signal.aborted)` and setting `setVoice(playback.level)`, compute `const caption = speakableText(text);` and call `setSpeakingText(caption !== "" ? caption : null);`.
- In the `finally` block when `currentRef.current === queue`, reset both `setVoice(null)` and `setSpeakingText(null)`.
- Return `{ voice, speakingText, controls: { muted, setMuted, startReply } }`.

- [ ] **Step 2: Render `SpeechBubble` inside `Stage` in `src/components/stage/stage.tsx`**

Extend `StageProps` with `speakingText?: string | null;` and pass it into `Stage`.
Render a `SpeechBubble` overlay inside `<section aria-label="Sân khấu">` when `speakingText` is non-empty:
- Container: `pointer-events-none absolute inset-x-3 bottom-22 flex justify-center md:inset-x-4 md:bottom-6`
- Bubble card (`aria-hidden="true"`): `surface-overlay max-w-md animate-fade-in rounded-2xl px-4 py-2.5 text-center shadow-sm`
- Text (`<p>`): `line-clamp-4 text-sm font-medium leading-relaxed text-primary-950 break-words sm:text-base`

Note: Placing `SpeechBubble` after `hostRef` with no `z-index` inside `<section>` paints it above the Live2D canvas while staying below `_stage.tsx`'s `z-10` mobile `surface-sheet` and `z-20` desktop/mobile panels.

- [ ] **Step 3: Wire `speakingText` in `src/routes/_stage.tsx`**

Update line 55 to destructure `speakingText`:
```tsx
const { voice, speakingText, controls } = useAnnaVoiceController();
```
Pass `speakingText={speakingText}` to `<Stage>` on line 88.

- [ ] **Step 4: Run full verification suite**

Run:
```bash
bun run typecheck
bun run check
bun run test
bun run build
```
Expected: All commands exit with code 0, zero TypeScript errors, zero Biome issues, all Vitest suites passing, production Vite build succeeds.

- [ ] **Step 5: Commit**

```bash
git add src/components/stage/anna-voice.tsx src/components/stage/stage.tsx src/routes/_stage.tsx
git commit -m "feat: show live speech bubble on stage while Lan speaks"
```
