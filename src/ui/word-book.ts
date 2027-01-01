/**
 * Sổ Từ for Thu Hoạch (canon §17): the match's new words, words typed wrong,
 * words due; word, IPA, meaning; click a word to hear it. Learning results
 * are listed apart from the RPG lines (Lane 6's results.ts embeds this).
 * Owner: Lane 3.
 */
import type { WordBookEntry } from "../app/learning";
import { installStyle, node } from "./learning-frame";

export type { WordBookEntry } from "../app/learning";

export interface WordBookSection {
  readonly kind: WordBookEntry["kind"];
  readonly title: string;
  readonly entries: readonly WordBookEntry[];
}

const TITLES: Readonly<Record<WordBookEntry["kind"], string>> = { new: "New words", mistyped: "Mistyped", due: "Due for review" };

/** Non-empty sections in the order new, mistyped, due (pure). */
export function wordBookSections(entries: readonly WordBookEntry[]): WordBookSection[] {
  return (["new", "mistyped", "due"] as const)
    .map((kind) => ({ kind, title: TITLES[kind], entries: entries.filter((entry) => entry.kind === kind) }))
    .filter((section) => section.entries.length > 0);
}

const STYLE_ID = "ic-word-book-style";
const size = (px: number) => `calc(max(${px}px, ${px}px * var(--ui, 1)) * var(--ic-text-scale, 1))`;
const CSS = `
.ic-book {
  display: grid; gap: calc(6px * var(--ui, 1));
  font-family: var(--kit-font-battle); color: var(--th-text);
}
.ic-book__title {
  position: relative; margin: 0; line-height: 1.25; padding-bottom: calc(7px * var(--ui, 1));
  font-size: ${size(15)}; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--th-text-title);
}
.ic-book__title::after {
  content: ""; position: absolute; inset: auto 0 0; height: calc(6px * var(--ui, 1));
  border-top:1px solid var(--th-edge-dim);
}
.ic-book__list {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, max(174px, ${size(165)})), 1fr));
  gap: 8px; margin: 0; padding: 0 9px; list-style: none;
}
.ic-book__word {
  display: flex; flex-direction: column; justify-content: center;
  width: 100%; height: 100%; min-height: 44px; border: 0; padding: 4px 8px;
  font: inherit; font-size: ${size(14)}; text-align: left; line-height: 1.3; overflow-wrap: anywhere;
}
.ic-book__listen { width: 1em; height: 1em; }
.ic-book__copy { display: flex; flex-wrap: wrap; align-items: center; gap: 0 4px; }
.ic-book__vi { color: var(--th-text); }
.ic-book__en { font-size: ${size(18)}; font-weight: 700; color: var(--th-text-title); }
.ic-book__ipa { font-family: var(--kit-font-ipa); color: var(--th-text-muted); }
.ic-book__empty { margin: 0; font-size: ${size(14)}; color: var(--th-text-muted); text-align: left; }
`;

/** Draws the Sổ Từ into `host` (its old content goes); `speak` makes each word a button that plays it. */
export function renderWordBook(host: HTMLElement, entries: readonly WordBookEntry[], speak?: (text: string) => void): void {
  const doc = host.ownerDocument;
  installStyle(doc, STYLE_ID, CSS);
  const root = node(doc, "section", "ic-book");
  root.setAttribute("aria-label", "Word book");
  const sections = wordBookSections(entries);
  if (sections.length === 0) {
    const empty = node(doc, "p", "ic-book__empty", "No words to review.");
    empty.dataset.row = "";
    root.append(empty);
  }
  for (const section of sections) {
    const list = node(doc, "ul", "ic-book__list");
    for (const entry of section.entries) {
      const item = doc.createElement("li");
      const button = node(doc, "button", "ic-book__word");
      button.type = "button";
      button.dataset.wordId = entry.wordId;
      button.dataset.tier = "quiet";
      item.dataset.row = button.dataset.row = "";
      const copy = node(doc, "span", "ic-book__copy");
      if (speak) {
        const icon = node(doc, "img", "ic-book__listen");
        const path = import.meta.env.BASE_URL + "assets/immortality-cultivation/ui/settings-icons/crystal/";
        icon.setAttribute("alt", "");
        icon.setAttribute("aria-hidden", "true");
        icon.setAttribute("src", path + "hud-sound.webp");
        copy.append(icon);
        button.addEventListener("click", () => speak(entry.text));
      } else button.disabled = true;
      copy.append(node(doc, "span", "ic-book__en", entry.text));
      if (entry.ipa) copy.append(node(doc, "span", "ic-book__ipa", entry.ipa));
      button.append(copy);
      if (entry.vi) button.append(node(doc, "span", "ic-book__vi", entry.vi));
      item.append(button);
      list.append(item);
    }
    const heading = node(doc, "h3", "ic-book__title", section.title + " (" + section.entries.length + ")");
    heading.dataset.kind = section.kind;
    heading.dataset.row = "";
    root.append(heading, list);
  }
  host.replaceChildren(root);
}
