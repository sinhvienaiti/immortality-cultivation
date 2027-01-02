/** A short list over the page: themes or fonts, tried on while the pointer or the arrows pass over them. */
import { button, el } from "./dom";
import { signed } from "./icons";

export interface Pick { readonly id: string; readonly name: string; readonly dress?: (row: HTMLElement) => void }
/** The colours of a theme in three dots: buttons, words to come, words in hand. */
export const swatch = () => el("span", "sa-dots", el("i"), el("i"), el("i"));

export class Picker {
  readonly dialog = el("dialog", "sa-picker");
  private readonly search = el("input", "sa-search");
  private readonly list = el("div", "sa-picker-list");
  private items: readonly Pick[] = [];
  private at = 0;
  private kept = "";
  private tries: (id: string) => void = () => {};
  private done: (id: string) => void = () => {};

  constructor(private readonly closed: () => void) {
    this.search.type = "search";
    this.list.setAttribute("role", "listbox");
    this.dialog.append(signed("search", el("label", "sa-find", this.search)), this.list);
    this.search.addEventListener("input", () => this.draw(0));
    this.dialog.addEventListener("cancel", (event) => { event.preventDefault(); this.end(this.kept); });
    this.dialog.addEventListener("click", (event) => { if (event.target === this.dialog) this.end(this.kept); });
    this.dialog.addEventListener("keydown", (event) => {
      const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      if (step !== 0) { event.preventDefault(); this.go(this.at + step); }
      if (event.key === "Enter") { event.preventDefault(); this.end(this.found()[this.at]?.id ?? this.kept); }
    });
  }

  get open(): boolean { return this.dialog.open; }

  /** `tries`: show it on the page; `done`: keep it. Leaving keeps the one that was there. */
  show(name: string, items: readonly Pick[], value: string, tries: (id: string) => void, done: (id: string) => void): void {
    Object.assign(this, { items, tries, done, kept: value });
    this.dialog.setAttribute("aria-label", name);
    this.search.setAttribute("aria-label", name);
    this.search.placeholder = name;
    this.search.value = "";
    this.dialog.style.height = "";
    this.dialog.showModal();
    this.draw(items.findIndex((item) => item.id === value));
    // It keeps its height while the search shortens the list.
    this.dialog.style.height = this.dialog.offsetHeight + "px";
    this.search.focus();
  }
  hide(): void { this.dialog.close(); }

  private found(): readonly Pick[] {
    const wish = this.search.value.trim().toLowerCase();
    return this.items.filter((item) => item.name.toLowerCase().includes(wish));
  }

  private draw(at: number): void {
    const found = this.found();
    this.list.replaceChildren(...(found.length === 0 ? [el("p", "sa-quiet", "Nothing by that name.")] : found.map((item, i) => {
      const row = button("sa-pick", item.name, () => this.end(item.id));
      row.setAttribute("role", "option");
      row.tabIndex = -1;
      if (item.id === this.kept) row.dataset.kept = "";
      item.dress?.(row);
      // Only a pointer that moves: rows that scroll under a still one are not meant.
      row.addEventListener("pointermove", () => { if (this.at !== i) this.go(i, false); });
      return row;
    })));
    this.at = -1;
    this.go(Math.max(0, at));
  }

  private go(to: number, scroll = true): void {
    const rows = [...this.list.querySelectorAll<HTMLElement>(".sa-pick")];
    if (rows.length === 0) return;
    this.at = (to + rows.length) % rows.length;
    rows.forEach((row, i) => row.setAttribute("aria-selected", String(i === this.at)));
    if (scroll) rows[this.at]!.scrollIntoView({ block: "nearest" });
    this.tries(this.found()[this.at]!.id);
  }

  private end(id: string): void {
    this.hide();
    this.done(id);
    this.closed();
  }
}
