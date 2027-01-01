/** The chest at the end of a page: three things, one to take. */
import { lookOf, type LookKind } from "../data/treasures";
import { CHEST, MAX_REWARD_WPM } from "../rules";
import type { RunSummary } from "../sim/engine";
import { settleX, type ChestOption } from "../sim/reward";
import { el } from "./dom";

const NAMES = ["", "Wooden chest", "Jade chest", "Silver chest", "Golden chest"];
const KINDS: Record<LookKind, string> = { ink: "Ink colour", caret: "Caret", aura: "Light behind the line", title: "Title" };

export const optionName = (option: ChestOption): string => (option.kind === "treasure" ? lookOf(option.id)!.name : "Scroll fragment");

/** How the ink was settled, in the order it was multiplied. */
export function inkLine(run: RunSummary, more: number, repeat: number, bonus: number): HTMLElement {
  const part = (label: string, x: number) => (x === 1 ? "" : "  × " + String(Math.round(x * 100) / 100) + " " + label);
  return el("p", "sa-inkline", el("strong", "", run.ink + " ink"), el("span", "sa-note", "  " + run.inkRaw + part("accuracy", run.mode === "zen" ? 1 : settleX(run.strict)) + part("pages in a row", more) + part("text seen today", repeat) + part("review", bonus) + part(run.outcome === "won" ? "caught him" : "got away", run.outcomeX)));
}

/** Why there is no chest, or null. */
export function noChest(run: RunSummary): string | null {
  if (run.chest > 0) return null;
  if (run.mode === "zen") return "Zen fills the ink and turns the Pages. Chests wait on the other pages.";
  if (run.wpm > MAX_REWARD_WPM) return "Faster than " + MAX_REWARD_WPM + " WPM: the result is kept, without a reward.";
  if (settleX(run.strict) === 0) return "Under 70% accuracy the ink runs dry. Slow down a little and let each word land.";
  if (run.words < CHEST.minWords) return CHEST.minWords + " right words open a chest.";
  return "Not enough ink for a chest this time.";
}

export class ChestView {
  readonly root = el("section", "sa-chest");
  selected = 0;
  private cards: HTMLButtonElement[] = [];

  constructor(tier: number, options: readonly ChestOption[], take: (index: number) => void) {
    this.root.dataset.tier = String(tier);
    this.cards = options.map((option, i) => {
      const look = option.kind === "treasure" ? lookOf(option.id)! : null;
      const sample = el("span", "sa-sample", look?.kind === "ink" ? "scripture" : look?.kind === "title" ? "“" + look.name + "”" : look?.kind === "caret" ? "scr" : "");
      if (look !== null) sample.dataset[look.kind] = look.id;
      if (look?.kind === "caret") sample.append(el("i", "sa-caret"));
      if (look === null) sample.append("+" + (option as { words: number }).words + " words");
      const card = el("button", "sa-card", el("kbd", "", String(i + 1)), sample, el("strong", "", optionName(option)), el("span", "sa-note", look === null ? "Closer to the next Page" : KINDS[look.kind]));
      card.type = "button";
      card.addEventListener("click", () => take(i));
      card.addEventListener("focus", () => this.select(i));
      return card;
    });
    this.root.append(el("h2", "", NAMES[tier]!), el("p", "sa-note", "Take one: 1, 2, 3 or the arrow keys. Enter takes the marked one and goes on."), el("div", "sa-cards", ...this.cards));
    this.select(0);
  }

  select(index: number): void {
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => card.classList.toggle("sa-picked", i === this.selected));
  }

  /** The choice is made: say what it was. */
  taken(text: string): void {
    this.root.replaceChildren(el("p", "sa-taken", text));
  }
}
