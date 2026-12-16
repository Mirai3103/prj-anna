import { createFileRoute } from "@tanstack/react-router";

/** Lightweight liveness endpoint for Docker/load-balancer healthchecks without touching SQLite. */
export const Route = createFileRoute("/api/health")({
	server: {
		handlers: {
			GET: () =>
				Response.json(
					{ ok: true },
					{ headers: { "Cache-Control": "no-store" } },
				),
		},
	},
});
