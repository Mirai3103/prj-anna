import { createFileRoute } from "@tanstack/react-router";
import { SettingsPanel } from "#/components/settings/settings-panel";
import { getLiveVoiceSettingsFn } from "#/server/live.functions";
import { getSpeechSettingsFn } from "#/server/settings.functions";

/** Settings over the Stage; the Stage and the Conversation list stay where they are. */
export const Route = createFileRoute("/_stage/settings")({
	loader: async () => {
		const [settings, liveVoice] = await Promise.all([
			getSpeechSettingsFn(),
			getLiveVoiceSettingsFn(),
		]);
		return { settings, liveVoice };
	},
	component: SettingsPage,
});

function SettingsPage() {
	const { settings, liveVoice } = Route.useLoaderData();
	return <SettingsPanel settings={settings} liveVoice={liveVoice} />;
}
