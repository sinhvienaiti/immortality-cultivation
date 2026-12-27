import { RngStream } from "../../kit/platform/rng";
import type { ReplayHeader } from "../types";

const rules = {
  merchantCost: 18, moonSpeedPm: 1100, moonBonusPm: 1000, fogBonusPm: 500,
  straySpeedPm: 1150, mistM: 14, rainPm: 2000,
  targets: { strays: 2, spirit: 3, duel: 1 },
  // xa268 signals attacks, but the host has no persistent per-beast objective marker yet.
  targetMarks: false,
} as const;
const numberName = ["zero", "one", "two", "three"];
function encounter(seconds: number, gold: number, line: (time: number, reward: number) => string) {
  return { seconds, gold, line: line(seconds, gold) } as const;
}
export const ENCOUNTERS = {
  merchant: encounter(18, 0, () => `A lost merchant offers two cards — type one name to buy it for ${rules.merchantCost} gold.`),
  treasure: encounter(15, 24, (_, g) => `Type the treasure beast's long word before it escapes for ${g} gold.`),
  moon: encounter(20, 0, t => `Beasts move ${(rules.moonSpeedPm - 1000) / 10}% faster for ${t} seconds. Kills pay ${rules.moonBonusPm === 1000 ? "double" : (100 + rules.moonBonusPm / 10) + "%"} gold.`),
  seal: encounter(30, 36, (_, g) => `Type three related words to break the seal for ${g} gold.`),
  strays: encounter(20, 18, (t, g) => `Defeat the ${numberName[rules.targets.strays]} marked strays in ${t} seconds for ${g} gold.`),
  fog: encounter(20, 0, t => `Fight in ${rules.mistM} m fog for ${t} seconds. Kills pay ${rules.fogBonusPm / 10}% extra gold.`),
  spirit: encounter(25, 28, (t, g) => `Free the spirit by slaying its ${numberName[rules.targets.spirit]} captors in ${t} seconds for ${g} gold.`),
  duel: encounter(20, 26, (t, g) => `Defeat the marked champion in ${t} seconds for ${g} gold.`),
  rain: encounter(15, 0, t => `Gain ${rules.rainPm / 1000} extra Qi each second for ${t} seconds.`),
  echo: encounter(15, 14, (_, g) => `Echo your last word to claim ${g} gold.`),
} as const;
export type EncounterId = keyof typeof ENCOUNTERS;

export const EVENT_RULES = {
  ...rules, version: 2, stockSalt: 0x57ac0fab, encounters: ENCOUNTERS, salt: 0x4bc019aa, offerSeconds: 8, delaySeconds: 4,
  stock: ["calm-mind", "spirit-reserve", "rhythm-step", "merchants-seal", "jade-dew", "rest-pavilion", "iron-skin"],
  hpFloorPm: 400,
  treasure: ["moonstone", "nightfall", "quicksilver", "dragonfly", "starlight"],
  groups: {
    birds: ["owl", "crow", "eagle"], rivers: ["bank", "stream", "flow"],
    gems: ["jade", "ruby", "opal"], sky: ["sun", "moon", "star"], trees: ["oak", "pine", "palm"],
  },
} as const;
export interface EventPlan {
  readonly previous: readonly EncounterId[];
  readonly ids: readonly [EncounterId, EncounterId];
  readonly waves: readonly [number, number];
  readonly group: keyof typeof EVENT_RULES.groups;
  readonly treasure: string;
}

export function ordinarySurvival(h: ReplayHeader): boolean {
  return h.mode === "survival" && !h.activity && h.skillMode !== "talisman" && h.seats.length === 1;
}
export function priorPair(value: unknown): EncounterId[] {
  return Array.isArray(value) && value.length === 2 && value[0] !== value[1]
    && value.every(id => typeof id === "string" && Object.hasOwn(ENCOUNTERS, id)) ? [value[0], value[1]] : [];
}

/** Separate from combat, loot, card and vocabulary streams. Duel waits for a planned elite or general. */
export function eventPlan(seed: number, history: unknown, targetMarks: boolean = rules.targetMarks): EventPlan {
  const previous = priorPair(history);
  const rng = new RngStream((seed ^ EVENT_RULES.salt) >>> 0);
  const pool = (Object.keys(ENCOUNTERS) as EncounterId[]).filter(id => !previous.includes(id) && (targetMarks || !Object.hasOwn(rules.targets, id)));
  const draw = () => pool.splice(rng.int(0, pool.length - 1), 1)[0]!;
  const ids = [draw(), draw()] as const;
  const groups = Object.keys(EVENT_RULES.groups) as EventPlan["group"][];
  return {
    previous, ids, waves: [ids[0] === "duel" ? 3 : rng.int(2, 3), ids[1] === "duel" ? 4 : rng.int(4, 5)],
    group: groups[rng.int(0, groups.length - 1)]!,
    treasure: EVENT_RULES.treasure[rng.int(0, EVENT_RULES.treasure.length - 1)]!,
  };
}
