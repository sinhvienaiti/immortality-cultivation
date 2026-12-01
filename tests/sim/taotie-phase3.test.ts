import { describe, expect, it } from "vitest";
import { TAOTIE, TAOTIE_BOSS } from "../../src/content/data/taotie";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { MechanismId, SimEvent } from "../../src/content/types";
import { createLocal, drainLocalEvents } from "../../src/local/index";
import { stepBoss, phaseFor } from "../../src/sim/boss";
import { mToU, msToTicks } from "../../src/sim/fixed";
import { hashWorldHex, hashLocalHex, hashedFloats } from "../../src/sim/hash";
import { slotPoint, stepMechanisms } from "../../src/sim/mechanisms";
import { spawnBeast } from "../../src/sim/spawn";
import { cancelSourceTelegraphs, telegraph, telegraphDef } from "../../src/sim/telegraph";
import { createWard } from "../../src/sim/wards";
import { createWorld, stepMatch } from "../../src/sim/world";
import { strikePlayer } from "../../src/local/zones";
import { testHeader } from "../local/fakes";

function fixture() {
  const h = testHeader({ mode: "survival", preset: "balanced" });
  const world = createWorld(stage, h.seed, h), local = createLocal(0, stage, world.gPm, "survival");
  local.x = 0; local.z = mToU(-5); local.autoNext = 1_000_000; local.hp = local.hpMax = 10000;
  Object.assign(world.heroes![0]!, { x: local.x, z: local.z });
  const boss = spawnBeast(world, "taotie", "A", { wave: 0, x: 0, z: local.z - mToU(10) });
  world.phase = "boss"; world.phaseEndsAt = -1; world.waves.bossStarted = true; stepBoss(world);
  boss.x = 0; boss.z = local.z - mToU(10);
  const events: SimEvent[] = [];
  const step = () => { stepMatch(world, local, [], []); events.push(...world.events.drain(), ...drainLocalEvents(local)); };
  const until = (done: () => boolean, max = 2000) => { for (let n = 0; n < max && !done(); n++) step(); expect(done()).toBe(true); };
  const build = (index = 0, mech: MechanismId = "loi-phu-tru") => {
    const s = world.mechanisms.slots[index]!; Object.assign(s, { mech, level: 1, paid: 100, paidInBreak: 100, nextFire: world.tick }); return s;
  };
  const phase3 = () => { boss.hp = Math.floor(boss.hpMax * 33 / 100); step(); expect(world.boss.phase).toBe(3); };
  const start = () => { phase3(); build(); until(() => world.telegraphs.active.some(t => t.def === TAOTIE.devour)); return world.telegraphs.active.find(t => t.def === TAOTIE.devour)!; };
  return { world, local, boss, events, step, until, build, phase3, start };
}

describe("xa34 Taotie phase 3 mechanism devour", () => {
  it("enters phase three at <=33%, including a direct phase-one drop; no state above it", () => {
    const m = fixture(); m.boss.hpMax = 10000; m.boss.hp = 3301;
    expect(phaseFor(m.boss, TAOTIE_BOSS)).toBe(2); m.step(); expect(m.world.boss.taotie).toBeUndefined();
    const direct = fixture(); direct.phase3();
    expect(direct.world.boss.taotie?.nextDevour).toBe(direct.world.tick - 1 + msToTicks(13500));
  });
  it("selects the nearest of three within 14 m, with slot index as a stable tie breaker", () => {
    const m = fixture(); m.phase3(); [0, 1, 2].forEach(i => m.build(i));
    // Move to the midpoint of escort slots 0/1: both equally near, index 0 wins.
    const a = slotPoint(m.world, 0), b = slotPoint(m.world, 1);
    m.boss.x = Math.round((a.x + b.x) / 2); m.boss.z = Math.round((a.z + b.z) / 2);
    m.boss.attackAt = 100000;
    m.until(() => m.world.telegraphs.active.some(t => t.def === TAOTIE.devour));
    const t = m.world.telegraphs.active.find(t => t.def === TAOTIE.devour)!;
    expect(t.taotieMechanism?.slot).toBe(0); expect(t.strikeTick - t.startTick).toBe(msToTicks(1200));
  });
  it("skips empty and out-of-range turns, retries after exactly 13.5 s without queuing", () => {
    const m = fixture(); m.phase3(); const first = m.world.boss.taotie!.nextDevour;
    m.until(() => m.world.tick > first);
    expect(m.events.some(e => e.type === "telegraph" && e.def === TAOTIE.devour)).toBe(false);
    expect(m.world.boss.taotie!.nextDevour).toBe(first + msToTicks(13500));
    m.build(); m.boss.x = mToU(40); const next = m.world.boss.taotie!.nextDevour;
    m.until(() => m.world.tick > next);
    expect(m.events.some(e => e.type === "telegraph" && e.def === TAOTIE.devour)).toBe(false);
  });
  it.each([0, 1])("includes the exact 14 m edge and excludes one unit beyond it (%i)", extra => {
    const m = fixture(); m.phase3(); m.build(); const at = slotPoint(m.world, 0);
    m.boss.x = at.x + mToU(14) + extra; m.boss.z = at.z; m.boss.attackAt = 100000;
    const due = m.world.boss.taotie!.nextDevour; m.until(() => m.world.tick > due);
    expect(m.world.telegraphs.active.some(t => t.def === TAOTIE.devour)).toBe(extra === 0);
  });
  it("skips a controlled turn without drifting or consuming a mechanism", () => {
    const m = fixture(); m.phase3(); m.build(); const due = m.world.boss.taotie!.nextDevour;
    m.boss.hardUntil = due + 90; m.until(() => m.world.tick > due);
    expect(m.world.boss.taotie!.nextDevour).toBe(due + msToTicks(13500));
    expect(m.world.telegraphs.active.some(t => t.def === TAOTIE.devour)).toBe(false);
    expect(m.world.mechanisms.slots[0]!.mech).not.toBeNull();
  });
  it("keeps firing throughout windup, disables during .8 s travel, removes only on arrival with no refund", () => {
    const m = fixture(), t = m.start(), s = m.world.mechanisms.slots[t.taotieMechanism!.slot]!;
    const at = slotPoint(m.world, s.index);
    const foe = spawnBeast(m.world, "phong-lang", "A", { wave: 0, x: at.x, z: at.z }); foe.hardUntil = 100000;
    s.nextFire = m.world.tick; stepMechanisms(m.world); expect(s.nextFire).toBeGreaterThan(m.world.tick);
    m.until(() => m.world.telegraphs.active.some(t => t.def === TAOTIE.devourTravel));
    const flight = m.world.telegraphs.active.find(t => t.def === TAOTIE.devourTravel)!;
    expect(flight.strikeTick - flight.startTick).toBe(msToTicks(800));
    s.nextFire = m.world.tick; stepMechanisms(m.world); expect(s.nextFire).toBe(m.world.tick);
    const wallet = m.world.economy.wallets[0]!.linhSa;
    m.until(() => m.world.tick === flight.strikeTick); expect(s.mech).not.toBeNull();
    m.step(); expect(s.mech).toBeNull(); expect([s.level, s.paid, s.paidInBreak]).toEqual([0, 0, 0]);
    expect(m.world.economy.wallets[0]!.linhSa).toBe(wallet); expect(m.world.boss.taotie!.meals).toBe(1);
    expect(m.world.mechanisms.slots.filter(s => s.mech !== null)).toHaveLength(0);
  });
  it("lets an escort leave 14 m during charge and preserves the mechanism without a buff", () => {
    const m = fixture(), t = m.start(); m.local.x += mToU(30);
    m.until(() => m.world.tick > t.strikeTick + 1);
    expect(m.world.mechanisms.slots[0]!.mech).toBe("loi-phu-tru"); expect(m.world.boss.taotie!.meals).toBe(0);
    expect(m.world.telegraphs.active.some(t => t.def === TAOTIE.devourTravel)).toBe(false);
  });
  it("a ward on the selected mechanism spends one charge and prevents the meal", () => {
    const m = fixture(), t = m.start(); const ward = createWard(m.world, 0, m.world.heroes![0]!, 3);
    // Ward follows hero; the authored escort lies inside its normal radius.
    const before = ward.charges; m.until(() => m.world.tick > t.strikeTick + 1);
    expect(ward.charges).toBe(before - 1); expect(m.world.mechanisms.slots[0]!.mech).not.toBeNull();
    expect(m.world.boss.taotie!.meals).toBe(0);
  });
  it.each(["windup", "travel"])("cancels on control or death during %s without a lost mechanism or stale buff", stage => {
    const m = fixture(); m.start();
    if (stage === "travel") m.until(() => m.world.telegraphs.active.some(t => t.def === TAOTIE.devourTravel));
    m.boss.hardUntil = m.world.tick + 300; cancelSourceTelegraphs(m.world, m.boss);
    for (let n = 0; n < 160; n++) m.step();
    expect(m.world.mechanisms.slots[0]!.mech).not.toBeNull(); expect(m.world.boss.taotie!.meals).toBe(0);
    m.boss.alive = false; m.step(); expect(m.world.telegraphs.active.some(t => t.def === TAOTIE.devourTravel)).toBe(false);
  });
  it("does not swallow a removed or changed mechanism", () => {
    const m = fixture(), t = m.start(); m.world.mechanisms.slots[0]!.mech = "phong-an-vong";
    m.until(() => m.world.tick > t.strikeTick + 1);
    expect(m.world.mechanisms.slots[0]!.mech).toBe("phong-an-vong"); expect(m.world.boss.taotie!.meals).toBe(0);
  });
  it("adds 4% outgoing damage per meal and caps six meals at +24%, applying only to the owning Taotie", () => {
    const m = fixture(); m.phase3(); m.world.boss.taotie!.meals = 5;
    // Exercise the actual consume resolver at its strike tick.
    const s = m.build(), at = slotPoint(m.world, s.index);
    const flight = telegraph(m.world, telegraphDef(TAOTIE.devourTravel), m.boss, at, m.boss);
    flight.taotieMechanism = { slot: s.index, mech: s.mech!, level: s.level, paid: s.paid, breakId: s.breakId };
    m.boss.mode = "walk"; m.boss.telegraph = flight.id; m.world.tick = flight.strikeTick; stepBoss(m.world);
    expect(m.world.boss.taotie!.meals).toBe(6);
    m.build(); const again = telegraph(m.world, telegraphDef(TAOTIE.devourTravel), m.boss, at, m.boss);
    again.taotieMechanism = flight.taotieMechanism; m.boss.telegraph = again.id; m.world.tick = again.strikeTick; stepBoss(m.world);
    expect(m.world.boss.taotie!.meals).toBe(6);
    m.local.x = at.x; m.local.z = at.z; m.local.tick = m.world.tick;
    const hit = telegraph(m.world, telegraphDef("taotie-suction"), m.boss, at, at);
    const events = [{ type: "telegraph", stage: "strike", id: hit.id, def: "taotie-suction", source: hit.source, shape: "circle", x: 0, z: 0,
      toX: at.x / 60000, toZ: at.z / 60000, reachM: 8, widthM: 16, strikeTick: m.world.tick, tick: m.world.tick, answers: ["move", "ward"] } as SimEvent];
    const hp = m.local.hp; strikePlayer(m.local, m.world, events);
    expect(hp - m.local.hp).toBe(19); // 15 * 1.24 = 18.6 -> 19
    const other = { ...events[0]!, id: hit.id + 1, source: { slot: m.boss.slot, serial: m.boss.serial + 1 } } as SimEvent;
    const after = m.local.hp; strikePlayer(m.local, m.world, [other]); expect(after - m.local.hp).toBe(15);
  });
  it("repeats at 13.5 s with integer state and identical world/local hashes", () => {
    const a = fixture(), b = fixture();
    for (const m of [a, b]) { m.phase3(); [0, 1, 2].forEach(i => m.build(i)); }
    for (let n = 0; n < 1800; n++) { a.step(); b.step(); }
    const starts = a.events.filter(e => e.type === "telegraph" && e.stage === "start" && e.def === TAOTIE.devour);
    expect(starts.length).toBeGreaterThanOrEqual(2); expect(starts[1]!.tick - starts[0]!.tick).toBe(msToTicks(13500));
    expect(hashWorldHex(a.world)).toBe(hashWorldHex(b.world)); expect(hashLocalHex(a.local)).toBe(hashLocalHex(b.local));
    expect(hashedFloats(a.world)).toEqual([]); expect(hashedFloats(a.local)).toEqual([]);
  });
});
