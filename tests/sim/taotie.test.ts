import { describe, expect, it } from "vitest";
import { BOSSES, OPEN_FRONT_BOSS } from "../../src/content/data/boss";
import { XIANGLIU_POSITION } from "../../src/content/data/boss-position";
import { TAOTIE, TAOTIE_TELEGRAPHS } from "../../src/content/data/taotie";
import { SUMMONED_TELEGRAPHS, TELEGRAPHS } from "../../src/content/data/telegraphs";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { EventOf, SimEvent } from "../../src/content/types";
import { createLocal, drainLocalEvents } from "../../src/local/index";
import { strikePlayer } from "../../src/local/zones";
import { stepBoss } from "../../src/sim/boss";
import { hashLocalHex, hashWorldHex, hashedFloats } from "../../src/sim/hash";
import { mToU, msToTicks } from "../../src/sim/fixed";
import { spawnBeast } from "../../src/sim/spawn";
import { cancelSourceTelegraphs, inTelegraph, telegraph } from "../../src/sim/telegraph";
import { createWorld, stepMatch } from "../../src/sim/world";
import { testHeader } from "../local/fakes";

function setup(distance = 7) {
  const header = testHeader({ mode: "survival", preset: "balanced" });
  const world = createWorld(stage, header.seed, header), local = createLocal(0, stage, world.gPm, "survival");
  local.x = 0; local.z = mToU(-5); local.autoNext = 1_000_000;
  Object.assign(world.heroes![0]!, { x: local.x, z: local.z });
  const beast = spawnBeast(world, "taotie", "A", { wave: 0, x: 0, z: local.z - mToU(distance) });
  world.phase = "boss"; world.phaseEndsAt = -1; world.waves.bossStarted = true; stepBoss(world);
  // Other tests isolate hit geometry at a chosen distance after the shared spawn placement.
  beast.x = 0; beast.z = local.z - mToU(distance);
  const events: SimEvent[] = [];
  const step = () => { stepMatch(world, local, [], []); events.push(...world.events.drain(), ...drainLocalEvents(local)); };
  const until = (done: () => boolean, limit = 1200) => { for (let n = 0; n < limit && !done(); n++) step(); expect(done()).toBe(true); };
  const starts = () => events.filter((e): e is EventOf<"telegraph"> => e.type === "telegraph" && e.stage === "start");
  return { world, local, beast, events, step, until, starts };
}

describe("xa28 Taotie, summoned stationary boss", () => {
  it("retains Taotie’s distant entrance, starts Xiangliu at 12 m and keeps the approved body height", () => {
    expect(BOSSES.taotie.bossAct?.aheadMm).toBe(XIANGLIU_POSITION.aheadMm);
    expect(BOSSES.taotie.bossAct?.sideMm).toBe(XIANGLIU_POSITION.sideMm);
    expect(BOSSES["tuong-lieu"].bossAct).toMatchObject({ aheadMm: 12000, sideMm: 0 });
    expect(XIANGLIU_POSITION).toEqual({ aheadMm: 17000, sideMm: 30000 });
    expect(TAOTIE.heightMm / 4900).toBe(2.7);
  });
  it("keeps other modes' enumerable hash inputs intact", () => {
    expect(Object.keys(BOSSES)).toEqual(["thiet-boi-lang-vuong"]);
    expect(Object.keys(TELEGRAPHS).some(id => id.startsWith("taotie"))).toBe(false);
    expect(Object.keys(OPEN_FRONT_BOSS.defs)).toEqual(["tuong-lieu"]);
    expect(Object.keys(SUMMONED_TELEGRAPHS).some(id => id.startsWith("taotie"))).toBe(false);
  });
  it("waits three seconds, tracks the hero slowly, cycles all three moves and is integer deterministic", () => {
    const a = setup(), b = setup(), home = { x: a.beast.x, z: a.beast.z };
    for (let n = 0; n < 1000; n++) { a.step(); b.step(); }
    expect(a.starts().filter(e => TAOTIE.sequence.includes(e.def as typeof TAOTIE.sequence[number])).slice(0, 3).map(e => e.def)).toEqual(TAOTIE.sequence);
    expect(a.starts()[0]!.tick).toBeGreaterThanOrEqual(msToTicks(3000));
    expect(a.beast.z).toBeLessThan(home.z);
    expect(Math.abs(a.beast.z - a.local.z)).toBeGreaterThanOrEqual(mToU(9.8));
    expect(Math.abs(a.beast.z - a.local.z)).toBeLessThanOrEqual(mToU(12));
    expect(hashWorldHex(a.world)).toBe(hashWorldHex(b.world)); expect(hashLocalHex(a.local)).toBe(hashLocalHex(b.local));
    expect(hashedFloats(a.world)).toEqual([]); expect(hashedFloats(a.local)).toEqual([]);
  });
  it("locks the remote hero area for a 1.15 s charge, then pulls 2.5 m in 8 m and snaps shut at 1.65 s, as the film does", () => {
    const m = setup(34);
    m.until(() => m.starts().some(e => e.def === TAOTIE.pull));
    const t = m.world.telegraphs.active.find(t => t.def === TAOTIE.pull)!;
    expect(t.strikeTick - t.startTick).toBe(msToTicks(TAOTIE.pullChargeMs));
    expect(TAOTIE.pullChargeMs + TAOTIE.pullMs).toBe(1650);
    expect(t.from).toEqual({ x: m.local.x, z: m.local.z });
    expect(Math.abs(t.from.z - m.beast.z)).toBe(mToU(34));
    const foe = (x: number) => { const b = spawnBeast(m.world, "phong-lang", "A", { wave: 0, x: t.from.x + mToU(x), z: t.from.z }); b.hardUntil = 10000; return b; };
    const inside = foe(7), edge = foe(-8), outside = foe(8 + 1 / 60000);
    const hp = inside.hp, outsideHp = outside.hp;
    m.local.z += mToU(6); const z = m.local.z;
    m.until(() => m.world.tick > t.strikeTick);
    expect(inside.hp).toBe(hp);
    m.until(() => m.world.tick > t.strikeTick + msToTicks(TAOTIE.pullMs) + 1);
    expect(z - m.local.z).toBe(mToU(2.5));
    expect(inside.x - t.from.x).toBe(mToU(4.5)); expect(edge.x - t.from.x).toBe(mToU(-5.5));
    expect(outside.x - t.from.x).toBe(mToU(8) + 1);
    expect(inside.hp).toBe(hp - 15); expect(outside.hp).toBe(outsideHp);
    expect(m.events.filter((e): e is EventOf<"player-hit"> => e.type === "player-hit" && !e.blocked).map(e => e.amount)).toEqual([15]);
  });
  it("lobs three cauldrons round the hero, with staggered 5 m diameter waves, then all three toll on the ground between them", () => {
    const m = setup(34); m.world.boss.strikes = 1;
    m.until(() => m.starts().some(e => e.def === TAOTIE.stomp));
    const t = m.world.telegraphs.active.find(t => t.def === TAOTIE.stomp)!;
    expect(t.strikeTick - t.startTick).toBe(msToTicks(TAOTIE.stompChargeMs));
    const center = { ...t.from };
    m.until(() => m.world.tick > t.strikeTick + msToTicks(2000));
    const flights = m.starts().filter(e => e.def.startsWith("taotie-lob-"));
    expect(flights.map(e => e.strikeTick - e.tick)).toEqual([36, 54, 72]);
    const waves = m.starts().filter(e => e.def.startsWith("taotie-wave-"));
    expect(waves.map(e => e.def)).toEqual(["taotie-wave-1", "taotie-wave-2", "taotie-wave-3"]);
    waves.forEach((e, i) => { const [x, z] = TAOTIE.lobOffsetsMm[i]!; expect(e.x).toBeCloseTo(center.x / 60000 + x / 1000, 6); expect(e.z).toBeCloseTo(center.z / 60000 + z / 1000, 6); });
    expect(waves.every(e => e.reachM === 2.5 && e.widthM === 5)).toBe(true);
    expect(waves[1]!.tick - waves[0]!.tick).toBe(msToTicks(300));
    const toll = m.starts().find(e => e.def === TAOTIE.toll)!;
    expect([toll.x, toll.z]).toEqual([center.x / 60000, center.z / 60000]); expect(toll.tick).toBe(waves[2]!.tick); expect(toll.strikeTick - toll.tick).toBe(msToTicks(TAOTIE.tollMs));
    // Standing still between them: no cauldron lands on him, the toll does.
    expect(m.events.filter((e): e is EventOf<"player-hit"> => e.type === "player-hit" && !e.blocked).map(e => e.amount)).toEqual([40]);
    const far = createLocal(0, stage, m.world.gPm, "survival"); far.x = center.x + mToU(8); far.z = center.z;
    const hp = far.hp; strikePlayer(far, m.world, m.events); expect(far.hp).toBe(hp);
  });
  it("pays a cauldron and the toll once each to a hero who stands where one lands", () => {
    const m = setup(34); m.world.boss.strikes = 1;
    m.until(() => m.starts().some(e => e.def === TAOTIE.stomp));
    const t = m.world.telegraphs.active.find(t => t.def === TAOTIE.stomp)!;
    m.local.x = t.from.x + mToU(.4); m.local.z = t.from.z + mToU(4.2);
    m.until(() => m.world.tick > t.strikeTick + msToTicks(2000));
    expect(m.events.filter((e): e is EventOf<"player-hit"> => e.type === "player-hit" && !e.blocked).map(e => e.amount)).toEqual([20, 40]);
    expect(m.local.taotieStrikeHits).toHaveLength(2);
  });
  it("never suppresses an older enemy strike when a remote helper or explosion lands first", () => {
    const m = setup(34);
    const event = (id: number, def: string, reachM = 8): EventOf<"telegraph"> => ({
      type: "telegraph", stage: "strike", id, def, source: { slot: m.beast.slot, serial: m.beast.serial }, shape: "circle",
      x: 0, z: -5, toX: 0, toZ: -5, reachM, widthM: reachM * 2, strikeTick: m.world.tick, tick: m.world.tick, answers: ["move", "ward"],
    });
    const cursor = m.local.lastStrikeSeen, hp = m.local.hp;
    strikePlayer(m.local, m.world, [event(100, "taotie-lob-1"), event(101, "taotie-suction")]);
    expect(m.local.lastStrikeSeen).toBe(cursor); expect(hp - m.local.hp).toBe(15);
    strikePlayer(m.local, m.world, [event(99, "nham-vien-throw-node", 2)]);
    expect(hp - m.local.hp).toBe(25); // Survival stone throw: 10 HP.
    strikePlayer(m.local, m.world, [event(101, "taotie-suction")]); expect(hp - m.local.hp).toBe(25); // Survival stone throw: 10 HP.
  });
  it("never pulls a hero who dodged the beam's impact and entered its fading trail later", () => {
    const m = setup(34); m.world.boss.strikes = 2;
    m.until(() => m.starts().some(e => e.def === TAOTIE.cone));
    const t = m.world.telegraphs.active.find(t => t.def === TAOTIE.cone)!;
    m.local.x += mToU(3);
    m.until(() => m.starts().some(e => e.def === "taotie-beam-pull"));
    const pull = m.world.telegraphs.active.find(t => t.def === "taotie-beam-pull")!;
    m.step(); // Local pays the previous world tick before entering the fading trail.
    m.local.x = t.from.x; const z = m.local.z;
    m.until(() => m.world.tick > pull.strikeTick + 1);
    expect(m.local.z).toBe(z); expect(m.local.taotieBeamHit).toBeUndefined();
    expect(m.events.some(e => e.type === "player-hit")).toBe(false);
  });
  it("charges a 3.5 m straight beam for 1.45 s and damages only after its .45 s way to the hero", () => {
    const m = setup(34); m.world.boss.strikes = 2;
    m.until(() => m.starts().some(e => e.def === TAOTIE.cone));
    const t = m.world.telegraphs.active.find(t => t.def === TAOTIE.cone)!;
    const locked = { ...t.to };
    expect(t.strikeTick - t.startTick).toBe(msToTicks(TAOTIE.beamChargeMs)); expect(t.widthU).toBe(mToU(3.5));
    expect(inTelegraph(t, t.from.x + mToU(1.75), t.from.z + mToU(10))).toBe(true);
    expect(inTelegraph(t, t.from.x + mToU(1.751), t.from.z + mToU(10))).toBe(false);
    expect(inTelegraph(t, t.from.x, t.from.z - mToU(1))).toBe(false);
    const hp = m.local.hp, z = m.local.z;
    m.until(() => m.world.tick > t.strikeTick); expect(m.local.hp).toBe(hp);
    m.until(() => m.world.tick > t.strikeTick + msToTicks(TAOTIE.beamFlightMs) + msToTicks(TAOTIE.swallowMs) + 1);
    expect(t.to).toEqual(locked); expect(z - m.local.z).toBe(mToU(2.5));
    expect(m.events.filter((e): e is EventOf<"player-hit"> => e.type === "player-hit" && !e.blocked).map(e => e.amount)).toEqual([60]);
    expect(TAOTIE_TELEGRAPHS["taotie-beam-travel"]!.strike.playerHp).toBe(TELEGRAPHS["tuong-lieu-cuu-dau-kich"]!.strike.playerHp);
  });
  it("keeps the beam forward even when the hero is closer than the source rig's jaw", () => {
    const m = setup(4); m.world.boss.strikes = 2;
    m.until(() => m.starts().some(e => e.def === TAOTIE.cone));
    const t = m.world.telegraphs.active.find(t => t.def === TAOTIE.cone)!;
    expect(t.from.z).toBeGreaterThan(m.beast.z); expect(t.to.z).toBeGreaterThan(t.from.z); expect(inTelegraph(t, m.local.x, m.local.z)).toBe(true);
  });
  it("pulls beam victims a short distance, cancels their attacks, and never executes or consumes them", () => {
    const m = setup(34); m.world.boss.strikes = 2;
    m.until(() => m.starts().some(e => e.def === TAOTIE.cone));
    const t = m.world.telegraphs.active.find(t => t.def === TAOTIE.cone)!;
    const foe = (x: number, z: number, species: "phong-lang" | "taotie" = "phong-lang") => {
      const f = spawnBeast(m.world, species, "A", { wave: 0, x: t.from.x + mToU(x), z: t.from.z + mToU(z) }); f.hardUntil = 10000; return f;
    };
    const victim = foe(0, 15), side = foe(1.751, 15), back = foe(0, -2), otherBoss = foe(0, 14, "taotie");
    const z = victim.z, hp = victim.hp, sideHp = side.hp, bossHp = otherBoss.hp;
    const attack = telegraph(m.world, TAOTIE_TELEGRAPHS[TAOTIE.stomp]!, victim, victim, victim); victim.telegraph = attack.id;
    m.until(() => m.starts().some(e => e.def === "taotie-beam-pull"));
    expect(m.world.telegraphs.active.some(t => t.id === attack.id)).toBe(false);
    m.until(() => m.world.tick > t.strikeTick + msToTicks(TAOTIE.flightMs + TAOTIE.swallowMs) + 1);
    expect(victim.alive).toBe(true); expect(victim.hp).toBe(hp - 60); expect(z - victim.z).toBe(mToU(2.5));
    expect(side.hp).toBe(sideHp); expect(back.alive).toBe(true); expect(otherBoss.hp).toBe(bossHp);
  });
  it("never pulls a replacement beast reusing a beam victim's pool slot", () => {
    const m = setup(34); m.world.boss.strikes = 2;
    m.until(() => m.starts().some(e => e.def === TAOTIE.cone));
    const t = m.world.telegraphs.active.find(t => t.def === TAOTIE.cone)!;
    const victim = spawnBeast(m.world, "phong-lang", "A", { wave: 0, x: t.from.x, z: t.from.z + mToU(15) }); victim.hardUntil = 10000;
    m.until(() => m.starts().some(e => e.def === "taotie-beam-pull"));
    const pull = m.world.telegraphs.active.find(t => t.def === "taotie-beam-pull")!;
    const slot = victim.slot, serial = victim.serial; victim.alive = false; victim.hp = 0; victim.killedBy = "formation"; m.step();
    const replacement = spawnBeast(m.world, "phong-lang", "A", { wave: 0, x: t.from.x, z: t.from.z + mToU(15) }); replacement.hardUntil = 10000;
    expect(replacement.slot).toBe(slot); expect(replacement.serial).not.toBe(serial); const z = replacement.z;
    m.until(() => m.world.tick > pull.strikeTick + 1); expect(replacement.z).toBe(z); expect(replacement.alive).toBe(true);
  });
  it.each([TAOTIE.pull, TAOTIE.stomp, TAOTIE.cone])("cancels %s when its source dies, with no damaging tail", def => {
    const m = setup(34); m.world.boss.strikes = TAOTIE.sequence.indexOf(def);
    m.until(() => m.starts().some(e => e.def === def));
    cancelSourceTelegraphs(m.world, m.beast); m.beast.alive = false;
    const n = m.events.length; for (let i = 0; i < 200; i++) m.step();
    expect(m.events.slice(n).filter(e => e.type === "telegraph" && e.stage === "strike" && e.def.startsWith("taotie"))).toEqual([]);
  });
});
