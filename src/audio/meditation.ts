/** Tĩnh Tu presentation only: consumes drained session events, never writes to the session. */
import type { SessionEvent } from "../tinh-tu/sim/session";
import { RecordedCardAudio, SilentMixer, type AudioPlayback, type CardAudio, type UiSound } from "./hooks";

export class MeditationAudio {
  readonly mixer: SilentMixer;
  private active = false;
  private water: AudioPlayback | undefined;
  private nextWater = 0;
  private lastLeaf = -Infinity;
  private disposed = false;
  constructor(private readonly audio: CardAudio = new RecordedCardAudio(), private readonly reduced = () => false) {
    this.mixer = new SilentMixer(16, audio);
    audio.preload();
  }
  cue(id: UiSound | "meditation-leaf-arrive" | "meditation-heart-demon" | "meditation-enlighten", now: number): void {
    if (this.disposed) return;
    this.mixer.play(id, now, { gainDb: this.reduced() ? -6 : 0, ...(this.reduced() ? { duration: .6 } : {}) });
  }
  start(now: number): void {
    this.stop();
    if (this.disposed) return;
    this.active = true; this.nextWater = now; this.lastLeaf = -Infinity;
  }
  events(events: readonly SessionEvent[], now: number): void {
    if (!this.active || this.disposed) return;
    for (const event of events) {
      if (event.type === "done" && event.kind === "tam-ma") this.cue("meditation-heart-demon", now);
      else if (event.type === "spawn" && event.tick - this.lastLeaf >= (this.reduced() ? 36 : 8)) {
        this.cue("meditation-leaf-arrive", now); this.lastLeaf = event.tick;
      } else if (event.type === "end") {
        this.stop();
      }
    }
  }
  frame(now: number): void {
    if (!this.active || this.disposed || now < this.nextWater) return;
    if (this.water?.isActive?.()) return;
    this.mixer.play("meditation-water-loop", now, { bus: "ambience", gainDb: this.reduced() ? -6 : 0, fadeSeconds: .08 });
    this.water = this.mixer.lastPlayback;
    // Missing/locked audio retries at most twice a second; never queues delayed sounds.
    this.nextWater = now + (this.water?.durationMs ?? 500);
  }
  stop(): void {
    this.active = false; this.water?.(); this.water = undefined;
  }
  dispose(): void {
    this.stop(); this.disposed = true; this.mixer.dispose(); this.audio.dispose();
  }
}
