/** Reading aloud: English through the kit's voice, Vietnamese through the browser's own, one thing at a time. */
import { prepareEnglishVoice, PRONUNCIATION_EVENT, setSpeechNotice, speakEnglish, stopSpeech } from "../../kit/speech/speech";

export interface Line { readonly text: string; readonly vietnamese: boolean }
/** The kit cuts a voice off after 20 s, so long texts go in pieces. */
const PIECE = 150;
const VOICES_MS = 1_500;

/** Whole sentences where they fit, else whole words. */
export function pieces(words: readonly string[]): string[] {
  const out: string[] = [];
  let now = "";
  for (const word of words) {
    if (now !== "" && now.length + 1 + word.length > PIECE) { out.push(now); now = ""; }
    now += (now === "" ? "" : " ") + word;
    if (/[.!?]["')]*$/.test(word) && now.length > PIECE / 3) { out.push(now); now = ""; }
  }
  return now === "" ? out : [...out, now];
}

export class Reader {
  private run: AbortController | null = null;
  private told = false;

  constructor(private readonly notice: (text: string) => void) { setSpeechNotice(notice); }

  /** The newest request wins: a fast typist hears the word just typed, not a queue. */
  read(lines: readonly Line[], rate: number, volume: number): void {
    this.stop();
    const { signal } = this.run = new AbortController();
    void (async () => {
      for (const line of lines) {
        if (signal.aborted) return;
        await (line.vietnamese ? this.vietnamese(line.text, rate, volume, signal) : this.english(line.text, rate, volume, signal));
      }
    })().catch((error: unknown) => console.warn("scripture: reading aloud stopped.", error));
  }

  stop(): void {
    if (this.run === null) return;
    this.run.abort();
    this.run = null;
    stopSpeech();
  }

  dispose(): void {
    this.stop();
    setSpeechNotice(() => {});
  }

  private async english(text: string, rate: number, volume: number, signal: AbortSignal): Promise<void> {
    if ((await prepareEnglishVoice(true)) === null || signal.aborted) return;
    await new Promise<void>((done) => {
      signal.addEventListener("abort", () => done(), { once: true });
      window.addEventListener(PRONUNCIATION_EVENT, (event) => { if (!(event as CustomEvent<{ active: boolean }>).detail.active) done(); }, { signal });
      speakEnglish(text, { enabled: true, rate, volume });
    });
  }

  private async vietnamese(text: string, rate: number, volume: number, signal: AbortSignal): Promise<void> {
    if (typeof speechSynthesis === "undefined") return;
    const find = () => speechSynthesis.getVoices().filter((voice) => /^vi\b/i.test(voice.lang)).sort((a, b) => Number(b.localService) - Number(a.localService))[0];
    for (const until = performance.now() + VOICES_MS; find() === undefined && speechSynthesis.getVoices().length === 0 && performance.now() < until;) await new Promise((done) => setTimeout(done, 100));
    const voice = find();
    if (signal.aborted) return;
    if (voice === undefined) {
      if (!this.told) this.notice("No Vietnamese voice is available on this device.");
      this.told = true;
      return;
    }
    await new Promise<void>((done) => {
      const speech = new SpeechSynthesisUtterance(text);
      Object.assign(speech, { voice, lang: voice.lang, rate, volume });
      speech.onend = speech.onerror = () => done();
      signal.addEventListener("abort", () => done(), { once: true });
      speechSynthesis.speak(speech);
    });
  }
}
