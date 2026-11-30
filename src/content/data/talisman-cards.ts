/** NGO_DAO_CANH §3 / T7: overlay only; the 39-card slots catalogue stays byte-stable. */
import { CARDS } from "./cards";
import type { BaseCardId, CardDef, CardId, ReplayHeader, TalismanNewCardId } from "../types";

type Override = { readonly description: string; readonly params: CardDef["params"] };
export const TALISMAN_CARD_OVERRIDES: Readonly<Partial<Record<BaseCardId, Override>>> = {
  "piercing-thread": { description: "Slot 2: +15% damage and +2 m range.", params: { damageBonusPm: 150, rangeBonusU: 120000 } },
  "lotus-ward": { description: "Slot 3 Sword Ward: +1 block and +0.5 m knockback.", params: { blocksBonus: 1, blocksMax: 6, pushBonusU: 30000 } },
  "tide-crescent": { description: "Slot 4 Crescent Barrage: +12% damage. Spirit drop weight +30%.", params: { damageBonusPm: 120, spiritWeightBonusBps: 3000 } },
  "heaven-seal": { description: "Slot 4 Swordfall Formation: +15% damage and +1 m radius.", params: { damageBonusPm: 150, radiusBonusU: 60000 } },
  "echo-thread": { description: "Slot 2 echoes after 0.3 s for 40% damage.", params: { delayMs: 300, echoDamagePm: 400 } },
  "qi-circulation": { description: "The shared Insight Realm cooldown falls from 30 s to 24 s.", params: { realmCooldownMs: 24000 } },
  "flawless-edge": { description: "Zero-error trials: the opened or upgraded slot gains +18% damage for 20 s.", params: { damageBonusPm: 180, durationMs: 20000 } },
  "severing-truth": { description: "Heaven-Sent: the opened or upgraded slot deals ×1.4 critical hits for 20 s.", params: { critMultiplierPm: 1400, durationMs: 20000 } },
  "mirror-focus": { description: "Perfect 6+ letter trigger words: +4 guarantee points.", params: { minLetters: 6, pityHalf: 8 } },
  "flowing-qi": { description: "At a 10-word streak: +12% move speed and +10% Slot 2–4 damage.", params: { minStreak: 10, speedBonusPm: 120, damageBonusPm: 100 } },
  "swift-brush": { description: "Team trial speed at least 1.15: +20 guarantee points.", params: { speedBps: 11500, pityHalf: 40 } },
  "deep-incantation": { description: "Mastery or higher: the opened or upgraded slot gains +20% damage and size for 20 s, within the size cap.", params: { damageBonusPm: 200, areaBonusPm: 200, durationMs: 20000 } },
  "scholars-echo": { description: "Scripture: the opened or upgraded slot gains +5% damage per correct 8+ letter word for 20 s, up to +20%.", params: { minLetters: 8, damagePerWordPm: 50, damageMaxPm: 200, durationMs: 20000 } },
  "grand-lexicon": { description: "Heaven Scripture at Mastery or higher releases a 4 W wave within 4 m of the hero.", params: { w100: 400, radiusU: 240000, cooldownMs: 3000 } },
  "ember-ink": { description: "For 20 s after a zero-error trial, Slot 2–4 hits burn targets for 2 s.", params: { burnW100: 200, burnDurationMs: 2000, perfectDurationMs: 20000 } },
  "cull-the-weak": { description: "+20% Slot 2–4 damage to beasts below 25% health.", params: { targetBelowHpPm: 250, damageBonusPm: 200 } },
  "arcing-qi": { description: "Every Slot 2–4 cast sends lightning into 2 beasts.", params: { targets: 2, w100: 250 } },
  "array-resonance": { description: "Each mechanism adds +6% Slot 2–4 damage, up to +18%.", params: { damagePerMechanismPm: 60, damageMaxPm: 180 } },
  "glass-meridian": { description: "+22% Slot 2–4 damage. Maximum health falls by 20%.", params: { damageBonusPm: 220, maxHpReductionPm: 200 } },
  "storm-verse": { description: "Slot 2–4 lightning striking burning beasts triggers one explosion per cast.", params: { w100: 400, radiusU: 180000, procsPerWord: 1 } },
  "eternal-flow": { description: "While shielded: +20% clean Slot 2–4 damage; excess healing grants shield.", params: { damageBonusPm: 200, overhealToShieldPm: 500, shieldMaxHpPm: 150 } },
  "heaven-splitting-prose": { description: "Mastery or higher: the opened or upgraded slot always deals ×1.4 critical hits for 10 s.", params: { critChancePm: 1000, critMultiplierPm: 1400, durationMs: 10000 } },
};

export const TALISMAN_NEW_CARDS: Readonly<Record<TalismanNewCardId, CardDef>> = {
  "talisman-seeker": { id: "talisman-seeker", name: "Talisman Seeker", description: "Talisman drop chance increases by 25% of its base chance.", rarity: "common", family: "economy", max: 1, minPick: 1, passiveDamage: false, params: { chanceBonusBps: 2500 } },
  "scribes-blessing": { id: "scribes-blessing", name: "Scribe's Blessing", description: "Team Mastery or higher: restore 6% maximum health within the shared wave healing cap.", rarity: "common", family: "defense", max: 1, minPick: 1, passiveDamage: false, params: { healHpPm: 60 } },
  "afterglow-blades": { id: "afterglow-blades", name: "Afterglow Blades", description: "After each Slot 2–4 cast, Slot 1 is 30% wider for 6 s.", rarity: "common", family: "slot", max: 1, minPick: 1, passiveDamage: false, params: { widthBonusPm: 300, durationMs: 6000 } },
  "talisman-pouch": { id: "talisman-pouch", name: "Talisman Pouch", description: "Carry 4 talismans, including at most 1 Heaven talisman.", rarity: "rare", family: "slot", max: 1, minPick: 1, passiveDamage: false, params: { pouchSize: 4 } },
  "insight-resonance": { id: "insight-resonance", name: "Insight Resonance", description: "Every pair of consecutive Mastery-or-higher trials: the second opened or upgraded slot gains +15% damage for 20 s.", rarity: "rare", family: "accuracy", max: 1, minPick: 1, passiveDamage: false, params: { consecutiveTrials: 2, damageBonusPm: 150, durationMs: 20000 } },
};

export type CardDefinitions = Readonly<Record<BaseCardId, CardDef> & Partial<Record<TalismanNewCardId, CardDef>>>;
const TALISMAN_CARDS: Readonly<Record<CardId, CardDef>> = {
  ...Object.fromEntries(Object.entries(CARDS).map(([id, def]) => [id, TALISMAN_CARD_OVERRIDES[id as BaseCardId] ? { ...def, ...TALISMAN_CARD_OVERRIDES[id as BaseCardId] } : def])) as Record<BaseCardId, CardDef>,
  ...TALISMAN_NEW_CARDS,
};

/** Accept a header-only context for catalogue consumers without a live simulation. */
export function cardDefsFor(world?: { readonly header: Pick<ReplayHeader, "mode" | "skillMode"> }): CardDefinitions {
  return world?.header.mode === "survival" && world.header.skillMode === "talisman" ? TALISMAN_CARDS : CARDS;
}
