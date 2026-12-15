import { useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import { ArrowLeftIcon } from "#/components/ui/icons";
import { cx } from "#/lib/cx";
import { readLiveVoice, writeLiveVoice } from "#/lib/live-voice-preference";
import type { LiveVoiceOption } from "#/lib/live-voices";
import {
	readSpeechProvider,
	type SpeechKind,
	writeSpeechProvider,
} from "#/lib/speech-preferences";
import type { SpeechProviderOption } from "#/server/speech/speech-services";

export interface SpeechSettings {
	options: SpeechProviderOption[];
	defaultId: string;
}

export interface LiveVoiceSettings {
	options: readonly LiveVoiceOption[];
	defaultId: string;
}

const GROUPS: { kind: SpeechKind; title: string; hint: string }[] = [
	{
		kind: "stt",
		title: "Nhận diện giọng nói",
		hint: "Dịch tiếng bạn nói thành chữ khi giữ nút micro.",
	},
	{
		kind: "tts",
		title: "Giọng của Lan",
		hint: "Đọc câu trả lời của Lan thành tiếng.",
	},
];

/**
 * Settings, over the Stage: which speech provider this browser uses for hearing the player and for
 * Lan's voice. A pick applies at once, to the next recording or sentence, and stays in this browser.
 */
export function SettingsPanel({
	settings,
	liveVoice,
}: {
	settings: Record<SpeechKind, SpeechSettings>;
	liveVoice: LiveVoiceSettings;
}) {
	const router = useRouter();

	function goBack() {
		// Opened straight from a link, there is nothing to go back to: start from the front page.
		if (window.history.length > 1) router.history.back();
		else void router.navigate({ to: "/" });
	}

	return (
		<section
			aria-label="Cài đặt"
			className={cx(
				"absolute inset-x-3 top-20 bottom-3 md:inset-y-3 md:right-3 md:left-auto md:w-[min(24rem,calc(100%-1.5rem))]",
				"surface-panel flex min-h-0 animate-slide-up-and-fade flex-col gap-4 overflow-y-auto rounded-xl p-4",
			)}
		>
			<header className="flex items-center gap-2">
				<Button
					variant="ghost"
					shape="circle"
					size="sm"
					aria-label="Quay lại"
					onClick={goBack}
				>
					<ArrowLeftIcon className="size-4" />
				</Button>
				<h2 className="text-base font-semibold text-primary-900">Cài đặt</h2>
			</header>

			{GROUPS.map((group) => (
				<ProviderGroup key={group.kind} {...group} {...settings[group.kind]} />
			))}

			<LiveVoiceGroup {...liveVoice} />

			<p className="text-xs text-neutral-500">
				Lựa chọn chỉ áp dụng cho trình duyệt này.
			</p>
		</section>
	);
}

/**
 * GPT-Live fixes its voice when a Phiên trực tiếp starts, so the browser sends this pick with
 * the next session. The list comes from OpenAI's built-in Live voices, which has no Vietnamese
 * voice yet; the model is still told to speak Vietnamese.
 */
function LiveVoiceGroup({ options, defaultId }: LiveVoiceSettings) {
	// Read after mount: the server has no localStorage, and the first render must match its HTML.
	const [stored, setStored] = useState<string | null>(null);
	useEffect(() => setStored(readLiveVoice()), []);

	const selected =
		options.find((option) => option.id === stored)?.id ??
		options.find((option) => option.id === defaultId)?.id ??
		options[0]?.id ??
		"";

	function select(id: string) {
		writeLiveVoice(id);
		setStored(id);
	}

	return (
		<fieldset className="flex flex-col gap-1.5">
			<legend className="text-sm font-semibold text-primary-900">
				Giọng trò chuyện trực tiếp
			</legend>
			<p className="text-xs text-neutral-600">
				Chỉ dùng cho trang Trò chuyện trực tiếp (/live). Giọng cố định cho cả
				phiên; đổi giọng cần bắt đầu phiên mới.
			</p>
			<select
				aria-label="Giọng trò chuyện trực tiếp"
				value={selected}
				onChange={(event) => select(event.target.value)}
				className="mt-1 w-full rounded-lg border border-primary-200/70 bg-white/70 px-3 py-2 text-sm text-neutral-800 outline-none focus:ring-2 focus:ring-primary-400"
			>
				{options.map((option) => (
					<option key={option.id} value={option.id}>
						{option.label} — {option.description}
						{option.id === defaultId ? " (mặc định)" : ""}
					</option>
				))}
			</select>
			<p className="text-xs text-neutral-500">
				GPT-Live chưa có voice tiếng Việt; model vẫn được dặn nói tiếng Việt.
			</p>
		</fieldset>
	);
}

function ProviderGroup({
	kind,
	title,
	hint,
	options,
	defaultId,
}: { kind: SpeechKind; title: string; hint: string } & SpeechSettings) {
	// Read after mount: the server has no localStorage, and the first render must match its HTML.
	const [stored, setStored] = useState<string | null>(null);
	useEffect(() => setStored(readSpeechProvider(kind)), [kind]);

	// A pick the server can no longer use shows (and acts) as the default.
	const selected = options.some((o) => o.id === stored && o.available)
		? stored
		: defaultId;

	function select(id: string) {
		writeSpeechProvider(kind, id);
		setStored(id);
	}

	return (
		<fieldset className="flex flex-col gap-1.5">
			<legend className="text-sm font-semibold text-primary-900">
				{title}
			</legend>
			<p className="text-xs text-neutral-600">{hint}</p>
			<div className="mt-1 flex flex-col gap-1">
				{options.map((option) => (
					<label
						key={option.id}
						className={cx(
							"flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
							option.available
								? "cursor-pointer hover:bg-primary-500/10"
								: "cursor-not-allowed opacity-50",
							selected === option.id && "bg-primary-500/15",
						)}
					>
						<input
							type="radio"
							name={`${kind}-provider`}
							value={option.id}
							checked={selected === option.id}
							disabled={!option.available}
							onChange={() => select(option.id)}
							className="accent-primary-600"
						/>
						<span className="flex-1 text-neutral-800">{option.label}</span>
						{!option.available ? (
							<span className="text-xs text-neutral-500">chưa cấu hình</span>
						) : option.id === defaultId ? (
							<span className="text-xs text-neutral-500">mặc định</span>
						) : null}
					</label>
				))}
			</div>
		</fieldset>
	);
}
