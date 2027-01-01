/** A small US keyboard under the line that lights the next key. */
import { el } from "./dom";

const ROWS = [["`~", "1!", "2@", "3#", "4$", "5%", "6^", "7&", "8*", "9(", "0)", "-_", "=+"], ["qQ", "wW", "eE", "rR", "tT", "yY", "uU", "iI", "oO", "pP", "[{", "]}", "\\|"],
  ["aA", "sS", "dD", "fF", "gG", "hH", "jJ", "kK", "lL", ";:", "'\""], ["zZ", "xX", "cC", "vV", "bB", "nN", "mM", ",<", ".>", "/?"]];
const HOME = "fj";

export class KeyboardRow {
  private readonly keys = new Map<string, HTMLElement>();
  private readonly shift = el("span", "sa-kb-wide", "Shift");
  readonly root = el("div", "sa-keyboard");
  private lit: HTMLElement | null = null;

  constructor() {
    this.root.setAttribute("aria-hidden", "true");
    for (const [r, row] of ROWS.entries()) this.root.append(el("div", "", r === 3 ? this.shift : "", ...row.map((pair) => {
      const key = el("span", HOME.includes(pair[0]!) ? "sa-kb-home" : "", pair[0]!);
      for (const c of pair) this.keys.set(c, key);
      return key;
    })));
    const space = el("span", "sa-kb-space", " ");
    this.keys.set(" ", space);
    this.root.append(el("div", "", space));
  }

  /** null: nothing to show, for instance where the letter is the player's to find. */
  next(c: string | null): void {
    const key = c === null ? null : this.keys.get(c) ?? null;
    if (key !== this.lit) {
      this.lit?.classList.remove("sa-kb-next");
      key?.classList.add("sa-kb-next");
      this.lit = key;
    }
    this.shift.classList.toggle("sa-kb-next", c !== null && /[A-Z~!@#$%^&*()_+{}|:"<>?]/.test(c));
  }
}
