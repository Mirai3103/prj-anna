import { CUBISM_CORE_URL } from "./live2d-assets";

declare global {
	interface Window {
		Live2DCubismCore?: unknown;
	}
}

let loading: Promise<void> | undefined;

/**
 * Loads the Cubism Core script once. Call it before importing `pixi-live2d-display/cubism4`,
 * which throws at import time when `window.Live2DCubismCore` is missing.
 */
export function loadCubismCore(): Promise<void> {
	if (window.Live2DCubismCore) return Promise.resolve();

	loading ??= new Promise<void>((resolve, reject) => {
		const script = document.createElement("script");
		script.src = CUBISM_CORE_URL;
		script.onload = () => resolve();
		script.onerror = () => {
			loading = undefined;
			script.remove();
			reject(
				new Error(
					`Could not load Cubism Core from ${CUBISM_CORE_URL}. Run \`bun run live2d:fetch\`.`,
				),
			);
		};
		document.head.appendChild(script);
	});
	return loading;
}
