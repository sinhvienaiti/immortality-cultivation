import type { MatchRunner } from "../app/match";
import type { SimEvent, World } from "../content/types";
import type { Speed } from "./word-bank";
import type { WordVoice } from "./word-voice";

const speedFor = (wpm: number): Speed => wpm >= 75 ? 1.2 : wpm >= 45 ? 1.1 : 1;
const clean = (word: string) => word.replace(/[.,?!]+$/, "");

/** Presentation time only. A pause breaks the interval without changing the selected speed. */
export class WordEvents {
  private speed: Speed;
  private candidate?: Speed;
  private readonly samples: number[] = [];
  private previous?: number;
  private keys = 0;
  private last = "";
  private readonly completed = new Map<number, number>();
  private golden?: { id: number; text: string; words: string[]; spoken: Set<number> };
  private warmed = false;
  private prefix: SimEvent[] = [];
  private locked?: number;
  private readonly assigned = new Map<number, string>();

  constructor(private readonly voice: WordVoice, private readonly seat: number, initialWpm: number,
    private readonly deck: readonly string[]) {
    this.speed = speedFor(initialWpm);
  }

  preload() {
    if (!this.warmed && this.voice.bank) {
      this.voice.bank.warm(this.deck, this.speed);
      this.warmed = true;
    }
  }

  prepare(texts: readonly string[]) {
    this.voice.bank?.warm(texts, this.speed, true);
  }

  pause() {
    this.previous = undefined;
    this.keys = 0;
    this.candidate = undefined;
    this.voice.stop();
  }

  study(text: string) {
    this.keys = text.length;
    this.complete(text);
  }

  replay() { return !!this.last && this.voice.say(this.last, 1, undefined, "replay"); }

  private complete(text: string) {
    const now = performance.now();
    if (this.previous !== undefined && now > this.previous) {
      this.samples.push(12000 * this.keys / (now - this.previous));
      if (this.samples.length > 5) this.samples.shift();
      const sorted = [...this.samples].sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      const next = speedFor((sorted[middle]! + sorted[Math.floor((sorted.length - 1) / 2)]!) / 2);
      if (next !== this.speed && next === this.candidate) {
        this.speed = next;
        this.voice.bank?.pin(this.golden?.words ?? [], next);
        this.voice.bank?.warm(this.deck, next);
      }
      this.candidate = next;
    }
    this.previous = now;
    this.keys = 0;
    this.last = text;
    this.voice.say(text, this.speed);
  }

  // Only drain the presentation queue. The simulation keeps its own lastTick.
  // Local events must still follow the entire world batch when the frame runs.
  afterKey(world: World) {
    if (!world.seats[this.seat]?.human) return;
    const events = world.events.drain();
    for (const e of events) this.prefix.push(e);
    this.observe(events);
  }

  drainFrame(runner: MatchRunner, live: boolean) {
    const fresh = runner.drain();
    if (live && runner.world.seats[this.seat]?.human) this.observe(fresh);
    if (!this.prefix.length) return fresh;
    const events = this.prefix.concat(fresh);
    this.prefix = [];
    return events;
  }

  private unlock(word: number) {
    if (word !== this.locked) return;
    this.locked = undefined;
    this.voice.bank?.prefer(undefined, this.speed);
  }

  observe(events: readonly SimEvent[]) {
    this.preload();
    for (const e of events) {
      if (!("seat" in e) || e.seat !== this.seat) continue;
      switch (e.type) {
        case "word-released":
          this.unlock(e.word);
          break;
        case "word-assigned":
          this.unlock(e.word);
          this.completed.delete(e.word);
          this.assigned.set(e.word, e.text);
          this.prepare([e.text]);
          break;
        case "word-progress":
          if (e.result === "lock") {
            const text = this.assigned.get(e.word);
            this.locked = e.word;
            this.voice.bank?.prefer(text, this.speed);
            if (text) this.prepare([text]);
          }
          if (e.result === "back" && e.typed === 0) this.unlock(e.word);
          if (e.result !== "asleep" && e.result !== "back") this.keys++;
          break;
        case "word-complete":
          if (this.completed.get(e.word) === e.tick) break;
          this.unlock(e.word);
          this.completed.set(e.word, e.tick);
          this.keys++;
          this.complete(e.text);
          break;
        case "golden-open": {
          const words = e.text.split(" ").map(clean);
          this.golden = { id: e.id, words, text: e.text, spoken: new Set() };
          this.voice.bank?.pin(words, this.speed);
          break;
        }
        case "golden-progress": {
          const g = this.golden;
          if (!g || e.id !== g.id || e.result === "back") break;
          this.keys++;
          if (e.result !== "right" || !e.typed || g.spoken.has(e.typed) ||
              (e.typed !== g.text.length && g.text[e.typed] !== " ")) break;
          const word = clean(g.text.slice(g.text.lastIndexOf(" ", e.typed - 1) + 1, e.typed));
          if (!word) break;
          g.spoken.add(e.typed);
          this.complete(word);
          break;
        }
        case "golden-done":
        case "golden-gone":
          if (this.golden?.id === e.id) {
            this.golden = undefined;
            this.voice.bank?.pin([], this.speed);
          }
          break;
      }
    }
  }
}
