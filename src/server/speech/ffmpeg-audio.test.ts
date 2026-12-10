import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFfmpegTranscoder } from "./ffmpeg-audio";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

/** A one-second tone encoded by ffmpeg itself, so the test ships no binary fixtures. */
function tone(directory: string, name: string, codec: string): Blob {
	const path = join(directory, name);
	const result = spawnSync("ffmpeg", [
		"-loglevel",
		"error",
		"-f",
		"lavfi",
		"-i",
		"sine=frequency=440:duration=1",
		"-c:a",
		codec,
		path,
	]);
	expect(result.status).toBe(0);
	return new Blob([new Uint8Array(readFileSync(path))]);
}

async function startsWith(blob: Blob, magic: string): Promise<boolean> {
	const head = new Uint8Array(await blob.slice(0, magic.length).arrayBuffer());
	return new TextDecoder().decode(head) === magic;
}

describe.skipIf(!hasFfmpeg)("ffmpeg transcoder", () => {
	let directory: string;
	beforeAll(() => {
		directory = mkdtempSync(join(tmpdir(), "anna-ffmpeg-test-"));
	});
	afterAll(() => {
		rmSync(directory, { recursive: true, force: true });
	});

	it("đổi WebM/Opus sang Ogg", async () => {
		const webm = tone(directory, "tone.webm", "libopus");

		const ogg = await createFfmpegTranscoder().webmToOgg(webm);

		expect(ogg.type).toBe("audio/ogg");
		expect(await startsWith(ogg, "OggS")).toBe(true);
	});

	it("đổi MP4/AAC sang WAV", async () => {
		const mp4 = tone(directory, "tone.mp4", "aac");

		const wav = await createFfmpegTranscoder().mp4ToWav(mp4);

		expect(wav.type).toBe("audio/wav");
		expect(await startsWith(wav, "RIFF")).toBe(true);
	});

	it("ném SpeechToTextError khi dữ liệu không phải âm thanh", async () => {
		const junk = new Blob(["không phải âm thanh"]);

		await expect(createFfmpegTranscoder().webmToOgg(junk)).rejects.toThrow(
			/ffmpeg/,
		);
	});
});
