/**
 * Which words each slot takes when the player picks the skills (canon §6.3
 * kept as roles, not slot numbers). The attack skill in the highest slot
 * brings new words ("fresh", the canon's ô 4), the other attacks review
 * ("review", the canon's ô 2), one attack alone does both ("solo"); guards
 * take known words, energy skills due and weak ones; ô 1 stays the stream and
 * carries the new words when no attack is equipped. The default four give the
 * canon's own table. Only four-slot matches read this (words.ts askOf); older
 * loadouts keep rules.ts SLOTS. Pure.
 */
import { LANE_WORDS, PRIORITY_SLOTS, STREAM_ALONE, skillCooldownMs, skillIn } from "../content/data/skill-registry";
import { NEW_WORDS, SLOTS } from "../content/rules";
import type { Loadout, Preset, PrioritySlot, SlotId, WordGroup } from "../content/types";

export type WordLane = "stream" | "guard" | "review" | "fresh" | "solo" | "energy";

export interface SlotWordRule {
  readonly lane: WordLane;
  readonly groups: readonly WordGroup[];
  readonly minLen: number;
  readonly maxLen: number;
  /** Ô gấp: never a new word. */
  readonly folded: boolean;
  /** Takes base words straight (D35). */
  readonly base: boolean;
  /** This match's new words come back here. */
  readonly remeet: boolean;
  /** May bring a new word (waves 1–2). */
  readonly fresh: boolean;
}
export type SlotWordRules = Readonly<Record<SlotId, SlotWordRule>>;

const made = new WeakMap<object, SlotWordRules>();

/** The highest attack slot is "fresh"; alone it is "solo". */
function lanesOf(loadout: Loadout): Readonly<Record<PrioritySlot, WordLane>> {
  const attacks = PRIORITY_SLOTS.filter((slot) => skillIn(loadout, slot).role === "attack");
  const top = attacks[attacks.length - 1];
  const lane = (slot: PrioritySlot): WordLane => {
    const role = skillIn(loadout, slot).role;
    if (role !== "attack") return role;
    return slot !== top ? "review" : attacks.length === 1 ? "solo" : "fresh";
  };
  return { 2: lane(2), 3: lane(3), 4: lane(4), 5: lane(5) };
}

/** One rule per slot for this loadout. */
export function slotWordRules(loadout: Loadout): SlotWordRules {
  const found = made.get(loadout);
  if (found !== undefined) return found;
  const lanes = lanesOf(loadout);
  const alone = PRIORITY_SLOTS.every((slot) => skillIn(loadout, slot).role !== "attack");
  const rule = (slot: PrioritySlot): SlotWordRule => {
    const lane = lanes[slot];
    const { minLen, maxLen } = skillIn(loadout, slot).words;
    const attack = lane === "review" || lane === "fresh" || lane === "solo";
    return { lane, groups: LANE_WORDS[lane], minLen, maxLen, folded: !attack, base: lane === "guard", remeet: attack, fresh: lane === "fresh" || lane === "solo" };
  };
  const stream: SlotWordRule = alone
    ? { lane: "stream", ...STREAM_ALONE, folded: false, base: true, remeet: true, fresh: true }
    : { lane: "stream", groups: LANE_WORDS.stream, ...skillIn(loadout, 1).words, folded: true, base: true, remeet: false, fresh: false };
  const rules: SlotWordRules = { 1: stream, 2: rule(2), 3: rule(3), 4: rule(4), 5: rule(5) };
  made.set(loadout, rules);
  return rules;
}

/**
 * HC8 clock of this loadout: `spanMs` for the two later meetings of a fresh
 * word (each 45 s apart plus one cooldown of the slowest reviewing skill),
 * `everyMs` for how often the slots that re-meet words surely come round.
 */
export function remeetTiming(loadout: Loadout, survival: boolean): { readonly spanMs: number; readonly everyMs: number } {
  const lanes = lanesOf(loadout);
  const cooldown = (slot: PrioritySlot): number => skillCooldownMs(skillIn(loadout, slot), survival);
  const meeting = PRIORITY_SLOTS.filter((slot) => lanes[slot] === "review" || lanes[slot] === "fresh" || lanes[slot] === "solo");
  const reviewing = meeting.filter((slot) => lanes[slot] !== "fresh");
  // Ô 1 alone has no cooldown: count one re-meeting per canon ô 2 cooldown, as a floor.
  const slowest = (slots: readonly PrioritySlot[]): number => (slots.length === 0 ? SLOTS[2].cooldownMs : Math.max(...slots.map(cooldown)));
  return { spanMs: (NEW_WORDS.meetings - 1) * (NEW_WORDS.meetGapMs + slowest(reviewing)), everyMs: slowest(meeting) };
}

/** Who keeps a place over the live-word cap (canon §6.2 between the first Ấn and the second): guards, ô 1, review, energy, fresh; Học brings fresh before energy. */
export function slotPriority(loadout: Loadout, preset: Preset): readonly SlotId[] {
  const lanes = lanesOf(loadout);
  const of = (...names: WordLane[]): SlotId[] => PRIORITY_SLOTS.filter((slot) => names.includes(lanes[slot]));
  const tail = preset === "learn" ? [...of("fresh"), ...of("energy")] : [...of("energy"), ...of("fresh")];
  return [...of("guard"), 1, ...of("review", "solo"), ...tail];
}
