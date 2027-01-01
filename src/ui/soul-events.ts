import type { ChainFeedback } from "./chain-feedback";
import type { SimEvent, SoulBubble, World } from "../content/types";
import type { WordSignal } from "./word-fx-events";

export const soulKey = (seat: number, id: number) => "soul-" + seat + "-" + id;

/** Route progress against the last displayed batch, never the reused live-word slot. */
export class SoulEvents {
  readonly pending: WordSignal[] = [];
  readonly done: Extract<SimEvent, {type:"soul-word"}>[] = [];
  readonly attempts: number[] = [];
  readonly rejected: number[] = [];
  short = false;
  spent = false;
  private readonly routes = new Map<number, SoulBubble>();
  constructor(private readonly seat: number) {}
  remember(bubbles: readonly SoulBubble[]) {
    this.routes.clear();
    for (const b of bubbles) this.routes.set(b.word, b);
  }
  read(events: readonly SimEvent[], feedback?: ChainFeedback, time = 0) {
    for (const e of events) {
      if (e.type === "rejected" && e.command === "soul-cast") {
        const slot = this.attempts.shift();
        if (slot && (e.reason === "target" || e.reason === "cooldown")) this.rejected.push(slot);
      }
      if (!("seat" in e) || e.seat !== this.seat) continue;
      feedback?.read(e, time);
      if (e.type === "soul-short" || e.type === "soul-spend") {
        this.attempts.shift();
        if (e.type === "soul-short") this.short = true;
        else this.spent = true;
      }
      if (e.type === "word-released") this.routes.delete(e.word);
      if (e.type === "soul-word") { this.done.push(e); continue; }
      if (e.type !== "word-progress" && e.type !== "word-complete") continue;
      const b = this.routes.get(e.word);
      if (!b) continue;
      const key = soulKey(this.seat, b.id), generation = b.id;
      if (e.type === "word-complete") this.pending.push({ key, generation, kind:"finish", text:e.text, action:b.id, seat:this.seat });
      else if (e.result === "wrong") this.pending.push({ key, generation, kind:"wrong", typed:e.typed, letter:String.fromCharCode(97 + e.letter) });
      else if (e.result === "back") this.pending.push({ key, generation, kind:"back", typed:e.typed });
      else if (e.result === "advance" || e.result === "lock") this.pending.push({ key, generation, kind:"correct", typed:e.typed, text:b.text });
    }
  }
  clear() {
    this.pending.length = this.done.length = this.rejected.length = 0;
    this.short = this.spent = false;
  }
}

// Presentation only. The sword bridge reads last frame's centres before the UI recycles them.
type Centres = {id:number; x:number; y:number; z:number}[];
export const soulCentres = new WeakMap<World, Map<number, Centres>>();
