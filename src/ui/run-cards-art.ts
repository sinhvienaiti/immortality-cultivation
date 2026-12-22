import { CARDS } from "../content/data/cards";
import { cardDefsFor } from "../content/data/talisman-cards";
import type { BaseCardId, CardId, CardRarity, TalismanNewCardId, World } from "../content/types";

type CardIconId = BaseCardId | "talisman-pouch" | "talisman-seeker";

interface CardAuraArt { readonly image: string; readonly cols: number; readonly rows: number; readonly frames: number; readonly fps: number; readonly centre: number[]; readonly rim: number }
export interface CardArtManifest {
  readonly frames: Record<CardRarity, string>;
  readonly back: string;
  readonly icons: Record<CardIconId, string>;
  readonly sources: Record<string, string>;
  readonly auras: Record<"rare" | "legendary", CardAuraArt>;
}
let artRequest: Promise<CardArtManifest> | undefined;
export function loadCardArt(): Promise<CardArtManifest> {
  const base = import.meta.env.BASE_URL;
  return artRequest ??= fetch(base + "assets/immortality-cultivation/ui/cards/manifest.json").then(async response => {
    if (!response.ok) throw new Error("Missing card manifest");
    const art = await response.json() as CardArtManifest;
    if (!Object.keys(CARDS).every(id => art.icons?.[id as BaseCardId]) || !art.back || !art.auras?.rare || !art.auras.legendary
      || !["common", "rare", "legendary"].every(rarity => art.frames?.[rarity as CardRarity])) throw new Error("Incomplete card manifest");
    // The published manifest stores paths relative to the site root.
    if (base === "/") return art;
    const asset = (path: string) => base + path.replace(/^\//, "");
    const paths = <K extends string>(entries: Record<K, string>) => {
      const result = { ...entries };
      for (const key in result) result[key] = asset(entries[key]);
      return result;
    };
    const aura = (a: CardAuraArt) => ({ ...a, image: asset(a.image) });
    return {
      ...art, back: asset(art.back), frames: paths(art.frames), icons: paths(art.icons),
      auras: { rare: aura(art.auras.rare), legendary: aura(art.auras.legendary) },
    };
  });
}

/** Alpha > 0 bounds, measured by tools/measure-card-icons.mjs; longest axis fills 88%. */
export const CARD_ICON_SCALE: Readonly<Record<BaseCardId, number>> = {
  "wide-sky-volley": .8987, "piercing-thread": .8893, "lotus-ward": .8987, "tide-crescent": .894, "heaven-seal": .9035,
  "echo-thread": 1.1416, "qi-circulation": 1.1494, "flawless-edge": 1.408, "calm-mind": 1.1983, "severing-truth": 1.1573,
  "mirror-focus": 1.1043, "flowing-qi": 1.1116, "rhythm-step": 1.1733, "unbroken-barrier": 1.1116, "swift-brush": 1.1573,
  "deep-incantation": 1.3964, "scholars-echo": .9035, "grand-lexicon": 1.0302, "ember-ink": 1.0831, "cull-the-weak": 1.1416,
  "arcing-qi": 1.0901, "shatter-armor": 1.1416, "tribulation-conduit": 1.0831, "iron-skin": 1.1189, "jade-dew": 1.0762,
  "blood-drinker": 1.1043, "rest-pavilion": 1.1189, "golden-body-seal": 1.0494, "merchants-seal": 1.28, "spirit-reserve": 1.2333,
  "array-resonance": 1.1416, "formation-gift": 1.2333, "binding-lattice": 1.1416, "glass-meridian": .8893, "blood-ink": 1.0901,
  "avarice-incense": 1.0831, "storm-verse": 1.0901, "eternal-flow": 1.1494, "heaven-splitting-prose": 1.0971,
};
const CARD_ART_ICON_SCALE: Readonly<Record<CardIconId, number>> = {
  ...CARD_ICON_SCALE, "talisman-pouch": .88, "talisman-seeker": .9035,
};


/** English benefit text, shared by the choice face and owned-card tooltip. */
export const CARD_DESCRIPTION: Readonly<Record<BaseCardId, string>> = {
  "wide-sky-volley": "Slot 1: wider volley and +2 m reach.",
  "piercing-thread": "Slot 2: +15% damage and +2 m range.",
  "lotus-ward": "Slot 3: +1 block and stronger knockback.",
  "tide-crescent": "Slot 4: +12% damage and −1 s cooldown.",
  "heaven-seal": "Slot 5: +15% damage and +1 m radius.",
  "echo-thread": "Slot 2 echoes after 0.3 s for 40% damage.",
  "qi-circulation": "Casting slots 2–5 speeds up the other cooldowns.",
  "flawless-edge": "Perfect words: +18% damage on slots 2–5.",
  "calm-mind": "The first wrong key each wave is forgiven.",
  "severing-truth": "Every 3 perfect words in a row: a ×1.4 critical hit.",
  "mirror-focus": "Perfect 6+ letter words: −1.5 s to the longest cooldown.",
  "flowing-qi": "At a 10-word streak: +12% move speed, +10% skill damage.",
  "rhythm-step": "Finish words within 1.8 s to gain a short shield.",
  "unbroken-barrier": "Every 15 streak words: a 50-point shield at base health.",
  "swift-brush": "Fast skill words count twice toward critical and lightning triggers.",
  "deep-incantation": "7+ letter skill words: +20% damage and area.",
  "scholars-echo": "8+ letter words send an extra sword thread.",
  "grand-lexicon": "9+ letter words release a powerful wave.",
  "ember-ink": "Perfect skill words burn their target for 2 s.",
  "cull-the-weak": "+20% skill damage to beasts below 25% health.",
  "arcing-qi": "Every 4 skill words: lightning arcs to 2 beasts.",
  "shatter-armor": "Critical hits expose targets to +15% damage for 3 s.",
  "tribulation-conduit": "Burn and lightning gain +35% damage and spread.",
  "iron-skin": "Take 8% less damage and resist repeated melee hits.",
  "jade-dew": "Clean words restore health, up to 120 per wave at base health.",
  "blood-drinker": "Typed damage restores 1.5% as health, within healing caps.",
  "rest-pavilion": "Recover health at each break, within the shared healing cap.",
  "golden-body-seal": "Once per wave, low health summons a 4-second shield.",
  "merchants-seal": "+15% gold drops and 10% lower shop prices.",
  "spirit-reserve": "Earn 10% interest on saved gold at each break, up to 40.",
  "array-resonance": "Each mechanism adds +6% skill damage, up to +18%.",
  "formation-gift": "Upgrade one mechanism free, or receive 120 gold.",
  "binding-lattice": "Longer binding nets and a wider sword-stake field.",
  "glass-meridian": "+22% skill damage. Maximum health falls by 20%.",
  "blood-ink": "Words cost health. Healing cap rises and life steal grows.",
  "avarice-incense": "+40% gold. Beasts move 10% faster.",
  "storm-verse": "Lightning striking burning beasts triggers an explosion.",
  "eternal-flow": "While shielded: +20% clean skill damage; excess healing grants shield.",
  "heaven-splitting-prose": "7+ letter skill words always land a critical hit.",
};

/** Dedicated approved icons for Pouch/Seeker; the other three reuse base art. */
export const TALISMAN_CARD_ICON_FALLBACK: Readonly<Record<TalismanNewCardId, CardIconId>> = {
  "talisman-seeker": "talisman-seeker", "scribes-blessing": "jade-dew", "afterglow-blades": "wide-sky-volley",
  "talisman-pouch": "talisman-pouch", "insight-resonance": "deep-incantation",
};
export function cardIconId(id: CardId): CardIconId {
  return (TALISMAN_CARD_ICON_FALLBACK as Readonly<Partial<Record<CardId, CardIconId>>>)[id] ?? id as BaseCardId;
}
export const cardIconScale = (id: CardId): number => CARD_ART_ICON_SCALE[cardIconId(id)] ?? 1;
export const TALISMAN_NEW_CARD_DESCRIPTION: Readonly<Record<TalismanNewCardId, string>> = Object.fromEntries(
  Object.keys(TALISMAN_CARD_ICON_FALLBACK).map(id => [id, cardDefsFor({ header: { mode: "survival", skillMode: "talisman" } })[id as TalismanNewCardId]!.description!]),
) as Record<TalismanNewCardId, string>;
export function cardDescription(world: World, id: CardId): string {
  return cardDefsFor(world)[id]?.description ?? CARD_DESCRIPTION[cardIconId(id) as BaseCardId];
}
