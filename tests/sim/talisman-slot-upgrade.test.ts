/** 599: tier unlocks and accumulated grade upgrades replace talisman spells. */
import { describe, expect, it } from "vitest";
import { TALISMAN_RULES, SURVIVAL } from "../../src/content/rules";
import { kiemSkill } from "../../src/content/data/school-kiem";
import type { Cast, GradeId, SlotId, TalismanId, World } from "../../src/content/types";
import { startRealmCooldown, slotUpgradeFactors, unlockSlot, upgradeSlot, onTalismanWord, stepTalismans } from "../../src/sim/talismans";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { hashWorldHex } from "../../src/sim/hash";
import { stepCrescents } from "../../src/sim/crescent-barrage";
import { runSurvival, rebuildSurvival } from "../../scripts/balance/survival-bot";
import { rebuild } from "../../src/app/match";
import { runLog } from "../../src/sim/world";
import { hashLocalHex } from "../../src/sim/hash";
import { spawnBeast } from "../../src/sim/spawn";
import { step } from "../../src/sim/world";
import { mmToU, msToTicks, mulDiv } from "../../src/sim/fixed";
import { wHpOf } from "../../src/sim/combat";
import { slotEntry, stepWords } from "../../src/sim/words";
import { queue, result, setup } from "./realm-fixture";

function settle(w: World, id: TalismanId, grade: Exclude<GradeId, "backlash"> = "mastery") {
  w.tick = Math.max(w.tick, w.talismans!.realmCooldownUntil, w.talismans!.quickCooldownUntil);
  stepTalismans(w); stepWords(w);
  const uid = queue(w, id); step(w);
  const scores = { "heaven-sent": [9800, 11500], mastery: [9500, 9500], adept: [9000, 7500], novice: [8000, 5000] };
  const [accBps, speedBps] = scores[grade]!;
  step(w, [result(uid, 0, { accBps, speedBps })]); return uid;
}
function cast(w: World, slot: SlotId): Cast {
  return { seat: 0, slot, actionId: w.casts.nextAction[0]!++, wordId: "test", tick: w.tick, channel: "typing", quality: "good",
    origin: { x: 0, z: 0 }, aim: { x: mmToU(5000), z: 0 }, state: "held", heldUntil: -1, target: null, node: null };
}
function target(w: World) {
  const b = spawnBeast(w, "lang-dau-dan", "A", { wave: 1, x: mmToU(5000), z: 0 }); b.hp = b.hpMax = 1000000;
}

describe("599 tier to slot", () => {
  it.each([["cloudpiercer", 2], ["sword-ward", 2], ["radiant-step", 2], ["crescent-barrage", 3], ["swordfall-formation", 3], ["celestial-sword-rain", 4]] as const)("%s only unlocks/upgrades slot %i and is consumed", (id, slot) => {
    const w = setup(); w.events.drain(); const uid = settle(w, id);
    const state = w.talismans!.slotState[0]![slot]!;
    expect(state).toEqual({ unlocked: true, level: slot === 2 ? 1 : 0, grades: slot === 2 ? ["mastery"] : [] });
    expect(w.events.drain()).toEqual(expect.arrayContaining([expect.objectContaining({ type: slot === 2 ? "slot-upgraded" : "slot-unlocked", seat: 0, slot, ...(slot === 2 ? { level: 1, gradeId: "mastery" } : { uid }) })]));
    expect(w.talismans!.pouch[0]).toEqual([]); expect(w.skills.strikes).toEqual([]); expect(w.skills.crescents ?? []).toEqual([]); expect(w.wards.list).toEqual([]);
    expect(w.events.lastTick().some(e => e.type === "talisman-cast")).toBe(false);
    if (slot !== 2) expect(slotEntry(w, 0, slot)!.kitSlot).toBeGreaterThanOrEqual(0);
    settle(w, id, "novice"); expect(state.grades.at(-1)).toBe("novice");
  });
  it("falls through maxed slots to the least upgraded open slot, ties by slot number, then maxes", () => {
    const w = setup(); unlockSlot(w, 0, 3); unlockSlot(w, 0, 4);
    for (let n = 0; n < 3; n++) upgradeSlot(w, 0, 2, "mastery");
    settle(w, "cloudpiercer"); expect(w.talismans!.slotState[0]![3]!.level).toBe(1);
    settle(w, "cloudpiercer"); expect(w.talismans!.slotState[0]![4]!.level).toBe(1);
    for (const slot of [3, 4] as const) while (upgradeSlot(w, 0, slot, "novice")) { /* cap */ }
    const before = JSON.stringify(w.talismans!.slotState); w.events.drain(); settle(w, "cloudpiercer");
    expect(JSON.stringify(w.talismans!.slotState)).toBe(before);
    expect(w.events.drain().filter(e => e.type === "slot-maxed")).toHaveLength(1);
    expect(w.talismans!.pouch[0]).toEqual([]);
  });
  it("never unlocks another locked slot as fallback", () => {
    const w = setup(); for (let n = 0; n < 3; n++) upgradeSlot(w, 0, 2, "mastery");
    settle(w, "cloudpiercer"); expect(w.talismans!.slotState[0]![3]!.unlocked).toBe(false);
    expect(w.events.drain().some(e => e.type === "slot-maxed")).toBe(true);
  });
  it("backlash seals every type for the configured team cooldown and burns the same uid on its second failure", () => {
    for (const id of ["cloudpiercer", "sword-ward", "radiant-step", "celestial-sword-rain"] as const) {
      const w = setup(); const before = JSON.stringify(w.talismans!.slotState); const uid = queue(w, id); step(w); const tick = w.tick;
      step(w, [result(uid, 0, { quit: true })]);
      expect(JSON.stringify(w.talismans!.slotState)).toBe(before);
      const item = w.talismans!.pouch[0]![0]!; expect(item.sealedUntil).toBe(tick + msToTicks(TALISMAN_RULES.cooldown.realmMs));
      w.tick = item.sealedUntil - 1; stepTalismans(w); onTalismanWord(w, 0, uid); expect(w.talismans!.pendingOpens).toEqual([]);
      w.tick++; stepTalismans(w); stepWords(w); onTalismanWord(w, 0, uid); step(w); step(w, [result(uid, 0, { quit: true })]);
      expect(w.talismans!.pouch[0]).toEqual([]); expect(JSON.stringify(w.talismans!.slotState)).toBe(before);
      expect(w.events.drain().filter(e => e.type === "talisman-burn")).toHaveLength(1);
    }
  });
});

describe("599 slot upgrade arithmetic", () => {
  it.each([["heaven-sent", 1250, 1150, 880], ["mastery", 1180, 1100, 920], ["adept", 1120, 1060, 950], ["novice", 1060, 1030, 975]] as const)("applies %s exactly", (grade, damagePm, sizePm, cooldownPm) => {
    const w = setup(); expect(upgradeSlot(w, 0, 2, grade)).toBe(true);
    expect(slotUpgradeFactors(w, 0, 2)).toEqual({ damagePm, sizePm, cooldownPm });
    expect(TALISMAN_RULES.tierSlot).toEqual({ mortal: 2, spirit: 3, heaven: 4 });
  });
  it("adds mixed grades, caps totals at three, hashes grades and snapshots event arrays", () => {
    const w = setup(); upgradeSlot(w, 0, 2, "novice"); const first = w.events.drain().find(e => e.type === "slot-state");
    upgradeSlot(w, 0, 2, "adept"); upgradeSlot(w, 0, 2, "mastery");
    expect(slotUpgradeFactors(w, 0, 2)).toEqual({ damagePm: 1360, sizePm: 1190, cooldownPm: 845 });
    expect(first).toMatchObject({ grades: ["novice"] });
    const before = hashWorldHex(w); w.talismans!.slotState[0]![2]!.grades[0] = "mastery"; expect(hashWorldHex(w)).not.toBe(before);
    expect(upgradeSlot(w, 0, 2, "heaven-sent")).toBe(false);
    const cap = setup(); for (let n = 0; n < 3; n++) upgradeSlot(cap, 0, 2, "heaven-sent");
    expect(slotUpgradeFactors(cap, 0, 2)).toEqual({ damagePm: 1600, sizePm: 1350, cooldownPm: 700 });
  });
  it("slot 1 cannot upgrade; no state and level zero return identity", () => {
    const w = setup(); expect(upgradeSlot(w, 0, 1, "mastery")).toBe(false);
    for (const slot of [1, 2, 3, 4, 5] as const) expect(slotUpgradeFactors(w, 0, slot)).toEqual({ damagePm: 1000, sizePm: 1000, cooldownPm: 1000 });
    expect(w.talismans!.pouchSize).toEqual([3]);
  });
  it.each([2, 3, 4] as const)("reduces actual slot %i cooldown without changing level zero", slot => {
    const w = setup(); target(w); unlockSlot(w, 0, slot); upgradeSlot(w, 0, slot, "mastery");
    expect(resolveCast(w, cast(w, slot))).toBe(true);
    const ms = slot === 3 ? SURVIVAL.ward.cooldownMs : kiemSkill(slot).cooldownMs;
    // Ward's survival cooldown comes from the authoritative table.
    expect(w.skills.seats[0]!.cooldownUntil[slot]).toBe(msToTicks(mulDiv(mulDiv(ms, 920, 1000), TALISMAN_RULES.slotCooldownPm[slot], 1000)));
  });
  it("scales line damage and length, zone radius and its normal cap without classifying hits as talisman spells", () => {
    const base = setup(), up = setup(); for (const w of [base, up]) { target(w); unlockSlot(w, 0, 4); }
    upgradeSlot(up, 0, 2, "mastery"); upgradeSlot(up, 0, 4, "mastery");
    for (const w of [base, up]) { resolveCast(w, cast(w, 2)); resolveCast(w, cast(w, 4)); }
    expect(up.skills.strikes[0]!.amount).toBe(mulDiv(base.skills.strikes[0]!.amount, 1180, 1000));
    expect(up.skills.strikes[0]!.to.x).toBe(mulDiv(base.skills.strikes[0]!.to.x, 1100, 1000));
    for (const w of [base, up]) { w.tick = w.skills.strikes.find(s => s.kind === "zone")!.tick; stepSkills(w); }
    expect(up.skills.zones[0]!.cap).toBe(mulDiv(base.skills.zones[0]!.cap, 1180, 1000));
    expect(up.skills.zones[0]!.radiusU).toBe(mulDiv(base.skills.zones[0]!.radiusU, 1100, 1000));
  });
  it("scales crescent blades, widths, range and both caps through real hits", () => {
    const w = setup(); target(w); w.seats[0]!.loadout = { ...w.seats[0]!.loadout, slot4: "nguyet-nhan-lien-hoan" };
    unlockSlot(w, 0, 4); upgradeSlot(w, 0, 4, "heaven-sent"); resolveCast(w, cast(w, 4));
    const c = w.skills.crescents![0]!; const effect = kiemSkill(4, "ward", "nguyet-nhan-lien-hoan").effect;
    if (effect.kind !== "crescent-barrage") throw new Error("crescent");
    expect(c.blades[0]!.widthMm).toBe(mulDiv(mulDiv(effect.widthMm, 1150, 1000), 1500, 1000));
    for (let tick = 0; tick < 250; tick++) { w.tick = tick; stepSkills(w); }
    expect(c.dealt).toBeGreaterThan(0);
    expect(c.dealt).toBeLessThanOrEqual(mulDiv(mulDiv(wHpOf(w, effect.castCapW100), SURVIVAL.skillDamagePm.crescent, 1000), 1250, 1000));
  });
});

it("599 upgraded live/runLog/both rebuilds agree and persist the grade history", () => {
  let upgrades = 0;
  const run = runSurvival({ seed: 10, preset: "balanced", bot: "standard", policy: "stand", skillMode: "talisman", recordLog: true }, w => {
    upgrades = w.talismans!.slotState[0]!.reduce((n, slot) => n + slot.grades.length, 0); return upgrades >= 2;
  });
  expect(upgrades).toBeGreaterThanOrEqual(2);
  const expected = run.checkpoints.at(-1)!;
  expect(rebuildSurvival(run)).toEqual(expected);
  const logged = runLog(run.header, run.log!, run.endTick);
  expect({ world: hashWorldHex(logged.world), local: hashLocalHex(logged.local) }).toEqual({ world: expected.world, local: expected.local });
  expect(rebuild(run.header, run.log!, run.endTick, false).hashes()).toEqual({ world: expected.world, local: expected.local });
  expect(logged.world.talismans!.slotState[0]!.reduce((n, slot) => n + slot.grades.length, 0)).toBe(upgrades);
});

it("599 unlock waits for the existing spell cooldown, and ward area scales", () => {
  const w = setup(); w.skills.seats[0]!.cooldownUntil[3] = 100;
  settle(w, "swordfall-formation"); expect(slotEntry(w, 0, 3)!.kitSlot).toBe(-1);
  w.tick = 99; stepWords(w); expect(slotEntry(w, 0, 3)!.kitSlot).toBe(-1);
  w.tick = 100; stepWords(w); expect(slotEntry(w, 0, 3)!.kitSlot).toBeGreaterThanOrEqual(0);
  upgradeSlot(w, 0, 3, "mastery"); resolveCast(w, cast(w, 3));
  expect(w.wards.list[0]!.radiusU).toBe(mulDiv(mmToU(SURVIVAL.ward.radiusMm), 1100, 1000));
});

it("599 quick backlash costs the full configured cooldown despite a running reduced realm clock", () => {
  const w = setup(); w.cards!.owned.push("qi-circulation"); startRealmCooldown(w, false);
  const uid = queue(w, "sword-ward"); step(w); const before = w.tick;
  step(w, [result(uid, 0, { quit: true })]);
  expect(w.talismans!.pouch[0]![0]!.sealedUntil).toBe(before + msToTicks(TALISMAN_RULES.cooldown.realmMs));
  expect(w.talismans!.realmCooldownUntil).toBe(before + msToTicks(TALISMAN_RULES.cooldown.realmMs));
});

it.each([1, 6])("599 crescent enforces scaled beast and cast caps with %i targets", count => {
  const w = setup(); w.seats[0]!.loadout = { ...w.seats[0]!.loadout, slot4: "nguyet-nhan-lien-hoan" };
  const beasts = Array.from({ length: count }, () => { target(w); return w.beasts.list.at(-1)!; });
  unlockSlot(w, 0, 4); upgradeSlot(w, 0, 4, "heaven-sent"); resolveCast(w, cast(w, 4));
  const c = w.skills.crescents![0]!, effect = kiemSkill(4, "ward", "nguyet-nhan-lien-hoan").effect;
  if (effect.kind !== "crescent-barrage") throw new Error("crescent");
  for (const blade of c.blades) Object.assign(blade, { w100: 100000 });
  for (w.tick = 0; w.tick < 250; w.tick++) stepCrescents(w, (_world, a, b) => {
    for (const beast of beasts) { beast.x = a.x + Math.trunc((b.x - a.x) / 1000); beast.z = a.z + Math.trunc((b.z - a.z) / 1000); }
    return beasts;
  });
  const cap = (w100: number) => mulDiv(mulDiv(wHpOf(w, w100), SURVIVAL.skillDamagePm.crescent, 1000), 1250, 1000);
  expect(c.dealt).toBe(Math.min(cap(effect.castCapW100), count * cap(effect.beastCapW100)));
  for (const hp of c.beastHp) expect(hp).toBeLessThanOrEqual(cap(effect.beastCapW100));
});
