import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SpeechToTextError } from "./speech-to-text";

/**
 * Re-wraps a recording into a container a speech service can read. Both methods turn a
 * `SpeechToTextError` when the conversion fails.
 */
export interface AudioTranscoder {
	/** WebM/Opus to Ogg/Opus: only the container changes, the audio is copied untouched. */
	webmToOgg(audio: Blob): Promise<Blob>;
	/** MP4/AAC to 16 kHz mono WAV: decoding only, no re-encoding. */
	mp4ToWav(audio: Blob): Promise<Blob>;
}

const TIMEOUT_MS = 15_000;

/** An `AudioTranscoder` that shells out to the `ffmpeg` binary on the server's PATH. */
export function createFfmpegTranscoder(): AudioTranscoder {
	return {
		webmToOgg: (audio) =>
			convert(audio, "webm", "ogg", "audio/ogg", [
				"-vn",
				"-c:a",
				"copy",
				"-f",
				"ogg",
			]),
		mp4ToWav: (audio) =>
			convert(audio, "mp4", "wav", "audio/wav", [
				"-vn",
				"-ar",
				"16000",
				"-ac",
				"1",
				"-c:a",
				"pcm_s16le",
				"-f",
				"wav",
			]),
	};
}

/**
 * Runs ffmpeg between two temp files: MP4 from some browsers keeps its index at the end of the
 * file, which ffmpeg cannot read from a pipe.
 */
async function convert(
	audio: Blob,
	inputExtension: string,
	outputExtension: string,
	outputType: string,
	outputArgs: string[],
): Promise<Blob> {
	const directory = await mkdtemp(join(tmpdir(), "anna-stt-"));
	try {
		const input = join(directory, `in.${inputExtension}`);
		const output = join(directory, `out.${outputExtension}`);
		await writeFile(input, new Uint8Array(await audio.arrayBuffer()));
		await runFfmpeg([
			"-hide_banner",
			"-loglevel",
			"error",
			"-y",
			"-i",
			input,
			...outputArgs,
			output,
		]);
		const bytes = await readFile(output);
		if (bytes.length === 0) {
			throw new SpeechToTextError("ffmpeg không tạo ra âm thanh nào");
		}
		return new Blob([new Uint8Array(bytes)], { type: outputType });
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}

function runFfmpeg(args: string[]): Promise<void> {
	return new Promise((resolve, reject) => {
		const child = spawn("ffmpeg", args, {
			stdio: ["ignore", "ignore", "pipe"],
			timeout: TIMEOUT_MS,
		});
		let stderr = "";
		child.stderr.on("data", (chunk: Buffer) => {
			stderr += chunk.toString();
		});
		child.on("error", (error: NodeJS.ErrnoException) => {
			reject(
				new SpeechToTextError(
					error.code === "ENOENT"
						? "Server chưa cài ffmpeg nên không chuyển được định dạng ghi âm"
						: `Không chạy được ffmpeg: ${error.message}`,
				),
			);
		});
		child.on("close", (code, signal) => {
			if (code === 0) {
				resolve();
				return;
			}
			const reason = signal ? `bị dừng (${signal})` : `thoát với mã ${code}`;
			const detail = stderr.trim().split("\n").at(-1);
			reject(
				new SpeechToTextError(`ffmpeg ${reason}${detail ? `: ${detail}` : ""}`),
			);
		});
	});
}
