/** The bar over the page: another mode or size in one click. Everything else is in the choice panel. */
import { SIZES } from "../rules";
import { practiceOf, type Options, type PlayMode } from "../store";
import { button, el } from "./dom";
import { signed, type IconName } from "./icons";

export const MODE_NAMES: readonly (readonly [PlayMode, string])[] = [["time", "Time"], ["words", "Words"], ["passage", "Passage"], ["custom", "My text"], ["review", "Review"], ["zen", "Zen"], ["everyday", "Everyday"]];

export class QuickBar {
  readonly root = el("nav", "sa-quick");

  /** `edit`: the player's own text, to be changed. */
  constructor(private readonly pick: (change: Partial<Options>) => void, private readonly edit: () => void) { this.root.setAttribute("aria-label", "Page"); }

  render(options: Options, everyday: boolean): void {
    const item = (text: string, on: boolean, change: Partial<Options>, sign?: IconName) => {
      const node = button("sa-chip", text, () => this.pick(change));
      if (sign !== undefined) signed(sign, node);
      node.setAttribute("aria-pressed", String(on));
      return node;
    };
    const { mode } = options;
    const sized = mode === "time" || mode === "words";
    // A size of the player's own stands beside the usual ones.
    const sizes: readonly number[] = !sized ? [] : (SIZES[mode] as readonly number[]).includes(options[mode]) ? SIZES[mode] : [...SIZES[mode], options[mode]].sort((a, b) => a - b);
    this.root.replaceChildren(
      el("div", "", ...MODE_NAMES.filter(([id]) => id !== "everyday" || everyday).map(([id, text]) => item(text, id === mode, { mode: id }, id))),
      ...(!sized ? [] : [el("div", "", ...sizes.map((n) => item(String(n), options[mode] === n, { [mode]: n })))]),
      ...(!sized || practiceOf(options) !== null ? [] : [el("div", "", item("Punctuation", options.punctuation, { punctuation: !options.punctuation }, "punctuation"), item("Numbers", options.numbers, { numbers: !options.numbers }, "numbers"))]),
      ...(mode === "custom" ? [el("div", "", button("sa-chip", "Change text", this.edit))] : []),
    );
  }
}
