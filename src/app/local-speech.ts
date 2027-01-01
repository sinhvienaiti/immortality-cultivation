/** Browser adapter for learning only. Never let the browser select a default (possibly remote) voice. */
export class LocalSpeech {
  private readonly synth = globalThis.speechSynthesis;
  private local?: SpeechSynthesisVoice;
  private current?: SpeechSynthesisUtterance;

  constructor() {
    this.prepare();
    this.synth?.addEventListener?.("voiceschanged", this.prepare);
  }

  private readonly prepare = () => {
    if (this.local || !this.synth) return;
    try {
      const voices = this.synth.getVoices().filter(v => v.localService && /^en(?:[-_]|$)/i.test(v.lang));
      this.local = voices.find(v => /^en[-_]US$/i.test(v.lang)) ?? voices[0];
    } catch { /* Retry discovery on voiceschanged or the next word. */ }
  };

  get available() {
    this.prepare();
    return !!this.local;
  }

  get busy() { return !!(this.synth?.speaking || this.synth?.pending); }
  get active() { return !!this.current; }

  // Ignore delayed callbacks after cancellation or a missing end event.
  detach() {
    if (this.current) this.current.onend = this.current.onerror = null;
    this.current = undefined;
  }

  cancel() {
    this.detach();
    try { this.synth?.cancel(); } catch { /* The arbiter still waits for silence. */ }
  }

  speak(text: string, rate: number, volume: number, done: (error: boolean) => void) {
    try {
      if (!this.local) return false;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = this.local;
      utterance.lang = this.local.lang;
      utterance.rate = rate;
      utterance.volume = volume;
      this.current = utterance;
      const ended = (event: Event) => {
        if (this.current !== utterance) return;
        this.detach();
        done(event.type === "error");
      };
      utterance.onend = utterance.onerror = ended;
      this.synth.speak(utterance);
      return true;
    } catch {
      this.detach();
      return false;
    }
  }

  dispose() {
    this.synth?.removeEventListener?.("voiceschanged", this.prepare);
  }
}
