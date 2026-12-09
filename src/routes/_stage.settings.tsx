import { createFileRoute } from "@tanstack/react-router";
import { SettingsPanel } from "#/components/settings/settings-panel";
import { getSpeechSettingsFn } from "#/server/settings.functions";

/** Settings over the Stage; the Stage and the Conversation list stay where they are. */
export const Route = createFileRoute("/_stage/settings")({
	loader: () => getSpeechSettingsFn(),
	component: SettingsPage,
});

function SettingsPage() {
	return <SettingsPanel settings={Route.useLoaderData()} />;
}
