import { createServerFn } from "@tanstack/react-start";
import { getBackend } from "./composition.server";

/** The speech providers the player can pick between, and the server's default of each. */
export const getSpeechSettingsFn = createServerFn({ method: "GET" }).handler(
	() => getBackend().speechSettings(),
);
