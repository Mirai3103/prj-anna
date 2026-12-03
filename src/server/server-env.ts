/** Env vars the server cannot start without. STT/TTS vars join this list with the speech ticket. */
const REQUIRED = [
	"LLM_BASE_URL",
	"LLM_API_KEY",
	"LLM_MODEL",
	"DATABASE_URL",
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
	const missing = REQUIRED.filter((key) => !env[key]?.trim());
	if (missing.length > 0) throw new MissingEnvError(missing);
	return Object.fromEntries(
		REQUIRED.map((key) => [key, env[key]?.trim() ?? ""]),
	) as ServerEnv;
}
