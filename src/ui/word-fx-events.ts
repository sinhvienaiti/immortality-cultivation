import type { SimEvent, World } from "../content/types";
import type { BanQuyetView } from "./ban-quyet";

type WordIdentity = { readonly key: string; readonly generation: number };
export type WordSignal = WordIdentity & (
  | { readonly kind: "correct"; readonly typed: number; readonly text?: string }
  | { readonly kind: "back"; readonly typed: number }
  | { readonly kind: "wrong"; readonly typed: number; readonly letter: string }
  | { readonly kind: "assigned" }
  | { readonly kind: "finish"; readonly text: string; readonly action: number; readonly seat: number });

/** Capture event identity before a released store index is recycled or a Seal disappears. */
export class WordFxEvents {
  private readonly texts = new Map<number, string>();
  private readonly routes = new Map<number, string>();
  private readonly completed = new Map<string, { wordId: string; text: string; generation: number }>();
  private readonly generations = new Map<string, number>();

  constructor(private readonly seat: number) {}

  remember(world: World, view: BanQuyetView): void {
    this.routes.clear();
    const words = world.words.seats[this.seat];
    if (!words) return;
    for (let slot = 1; slot <= 5; slot += 1) {
      const index = words.slots[slot];
      if (index !== undefined && index >= 0) this.routes.set(index, "slot-" + slot);
    }
    words.seals.forEach(index => this.routes.set(index, "seal-" + index));
    if (words.cleanse >= 0) this.routes.set(words.cleanse, "cleanse");
    const pouchKeys = new Set<string>();
    for (const item of world.talismans?.pouch[this.seat] ?? []) {
      pouchKeys.add("pouch-" + item.uid);
      this.routes.set(item.wordIndex, "pouch-" + item.uid);
      this.generations.set("pouch-" + item.uid, item.uid);
      const entry = world.words.live[item.wordIndex]; if(entry) this.texts.set(item.wordIndex,entry.text);
    }
    // Released/dim pouch words may have no word-released event. Retain only current UIDs;
    // queued signals and held completions already own their immutable generation.
    for (const key of this.generations.keys()) {
      if (key.startsWith("pouch-") && !pouchKeys.has(key)) this.generations.delete(key);
    }
    for (const [key, done] of this.completed) {
      if (!world.casts.held.some(cast => cast.seat === this.seat && cast.wordId === done.wordId) &&
          world.casts.prepared[this.seat]?.wordId !== done.wordId &&
          ![...view.slots, ...view.extras].some(cell => cell.key === key && cell.state === "held")) this.completed.delete(key);
    }
  }

  read(events: readonly SimEvent[], _world: World): WordSignal[] {
    const signals: WordSignal[] = [];
    for (const event of events) {
      if (!("seat" in event) || event.seat !== this.seat) continue;
      if (event.type === "word-assigned") {
        const talisman = event.kind === "talisman" ? _world.talismans?.pouch[this.seat]?.find(item => item.wordIndex === event.word) : undefined;
        const key = talisman ? "pouch-" + talisman.uid : event.kind === "slot" ? "slot-" + event.slot : event.kind === "cleanse" ? "cleanse" : "seal-" + event.word;
        this.routes.set(event.word, key);
        this.texts.set(event.word, event.text);
        const generation = talisman?.uid ?? (this.generations.get(key) ?? 0) + 1;
        this.generations.set(key, generation);
        signals.push({ key, generation, kind: "assigned" });
      } else if (event.type === "word-progress") {
        const key = this.routes.get(event.word);
        if (!key) continue;
        if (event.result === "wrong") signals.push({ key, generation: this.generations.get(key) ?? 0, kind: "wrong", typed: event.typed, letter: String.fromCharCode(97 + event.letter) });
        else if (event.result === "advance" || event.result === "lock") signals.push({ key, generation: this.generations.get(key) ?? 0, kind: "correct", typed: event.typed, text: this.texts.get(event.word) });
        else if (event.result === "back") signals.push({ key, generation: this.generations.get(key) ?? 0, kind: "back", typed: event.typed });
      } else if (event.type === "word-complete") {
        const key = this.routes.get(event.word);
        if (key) signals.push({ key, generation: this.generations.get(key) ?? 0, kind: "correct", typed: event.text.length, text: event.text });
        if (key) this.completed.set(key, { wordId: event.wordId, text: event.text, generation: this.generations.get(key) ?? 0 });
      } else if (event.type === "word-released") {
        this.routes.delete(event.word);
        this.texts.delete(event.word);
      } else if (event.type === "cast" && event.state !== "held") {
        const key = typeof event.slot === "number" ? "slot-" + event.slot : event.slot === "cleanse" ? "cleanse" :
          [...this.completed].find(([k, done]) => k.startsWith("seal-") && done.wordId === event.wordId)?.[0];
        if (!key) continue;
        const done = this.completed.get(key);
        if (!done || done.wordId !== event.wordId) continue;
        signals.push({ key, generation: done.generation, seat: this.seat, kind: "finish", text: done.text, action: event.actionId });
        this.completed.delete(key);
      }
    }
    return signals;
  }
}
