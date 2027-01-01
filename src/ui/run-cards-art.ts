import { SURVIVAL, SIM } from "../content/rules";
import { CARDS } from "../content/data/cards";
import { equippedSkills, visibleSkills } from "../content/data/skill-registry";
import { cardDefsFor } from "../content/data/talisman-cards";
import type { BaseCardId, CardId, HitSource, TalismanNewCardId, World } from "../content/types";

type CardIconId = CardId;

const framedIcons = new Set(["piercing-thread", "lotus-ward", "heaven-seal", "wide-sky-volley", "tide-crescent"]);
export function hasLegacyFrame(id: CardIconId, src: string): boolean {
  return framedIcons.has(id) && !src.includes("/crystal/");
}

export interface CardArtManifest {
  readonly icons: Record<CardIconId, string>;
  readonly sources: Record<string, string>;
}
let artRequest: Promise<CardArtManifest> | undefined;
export function loadCardArt(): Promise<CardArtManifest> {
  const base = import.meta.env.BASE_URL;
  return artRequest ??= fetch(base + "assets/immortality-cultivation/ui/cards/manifest.json").then(async response => {
    if (!response.ok) throw new Error("Missing card manifest");
    const art = await response.json() as CardArtManifest;
    if (!Object.keys(CARDS).every(id => art.icons?.[id as BaseCardId])) throw new Error("Incomplete card manifest");
    // The published manifest stores paths relative to the site root.
    if (base === "/") return { icons: art.icons, sources: art.sources };
    const asset = (path: string) => base + path.replace(/^\//, "");
    const paths = <K extends string>(entries: Record<K, string>) => {
      const result = { ...entries };
      for (const key in result) result[key] = asset(entries[key]);
      return result;
    };
    return { sources: art.sources, icons: paths(art.icons) };
  });
}

/** Alpha > 0 bounds, measured by tools/measure-card-icons.mjs; longest axis fills 88%. */
export const CARD_ICON_SCALE: Readonly<Record<BaseCardId, number>> = {
  "wide-sky-volley": 0.9754, "piercing-thread": .8893, "lotus-ward": 0.9778, "tide-crescent": .894, "heaven-seal": .9035,
  "echo-thread": 1.1416, "qi-circulation": 1.1494, "flawless-edge": 1.408, "calm-mind": 0.9849, "severing-truth": 1.1573,
  "mirror-focus": 1.1043, "flowing-qi": 1.1116, "rhythm-step": 1.1733, "unbroken-barrier": 1.1116, "swift-brush": 1.1573,
  "deep-incantation": 1.3964, "scholars-echo": .9035, "grand-lexicon": 1.0302, "ember-ink": 1.0831, "cull-the-weak": 1.1416,
  "arcing-qi": 0.9754, "shatter-armor": 1.1416, "tribulation-conduit": 1.0831, "iron-skin": 1.1189, "jade-dew": 1.0762,
  "blood-drinker": 0.9778, "rest-pavilion": 1.1189, "golden-body-seal": 1.0494, "merchants-seal": 1.28, "spirit-reserve": 1.2333,
  "array-resonance": 0.9731, "formation-gift": 1.2333, "binding-lattice": 0.9731, "glass-meridian": .8893, "blood-ink": 1.0901,
  "avarice-incense": 0.9754, "storm-verse": 1.0901, "eternal-flow": 1.1494, "heaven-splitting-prose": 1.0971,
};
const CARD_ART_ICON_SCALE: Readonly<Record<CardIconId, number>> = {
  ...CARD_ICON_SCALE, "scribes-blessing": 0.9731, "afterglow-blades": 0.9754, "insight-resonance": 0.9731, "talisman-pouch": .88, "talisman-seeker": 0.9778,
};


/** English benefit text, shared by the choice face and owned-card tooltip. The slot cards' texts are for matches without four free slots (see familyText). */
// Rain scales the added radius as well as the base radius. Swordfall in
// talisman mode uses its own unscaled bonus, stored in the replay catalogue.
const rainBonus = CARDS["heaven-seal"].params.radiusBonusU! * SURVIVAL.heroAreaPm / (SIM.uPerM * 1000);
export const CARD_DESCRIPTION: Readonly<Record<BaseCardId, string>> = {
  "wide-sky-volley": "Slot 1: wider shots and +2 m range.",
  "piercing-thread": "Slot 2: +15% damage and +2 m range.",
  "lotus-ward": "Slot 3: +1 block and stronger knockback.",
  "tide-crescent": "Slot 4: +12% damage and −1 s cooldown.",
  "heaven-seal": `Slot 5: +15% damage and +${rainBonus} m radius.`,
  "echo-thread": "Slot 2 echoes after 0.3 s for 40% damage.",
  "qi-circulation": "Use slots 2–5 to cut other cooldowns by 0.6 s.",
  "flawless-edge": "No errors: +18% attack and ultimate damage.",
  "calm-mind": "The first wrong key each wave is forgiven.",
  "severing-truth": "3 error-free words in a row: ×1.4 critical hit.",
  "mirror-focus": "6+ letters, no errors: −1.5 s off the longest cooldown.",
  "flowing-qi": "10 skill words in a row, no errors. +12% move speed, +10% skill damage.",
  "rhythm-step": "Finish two skill words within 1.8 s for a shield.",
  "unbroken-barrier": "15 skill words in a row, no errors. Shield: 5% of max health.",
  "swift-brush": "Finish a word in slots 2–5 within 1.5 s. It counts twice for critical hits and lightning.",
  "deep-incantation": "7+ letters: +20% damage. Some skills also gain +20% area.",
  "scholars-echo": "8+ letter words send an extra sword thread.",
  "grand-lexicon": "9+ letters: a wave hits near the closest beast. Cooldown: 3 s.",
  "ember-ink": "Error-free attacks and ultimates burn targets for 2 s.",
  "cull-the-weak": "+20% skill damage to beasts below 25% health.",
  "arcing-qi": "Every 4 skill words: lightning arcs to 2 beasts.",
  "shatter-armor": "Critical hits expose targets to +15% damage for 3 s.",
  "tribulation-conduit": "Burn and lightning gain +35% damage and spread.",
  "iron-skin": "Take 8% less damage and resist repeated melee hits.",
  "jade-dew": "Heal up to 12% per wave. Good or better restores 0.4% health.",
  "blood-drinker": "Heal for 1.5% of attack and ultimate damage. Healing limits apply.",
  "rest-pavilion": "Heal between waves. The shared healing limit applies.",
  "golden-body-seal": "Below 25% health: gain a shield for 4 s. Once per wave.",
  "merchants-seal": "+15% Gold from kills. Shop prices fall 10%.",
  "spirit-reserve": "Earn 10% of saved Gold each break. Maximum 40 Gold.",
  "array-resonance": "Each mechanism adds +6% skill damage, up to +18%.",
  "formation-gift": "Upgrade one mechanism free if possible. No mechanisms: gain 120 Gold.",
  "binding-lattice": "Longer binding nets and a wider sword-stake field.",
  "glass-meridian": "+22% skill damage. Maximum health falls by 20%.",
  "blood-ink": "Words cost health. Blood Drinker heals more. Healing limit rises.",
  "avarice-incense": "+40% Gold from kills. Beasts move 10% faster.",
  "storm-verse": "Lightning on a burning beast triggers one blast per word.",
  "eternal-flow": "Shielded: +20% skill damage at Good or better. Extra healing adds a shield.",
  "heaven-splitting-prose": "7+ letter skill words always land a critical hit.",
};

/** The talisman deck now has dedicated art for all five cards. */
export const TALISMAN_CARD_ICON_FALLBACK: Readonly<Record<TalismanNewCardId, CardIconId>> = {
  "talisman-seeker": "talisman-seeker", "scribes-blessing": "scribes-blessing", "afterglow-blades": "afterglow-blades",
  "talisman-pouch": "talisman-pouch", "insight-resonance": "insight-resonance",
};
export function cardIconId(id: CardId): CardIconId {
  return (TALISMAN_CARD_ICON_FALLBACK as Readonly<Partial<Record<CardId, CardIconId>>>)[id] ?? id as BaseCardId;
}
export const cardIconScale = (id: CardId): number => CARD_ART_ICON_SCALE[cardIconId(id)] ?? 1;
export const TALISMAN_NEW_CARD_DESCRIPTION: Readonly<Record<TalismanNewCardId, string>> = Object.fromEntries(
  Object.keys(TALISMAN_CARD_ICON_FALLBACK).map(id => [id, cardDefsFor({ header: { mode: "survival", skillMode: "talisman" } })[id as TalismanNewCardId]!.description!]),
) as Record<TalismanNewCardId, string>;
/** Cards that act on one skill family, whatever slot holds it (sim/cards.ts offerDefs, sim/skills.ts). */
const FAMILY: Readonly<Partial<Record<CardId, HitSource>>> = { "piercing-thread": "slot2", "echo-thread": "slot2", "lotus-ward": "slot3", "tide-crescent": "slot4", "heaven-seal": "slot5" };
const list = (names: readonly string[]): string => names.length < 2 ? names.join() : names.slice(0, -1).join(", ") + " and " + names.at(-1);

/** In a four-slot match a family card names the player's own skills it helps; null: the card's text says it already. */
function familyText(world: World, id: CardId, seat = 0): string | null {
  const loadout = world.seats?.[seat]?.loadout, family = FAMILY[id];
  if (loadout?.skills === undefined || world.talismans || family === undefined) return null;
  const held = equippedSkills(loadout).filter(entry => entry.source === family &&
    (!world.souls || (entry.id !== "phan-than" && (entry.id !== "nhat-tuyen-khai-son" || id === "piercing-thread"))));
  // Offers never bring a card without its skill; a text asked for anyway names the family.
  const rows = held.length > 0 ? held : visibleSkills().filter(entry => entry.source === family);
  const names = list(rows.map(entry => entry.shortName));
  const sky = rows.find(entry => entry.id === "nhat-tuyen-khai-son");
  const cloud = rows.find(entry => entry.id === "nhat-tuyen-xuyen-van");
  switch (id) {
    case "piercing-thread":
      if (sky) return names + ": +15% damage." + (cloud ? " Cloudpiercer: +2 m range." : "");
      return names + ": +15% damage and +2 m range.";
    case "echo-thread":
      if (sky) return names + ": fire Cloudpiercer after 0.3 s at 40% power.";
      return names + " echoes after 0.3 s for 40% damage.";
    case "lotus-ward": return names + ": +1 block and stronger knockback.";
    case "tide-crescent": {
      const attacks = rows.filter(entry => entry.id !== "phan-than");
      if (attacks.length < rows.length) {
        const bonus = attacks.length ? list(attacks.map(entry => entry.shortName)) + ": +12% damage. " : "";
        return bonus + names + ": −1 s cooldown.";
      }
      return names + (world.souls ? ": +12% damage and −1 s shared cooldown." : ": +12% damage and −1 s cooldown.");
    }
    default: {
      // Myriad Swords keeps its own radii (sim/van-kiem.ts); only Sword Rain grows.
      const rain = rows.find(entry => entry.id === "thien-ha-kiem-vu");
      if (rain === undefined) return names + ": +15% damage.";
      return rows.length === 1 ? `${names}: +15% damage and +${rainBonus} m radius.`
        : `${names}: +15% damage. ${rain.shortName}: +${rainBonus} m radius.`;
    }
  }
}
export const trialCopy: Partial<Record<CardId, string>> = {
  "qi-circulation": "Realm of Insight: 36 s to 24 s. Quick trials stay at 12 s.",
  "flawless-edge": "No trial errors: the skill gains 18% damage for 20 s.",
  "severing-truth": "Heaven-Sent grants the skill ×1.4 critical hits for 20 s.",
  "mirror-focus": "6+ letters without errors: +4 points toward a talisman. Slots 2–4 and talisman words.",
  "flowing-qi": "10 words in a row without errors. Count slots 2–4 and talisman words. +12% move speed, +10% damage in slots 2 and 4.",
  "swift-brush": "Team trial speed of 115% or more: +20 points toward a talisman.",
  "deep-incantation": "Mastery or better: +20% skill damage and size for 20 s. Size limits apply.",
  "scholars-echo": "Scripture: +5% damage per correct word of 8+ letters. Uses the team average, rounded down. Maximum +20% for 20 s.",
  "grand-lexicon": "Heaven Scripture at Mastery or better hits beasts within 4 m. Centered on you.",
  "ember-ink": "No trial errors: slots 2 and 4 burn targets for 2 s. Lasts 20 s.",
  "cull-the-weak": "Slots 2 and 4: +20% damage below 25% beast health.",
  "arcing-qi": "Use slots 2–4 to hit two beasts with lightning.",
  "array-resonance": "Each mechanism adds 6% damage to slots 2 and 4. Maximum +18%.",
  "glass-meridian": "Slots 2 and 4: +22% damage. Max health drops by 20%.",
  "storm-verse": "Lightning from slots 2–4 makes burning beasts explode once per cast.",
  "eternal-flow": "Shielded: Good or better boosts slots 2 and 4 by 20%. Extra healing adds a shield.",
  "heaven-splitting-prose": "Mastery or better grants the skill ×1.4 critical hits for 10 s.",
  "scribes-blessing": "Team Mastery or better restores 6% of max health. Healing limits apply.",
  "afterglow-blades": "Use slots 2–4. Slot 1 fires 30% wider for 6 s.",
  "insight-resonance": "Earn Mastery or better twice in a row. The second skill gains 15% damage for 20 s.",
};

export function cardDescription(world: World, id: CardId): string {
  if (world.souls) {
    switch (id) {
      case "ember-ink": return "Error-free word swords burn targets for 2 s.";
      case "shatter-armor": return "Critical word swords expose targets to +15% damage for 3 s.";
      case "blood-drinker": return "Heal for 1.5% of word sword, attack and ultimate damage. Limits apply.";
      case "wide-sky-volley": return "Wider word swords with +2 m reach.";
      case "qi-circulation": return "Spend souls on another skill to cut guard cooldown by 0.6 s.";
      case "flawless-edge": return "Error-free words deal +18% sword damage.";
      case "swift-brush": return "Finish a word within 1.5 s. It counts twice for critical hits and lightning.";
      case "flowing-qi": return "10 words in a row, no errors. +12% move speed and +10% word sword damage.";
      case "deep-incantation": return "7+ letters: +20% word sword damage and area.";
      case "eternal-flow": return "Shielded: +20% word sword damage at Good or better. Extra healing adds a shield.";
    }
  }
  const description = cardDefsFor(world)[id]?.description;
  const text = familyText(world, id) ?? (description ? trialCopy[id] ?? description : CARD_DESCRIPTION[cardIconId(id) as BaseCardId]);
  if (world.souls) return text;
  // Word counters ignore Sword Command and seal words. Trials replace some of them.
  switch (id) {
    case "jade-dew": return text + (world.talismans ? " Slots 2–4 only." : " Slots 2–5 only.");
    case "ember-ink": case "shatter-armor": case "deep-incantation": {
      if (world.talismans) return text;
      // Forge splits pre-scaled damage without forwarding the word on contact.
      // A secondary Cloudpiercer from a card can still trigger its own effects.
      const size = id === "deep-incantation";
      const slots = equippedSkills(world.seats[0]!.loadout).flatMap((entry, index) => {
        const kind = entry.def.effect.kind;
        const applies = size ? kind === "line" || kind === "zone" || kind === "ultimate" || kind === "crescent-barrage"
          : entry.role !== "guard" && kind !== "forge" && kind !== "mirror";
        return applies ? [String(index + 2)] : [];
      });
      if (!slots.length) return size ? "7+ letters: +20% attack and ultimate damage. No equipped skill grows."
        : text + " No equipped skill triggers this directly.";
      const names = (slots.length === 1 ? "slot " : "slots ") + list(slots);
      return size ? "7+ letters: +20% attack and ultimate damage. Wider: " + names + " (+20% area)."
        : text + " Direct hits: " + names + ".";
    }
    case "rhythm-step": case "unbroken-barrier":
      return text + (world.talismans ? " Slots 2–4 and talisman words." : " Slots 2–5 only.");
    case "flowing-qi": case "mirror-focus": case "severing-truth": case "scholars-echo": case "grand-lexicon":
    case "arcing-qi": case "heaven-splitting-prose":
      return world.talismans ? text : text + " Slots 2–5 only.";
    default: return text;
  }
}
