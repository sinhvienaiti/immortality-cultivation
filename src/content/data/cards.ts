/** WAVE_CARDS §3: 39 survival cards, in design order (35b keeps its own stable id). */
import type { BaseCardId, CardDef } from "../types";

/** HP params are permille of maximum HP; 1 permille = 1 HP at K0. */
export const CARDS: Readonly<Record<BaseCardId, CardDef>> = {
  "wide-sky-volley": {
    id: "wide-sky-volley", name: "Wide Sky Volley", rarity: "common", family: "slot", max: 1, minPick: 1, passiveDamage: false,
    icon: "jewel-crest-flying-sword.v1-try1.png",
    params: { slot: 1, widthU: 186_000, lengthBonusU: 120_000 },
  },
  "piercing-thread": {
    id: "piercing-thread", name: "Piercing Thread", rarity: "common", family: "slot", max: 2, minPick: 1, passiveDamage: false,
    icon: "jewel-crest-sword-qi-strike.v1-try1.png",
    params: { slot: 2, damageBonusPm: 150, rangeBonusU: 120_000 },
  },
  "lotus-ward": {
    id: "lotus-ward", name: "Lotus Ward", rarity: "common", family: "slot", max: 2, minPick: 1, passiveDamage: false,
    icon: "jewel-crest-returning-sword-guard.v1-try1.png",
    params: { slot: 3, blocksBonus: 1, blocksMax: 6, pushBonusU: 30_000 },
  },
  "tide-crescent": {
    id: "tide-crescent", name: "Tide Crescent", rarity: "common", family: "slot", max: 2, minPick: 1, passiveDamage: false,
    icon: "jewel-crest-falling-sword-array.v1-try1.png",
    params: { slot: 4, damageBonusPm: 120, cooldownReductionMs: 1000, cooldownFloorMs: 9000 },
  },
  "heaven-seal": {
    id: "heaven-seal", name: "Heaven Seal", rarity: "common", family: "slot", max: 2, minPick: 1, passiveDamage: false,
    icon: "jewel-crest-myriad-edges-hear-the-edict.v1-try1.png",
    params: { slot: 5, damageBonusPm: 150, radiusBonusU: 60_000 },
  },
  "echo-thread": {
    id: "echo-thread", name: "Echo Thread", rarity: "rare", family: "slot", max: 1, minPick: 1, passiveDamage: false,
    params: { slot: 2, delayMs: 300, echoDamagePm: 400 },
  },
  "qi-circulation": {
    id: "qi-circulation", name: "Qi Circulation", rarity: "rare", family: "slot", max: 1, minPick: 1, passiveDamage: false,
    params: { cooldownReductionMs: 600 },
  },
  "flawless-edge": {
    id: "flawless-edge", name: "Flawless Edge", rarity: "common", family: "accuracy", max: 2, minPick: 1, passiveDamage: false,
    params: { damageBonusPm: 180 },
  },
  "calm-mind": {
    id: "calm-mind", name: "Calm Mind", rarity: "common", family: "accuracy", max: 1, minPick: 1, passiveDamage: false,
    params: { forgivenKeysPerWave: 1 },
  },
  "severing-truth": {
    id: "severing-truth", name: "Severing Truth", rarity: "rare", family: "accuracy", max: 1, minPick: 1, passiveDamage: false,
    params: { consecutivePerfectWords: 3, critMultiplierPm: 1400 },
  },
  "mirror-focus": {
    id: "mirror-focus", name: "Mirror Focus", rarity: "rare", family: "accuracy", max: 1, minPick: 1, passiveDamage: false,
    params: { minLetters: 6, cooldownReductionMs: 1500 },
  },
  "flowing-qi": {
    id: "flowing-qi", name: "Flowing Qi", rarity: "common", family: "rhythm", max: 1, minPick: 1, passiveDamage: false,
    params: { minStreak: 10, speedBonusPm: 120, damageBonusPm: 100 },
  },
  "rhythm-step": {
    id: "rhythm-step", name: "Rhythm Step", rarity: "common", family: "rhythm", max: 1, minPick: 1, passiveDamage: false,
    params: { withinMs: 1800, shieldHpPm: 15, shieldDurationMs: 3000, shieldMaxHpPm: 45 },
  },
  "unbroken-barrier": {
    id: "unbroken-barrier", name: "Unbroken Barrier", rarity: "rare", family: "rhythm", max: 1, minPick: 1, passiveDamage: false,
    params: { everyStreakWords: 15, shieldHpPm: 50, shieldCapPerWaveHpPm: 150 },
  },
  "swift-brush": {
    id: "swift-brush", name: "Swift Brush", rarity: "rare", family: "rhythm", max: 1, minPick: 1, passiveDamage: false,
    params: { withinMs: 1500, counterWords: 2 },
  },
  "deep-incantation": {
    id: "deep-incantation", name: "Deep Incantation", rarity: "common", family: "long-word", max: 1, minPick: 1, passiveDamage: false,
    params: { minLetters: 7, damageBonusPm: 200, areaBonusPm: 200 },
  },
  "scholars-echo": {
    id: "scholars-echo", name: "Scholar's Echo", rarity: "rare", family: "long-word", max: 1, minPick: 1, passiveDamage: false,
    params: { minLetters: 8, echoSlot: 2, echoDamagePm: 500 },
  },
  "grand-lexicon": {
    id: "grand-lexicon", name: "Grand Lexicon", rarity: "legendary", family: "long-word", max: 1, minPick: 3, passiveDamage: true,
    params: { minLetters: 9, w100: 400, radiusU: 240_000, cooldownMs: 3000 },
  },
  "ember-ink": {
    id: "ember-ink", name: "Ember Ink", rarity: "common", family: "element", max: 1, minPick: 3, passiveDamage: true,
    params: { burnW100: 200, burnDurationMs: 2000 },
  },
  "cull-the-weak": {
    id: "cull-the-weak", name: "Cull the Weak", rarity: "common", family: "element", max: 1, minPick: 1, passiveDamage: false,
    params: { targetBelowHpPm: 250, damageBonusPm: 200 },
  },
  "arcing-qi": {
    id: "arcing-qi", name: "Arcing Qi", rarity: "rare", family: "element", max: 1, minPick: 3, passiveDamage: true,
    params: { everyWords: 4, targets: 2, w100: 250 },
  },
  "shatter-armor": {
    id: "shatter-armor", name: "Shatter Armor", rarity: "rare", family: "element", max: 1, minPick: 1, passiveDamage: false,
    params: { vulnerablePm: 150, durationMs: 3000 },
  },
  "tribulation-conduit": {
    id: "tribulation-conduit", name: "Tribulation Conduit", rarity: "legendary", family: "element", max: 1, minPick: 3, passiveDamage: true,
    params: { burnBonusPm: 350, lightningBonusPm: 350, spreadU: 120_000 },
  },
  "iron-skin": {
    id: "iron-skin", name: "Iron Skin", rarity: "common", family: "defense", max: 2, minPick: 1, passiveDamage: false,
    params: { damageReductionPm: 80, firstStackMeleeGapMs: 380 },
  },
  "jade-dew": {
    id: "jade-dew", name: "Jade Dew", rarity: "common", family: "defense", max: 1, minPick: 1, passiveDamage: false,
    params: { cleanWordHealHpPm: 4, healCapPerWaveHpPm: 120 },
  },
  "blood-drinker": {
    id: "blood-drinker", name: "Blood Drinker", rarity: "rare", family: "defense", max: 1, minPick: 1, passiveDamage: false,
    params: { lifestealPm: 15, healCapPerSecondHpPm: 10, healCapPerWaveHpPm: 180 },
  },
  "rest-pavilion": {
    id: "rest-pavilion", name: "Rest Pavilion", rarity: "common", family: "defense", max: 1, minPick: 1, passiveDamage: false,
    params: { breakHealHpPm: 250 },
  },
  "golden-body-seal": {
    id: "golden-body-seal", name: "Golden Body Seal", rarity: "rare", family: "defense", max: 1, minPick: 1, passiveDamage: false,
    params: { belowHpPm: 250, shieldHpPm: 120, durationMs: 4000, usesPerWave: 1 },
  },
  "merchants-seal": {
    id: "merchants-seal", name: "Merchant's Seal", rarity: "common", family: "economy", max: 1, minPick: 1, passiveDamage: false,
    params: { dropBonusPm: 150, shopDiscountPm: 100 },
  },
  "spirit-reserve": {
    id: "spirit-reserve", name: "Spirit Reserve", rarity: "common", family: "economy", max: 1, minPick: 1, passiveDamage: false,
    params: { interestPm: 100, interestMax: 40 },
  },
  "array-resonance": {
    id: "array-resonance", name: "Array Resonance", rarity: "rare", family: "formation", max: 1, minPick: 1, passiveDamage: false,
    params: { damagePerMechanismPm: 60, damageMaxPm: 180 },
  },
  "formation-gift": {
    id: "formation-gift", name: "Formation Gift", rarity: "common", family: "formation", max: 1, minPick: 1, passiveDamage: false,
    params: { freeUpgradeLevels: 1, noMechanismLinhSa: 120 },
  },
  "binding-lattice": {
    id: "binding-lattice", name: "Binding Lattice", rarity: "rare", family: "formation", max: 1, minPick: 1, passiveDamage: false,
    params: { holdMs: 4000, kiemThungRadiusBonusU: 60_000 },
  },
  "glass-meridian": {
    id: "glass-meridian", name: "Glass Meridian", rarity: "rare", family: "tradeoff", max: 1, minPick: 1, passiveDamage: false,
    params: { damageBonusPm: 220, maxHpReductionPm: 200 },
  },
  "blood-ink": {
    id: "blood-ink", name: "Blood Ink", rarity: "rare", family: "tradeoff", max: 1, minPick: 1, passiveDamage: false,
    params: { wordCostHpPm: 2, healCapPerWaveHpPm: 300, lifestealMultiplierPm: 1500 },
  },
  "avarice-incense": {
    id: "avarice-incense", name: "Avarice Incense", rarity: "rare", family: "tradeoff", max: 1, minPick: 1, passiveDamage: false,
    params: { linhSaBonusPm: 400, beastSpeedBonusPm: 100 },
  },
  "storm-verse": {
    id: "storm-verse", name: "Storm Verse", rarity: "legendary", family: "duo", max: 1, minPick: 3, passiveDamage: true,
    requires: ["ember-ink", "arcing-qi"],
    params: { w100: 400, radiusU: 180_000, procsPerWord: 1 },
  },
  "eternal-flow": {
    id: "eternal-flow", name: "Eternal Flow", rarity: "legendary", family: "duo", max: 1, minPick: 3, passiveDamage: false,
    requires: ["unbroken-barrier", "jade-dew"],
    params: { damageBonusPm: 200, overhealToShieldPm: 500, shieldMaxHpPm: 150 },
  },
  "heaven-splitting-prose": {
    id: "heaven-splitting-prose", name: "Heaven-Splitting Prose", rarity: "legendary", family: "duo", max: 1, minPick: 3, passiveDamage: false,
    requires: ["deep-incantation", "severing-truth"],
    params: { minLetters: 7, critChancePm: 1000 },
  },
};
