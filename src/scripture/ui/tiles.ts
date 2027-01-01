/** The mixed words of the sentence being put in order. */
import type { Special } from "../sim/special";
import { el } from "./dom";

export class Tiles {
  readonly root = el("p", "sa-tiles");
  private special: Special | null = null;
  private sentence = -1;
  private nodes: [number, HTMLElement][] = [];

  begin(special: Special | null): void {
    this.special = special?.kind === "order" ? special : null;
    this.sentence = -1;
    this.root.hidden = this.special === null;
    this.root.replaceChildren();
    this.show(0);
  }

  /** `index`: the word being typed; the ones before it are used up. */
  show(index: number): void {
    const { special } = this;
    if (special === null) return;
    const at = special.sentences.findIndex((s) => index <= s.to);
    if (at >= 0 && at !== this.sentence) {
      this.sentence = at;
      this.nodes = special.sentences[at]!.tiles.map((place) => [place, el("span", "", special.words[place]!)]);
      this.root.replaceChildren(...this.nodes.map(([, node]) => node));
    }
    for (const [place, node] of this.nodes) node.classList.toggle("sa-used", place < index);
  }
}
