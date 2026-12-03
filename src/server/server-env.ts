/**
 * Env vars the server cannot start without. Each speech provider adds its own (see the
 * composition root); `STT_PROVIDER` joins with the push-to-talk ticket.
 */
const REQUIRED = [
	"LLM_BASE_URL",
	"LLM_API_KEY",
	"LLM_MODEL",
	"DATABASE_URL",
	"TTS_PROVIDER",
] as const;

export type ServerEnv = Record<(typeof REQUIRED)[number], string>;

export class MissingEnvError extends Error {
	constructor(readonly missing: string[]) {
		super(
			`Thiếu biến môi trường bắt buộc: ${missing.join(", ")}. Sao .env.example thành .env rồi điền giá trị.`,
		);
		this.name = "MissingEnvError";
	}
}

/** Reads the server config from `env`, naming every missing variable at once. */
export function readServerEnv(
	env: Record<string, string | undefined>,
): ServerEnv {
	return readEnv(env, REQUIRED);
}

/** Reads `keys` from `env`, trimmed, naming every missing one at once. */
export function readEnv<const Key extends string>(
	env: Record<string, string | undefined>,
	keys: readonly Key[],
): Record<Key, string> {
	const missing = keys.filter((key) => !env[key]?.trim());
	if (missing.length > 0) throw new MissingEnvError(missing);
	return Object.fromEntries(
		keys.map((key) => [key, env[key]?.trim() ?? ""]),
	) as Record<Key, string>;
}
