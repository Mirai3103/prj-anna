import OpenAI from "openai";
import type { ConnectClientEvent } from "openai/resources/live/sideband";
import { SidebandWS } from "openai/resources/live/sideband/ws";
import type { LiveProvider } from "./live-service";

/** Official OpenAI adapter for GPT-Live WebRTC sessions and their server sideband. */
export function createOpenAILiveProvider(apiKey: string): LiveProvider {
	const client = new OpenAI({ apiKey, maxRetries: 0 });

	return {
		async createSession({ sdp, config }) {
			const result = await client.live.create({
				session: {
					model: config.liveModel,
					instructions: config.instructions,
					audio: { output: { voice: config.voice } },
					delegation: {
						type: "responses",
						responses: {
							model: config.backendModel,
							instructions: config.backendInstructions,
							tools: config.tools,
							tool_choice: "auto",
							parallel_tool_calls: false,
						},
					},
				},
				transport: { type: "webrtc", sdp },
			});
			return {
				providerSessionId: result.session.id,
				answerSdp: result.transport.sdp,
			};
		},

		attachSideband(providerSessionId, handlers) {
			const sideband = new SidebandWS(
				client,
				{ session_id: providerSessionId, graceful_close: true },
				{ reconnect: null },
			);
			sideband.on("event", (event) => handlers.onEvent(event));
			sideband.on("error", (error) => handlers.onError(error));
			sideband.on("close", () => handlers.onClose());

			return {
				send(event) {
					sideband.send(event as unknown as ConnectClientEvent);
				},
				close() {
					sideband.close();
				},
			};
		},
	};
}
