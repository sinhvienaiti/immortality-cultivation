/** What chests and Scripture Pages open: looks inside this mode only, nothing that touches a battle. */
import type { Treasure } from "../sim/reward";

export type LookKind = "ink" | "caret" | "aura" | "title";
export interface Look extends Treasure { readonly kind: LookKind; readonly name: string }

/** Always owned. */
export const BASE_LOOKS: readonly Look[] = [
  { id: "ink-jade", kind: "ink", name: "Jade Ink", rarity: 1 },
  { id: "caret-needle", kind: "caret", name: "Needle", rarity: 1 },
  { id: "aura-moon", kind: "aura", name: "Moonlight", rarity: 1 },
  { id: "title-novice", kind: "title", name: "Novice Scribe", rarity: 1 },
];

export const CHEST_LOOKS: readonly Look[] = [
  { id: "ink-lapis", kind: "ink", name: "Lapis Ink", rarity: 1 },
  { id: "caret-reed", kind: "caret", name: "Reed Brush", rarity: 1 },
  { id: "title-steady", kind: "title", name: "Steady Hand", rarity: 1 },
  { id: "ink-plum", kind: "ink", name: "Plum Ink", rarity: 2 },
  { id: "aura-dawn", kind: "aura", name: "Dawn Mist", rarity: 2 },
  { id: "title-river", kind: "title", name: "River of Words", rarity: 2 },
  { id: "ink-amber", kind: "ink", name: "Amber Ink", rarity: 3 },
  { id: "caret-ripple", kind: "caret", name: "Still Water", rarity: 3 },
  { id: "aura-bamboo", kind: "aura", name: "Bamboo Light", rarity: 3 },
  { id: "title-cloud", kind: "title", name: "Cloud Reader", rarity: 3 },
  { id: "aura-lotus", kind: "aura", name: "Lotus Glow", rarity: 4 },
  { id: "title-heaven", kind: "title", name: "Scribe of Heaven", rarity: 4 },
];

/** One per entry of PAGE_WORDS, in order. */
export const PAGES: readonly { readonly name: string; readonly look: Look }[] = [
  { name: "Jade Page", look: { id: "ink-spring", kind: "ink", name: "Spring Water Ink", rarity: 1 } },
  { name: "Crane Page", look: { id: "title-crane", kind: "title", name: "Friend of Cranes", rarity: 2 } },
  { name: "Pine Page", look: { id: "ink-pine", kind: "ink", name: "Pine Soot Ink", rarity: 2 } },
  { name: "Snow Page", look: { id: "aura-snow", kind: "aura", name: "First Snow", rarity: 3 } },
  { name: "Star Page", look: { id: "caret-star", kind: "caret", name: "Falling Star", rarity: 3 } },
  { name: "Thunder Page", look: { id: "ink-storm", kind: "ink", name: "Storm Ink", rarity: 4 } },
  { name: "Sun Page", look: { id: "aura-sun", kind: "aura", name: "Morning Sun", rarity: 4 } },
  { name: "Heaven Page", look: { id: "title-ascended", kind: "title", name: "Ascended Scribe", rarity: 4 } },
];

export const ALL_LOOKS: readonly Look[] = [...BASE_LOOKS, ...CHEST_LOOKS, ...PAGES.map((page) => page.look)];
export const lookOf = (id: string): Look | undefined => ALL_LOOKS.find((look) => look.id === id);
