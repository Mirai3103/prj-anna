import { describe, expect, it } from "vitest";
import { createDb } from "#/db";
import {
	createLiveService,
	type LiveProvider,
	type LiveSessionConfig,
	type LiveSidebandConnection,
	type LiveSidebandHandlers,
	LiveUnavailableError,
} from "./live-service";

function setup(withProvider = true) {
	const db = createDb(":memory:");
	const sent: Record<string, unknown>[] = [];
	let handlers: LiveSidebandHandlers | undefined;
	let closed = false;
	let config: LiveSessionConfig | undefined;
	let nowValue = new Date("2026-06-01T10:00:00Z");

	const provider: LiveProvider = {
		async createSession(input) {
			config = input.config;
			return { providerSessionId: "provider-1", answerSdp: "answer-sdp" };
		},
		attachSideband(_id, nextHandlers) {
			handlers = nextHandlers;
			const connection: LiveSidebandConnection = {
				send(event) {
					sent.push(event);
				},
				close() {
					closed = true;
				},
			};
			return connection;
		},
	};

	const service = createLiveService({
		db,
		provider: withProvider ? provider : null,
		liveModel: "gpt-live-1.1",
		backendModel: "gpt-6-luna",
		voice: "marin",
		random: () => 0,
		now: () => nowValue,
	});

	return {
		service,
		sent,
		get closed() {
			return closed;
		},
		get config() {
			return config;
		},
		handlers() {
			if (!handlers) throw new Error("sideband chưa được gắn");
			return handlers;
		},
		advance(ms: number) {
			nowValue = new Date(nowValue.getTime() + ms);
		},
	};
}

describe("start", () => {
	it("tạo Cuộc trò chuyện, Phiên trực tiếp và cấu hình backend", async () => {
		const ctx = setup();

		const session = await ctx.service.start("offer-sdp");

		expect(session.liveSessionId).toBeTruthy();
		expect(session.conversationId).toBeTruthy();
		expect(ctx.config).toMatchObject({
			liveModel: "gpt-live-1.1",
			backendModel: "gpt-6-luna",
			voice: "marin",
		});
		expect(ctx.config?.tools.map((tool) => tool.name)).toContain("roll_dice");
		expect((await ctx.service.list())[0]).toMatchObject({
			id: session.liveSessionId,
			status: "active",
		});
	});

	it("dùng giọng người chơi chọn, tên không hợp lệ quay về giọng máy chủ", async () => {
		const selected = setup();
		await selected.service.start("offer-sdp", "quartz");
		expect(selected.config?.voice).toBe("quartz");

		const fallback = setup();
		await fallback.service.start("offer-sdp", "khong-co");
		expect(fallback.config?.voice).toBe("marin");
		expect(fallback.service.defaultVoice).toBe("marin");
	});

	it("chưa cấu hình provider thì từ chối bắt đầu", async () => {
		const { service } = setup(false);

		await expect(service.start("offer-sdp")).rejects.toBeInstanceOf(
			LiveUnavailableError,
		);
	});
});

describe("transcript", () => {
	it("gộp delta thành đoạn, đặt tiêu đề từ câu đầu của người chơi", async () => {
		const { service, handlers } = setup();
		const session = await service.start("offer-sdp");
		const sideband = handlers();

		sideband.onEvent({
			type: "session.input_transcript.delta",
			event_id: "e1",
			delta: "Chào",
			start_ms: 0,
			end_ms: 500,
		});
		sideband.onEvent({
			type: "session.input_transcript.delta",
			event_id: "e2",
			delta: " Lan",
			start_ms: 2100,
			end_ms: 2500,
		});

		const view = await service.get(session.liveSessionId);

		expect(view?.title).toBe("Chào");
		expect(
			view?.events.map((event) => ({
				kind: event.kind,
				text: event.text,
				startMs: event.startMs,
				endMs: event.endMs,
			})),
		).toEqual([
			{
				kind: "user_transcript",
				text: "Chào",
				startMs: 0,
				endMs: 500,
			},
		]);
	});

	it("kết thúc phiên thì ghi nốt đoạn đang mở và đóng kết nối", async () => {
		const ctx = setup();
		const session = await ctx.service.start("offer-sdp");
		ctx.handlers().onEvent({
			type: "session.output_transcript.delta",
			event_id: "e3",
			delta: "Xin chào",
			start_ms: 10,
			end_ms: 900,
		});

		await ctx.service.end(session.liveSessionId);

		const view = await ctx.service.get(session.liveSessionId);
		expect(view?.status).toBe("ended");
		expect(view?.events.map((event) => event.text)).toContain("Xin chào");
		expect(ctx.sent.at(-1)).toMatchObject({ type: "session.close" });
		expect(ctx.closed).toBe(true);
	});
});

describe("delegated tools", () => {
	it("chạy function call, lưu call/result và gửi kết quả rồi response.create", async () => {
		const { service, handlers, sent } = setup();
		const session = await service.start("offer-sdp");

		handlers().onEvent({
			type: "response.event",
			event_id: "e4",
			event: {
				type: "response.output_item.done",
				item: {
					type: "function_call",
					call_id: "call_1",
					name: "roll_dice",
					arguments: "{}",
				},
			},
		});
		handlers().onEvent({
			type: "response.event",
			event_id: "e5",
			event: { type: "response.completed" },
		});

		const view = await service.get(session.liveSessionId);
		const toolEvents = view?.events.filter(
			(event) => event.kind === "tool_call" || event.kind === "tool_result",
		);
		expect(toolEvents?.map((event) => event.kind)).toEqual([
			"tool_call",
			"tool_result",
		]);
		expect(sent[0]).toMatchObject({
			type: "response.item.create",
			item: { type: "function_call_output", call_id: "call_1" },
		});
		const item = sent[0]?.item as { output?: string };
		expect(JSON.parse(item.output ?? "null")).toEqual({
			dice: [1, 1],
			total: 2,
		});
		expect(sent[1]).toMatchObject({ type: "response.create" });
	});

	it("không chạy lại cùng một event khi sideband replay", async () => {
		const { service, handlers } = setup();
		const session = await service.start("offer-sdp");
		const event = {
			type: "response.event",
			event_id: "e6",
			event: {
				type: "response.output_item.done",
				item: {
					type: "function_call",
					call_id: "call_2",
					name: "roll_dice",
					arguments: "{}",
				},
			},
		};

		handlers().onEvent(event);
		handlers().onEvent(event);

		const view = await service.get(session.liveSessionId);
		expect(
			view?.events.filter((entry) => entry.kind === "tool_call"),
		).toHaveLength(1);
	});

	it("sideband đóng bất thường thì đánh dấu phiên thất bại", async () => {
		const { service, handlers } = setup();
		const session = await service.start("offer-sdp");

		handlers().onClose();

		const view = await service.get(session.liveSessionId);
		expect(view?.status).toBe("failed");
		expect(view?.error).toContain("mất kết nối");
	});

	it("lưu ngôn ngữ en đã chọn cho Phiên trực tiếp và truyền prompt tiếng Anh cho cả Live lẫn backend", async () => {
		const ctx = setup();
		const session = await ctx.service.start("offer-sdp", "marin", "en");

		expect(ctx.config?.instructions).toContain(
			"This session is permanently locked to English.",
		);
		expect(ctx.config?.backendInstructions).toContain(
			"MANDATORY LANGUAGE FOR THIS CONVERSATION: ENGLISH",
		);

		const view = await ctx.service.get(session.liveSessionId);
		expect(view?.language).toBe("en");

		const listed = await ctx.service.list();
		expect(listed[0]?.language).toBe("en");
	});
});
