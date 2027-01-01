/**
 * The skill registry (owner 22/12/2026: four priority slots, every other skill
 * in a list): one row per skill. To add a skill: its id in types.ts `SkillId`,
 * one row here, one row in view/skills/skill-views.ts and one in
 * audio/skill-sounds.ts; it then enters a slot of every profile by itself
 * (app/skill-loadout.ts). Cooldown, energy, word length and damage family
 * belong to the skill, never to the slot that holds it.
 *
 * `skillIn` is the only way to ask what a slot holds. It also answers for
 * loadouts without `skills` (replays, talisman mode) from `guard` and `slot4`,
 * exactly as school-kiem.ts `kiemSkill` did. Pure data: no three, view, audio.
 */
import { FILM_GRACE, FILM_SPREAD, SKILL_FILMS } from "./skill-films";
import { SLOTS, SURVIVAL } from "../rules";
import type { BaseSkillEntry, BaseSkillId, HitSource, Loadout, PrioritySlot, SkillDef, SkillEntry, SkillId, SkillSet, SlotId, WordGroup, World } from "../types";
import { EMBER, THUNDER, TIDE, VENOM, STONE, WHALE, BLADEFALL, FULLMOON, MIRROR, SKYCLEAVE, STARFALL, SWORDFLOCK } from "./forge";
import { FROST_LANCE } from "./frost-lance";
import { METEOR_FALL } from "./meteor-fall";
import { EARTHSPLITTER } from "./earthsplitter";
import { BUDDHA_PALM } from "./buddha-palm";
import { TEMPEST_PALMS } from "./tempest-palms";
import { ONE_THOUGHT } from "./one-thought";
import { SWORD_RAIN } from "./sword-rain";
import { FLAME_DECREE } from "./flame-decree";
import { BLOOD_MOON } from "./blood-moon";
import { FIRE_SEA } from "./fire-sea";
import { TIDEBREAKER } from "./tidebreaker";
import { HEAVEN_BELL } from "./heaven-bell";
import { VOID_SWORD } from "./void-sword";
import { SCHOOL_KIEM } from "./school-kiem";
import { VAN_KIEM } from "./van-kiem";

export const PRIORITY_SLOTS: readonly PrioritySlot[] = [2, 3, 4, 5];

function school(id: SkillId | BaseSkillId): SkillDef {
  const def = SCHOOL_KIEM.find((skill) => skill.id === id);
  if (def === undefined) throw new Error("skill-registry: no def for " + id);
  return def;
}

const ATTACK_WORDS = { minLen: SLOTS[2].minLen, maxLen: SLOTS[2].maxLen };
const GUARD_WORDS = { minLen: SLOTS[3].minLen, maxLen: SLOTS[3].maxLen };
const ENERGY_WORDS = { minLen: SLOTS[5].minLen, maxLen: SLOTS[5].maxLen };

/** Table order: skills added on the same day enter in this order. */
export const SKILL_REGISTRY: readonly SkillEntry[] = [
  { id: "nhat-tuyen-xuyen-van", def: school("nhat-tuyen-xuyen-van"), role: "attack", source: "slot2", words: ATTACK_WORDS, shortName: "Cloudpiercer",
    blurb: "One sword line pierces every beast ahead and throws them aside.", icon: "crystal/nhat-tuyen-xuyen-van.webp", addedOn: "2026-10-24" },
  { id: "lac-kiem-tran", def: school("lac-kiem-tran"), role: "attack", source: "slot4", words: ATTACK_WORDS, shortName: "Swordfall",
    blurb: "Six swords pin a wide array that slows, strikes and collapses.", icon: "crystal/lac-kiem-tran.webp", addedOn: "2026-10-24" },
  { id: "thien-ha-kiem-vu", def: school("thien-ha-kiem-vu"), role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Celestial Sword Rain",
    blurb: "Three waves of swords hit the target area.", icon: "crystal/thien-ha-kiem-vu.webp", addedOn: "2026-10-24" },
  // Owner 23/11/2026 took the dash out of the game; its code stays for old replays.
  { id: "luu-quang-bo", def: school("luu-quang-bo"), role: "guard", source: "slot3", words: GUARD_WORDS, shortName: "Radiant Step",
    blurb: "Glide five meters out of danger.", icon: "crystal/luu-quang-bo.webp", addedOn: "2026-10-24", hidden: true },
  { id: "nguyet-nhan-lien-hoan", def: school("nguyet-nhan-lien-hoan"), role: "attack", source: "slot4", words: ATTACK_WORDS, shortName: "Crescents",
    blurb: "Six wide crescents sweep the field. The last one is a giant.", icon: "crystal/nguyet-nhan-lien-hoan.webp", addedOn: "2026-12-16" },
  { id: "hoi-kiem-ho-than", def: school("hoi-kiem-ho-than"), role: "guard", source: "slot3", words: GUARD_WORDS, survivalCooldownMs: SURVIVAL.ward.cooldownMs, shortName: "Sword Ward",
    blurb: "A ward blocks blows while three orbiting swords strike back.", icon: "crystal/hoi-kiem-ho-than.webp", addedOn: "2026-12-22" },
  { id: "frost-lance", def: FROST_LANCE, role: "attack", source: "slot4", words: ATTACK_WORDS, shortName: "Frost Lance",
    blurb: "Ice lotuses rain on the crowd, then four great ones meet and freeze it.", icon: "crystal/frost-lance.webp", addedOn: "2026-12-22" },
  { id: "van-kiem", def: VAN_KIEM, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Myriad Swords",
    blurb: "A galaxy of swords hunts the field, then merges into one great blade.", icon: "crystal/van-kiem.webp", addedOn: "2026-12-22" },
  { id: "ngu-kiem-giang", def: BLADEFALL, role: "attack", source: "slot4", words: ATTACK_WORDS, shortName: "Bladefall",
    blurb: "Four swords push beasts back. A fifth bursts into petals of fire.", icon: "crystal/ngu-kiem-giang.webp", addedOn: "2026-12-23" },
  { id: "phi-kiem-tran", def: SWORDFLOCK, role: "attack", source: "slot4", words: ATTACK_WORDS, shortName: "Sword Flock",
    blurb: "A great sword bursts into eighteen that hunt, stake the ground and answer as one.", icon: "crystal/phi-kiem-tran.webp", addedOn: "2026-12-23" },
  { id: "nhat-tuyen-khai-son", def: SKYCLEAVE, role: "attack", source: "slot2", words: ATTACK_WORDS, shortName: "Skycleaver",
    blurb: "One giant sword splits the ground and throws the crowd aside.", icon: "crystal/nhat-tuyen-khai-son.webp", addedOn: "2026-12-23" },
  { id: "nguyet-nhan-man-nguyet", def: FULLMOON, role: "attack", source: "slot4", words: ATTACK_WORDS, shortName: "Full Moon",
    blurb: "Five crescents sweep the field while a full moon grows on the hand. Then it flies.", icon: "crystal/nguyet-nhan-man-nguyet.webp", addedOn: "2026-12-23" },
  { id: "thien-ha-tinh-ha", def: STARFALL, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Starfall",
    blurb: "Eighty swords rain on the field, then a great one falls and a galaxy opens.", icon: "crystal/thien-ha-tinh-ha.webp", addedOn: "2026-12-23" },
  { id: "phan-than", def: MIRROR, role: "attack", source: "slot4", words: ATTACK_WORDS, shortName: "Mirror Selves",
    blurb: "Three copies repeat some attacks for 12 s. Each deals half damage.", icon: "crystal/phan-than.webp", addedOn: "2026-12-23" },
  { id: "hoa-long", def: EMBER, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Ember Dragon",
    blurb: "A fiery dragon scorches the ring with each turn, then dives and blasts foes back.", icon: "crystal/hoa-long.webp", addedOn: "2026-12-24" },
  { id: "loi-long", def: THUNDER, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Thunder Dragon",
    blurb: "A storm dragon strikes as it coils, then dives to briefly stun nearby foes.", icon: "crystal/loi-long.webp", addedOn: "2026-12-24" },
  { id: "thuy-long", def: TIDE, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Tide Dragon",
    blurb: "A water dragon lashes the crowd with each turn, then crashes down to slow foes.", icon: "crystal/thuy-long.webp", addedOn: "2026-12-24" },
  { id: "doc-long", def: VENOM, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Venom Dragon",
    blurb: "A venom dragon wounds foes as it coils, then dives and leaves them sluggish.", icon: "crystal/doc-long.webp", addedOn: "2026-12-24" },
  { id: "tho-long", def: STONE, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Stone Dragon",
    blurb: "A stone dragon grinds down foes as it circles, then dives to hurl them away.", icon: "crystal/tho-long.webp", addedOn: "2026-12-24" },
  { id: "phi-kinh", def: WHALE, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Sky Whale",
    blurb: "A great whale crashes down for damage before two calves dive to push foes back.", icon: "crystal/phi-kinh.webp", addedOn: "2026-12-24" },
  { id: "thien-thach", def: METEOR_FALL, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Meteor Fall",
    blurb: "A burning rock is hurled into the sky and shatters. Its pieces fall in a row, then its core breaks the ground.", icon: "crystal/thien-thach.webp", addedOn: "2026-12-25" },
  { id: "kiem-khong", def: VOID_SWORD, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Void Sword",
    blurb: "A sword stabs a hole through space. It swallows the whole court, then bursts and leaves a burning wound.", icon: "crystal/kiem-khong.webp", addedOn: "2026-12-26" },
  { id: "chuong-ho-the", def: HEAVEN_BELL, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Heaven Bell",
    blurb: "A golden bell shields you and drives foes back twice, then bursts in a wave of light.", icon: "crystal/chuong-ho-the.webp", addedOn: "2026-12-27" },
  { id: "kiem-tho", def: EARTHSPLITTER, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Earthsplitter",
    blurb: "A sword splits the ground. Stone traps foes beneath a dome that bursts into rivers of lava.", icon: "crystal/kiem-tho.webp", addedOn: "2026-12-28" },
  { id: "kiem-thuy", def: TIDEBREAKER, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Tidebreaker",
    blurb: "A whirlpool draws foes to the blade. The sword plunges down and a wall of water sweeps them away.", icon: "crystal/kiem-thuy.webp", addedOn: "2026-12-29" },
  { id: "hoa-hai", def: FIRE_SEA, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Fire Sea",
    blurb: "Three surges raise a ball of fire. It crashes down, scattering foes as molten rock erupts and rains across the pass.", icon: "crystal/hoa-hai.webp", addedOn: "2026-12-30" },
  { id: "tram-huyet-nguyet", def: BLOOD_MOON, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Blood Moon",
    blurb: "A crimson moon draws blood and bone from foes. It bursts into spears that pin them in place, then shatter.", icon: "crystal/tram-huyet-nguyet.webp", addedOn: "2026-12-31" },
  { id: "hoa-tu-quyet", def: FLAME_DECREE, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Flame Decree",
    blurb: "Four sword strokes carve the word for fire into the ground. Each erupts in turn, then a wave of flame sweeps foes away.", icon: "crystal/hoa-tu-quyet.webp", addedOn: "2027-01-01" },
  { id: "nhat-niem", def: ONE_THOUGHT, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "One Thought",
    blurb: "Time stands still for eight cuts. As the sword strikes the ground, all eight wounds open and a shockwave hurls foes away.", icon: "crystal/nhat-niem.webp", addedOn: "2027-01-02" },
  { id: "mua-kiem", def: SWORD_RAIN, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Storm Swords",
    blurb: "Rain turns to swords that sweep the field in three waves. Lightning strikes the great blade and drives the burning swords deep into the earth.", icon: "crystal/mua-kiem.webp", addedOn: "2027-01-03" },
  { id: "van-phong-van", def: TEMPEST_PALMS, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Tempest Palms",
    blurb: "Twenty-one golden palms rain down from the clouds. The wind falls still. Two vast hands slam into the earth and press down once more.", icon: "crystal/van-phong-van.webp", addedOn: "2027-01-04" },
  { id: "nhu-lai", def: BUDDHA_PALM, role: "energy", source: "slot5", words: ENERGY_WORDS, shortName: "Buddha Palm",
    blurb: "A vast golden palm pins beasts in place and slows bosses and generals. It strikes the earth, sends out a shock wave and presses down once more.", icon: "crystal/nhu-lai.webp", addedOn: "2027-01-05" },
];

/** Đánh nền and ô 1. */
export const BASE_SKILLS: readonly BaseSkillEntry[] = [
  { id: "phi-kiem", def: school("phi-kiem"), role: "basic", source: "auto", words: { minLen: 0, maxLen: 0 }, shortName: "Flying Sword",
    blurb: "Automatically strikes a beast in range.", icon: "crystal/phi-kiem.webp", addedOn: "2026-10-24" },
  { id: "ngu-kiem-quyet", def: school("ngu-kiem-quyet"), role: "basic", source: "slot1", words: { minLen: SLOTS[1].minLen, maxLen: SLOTS[1].maxLen }, shortName: "Sword Command",
    blurb: "Fire five swords, or one per word in soul mode. No cooldown.", icon: "crystal/ngu-kiem-quyet.webp", addedOn: "2026-10-24" },
];

/** Ô 2, 3, 4, 5 of a new profile. */
export const DEFAULT_SKILLS: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "van-kiem"];

export type AnySkillEntry = SkillEntry | BaseSkillEntry;
const BY_ID: ReadonlyMap<string, AnySkillEntry> = new Map<string, AnySkillEntry>([...BASE_SKILLS, ...SKILL_REGISTRY].map((entry) => [entry.id, entry]));

/** The row of an id; undefined for ids that are no skill of the registry ("twin-pearl"). */
export function skillById(id: SkillId): SkillEntry;
export function skillById(id: BaseSkillId): BaseSkillEntry;
export function skillById(id: string): AnySkillEntry | undefined;
export function skillById(id: string): AnySkillEntry | undefined {
  return BY_ID.get(id);
}

/** `id` as the `skill` field of an event, or undefined when it is no registry skill. */
export const skillIdOf = (id: string): SkillId | BaseSkillId | undefined => BY_ID.get(id)?.id;

/** Rows the player can pick. */
export const visibleSkills = (registry: readonly SkillEntry[] = SKILL_REGISTRY): readonly SkillEntry[] => registry.filter((entry) => entry.hidden !== true);

type LoadoutLike = Partial<Pick<Loadout, "guard" | "slot4" | "skills">>;

function idIn(loadout: LoadoutLike, slot: PrioritySlot): SkillId {
  if (loadout.skills !== undefined) return loadout.skills[slot - 2]!;
  if (slot === 2) return "nhat-tuyen-xuyen-van";
  if (slot === 3) return loadout.guard === "dash" ? "luu-quang-bo" : "hoi-kiem-ho-than";
  return slot === 4 ? loadout.slot4 ?? "lac-kiem-tran" : "thien-ha-kiem-vu";
}

/** What `slot` holds in this loadout: the only way to ask. */
export function skillIn(loadout: LoadoutLike, slot: PrioritySlot): SkillEntry;
export function skillIn(loadout: LoadoutLike, slot: 1 | "auto"): BaseSkillEntry;
export function skillIn(loadout: LoadoutLike, slot: SlotId | "auto"): AnySkillEntry;
export function skillIn(loadout: LoadoutLike, slot: SlotId | "auto"): AnySkillEntry {
  if (slot === "auto") return skillById("phi-kiem");
  return slot === 1 ? skillById("ngu-kiem-quyet") : skillById(idIn(loadout, slot));
}

/** Ô 2–5 in slot order. */
export const equippedSkills = (loadout: LoadoutLike): readonly SkillEntry[] => PRIORITY_SLOTS.map((slot) => skillIn(loadout, slot));

export function slotOfSkill(loadout: LoadoutLike, id: SkillId): PrioritySlot | null {
  return PRIORITY_SLOTS.find((slot) => idIn(loadout, slot) === id) ?? null;
}

/** `id` can be cast by `seat` now; đánh nền and ô 1 always. */
export function isEquipped(world: Pick<World, "seats">, id: SkillId | BaseSkillId, seat = 0): boolean {
  if (id === "phi-kiem" || id === "ngu-kiem-quyet") return true;
  const loadout = world.seats[seat]?.loadout;
  return loadout !== undefined && slotOfSkill(loadout, id) !== null;
}

/** A hit of family `source` can come from the skills this loadout holds. */
export const hasFamily = (loadout: LoadoutLike, source: HitSource): boolean => equippedSkills(loadout).some((entry) => entry.source === source);

/** Four different skills of the registry. Hidden ones pass: a replay may hold them; pickers use `visibleSkills`. */
export function checkSkillSet(set: unknown): set is SkillSet {
  return Array.isArray(set) && set.length === 4 && new Set(set).size === 4 && set.every((id) => SKILL_REGISTRY.some((entry) => entry.id === id));
}

/** Cooldown of a skill in this mode. */
export const skillCooldownMs = (entry: Pick<AnySkillEntry, "def" | "survivalCooldownMs">, survival: boolean): number =>
  survival ? entry.survivalCooldownMs ?? entry.def.cooldownMs : entry.def.cooldownMs;

/** Word groups of each lane (typing/skill-lanes.ts deals by them; here so `skillRulesPart` covers them). */
export const LANE_WORDS = {
  stream: ["known", "due"],
  guard: ["known"],
  review: ["learning", "due"],
  fresh: ["new", "learning"],
  solo: ["new", "learning", "due"],
  energy: ["due", "weak"],
} as const satisfies Readonly<Record<string, readonly WordGroup[]>>;
/** Ô 1 when no attack skill is equipped: it carries the new words too. */
export const STREAM_ALONE = { groups: ["known", "due", "new", "learning"], minLen: 3, maxLen: 6 } as const satisfies { groups: readonly WordGroup[]; minLen: number; maxLen: number };

/** What the registry adds to the rules hash of a four-slot match (app.ts matchRulesHash): rules only, no names of the picker. */
export function skillRulesPart(): unknown {
  return {
    // Preserve the four-slot replay table while these skills are only available to test loadouts.
    skills: SKILL_REGISTRY.filter(entry => !entry.hidden || (entry.id !== "chuong-ho-the" && entry.id !== "kiem-tho" && entry.id !== "kiem-thuy" && entry.id !== "hoa-hai" && entry.id !== "tram-huyet-nguyet" && entry.id !== "hoa-tu-quyet" && entry.id !== "nhat-niem" && entry.id !== "mua-kiem" && entry.id !== "van-phong-van")).map((entry) => ({ id: entry.id, role: entry.role, source: entry.source, words: entry.words, survivalCooldownMs: entry.survivalCooldownMs ?? null, def: entry.def })),
    films: SKILL_FILMS, grace: FILM_GRACE, spread: FILM_SPREAD,
    lanes: LANE_WORDS, streamAlone: STREAM_ALONE,
  };
}
