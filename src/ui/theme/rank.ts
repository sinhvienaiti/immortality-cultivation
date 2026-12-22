/** The five C11 silhouettes are independent of which rarities a mode offers. */
export const PETALS = { common: 1, rare: 2, epic: 3, legendary: 4 } as const;
export const RANKS = [1, 2, 3, 4, 5] as const;
export function rankMark(doc: Document, rank: typeof RANKS[number]): HTMLElement {
  const mark = doc.createElement("span");
  mark.className = "ic-rank";
  mark.dataset.rank = String(rank);
  mark.setAttribute("role", "img");
  mark.setAttribute("aria-label", "Rank " + rank);
  const url = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/icons-xu04/64/rarity-petals-" + rank + ".webp";
  mark.style.setProperty("--petals", 'url("' + url + '")');
  mark.style.setProperty("--rank", "var(--th-rank-" + rank + ")");
  return mark;
}
