import { defineConfig } from "vitest/config";

// Kept separate from vite.config.ts so tests don't boot the TanStack Start / Nitro plugins.
export default defineConfig({
	resolve: { tsconfigPaths: true },
	test: {
		// Only our own sources: references/ holds third-party repos with their own test suites.
		include: ["src/**/*.test.{ts,tsx}"],
		environment: "node",
	},
});
