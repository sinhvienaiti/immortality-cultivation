import { LocalSpeech } from "../app/local-speech";
import { PRONUNCIATION_EVENT } from "../kit/speech/speech";
import type { AudioPlayback } from "./hooks";
import type { Speed, WordBank, fadeVoice } from "./word-bank";

interface Request {
  text: string;
  rate: Speed;
  buffer?: AudioBuffer;
  deadline: number;
  failed?: () => void;
}

type Line = { rank: number; deadline: number; play: (after: number) => AudioPlayback | undefined };

export interface VoiceOptions {
  bank: () => WordBank | undefined;
  volume: () => number;
  enabled: () => boolean;
  duck?: (reading: boolean) => void;
  notice?: (message: string) => void;
}

/** One owner for recorded words, machine speech and spoken battle lines. */
export class WordVoice {
  private readonly speech = new LocalSpeech();
  private warned = false;
  private reading = false;
  private file?: AudioPlayback;
  private tail?: ReturnType<typeof fadeVoice>;
  private line?: { rank: number; stop: AudioPlayback };
  private waitingLine?: Line;
  private waiting?: Request;
  private cancelLoad?: () => void;
  private cancelAt = Infinity;
  private revision = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private disposed = false;

  constructor(private readonly options: VoiceOptions) {}

  get busy() { return this.reading || !!this.waiting || !!this.cancelLoad; }
  get bank() { return this.options.bank(); }

  private state(active: boolean) {
    if (this.reading === active) return;
    this.reading = active;
    this.options.duck?.(active);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(PRONUNCIATION_EVENT, { detail: { active } }));
  }

  private cut(playback: AudioPlayback) {
    if (playback.isActive?.() === false) return;
    if (!playback.fade) return playback();
    // Cancelling a scheduled replacement must not move the original fade deadline.
    const tail = playback.fade();
    if (tail) this.tail = tail;
  }

  private unavailable(failed?: () => void) {
    if (!this.warned) {
      this.warned = true;
      this.options.notice?.("No local English voice available.");
    }
    failed?.();
  }

  say(text: string, rate: Speed = 1, failed?: () => void, mode: "play" | "replay" = "play"): boolean {
    if (!text || this.disposed || !this.options.enabled() || !this.options.volume()) return false;
    const deadline = performance.now() + 250;
    if (mode === "play") this.interrupt();
    const buffer = this.bank?.find(text, rate);
    this.bank?.warm([text], rate, true);
    if (!buffer && !this.speech.available) {
      // A missed replay only warms the cache. The current source still owns ducking and its end.
      if (mode === "replay") {
        this.unavailable();
        return false;
      }
      // A review is still on screen. Combat words keep their original deadline
      // and must never start on late decode. A new request or pause unsubscribes.
      if (failed && rate === 1) {
        this.cancelLoad = this.bank?.onReviewLoad(text, () => {
          this.cancelLoad = undefined;
          if (this.disposed || !this.options.enabled() || !this.options.volume()) return;
          const ready = this.bank?.find(text, rate);
          if (ready) this.waiting = { text, rate, buffer: ready, deadline: performance.now() + 250, failed };
          else this.unavailable(failed);
          this.pump();
        });
        if (this.cancelLoad) {
          this.state(false);
          return true;
        }
      }
      this.unavailable();
      this.pump();
      return false;
    }
    if (mode === "replay") this.interrupt();
    this.waiting = { text, rate, buffer, deadline, failed };
    this.pump();
    return true;
  }

  callout(rank: number, play: Line["play"]) {
    if (this.disposed || !this.options.volume()) return;
    const now = performance.now();
    if (this.waitingLine && this.waitingLine.deadline >= now && this.waitingLine.rank > rank) return;
    this.waitingLine = { rank, play, deadline: now + 800 };
    this.pump();
  }

  private cancelMachine() {
    this.cancelAt = performance.now() + 1000;
    this.speech.cancel();
  }

  private interrupt() {
    this.revision++;
    this.cancelLoad?.();
    this.cancelLoad = undefined;
    this.waiting = undefined;
    if (this.line) this.cut(this.line.stop);
    if (this.file) this.cut(this.file);
    this.line = this.file = undefined;
    if (this.speech.active) this.cancelMachine();
  }

  private pump = (): void => {
    clearTimeout(this.timer);
    if (this.disposed || this.cancelLoad) return;
    const now = performance.now();
    if (this.tail && this.tail.remaining() <= 0) this.tail = undefined;
    if (this.waiting && now > this.waiting.deadline) {
      const expired = this.waiting;
      this.waiting = undefined;
      const revision = this.revision;
      this.state(false);
      expired.failed?.();
      // A listening card can close or start the next voice synchronously.
      // A started voice has already cleared waiting and owns its own timer.
      if (revision !== this.revision) return;
    }
    if (this.waitingLine && now > this.waitingLine.deadline) this.waitingLine = undefined;
    if (this.file) return; // onended owns the release
    if (this.speech.busy) {
      if (now >= this.cancelAt || this.cancelAt === Infinity) {
        this.cancelMachine();
        if (!this.waiting) this.state(false);
        if (!this.speech.busy) return this.pump();
      }
      const left = Math.min(this.cancelAt, this.waiting?.deadline ?? Infinity) - now;
      this.timer = setTimeout(this.pump, Math.max(1, Math.min(10, left)));
      return;
    }
    // Some engines never dispatch end/error after cancel.
    this.speech.detach();
    this.cancelAt = Infinity;
    const request = this.waiting;
    if (request && this.options.enabled() && this.options.volume()) {
      if (!request.buffer && this.tail) {
        this.timer = setTimeout(this.pump, Math.max(1, Math.ceil(this.tail.remaining() * 1000)));
        return;
      }
      this.waiting = undefined;
      this.state(true);
      if (request.buffer) {
        const player = this.bank!.play(request.buffer, this.tail?.until ?? 0, () => {
          if (this.file !== player) return;
          this.file = undefined;
          this.pump();
        });
        this.file = player;
        return;
      }
      this.cancelAt = now + 5000;
      if (this.speech.speak(request.text, request.rate, this.options.volume(), error => {
        this.cancelAt = performance.now() + 1000;
        if (error) this.unavailable(request.failed);
        this.pump();
      })) {
        if (this.speech.active) this.timer = setTimeout(this.pump, 10);
        return;
      }
      this.state(false);
      this.unavailable(request.failed);
      return this.pump();
    }
    this.waiting = undefined;
    this.state(false);
    const next = this.waitingLine;
    this.waitingLine = undefined;
    if (!next || !this.options.volume()) return;
    if (this.line && this.line.stop.isActive?.() !== false) {
      if (this.line.rank >= next.rank) return;
      this.cut(this.line.stop);
    }
    const stop = next.play(this.tail?.until ?? 0);
    this.line = stop ? { rank: next.rank, stop } : undefined;
  };

  stop() {
    this.waitingLine = undefined;
    this.interrupt();
    clearTimeout(this.timer);
    this.state(false);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    this.tail?.stop();
    this.speech.dispose();
  }
}
