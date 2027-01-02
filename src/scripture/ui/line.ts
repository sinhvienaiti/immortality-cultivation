/**
 * The typing line: its rows, a gliding caret, its own scrolling. Rows are
 * broken once per run, so nothing typed can move a letter; only the rows
 * near the caret are in the page, and letter positions are measured once.
 */
import { letterState, type Engine } from "../sim/engine";
import type { Special } from "../sim/special";
import type { TAPES } from "../store";
import { el } from "./dom";

const MARKS = { "": "", ok: "sa-ok", part: "sa-part", no: "sa-no", miss: "sa-miss" } as const;
/** Side room for the caret (style.css .sa-track). */
const EDGE = 4;
/** Where the hand stands on a tape, as a share of its width. */
const HAND = 0.4;

interface Row { readonly first: number; readonly last: number; node: HTMLElement | null; /** On a tape: where the row begins, and how long it is. */ readonly left: number; readonly wide: number }
interface WordView { readonly node: HTMLElement; readonly letters: HTMLElement[]; readonly marks: string[]; readonly x: number[]; extra: HTMLElement | null; extraText: string }

/** Greedy rows of at most `chars` characters and `width` px. */
export function breakRows(words: readonly string[], chars: number, width: number, measure: (text: string) => number): { first: number; last: number }[] {
  const rows: { first: number; last: number }[] = [];
  const space = measure(" ");
  let first = 0;
  let length = 0;
  let px = 0;
  words.forEach((word, i) => {
    const w = measure(word);
    if (i > first && (length + 1 + word.length > chars || px + space + w > width)) {
      rows.push({ first, last: i - 1 });
      first = i;
      length = 0;
      px = 0;
    }
    length += (i > first ? 1 : 0) + word.length;
    px += (i > first ? space : 0) + w;
  });
  if (words.length > 0) rows.push({ first, last: words.length - 1 });
  return rows;
}

export class LineView {
  readonly root = el("div", "sa-lines");
  private readonly track = el("div", "sa-track");
  private readonly caret = el("div", "sa-caret");
  /** Runs at the player's own speed (pace()). */
  private readonly ghost = el("div", "sa-caret sa-pace");
  /** Characters before each word, and the word the pace is on. */
  private starts: number[] = [];
  private paced = 0;
  private readonly context = document.createElement("canvas").getContext("2d")!;
  private engine: Engine | null = null;
  private rows: Row[] = [];
  private rowOf: number[] = [];
  private readonly views = new Map<number, WordView>();
  private paintedIndex = 0;
  private rowHeight = 0;
  private space = 0;
  private top = 0;
  private shown = 3;
  tape: (typeof TAPES)[number] = "off";
  /** How far a tape has run. */
  private ran = 0;
  private chars = 0;
  private special: Special | null = null;
  /** The rows moved up by this many px, or a tape to the left. */
  onLift: (px: number, side: number) => void = () => {};

  constructor() {
    this.root.setAttribute("aria-hidden", "true");
    this.ghost.hidden = true;
    this.track.append(this.caret, this.ghost);
    this.root.append(this.track);
  }

  /** Rows on the page, seen or not. */
  get count(): number { return this.rows.length; }

  /** `chars`: the most characters on one row. */
  setRun(engine: Engine, rows: number, special: Special | null, chars: number): void {
    this.engine = engine;
    this.shown = rows;
    this.chars = chars;
    this.special = special;
    this.layout();
  }

  /** Breaks the rows again: a new run, a resize, another text size, a font that has just loaded. */
  layout(): void {
    const engine = this.engine;
    if (engine === null) return;
    const style = getComputedStyle(this.root);
    this.context.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
    this.context.fontKerning = "none";
    this.rowHeight = parseFloat(style.lineHeight);
    const measure = (text: string) => this.context.measureText(text).width;
    this.space = measure(" ");
    const words = engine.words.map((word) => word.target);
    const room = (this.root.parentElement?.clientWidth ?? 0) - 2 * EDGE;
    let left = 0;
    this.rows = breakRows(words, this.chars, room, measure).map((row) => {
      const wide = measure(words.slice(row.first, row.last + 1).join(" ") + " ");
      left += wide;
      return { ...row, node: null, left: this.tape === "off" ? 0 : left - wide, wide };
    });
    this.ran = 0;
    this.rowOf = [];
    this.rows.forEach((row, r) => { for (let i = row.first; i <= row.last; i += 1) this.rowOf[i] = r; });
    this.views.clear();
    this.paintedIndex = engine.index;
    let chars = 0;
    this.starts = words.map((word) => { const at = chars; chars += word.length + 1; return at; });
    this.paced = 0;
    this.ghost.hidden = true;
    this.track.replaceChildren(this.caret, this.ghost);
    this.root.classList.add("sa-still");
    this.place();
    // One style flush with transitions off, so a new run does not glide in from the old place.
    void this.track.offsetWidth;
    this.root.classList.remove("sa-still");
  }

  /** Paints what an input changed: the current word, its neighbours and `also`. */
  update(also: readonly number[] = []): void {
    if (this.engine === null) return;
    const i = this.engine.index;
    const changed = new Set([i - 1, i, i + 1, ...also]);
    if (i !== this.paintedIndex) {
      // Going back to a mistake also clears the former third word ahead.
      changed.add(i + 2).add(i + 3).add(this.paintedIndex + 3);
      this.paintedIndex = i;
    }
    for (const word of changed) this.paint(word);
    this.place();
  }

  /** Puts the pace caret after `chars` characters of the page; null hides it. */
  pace(chars: number | null): void {
    while (chars !== null && this.paced + 1 < this.starts.length && this.starts[this.paced + 1]! <= chars) this.paced += 1;
    const view = chars === null ? undefined : this.views.get(this.paced);
    this.ghost.hidden = view === undefined;
    if (view === undefined) return;
    const at = chars! - this.starts[this.paced]!;
    const i = Math.min(Math.floor(at), view.x.length - 1);
    const from = view.x[i]!;
    const row = this.rowOf[this.paced]!;
    const x = this.rows[row]!.left + from + ((view.x[i + 1] ?? from) - from) * (at - Math.floor(at));
    this.ghost.style.transform = "translate3d(" + x.toFixed(1) + "px," + this.high(row) + "px,0)";
  }

  /** A letter and its centre inside the line; null when its row is not shown or it is past the word's end. */
  spot(word: number, pos: number): { node: HTMLElement; x: number; y: number } | null {
    const view = this.views.get(word);
    const node = view?.letters[pos];
    return view === undefined || node === undefined ? null : { node, x: this.from(word) + (view.x[pos]! + view.x[pos + 1]!) / 2, y: this.middle(word) };
  }

  /** The letters of a word and their centres inside the line. */
  centres(word: number): { text: string; x: number[]; y: number } | null {
    const view = this.views.get(word);
    return view === undefined || view.letters.length === 0 ? null : { text: this.engine!.words[word]!.target, x: view.letters.map((_, i) => this.from(word) + (view.x[i]! + view.x[i + 1]!) / 2), y: this.middle(word) };
  }

  private middle(word: number): number { return this.tape === "off" ? (this.rowOf[word]! - this.top + 0.5) * this.rowHeight : this.rowHeight / 2; }
  /** Left end of a word's row inside the line, and the top of a row on the track. */
  private from(word: number): number { return EDGE + this.rows[this.rowOf[word]!]!.left - this.ran; }
  private high(row: number): number { return this.tape === "off" ? row * this.rowHeight : 0; }

  /** Centre of a word in the page, for effects; null when its row is not shown. */
  centre(word: number): { x: number; y: number } | null {
    const view = this.views.get(word);
    if (view === undefined) return null;
    const box = this.root.getBoundingClientRect();
    return { x: box.left + this.from(word) + (view.x[0]! + view.x[view.x.length - 1]!) / 2, y: box.top + this.middle(word) };
  }

  /** The word under a point of the page, or null between rows and past the ends. */
  at(x: number, y: number): number | null {
    const box = this.root.getBoundingClientRect();
    if (y < box.top || y >= box.bottom) return null;
    const along = x - box.left - EDGE + this.ran;
    const row = this.tape === "off" ? this.rows[Math.floor((y - box.top) / this.rowHeight) + this.top] : this.rows.find((item) => item.node !== null && along >= item.left && along < item.left + item.wide);
    const px = along - (row?.left ?? 0);
    for (let i = row?.first ?? 0; i <= (row?.last ?? -1); i += 1) {
      const view = this.views.get(i);
      if (view !== undefined && px >= view.x[0]! && px < view.x[view.x.length - 1]!) return i;
    }
    return null;
  }

  private place(): void {
    const engine = this.engine!;
    const index = Math.min(engine.index, engine.words.length - 1);
    const row = this.rowOf[index]!;
    const { top, ran } = this;
    const tape = this.tape !== "off";
    this.top = Math.max(0, Math.min(this.shown === 1 ? row : row - 1, this.rows.length - this.shown));
    if (!tape && this.top !== top) this.onLift((this.top - top) * this.rowHeight, 0);
    for (let r = 0; r < this.rows.length; r += 1) {
      const near = r >= this.top - (tape ? 2 : 1) && r <= this.top + Math.max(3, this.shown);
      if (near && this.rows[r]!.node === null) this.build(r);
      else if (!near && this.rows[r]!.node !== null) this.drop(r);
    }
    const view = this.views.get(index)!;
    const typed = engine.index > index ? view.letters.length : Math.min(engine.words[index]!.typed.length, view.letters.length);
    const { left } = this.rows[row]!;
    if (tape) {
      this.ran = left + view.x[this.tape === "letter" ? typed : 0]! - this.root.clientWidth * HAND;
      if (ran !== this.ran) this.onLift(0, this.ran - ran);
    }
    this.track.style.transform = tape ? "translate3d(" + (-this.ran).toFixed(1) + "px,0,0)" : "translate3d(0," + -this.top * this.rowHeight + "px,0)";
    this.caret.style.transform = "translate3d(" + (left + view.x[typed]!) + "px," + this.high(row) + "px,0)";
    // As wide as the letter it stands on, for the shapes that cover it.
    this.caret.style.setProperty("--w", ((view.x[typed + 1] ?? view.x[typed]! + this.space) - view.x[typed]!).toFixed(1) + "px");
    this.caret.classList.toggle("sa-held", engine.held);
  }

  private build(r: number): void {
    const row = this.rows[r]!;
    const node = el("div", "sa-row");
    const fresh: [number, WordView][] = [];
    for (let i = row.first; i <= row.last; i += 1) {
      const word = el("span", "sa-word");
      const letters = [...this.engine!.words[i]!.target].map((c) => el("span", "", c));
      word.append(...letters);
      node.append(word, i < row.last ? " " : "");
      fresh.push([i, { node: word, letters, marks: letters.map(() => ""), x: [], extra: null, extraText: "" }]);
    }
    row.node = node;
    node.style.transform = "translate(" + row.left + "px," + this.high(r) + "px)";
    this.track.append(node);
    for (const [i, view] of fresh) {
      // A word is its letters' offset parent (the extra letters hang from it).
      const from = view.node.offsetLeft;
      for (const letter of view.letters) view.x.push(from + letter.offsetLeft);
      view.x.push(from + view.node.offsetWidth);
      this.views.set(i, view);
      this.paint(i);
    }
  }

  private drop(r: number): void {
    const row = this.rows[r]!;
    row.node!.remove();
    row.node = null;
    for (let i = row.first; i <= row.last; i += 1) this.views.delete(i);
  }

  private paint(i: number): void {
    const view = this.views.get(i);
    const word = this.engine!.words[i];
    if (view === undefined || word === undefined) return;
    view.letters.forEach((letter, pos) => {
      const mark = this.mark(i, pos);
      // What was typed there, for the setting that shows it.
      const slip = mark === MARKS.no ? word.typed[pos] ?? "" : "";
      if (view.marks[pos] === mark + slip) return;
      view.marks[pos] = mark + slip;
      letter.className = mark;
      if (slip === "") {
        delete letter.dataset.slip;
        delete letter.dataset.target;
      } else {
        letter.dataset.slip = slip;
        letter.dataset.target = letter.textContent!;
      }
    });
    const { foe, index, traps } = this.engine!;
    const ahead = i - index;
    if (ahead > 0 && ahead <= 3) {
      if (view.node.dataset.ahead !== String(ahead)) view.node.dataset.ahead = String(ahead);
    } else if (view.node.dataset.ahead !== undefined) delete view.node.dataset.ahead;
    const name = "sa-word" + (this.engine!.golden === i ? " sa-golden" : "") + (foe !== null && (i === foe.word || (i === index && i > foe.word)) ? " sa-foe" : traps.some((trap) => !trap.hidden && trap.word === i) ? " sa-trap" : "") + (word.done ? (word.correct ? " sa-done" : " sa-done sa-bad") : "") + (i === index ? " sa-now" : "");
    if (view.node.className !== name) view.node.className = name;
    const extra = word.typed.slice(word.target.length);
    if (extra !== view.extraText) {
      view.extraText = extra;
      if (view.extra === null) { view.extra = el("span", "sa-extra"); view.node.append(view.extra); }
      view.extra.textContent = extra;
    }
  }

  private mark(i: number, pos: number): string {
    const word = this.engine!.words[i]!;
    const state = letterState(word, pos, this.engine!.config.vietnamese === true);
    // A word the player has to find keeps its letters to itself, except the ones a hint has shown.
    if (state === "" && this.special?.hidden.has(i) === true) return pos < word.hint ? "sa-hint" : this.special.kind === "order" ? "sa-later" : "sa-gap";
    if (i === this.engine!.index && pos === word.typed.length) return "sa-next-letter";
    return MARKS[state];
  }
}
