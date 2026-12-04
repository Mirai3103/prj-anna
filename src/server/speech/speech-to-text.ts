/**
 * Turns recorded speech into text. One adapter per speech service; the composition root picks one
 * through `STT_PROVIDER`.
 */
export interface SpeechToText {
	/**
	 * What was said in `audio` (as recorded by the browser, e.g. WebM/Opus). `language` is an
	 * ISO 639-1 code such as `vi`. An empty string when nothing was recognised.
	 */
	transcribe(audio: Blob, options: { language: string }): Promise<string>;
}

/** The speech service refused or failed a transcription. */
export class SpeechToTextError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "SpeechToTextError";
	}
}
