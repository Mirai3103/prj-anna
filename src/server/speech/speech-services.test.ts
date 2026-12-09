import { describe, expect, it } from "vitest";
import { createSpeechServices } from "./speech-services";

const providers = [
	{ id: "a", label: "A", service: "service-a" },
	{ id: "b", label: "B", service: "service-b" },
	{ id: "c", label: "C", service: null },
];

describe("speech services", () => {
	it("trả đúng service của provider được chọn", () => {
		const services = createSpeechServices({ providers, defaultId: "a" });

		expect(services.pick("b")).toBe("service-b");
	});

	it("không chọn gì thì dùng provider mặc định", () => {
		const services = createSpeechServices({ providers, defaultId: "a" });

		expect(services.pick(undefined)).toBe("service-a");
		expect(services.pick(null)).toBe("service-a");
		expect(services.pick("")).toBe("service-a");
	});

	it("provider lạ hoặc chưa cấu hình thì quay về mặc định", () => {
		const services = createSpeechServices({ providers, defaultId: "a" });

		expect(services.pick("zzz")).toBe("service-a");
		expect(services.pick("c")).toBe("service-a");
	});

	it("liệt kê mọi provider, đánh dấu cái nào dùng được", () => {
		const services = createSpeechServices({ providers, defaultId: "b" });

		expect(services.defaultId).toBe("b");
		expect(services.options).toEqual([
			{ id: "a", label: "A", available: true },
			{ id: "b", label: "B", available: true },
			{ id: "c", label: "C", available: false },
		]);
	});

	it("provider mặc định chưa cấu hình thì báo lỗi", () => {
		expect(() => createSpeechServices({ providers, defaultId: "c" })).toThrow(
			/"c"/,
		);
	});
});
