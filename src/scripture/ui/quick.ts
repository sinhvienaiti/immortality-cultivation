/** The bar over the page: another mode or size in one click. Everything else is in the choice panel. */
import { SIZES } from "../rules";
import { practiceOf, type Options, type PlayMode } from "../store";
import { button, el } from "./dom";

export const MODE_NAMES: readonly (readonly [PlayMode, string])[] = [["time", "Time"], ["words", "Words"], ["passage", "Passage"], ["custom", "My text"], ["review", "Review"], ["zen", "Zen"], ["everyday", "Everyday"]];

export class QuickBar {
  readonly root = el("nav", "sa-quick");

  constructor(private readonly pick: (change: Partial<Options>) => void) { this.root.setAttribute("aria-label", "Page"); }

  render(options: Options, everyday: boolean): void {
    const item = (text: string, on: boolean, change: Partial<Options>) => {
      const node = button("sa-chip", text, () => this.pick(change));
      node.setAttribute("aria-pressed", String(on));
      return node;
    };
    const { mode } = options;
    const sized = mode === "time" || mode === "words";
    this.root.replaceChildren(
      el("div", "", ...MODE_NAMES.filter(([id]) => id !== "everyday" || everyday).map(([id, text]) => item(text, id === mode, { mode: id }))),
      ...(!sized ? [] : [el("div", "", ...SIZES[mode].map((n) => item(String(n), options[mode] === n, { [mode]: n })))]),
      ...(!sized || practiceOf(options) !== null ? [] : [el("div", "", item("Punctuation", options.punctuation, { punctuation: !options.punctuation }), item("Numbers", options.numbers, { numbers: !options.numbers }))]),
    );
  }
}
