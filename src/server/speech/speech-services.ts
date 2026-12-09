/** One speech provider a player may pick, as shown on the settings page. */
export interface SpeechProviderOption {
	/** The provider's name, as in `STT_PROVIDER` / `TTS_PROVIDER` and as the client sends it. */
	id: string;
	/** What the player reads. */
	label: string;
	/** Whether the server has what it needs (its env vars) to use it. */
	available: boolean;
}

export interface SpeechProviderEntry<Service> {
	id: string;
	label: string;
	/** `null` when the provider is not configured on this server. */
	service: Service | null;
}

/** The speech providers of one kind (STT or TTS), one of them the default. */
export interface SpeechServices<Service> {
	/** Every known provider, configured or not. */
	options: SpeechProviderOption[];
	/** The provider used when the player has not picked one (`STT_PROVIDER` / `TTS_PROVIDER`). */
	defaultId: string;
	/**
	 * The service for `id`. An `id` that is missing, unknown or not configured gets the default,
	 * so a stale choice in the browser never breaks speech.
	 */
	pick(id: string | null | undefined): Service;
}

export function createSpeechServices<Service>({
	providers,
	defaultId,
}: {
	providers: SpeechProviderEntry<Service>[];
	defaultId: string;
}): SpeechServices<Service> {
	const services = new Map<string, Service>();
	for (const { id, service } of providers) {
		if (service) services.set(id, service);
	}
	const fallback = services.get(defaultId);
	if (!fallback) {
		throw new Error(`Provider mặc định "${defaultId}" chưa được cấu hình`);
	}

	return {
		options: providers.map(({ id, label, service }) => ({
			id,
			label,
			available: service !== null,
		})),
		defaultId,
		pick: (id) => (id ? services.get(id) : undefined) ?? fallback,
	};
}
