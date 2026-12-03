import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import { getBackend } from "#/server/composition.server";

// Fail fast: build the Backend while the server loads, so missing env vars are named at startup
// rather than on the first request. Otherwise this is Start's default server entry.
getBackend();

export default createServerEntry({ fetch: handler.fetch });
