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
		// openai imports "ws" (an optional peerDependency) that Nitro's tracer skips; trace it explicitly.
		// Build must run under Node: Bun reports "ws" as a builtin module and would rewrite it to "node:ws".
		nitro({ traceDeps: ["ws"] }),
		tailwindcss(),
		tanstackStart(),
		viteReact(),
		babel({ presets: [reactCompilerPreset()] }),
	],
});

export default config;
