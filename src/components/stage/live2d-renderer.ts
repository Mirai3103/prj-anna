/*
 * Pixi + Live2D renderer for the Sân khấu (ADR-0002: pixi-live2d-display on @pixi/* v6).
 * Browser only. Import it dynamically, after `loadCubismCore()` resolves.
 */
import { Application } from "@pixi/app";
import { extensions } from "@pixi/extensions";
import { Ticker, TickerPlugin } from "@pixi/ticker";
import { skipHello } from "@pixi/utils";
import {
	type Cubism4InternalModel,
	Live2DModel,
} from "pixi-live2d-display/cubism4";

// https://guansss.github.io/pixi-live2d-display/#package-importing
Live2DModel.registerTicker(Ticker);
extensions.add(TickerPlugin);
skipHello();

/** Share of the Sân khấu the model can take, so it never touches the edges. */
const FILL = 0.95;
/**
 * TEMP: how much bigger than a whole-body fit the model is drawn. Its head stays near the top and
 * its legs run off the bottom, so the face reads at a glance. 1 fits the whole body.
 */
const ZOOM = 3;
/**
 * TEMP: portrait (phone) zoom. Fits the width and crops the legs so the whole head and upper
 * body stay in frame instead of only the head.
 */
const PORTRAIT_ZOOM = 2.4;
/**
 * TEMP: share of the model's canvas above its head that is empty, so a top clearance (such as a
 * question illustration) can sit right above the head.
 */
const ART_TOP = 0.077;
/** TEMP: gap above the model's head, as a share of the Sân khấu height, to clear the phone header. */
const TOP_GAP = 0.06;

export interface Live2DRendererOptions {
	modelUrl: string;
	/** Called on every model update with the frame duration. Returns `ParamMouthOpenY` (0..1). */
	mouthOpen: (dtMs: number) => number;
}

export interface Live2DRenderer {
	destroy(): void;
	/** Leaves `clearancePx` from the top of the container free, pushing the model down on portrait. */
	setTopClearance(clearancePx: number): void;
}

/**
 * Renders a Live2D model into `container`, plays its idle motions, keeps it fitted and centred
 * as the container resizes, and drives its mouth from `mouthOpen`.
 */
export async function mountLive2DRenderer(
	container: HTMLElement,
	{ modelUrl, mouthOpen }: Live2DRendererOptions,
): Promise<Live2DRenderer> {
	const app = new Application({
		width: container.clientWidth,
		height: container.clientHeight,
		backgroundAlpha: 0,
		antialias: true,
		autoDensity: true,
		resolution: window.devicePixelRatio,
	});
	const canvas = app.view;
	canvas.style.display = "block";
	canvas.style.width = "100%";
	canvas.style.height = "100%";
	container.appendChild(canvas);

	let observer: ResizeObserver | undefined;
	const destroy = () => {
		observer?.disconnect();
		app.destroy(true, { children: true });
	};

	const model = await Live2DModel.from(modelUrl, { autoInteract: false }).catch(
		(error: unknown) => {
			destroy();
			throw error;
		},
	);

	// Size at scale 1, measured once: fitting only ever changes the scale.
	const natural = { width: model.width, height: model.height };
	model.anchor.set(0.5, -0.15);
	app.stage.addChild(model);

	let topClearance = 0;
	const fitModel = () => {
		const width = container.clientWidth;
		const height = container.clientHeight;
		if (width === 0 || height === 0) return;
		app.renderer.resize(width, height);
		const fit = Math.min(
			(width * FILL) / natural.width,
			(height * FILL) / natural.height,
		);
		// Portrait (phone): fit the width and crop the legs, showing the head and upper body.
		const portrait = height > width;
		const zoom = portrait ? PORTRAIT_ZOOM : ZOOM;
		model.anchor.set(0.5, portrait ? 0 : -0.15);
		model.scale.set(fit * zoom);
		// Slide down when something (e.g. a question illustration) fills the top of the Stage.
		const top =
			portrait && topClearance > 0
				? Math.max(
						height * TOP_GAP,
						topClearance - natural.height * ART_TOP * fit * zoom,
					)
				: height * TOP_GAP;
		model.position.set(width / 2, top);
	};
	fitModel();
	observer = new ResizeObserver(fitModel);
	observer.observe(container);

	// Set the mouth after motions, physics and pose, right before the model applies its parameters.
	const internal = model.internalModel as Cubism4InternalModel;
	let lastUpdate = performance.now();
	internal.on("beforeModelUpdate", () => {
		const now = performance.now();
		internal.coreModel.setParameterValueById(
			"ParamMouthOpenY",
			mouthOpen(now - lastUpdate),
		);
		lastUpdate = now;
	});

	return {
		destroy,
		setTopClearance(clearancePx: number) {
			topClearance = clearancePx;
			fitModel();
		},
	};
}
