/** A small US keyboard under the line: it lights the next key, or the key just pressed. */
import type { Options } from "../store";
import { el } from "./dom";

const ROWS = [["`~", "1!", "2@", "3#", "4$", "5%", "6^", "7&", "8*", "9(", "0)", "-_", "=+"], ["qQ", "wW", "eE", "rR", "tT", "yY", "uU", "iI", "oO", "pP", "[{", "]}", "\\|"],
  ["aA", "sS", "dD", "fF", "gG", "hH", "jJ", "kK", "lL", ";:", "'\""], ["zZ", "xX", "cC", "vV", "bB", "nN", "mM", ",<", ".>", "/?"]];
const HOME = "fj";
/** The first key of the right hand on each row. */
const RIGHT = ["6^", "yY", "hH", "nN"];
const PRESS_MS = 130;

export class KeyboardRow {
  private readonly keys = new Map<string, HTMLElement>();
  private readonly shift = el("span", "sa-kb-wide", "Shift");
  readonly root = el("div", "sa-keyboard");
  private lit: HTMLElement | null = null;
  private light: Options["keyLight"] = "next";

  constructor() {
    this.root.setAttribute("aria-hidden", "true");
    for (const [r, row] of ROWS.entries()) this.root.append(el("div", "", r === 3 ? this.shift : "", ...row.map((pair) => {
      const key = el("span", (HOME.includes(pair[0]!) ? "sa-kb-home " : "") + (RIGHT[r] === pair ? "sa-kb-right" : ""), pair[0]!);
      for (const c of pair) this.keys.set(c, key);
      return key;
    })));
    const space = el("span", "sa-kb-space", " ");
    this.keys.set(" ", space);
    this.root.append(el("div", "", space));
  }

  set({ keyLight, keyCase, keySize, keyShape }: Options): void {
    this.light = keyLight;
    Object.assign(this.root.dataset, { case: keyCase, size: keySize, shape: keyShape });
    if (keyLight !== "next") this.next(null);
  }

  /** null: nothing to show, for instance where the letter is the player's to find. */
  next(c: string | null): void {
    if (this.light !== "next") c = null;
    const key = c === null ? null : this.keys.get(c) ?? null;
    if (key !== this.lit) {
      this.lit?.classList.remove("sa-kb-next");
      key?.classList.add("sa-kb-next");
      this.lit = key;
    }
    this.shift.classList.toggle("sa-kb-next", c !== null && /[A-Z~!@#$%^&*()_+{}|:"<>?]/.test(c));
  }

  /** A key went down. */
  press(c: string, ok: boolean): void {
    if (this.light !== "press" || this.root.hidden) return;
    const key = this.keys.get(c);
    if (key === undefined) return;
    const name = ok ? "sa-kb-down" : "sa-kb-wrong";
    key.classList.add(name);
    setTimeout(() => key.classList.remove(name), PRESS_MS);
  }
}
