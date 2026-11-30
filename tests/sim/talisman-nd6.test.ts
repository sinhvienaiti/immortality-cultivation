/** 583d: measurement only; freeze the live set before the strike's first hit. */
import { describe, expect, it } from "vitest";
import { stepCardEffects } from "../../src/sim/card-word";
import { useConsumable } from "../../src/sim/consumables";
import { stepMechanisms } from "../../src/sim/mechanisms";
import { damageBeast } from "../../src/sim/combat";
import { mToU } from "../../src/sim/fixed";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { createWorld, step, stepMatch } from "../../src/sim/world";
import { createLocal } from "../../src/local/index";
import { testHeader as pinnedHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";
import { hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { rebuild } from "../../src/app/match";
import { evaluateTalismans } from "../../scripts/balance/survival-gates";
import { rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";
import { addBeast, castOf, testHeader, THANH_THACH_AI } from "./combat-fixture";
import { setup } from "./realm-fixture";
import { unlockSlot, upgradeSlot } from "../../src/sim/talismans";

const pack = (w: ReturnType<typeof setup>, n = 6) => Array.from({ length: n }, (_, i) => {
  const b = addBeast(w, "thach-thu", { x: i * 0.2, z: -3 }); b.hp = b.hpMax = 1; return b;
});
const hit = { seat: 0, source: "slot2" as const, grade: null, scaled: true };

describe("583d NĐ6 strike snapshots", () => {
  it("counts all six, including the victim, for three deaths in one area strike", () => {
    const w = setup(), beasts = pack(w);
    const cleanupSnapshots: number[] = [], push = w.events.push.bind(w.events);
    w.events.push = e => { if (e.type === "death") cleanupSnapshots.push(Object.keys(w.talismans!.strikeSnapshot).length); push(e); };
    for (const b of beasts.slice(0, 3)) damageBeast(w, b, 1, "typed", { ...hit, strikeId: "area:1", talisman: true });
    expect(beasts.slice(0, 3).map(b => w.talismans!.kills[b.serial])).toEqual(Array(3).fill({ talisman: true, crowd: 6 }));
    expect(Object.keys(w.talismans!.strikeSnapshot)).toEqual(["area:1"]);
    step(w);
    expect(w.events.drain().filter(e => e.type === "death").map(e => ({ talisman: e.talisman, crowd: e.crowd }))).toEqual(Array(3).fill({ talisman: true, crowd: 6 }));
    expect(cleanupSnapshots).toEqual([1, 1, 1]);
    expect(w.talismans!.strikeSnapshot).toEqual({});
    expect(Object.keys(w.talismans!.kills)).toHaveLength(3);
  });
  it("separates two strikes in the same tick, and implicit hits default to non-talisman", () => {
    const w = setup(), beasts = pack(w);
    damageBeast(w, beasts[0]!, 1, "typed", { ...hit, strikeId: "first", talisman: true });
    damageBeast(w, beasts[1]!, 1, "typed", { ...hit, strikeId: "second", talisman: true });
    damageBeast(w, beasts[2]!, 1, "typed", { ...hit, talisman: true });
    damageBeast(w, beasts[3]!, 1, "physical", { ...hit, source: "auto" });
    expect(beasts.slice(0, 4).map(b => w.talismans!.kills[b.serial])).toEqual([
      { talisman: true, crowd: 6 }, { talisman: true, crowd: 5 }, { talisman: false, crowd: 4 }, { talisman: false, crowd: 3 },
    ]);
  });
  it("measures around each victim's point from the first nonlethal hit, with inclusive 6m", () => {
    const w = setup(), [a, b] = pack(w, 2); a!.hp = 2;
    const edge = addBeast(w, "thach-thu", { x: -6, z: -3 });
    addBeast(w, "thach-thu", { x: -6.001, z: -3 });
    damageBeast(w, a!, 1, "typed", { ...hit, strikeId: "frozen" });
    edge.alive = false; b!.x = mToU(100);
    damageBeast(w, a!, 1, "typed", { ...hit, strikeId: "frozen" });
    expect(w.talismans!.kills[a!.serial]).toEqual({ talisman: false, crowd: 3 });
    expect(w.talismans!.strikeSnapshot.frozen).toHaveLength(4);
  });
  it("uses serials after slot reuse and refreshes snapshots after cleanup", () => {
    const w = setup(), [a] = pack(w);
    damageBeast(w, a!, 1, "typed", { ...hit, strikeId: "again" }); const serial = a!.serial;
    step(w);
    const reused = addBeast(w, "thach-thu", { x: 100, z: 0 }); reused.hp = 1;
    damageBeast(w, reused, 1, "typed", { ...hit, strikeId: "again" });
    expect(w.talismans!.kills[serial]).toEqual({ talisman: false, crowd: 6 });
    expect(w.talismans!.kills[reused.serial]).toEqual({ talisman: false, crowd: 1 });
  });
  it("599 upgraded slot line victims share a snapshot and remain non-talisman", () => {
    const w = setup(), beasts = pack(w);
    upgradeSlot(w, 0, 2, "mastery");
    expect(resolveCast(w, castOf(w, 2, { aim: { x: 0, z: mToU(-8) } }))).toBe(true);
    for (let i = 0; i < 100; i++) { stepSkills(w); w.tick++; }
    const killed = beasts.filter(b => !b.alive);
    expect(killed.length).toBeGreaterThanOrEqual(3);
    expect(killed.map(b => w.talismans!.kills[b.serial])).toEqual(killed.map(() => ({ talisman: false, crowd: 6 })));
    const other = pack(w, 1)[0]!;
    damageBeast(w, other, 1, "typed", { ...hit, source: "slot1" });
    expect(w.talismans!.kills[other.serial]!.talisman).toBe(false);
  });
  it("599 upgraded crescent blade shares one non-talisman snapshot", () => {
    const w = setup(); w.seats[0]!.loadout = { ...w.seats[0]!.loadout, slot4: "nguyet-nhan-lien-hoan" };
    unlockSlot(w, 0, 4); upgradeSlot(w, 0, 4, "mastery");
    expect(resolveCast(w, castOf(w, 4, { aim: { x: 0, z: mToU(-12) } }))).toBe(true);
    const state = w.skills.crescents![0]!, blade = state.blades[0]!;
    state.blades.splice(1);
    const beasts = pack(w);
    beasts.forEach((b, i) => { b.x = blade.at.x + Math.round((blade.to.x - blade.at.x) * (i + 1) / 1000); b.z = blade.at.z + Math.round((blade.to.z - blade.at.z) * (i + 1) / 1000); });
    w.tick = blade.launchTick; stepSkills(w);
    const killed = beasts.filter(b => !b.alive);
    expect(killed.length).toBeGreaterThanOrEqual(3);
    expect(killed.map(b => w.talismans!.kills[b.serial])).toEqual(killed.map(() => ({ talisman: false, crowd: 6 })));
  });
  it.each(["consumable", "strip", "chain"] as const)("shares the real %s pulse and marks it non-talisman", source => {
    const w = setup(), beasts = pack(w); beasts.forEach(b => { b.z = 0; });
    if (source === "consumable") {
      Object.assign(w.consumables.seats[0]!.slots[0]!, { item: "loi-hoa-phu", count: 1 });
      useConsumable(w, { type: "consumable", seat: 0, slot: 0, origin: { x: 0, z: 0 }, aim: { x: 0, z: 0 } });
    } else {
      Object.assign(w.mechanisms.slots[0]!, { mech: source === "strip" ? "kiem-thung" : "loi-phu-tru", level: 1, nextFire: 0 });
      stepMechanisms(w);
    }
    const killed = beasts.filter(b => !b.alive);
    expect(killed.length).toBeGreaterThan(1);
    expect(killed.map(b => w.talismans!.kills[b.serial])).toEqual(killed.map(() => ({ talisman: false, crowd: 6 })));
  });
  it("card tails from a talisman are separate non-talisman strikes", () => {
    const w = setup(), beasts = pack(w);
    const word = { actionId: 1, letters: 6, bonusPm: 0, critPm: 1000, areaPm: 1000, perfect: true, clean: true, stormUsed: false, talisman: "cloudpiercer" as const };
    w.cards!.burns = beasts.slice(0, 3).map(b => ({ target: { slot: b.slot, serial: b.serial }, seat: 0, word, next: 0, until: 60, amount: 1 }));
    stepCardEffects(w);
    expect(beasts.slice(0, 3).map(b => w.talismans!.kills[b.serial])).toEqual([6, 5, 4].map(crowd => ({ talisman: false, crowd })));
  });
  it.each(["heart", "survival"] as const)("keeps %s state and death event shape unchanged", mode => {
    const header = testHeader({ mode }), w = createWorld(THANH_THACH_AI, header.seed, header);
    w.phase = "wave";
    const b = pack(w, 1)[0]!, keys = Object.keys(b);
    damageBeast(w, b, 1, "typed", { ...hit, strikeId: "ignored", talisman: true }); step(w);
    expect(Object.hasOwn(w, "talismans")).toBe(false);
    expect(Object.keys(b)).toEqual(keys);
    const death = w.events.drain().find(e => e.type === "death")!;
    expect(Object.keys(death).sort()).toEqual(["type", "beast", "species", "by", "x", "z", "cluster", "clusterDone", "tier", "tick"].sort());
  });
  it.each(["heart", "survival"] as const)("preserves the pinned %s hex at tick 600", mode => {
    const header = pinnedHeader({ mode, skillMode: "slots", deck: coldDeck(), newWordAllowance: 8 });
    const w = createWorld(THANH_THACH_AI, header.seed, header), local = createLocal(0, THANH_THACH_AI, w.gPm, mode);
    for (let tick = 0; tick < 600; tick++) stepMatch(w, local, tick === 0 ? [{ type: "arrows", mask: 8 }] : [], tick === 0 ? [{ type: "start" }] : []);
    expect(Object.hasOwn(w, "talismans")).toBe(false);
    expect([hashWorldHex(w), hashLocalHex(local)]).toEqual(mode === "heart" ? ["8ec23f68", "725f950c"] : ["2336843c", "51e2051b"]);
  });
  it("uses the median of per-match fractions and fails missing denominators", () => {
    const base = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", skillMode: "talisman", maxTicks: 1 });
    const runs = [1000, 10, 10].map((crowdKills, i) => ({ ...base, seed: i + 1, outcome: "victory" as const, crowdKills, talismanCrowdKills: i ? 3 : 0 }));
    const gate = evaluateTalismans(runs, 3).find(g => g.id === "NĐ6")!;
    expect(gate).toMatchObject({ pass: true }); expect(gate.value).toContain("30.00 %");
    expect(evaluateTalismans(runs.map(r => ({ ...r, crowdKills: 0 })), 3).find(g => g.id === "NĐ6")!.pass).toBe(false);
  });
  it("keeps live, runLog and rebuild hashes equal with measured kills", () => {
    const run = runSurvival({ seed: 2, preset: "balanced", bot: "standard", policy: "stand", skillMode: "talisman", recordLog: true });
    expect(run.crowdKills).toBeGreaterThan(0);
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
    expect(rebuild(run.header, run.log!, run.endTick, false).hashes()).toEqual({ world: run.checkpoints.at(-1)!.world, local: run.checkpoints.at(-1)!.local });

  });
});
