import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact, { reactCompilerPreset } from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

const config = defineConfig({
	resolve: { tsconfigPaths: true },
	server: {
		// references/ holds large third-party repos kept only for reading.
		watch: { ignored: ["**/references/**"] },
	},
	plugins: [
		devtools(),
		// openai imports "ws" (an optional peerDependency), which Nitro's tracer skips by default
		nitro({ traceDeps: ["ws"] }),
		tailwindcss(),
		tanstackStart(),
		viteReact(),
		babel({ presets: [reactCompilerPreset()] }),
	],
});

export default config;
