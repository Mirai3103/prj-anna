import {
	CONVERSATION_LANGUAGE_LABELS,
	CONVERSATION_LANGUAGES,
	type ConversationLanguage,
} from "#/lib/conversation-language";
import { cx } from "#/lib/cx";

interface LanguagePickerProps {
	value: ConversationLanguage;
	onChange(language: ConversationLanguage): void;
	disabled?: boolean;
	className?: string;
}

/**
 * Nút chọn ngôn ngữ (Tiếng Việt / English) hiển thị trước khi bắt đầu Cuộc trò chuyện hoặc Phiên trực tiếp.
 * Sau khi đã gửi tin nhắn đầu tiên / bắt đầu phiên, chuyển sang `LanguageBadge` chỉ đọc để không đổi giữa chừng.
 */
export function LanguagePicker({
	value,
	onChange,
	disabled = false,
	className,
}: LanguagePickerProps) {
	return (
		<fieldset
			aria-label="Ngôn ngữ hội thoại"
			className={cx(
				"inline-flex items-center gap-0.5 rounded-full border border-primary-200/80 bg-white/75 p-0.5 shadow-xs",
				className,
			)}
		>
			{CONVERSATION_LANGUAGES.map((lang) => {
				const active = value === lang;
				return (
					<button
						key={lang}
						type="button"
						aria-pressed={active}
						disabled={disabled}
						onClick={() => {
							if (!active) onChange(lang);
						}}
						className={cx(
							"rounded-full px-3 py-1 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60",
							active
								? "bg-primary-500 text-white shadow-xs"
								: "text-primary-700 hover:bg-primary-500/10",
						)}
					>
						{CONVERSATION_LANGUAGE_LABELS[lang]}
					</button>
				);
			})}
		</fieldset>
	);
}

/** Nhãn chỉ đọc cho ngôn ngữ đã khóa của Cuộc trò chuyện / Phiên trực tiếp. */
export function LanguageBadge({
	language,
	className,
}: {
	language: ConversationLanguage;
	className?: string;
}) {
	return (
		<span
			title="Ngôn ngữ đã cố định cho cuộc trò chuyện này"
			className={cx(
				"inline-flex items-center rounded-full border border-primary-200/70 bg-white/60 px-2 py-0.5 text-[11px] font-semibold text-primary-700",
				className,
			)}
		>
			{CONVERSATION_LANGUAGE_LABELS[language]}
		</span>
	);
}
