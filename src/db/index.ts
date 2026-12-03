import { drizzle } from "drizzle-orm/better-sqlite3";

import * as schema from "./schema";

/** Opens the SQLite database at `url`. Only the composition root reads env and calls this. */
export function createDb(url: string) {
	return drizzle(url, { schema });
}

export type Db = ReturnType<typeof createDb>;
