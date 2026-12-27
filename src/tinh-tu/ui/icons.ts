const UI = "/assets/immortality-cultivation/ui/";

export function icon(file: string, alt = ""): string {
  return '<img src="' + UI + file + '" alt="' + alt + '">';
}

export const LOTUS = icon("settings-icons/crystal/result-lotus-full.webp", "Typed");
export const BUD = icon("settings-icons/crystal/result-lotus-empty.webp", "Missed");
export const REVIEW = icon("settings-icons/crystal/skill-book.webp");

export const LOOK_ICON = {
  plain: "",
  minh: icon("settings-icons/crystal/result-lotus-full.webp"),
  other: REVIEW,
  tamma: icon("realm/slip-token-broken.png"),
} as const;

function crest(name: string): string {
  return icon("slots/icons/crystal/" + name + ".webp");
}

export const LESSON_ICON = {
  2: crest("ngu-kiem-quyet"),
  4: crest("lac-kiem-tran"),
  5: crest("thien-ha-kiem-vu"),
} as const;

export const LOCK = icon("settings-icons/crystal/lock.webp", "Locked");
export const TIER_ICON = {
  "nhap-mon": icon("icons-xu04/64/rarity-petals-1.webp"),
  "tham-ngo": icon("icons-xu04/64/rarity-petals-2.webp"),
} as const;
export const SPEED = icon("settings-icons/crystal/keyboard.webp");
