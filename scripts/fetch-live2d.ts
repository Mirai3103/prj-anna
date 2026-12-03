/**
 * Fetches the Live2D files the repo must not commit (ADR-0002):
 * - Cubism Core, which is proprietary.
 * - The official sample model (Hiyori) and a sample voice clip, which have their own license.
 *
 * Runs on `bun install` (postinstall) and on `bun run live2d:fetch`. It does nothing when the
 * files for the pinned SDK are already in place. The paths it writes are what the app loads:
 * see `src/character/anna.ts` and `src/components/stage/live2d-assets.ts`.
 *
 * Mirrors airi's DownloadLive2DSDK (@proj-airi/unplugin-live2d-sdk), but runs at install time.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { unzipSync } from "fflate";

const SDK = "CubismSdkForWeb-5-r.3";
const SDK_URL = `https://cubism.live2d.com/sdk-web/bin/${SDK}.zip`;

const root = join(import.meta.dirname, "..");
const cachedZip = join(root, ".cache", `${SDK}.zip`);
const outDir = join(root, "public", "live2d");
const marker = join(outDir, ".sdk-version");

/** Zip entry (a file, or a folder ending in "/") → path under public/live2d. */
const EXTRACTS = [
	{
		from: `${SDK}/Core/live2dcubismcore.min.js`,
		to: "cubism-core/live2dcubismcore.min.js",
	},
	{ from: `${SDK}/Core/LICENSE.md`, to: "cubism-core/LICENSE.md" },
	{ from: `${SDK}/Samples/Resources/Hiyori/`, to: "models/hiyori/" },
	{
		from: `${SDK}/Samples/Resources/Haru/sounds/haru_Info_14.wav`,
		to: "samples/voice.wav",
	},
];

function destinationOf(entry: string): string | undefined {
	for (const { from, to } of EXTRACTS) {
		if (from.endsWith("/") ? entry.startsWith(from) : entry === from) {
			return to + entry.slice(from.length);
		}
	}
	return undefined;
}

async function loadSdkZip(): Promise<Uint8Array> {
	if (existsSync(cachedZip)) return readFile(cachedZip);

	console.log(`[live2d] Downloading ${SDK_URL}`);
	const response = await fetch(SDK_URL);
	if (!response.ok) {
		throw new Error(
			`Download failed: ${response.status} ${response.statusText}`,
		);
	}
	const zip = new Uint8Array(await response.arrayBuffer());
	await mkdir(dirname(cachedZip), { recursive: true });
	await writeFile(cachedZip, zip);
	return zip;
}

async function main() {
	if (existsSync(marker) && (await readFile(marker, "utf8")).trim() === SDK) {
		return;
	}

	const files = unzipSync(await loadSdkZip(), {
		filter: (file) =>
			!file.name.endsWith("/") && destinationOf(file.name) !== undefined,
	});

	await rm(outDir, { recursive: true, force: true });
	for (const [entry, data] of Object.entries(files)) {
		const target = join(outDir, destinationOf(entry) as string);
		await mkdir(dirname(target), { recursive: true });
		await writeFile(target, data);
	}

	const missing = EXTRACTS.filter(
		({ to }) => !existsSync(join(outDir, to)),
	).map(({ from }) => from);
	if (missing.length > 0) {
		throw new Error(`Not found in ${SDK}.zip: ${missing.join(", ")}`);
	}

	await writeFile(marker, `${SDK}\n`);
	console.log(
		`[live2d] ${Object.keys(files).length} files written to public/live2d`,
	);
}

main().catch((error: unknown) => {
	console.error("[live2d] Could not fetch the Live2D files:", error);
	process.exit(1);
});
