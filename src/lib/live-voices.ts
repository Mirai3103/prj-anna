/**
 * GPT-Live built-in voices, from OpenAI's Live conversations guide. The guide's table has no
 * Vietnamese voice, but the model still follows the Vietnamese instructions in `prompts.ts`.
 */
export interface LiveVoiceOption {
	id: string;
	label: string;
	description: string;
}

export const DEFAULT_LIVE_VOICE = "marin";

export const LIVE_VOICES: readonly LiveVoiceOption[] = [
	{ id: "marin", label: "Marin", description: "Mặc định của GPT-Live" },
	{ id: "pearl", label: "Pearl", description: "English · Australian · Nữ" },
	{ id: "quartz", label: "Quartz", description: "English · Australian · Nữ" },
	{ id: "ripple", label: "Ripple", description: "English · Australian · Nam" },
	{ id: "halo", label: "Halo", description: "English · British · Nữ" },
	{ id: "vesper", label: "Vesper", description: "English · British · Nam" },
	{ id: "willow", label: "Willow", description: "English · Irish · Nữ" },
	{ id: "stone", label: "Stone", description: "English · Irish · Nam" },
	{ id: "gleam", label: "Gleam", description: "English · North American · Nữ" },
	{
		id: "meridian",
		label: "Meridian",
		description: "English · North American · Nam",
	},
	{ id: "bossa", label: "Bossa", description: "Portuguese · Brazilian · Nữ" },
	{ id: "tempo", label: "Tempo", description: "Portuguese · Brazilian · Nam" },
	{ id: "beacon", label: "Beacon", description: "English · Filipino · Nam" },
	{ id: "delta", label: "Delta", description: "English · Southern US · Nữ" },
	{ id: "cinder", label: "Cinder", description: "English · Southern US · Nam" },
	{
		id: "calandria",
		label: "Calandria",
		description: "Spanish · Argentine · Nữ",
	},
	{ id: "compas", label: "Compás", description: "Spanish · Argentine · Nam" },
	{ id: "hornero", label: "Hornero", description: "Spanish · Argentine · Nam" },
	{
		id: "luciernaga",
		label: "Luciérnaga",
		description: "Spanish · Mexican · Nữ",
	},
	{ id: "destello", label: "Destello", description: "Spanish · Mexican · Nam" },
	{ id: "nuri", label: "Nuri", description: "German · Nữ" },
	{ id: "juni", label: "Juni", description: "German · Nữ" },
	{ id: "flitz", label: "Flitz", description: "German · Nam" },
	{ id: "brise", label: "Brise", description: "French · Nữ" },
	{ id: "sillage", label: "Sillage", description: "French · Nam" },
	{ id: "nira", label: "Nira", description: "Hindi · Nữ" },
	{ id: "harema", label: "Harema", description: "Japanese · Nữ" },
	{ id: "shida", label: "Shida", description: "Japanese · Nam" },
	{ id: "noeul", label: "Noeul", description: "Korean · Nữ" },
];

export function isLiveVoice(id: string): boolean {
	return LIVE_VOICES.some((voice) => voice.id === id);
}
