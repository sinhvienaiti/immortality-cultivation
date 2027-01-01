/** The Vietnamese meaning of one word, on a row of its own under the line, so it never covers the next word. */
import { NO_GLOSSES, type Glosses } from "../data/gloss";
import { bare } from "../sim/texts";
import { el, setText } from "./dom";

export class MeaningRow {
  private readonly word = el("strong");
  private readonly vi = el("span");
  private readonly ipa = el("span", "sa-ipa");
  readonly root = el("p", "sa-meaning", this.word, this.vi, this.ipa);
  glosses: Glosses = NO_GLOSSES;
  /** Places whose meaning was on screen before they were typed to the end. */
  readonly hinted = new Set<number>();

  constructor() { this.vi.lang = "vi"; }

  begin(): void {
    this.glosses = NO_GLOSSES;
    this.hinted.clear();
    this.show(null, "");
  }

  show(place: number | null, target: string): void {
    const span = place === null ? null : this.glosses.spans[place] ?? null;
    const entry = span === null ? undefined : this.glosses.entries.get(span.key);
    this.root.classList.toggle("sa-blank", entry === undefined);
    if (span === null || entry === undefined) return;
    for (let i = span.from; i <= span.to; i += 1) this.hinted.add(i);
    setText(this.word, span.exact ? entry.en : bare(target) + " → " + entry.en);
    setText(this.vi, entry.vi);
    setText(this.ipa, entry.ipa);
  }
}
