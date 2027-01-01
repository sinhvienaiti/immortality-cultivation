/** The line of a Zen page: what is written, its last rows, the caret after it. */
import type { Engine } from "../sim/engine";
import { el, setText } from "./dom";

export class FreeLine {
  readonly root = el("div", "sa-lines sa-free");
  private readonly text = el("div", "sa-free-text");
  private readonly context = document.createElement("canvas").getContext("2d")!;
  /** First word of each row; rows above the last never change. */
  private starts: number[] = [0];
  private engine: Engine | null = null;
  private width = 0;
  private shown = 3;
  private chars = 0;

  constructor() { this.root.setAttribute("aria-hidden", "true"); this.root.append(this.text); }

  setRun(engine: Engine | null, rows: number, chars: number): void {
    this.engine = engine;
    this.shown = rows;
    this.chars = chars;
    this.layout();
  }

  layout(): void {
    if (this.engine === null) return;
    const style = getComputedStyle(this.root);
    this.context.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
    this.context.fontKerning = "none";
    this.width = Math.min(this.root.clientWidth - 8, this.context.measureText("n").width * this.chars);
    this.root.parentElement?.style.setProperty("--row", "100%");
    this.starts = [0];
    for (let i = 1; i < this.engine.words.length; i += 1) this.wrap(i);
    this.draw();
  }

  update(): void {
    if (this.engine === null) return;
    this.wrap(this.engine.index);
    this.draw();
  }

  private row(from: number, to: number): string {
    return this.engine!.words.slice(from, to).map((word) => word.typed).join(" ");
  }

  /** Puts word `i`, the last one, on the last row or on a new one. */
  private wrap(i: number): void {
    if (i > 0 && this.starts.at(-1) === i) this.starts.pop();
    const from = this.starts.at(-1)!;
    if (i > from && this.context.measureText(this.row(from, i + 1)).width > this.width) this.starts.push(i);
  }

  private draw(): void {
    const first = Math.max(0, this.starts.length - this.shown);
    const rows = this.starts.slice(first).map((from, n) => this.row(from, this.starts[first + n + 1] ?? Infinity));
    while (this.text.children.length > rows.length) this.text.lastChild!.remove();
    rows.forEach((row, n) => {
      const node = this.text.children[n] ?? this.text.appendChild(el("div"));
      setText(node, row);
      node.className = n === rows.length - 1 ? "sa-free-now" : "";
    });
  }
}
