/** Small brush signs from one drawn sheet (public/assets/scripture/icons.png, five by five), worn as a mask so they take the theme's colour. */
import { el } from "./dom";

const SHEET = ["time", "words", "passage", "custom", "again", "zen", "everyday", "punctuation", "numbers", "history", "settings", "theme", "text", "search", "page",
  "rules", "chase", "learning", "sound", "screen", "backup", "gourd", "back", "close", "review"] as const;
export type IconName = (typeof SHEET)[number];

export function icon(name: IconName): HTMLElement {
  const at = SHEET.indexOf(name);
  const node = el("i", "sa-icon");
  node.setAttribute("aria-hidden", "true");
  node.style.setProperty("--at", (at % 5) * 25 + "% " + Math.floor(at / 5) * 25 + "%");
  return node;
}
/** Puts a sign before a button's words. */
export function signed<T extends HTMLElement>(name: IconName, node: T): T {
  node.prepend(icon(name));
  return node;
}
export const ICONS = "assets/scripture/icons.png";
