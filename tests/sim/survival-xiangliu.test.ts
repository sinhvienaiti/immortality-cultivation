// Tương Liễu (owner 26/11 and 28/11): a stationary summoned boss that bites heroes in reach and spits an orb
// every second strike (or always past the bite's reach). Real sim and local layer, no mocks.
import { describe, expect, it } from "vitest";
import { BOSSES } from "../../src/content/data/boss";
import { TELEGRAPHS } from "../../src/content/data/telegraphs";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import type { EventOf, SimEvent } from "../../src/content/types";
import { createLocal, drainLocalEvents } from "../../src/local/index";
import { stepBoss } from "../../src/sim/boss";
import { mToU, msToTicks } from "../../src/sim/fixed";
import { spawnBeast } from "../../src/sim/spawn";
import { createWorld, stepMatch } from "../../src/sim/world";
import { matchRulesHash } from "../../src/app/app";
import { testHeader } from "../local/fakes";

const DEF = BOSSES["tuong-lieu"];
const ACT = DEF.bossAct!;
const SPIT = ACT.spit!;

function setup(distanceM: number) {
  const header = testHeader({ mode: "survival", preset: "balanced" });
  const world = createWorld(stage, header.seed, header);
  const local = createLocal(0, stage, world.gPm, "survival");
  local.x = mToU(0);
  local.z = mToU(-8);
  local.autoNext = 1_000_000;
  Object.assign(world.heroes![0]!, { x: local.x, z: local.z });
  const beast = spawnBeast(world, DEF.id, "A", { wave: 0, x: local.x, z: local.z - mToU(distanceM) });
  world.phase = "boss";
  world.phaseEndsAt = -1;
  world.waves.bossStarted = true;
  stepBoss(world);
  expect(world.boss.beast).toEqual({ slot: beast.slot, serial: beast.serial });
  const events: SimEvent[] = [];
  const start = world.tick;
  const step = (): void => {
    stepMatch(world, local, [], []);
    events.push(...world.events.drain(), ...drainLocalEvents(local));
  };
  const starts = (): EventOf<"telegraph">[] => events.filter((e): e is EventOf<"telegraph"> => e.type === "telegraph" && e.stage === "start");
  return { world, local, beast, events, start, step, starts };
}

describe("Tương Liễu (stationary summoned boss)", () => {
  it("never moves, waits out its rise, then alternates bite and spit", () => {
    const m = setup(24);
    const x = m.beast.x, z = m.beast.z;
    for (let n = 0; n < msToTicks(24_000) && m.starts().filter((e) => e.def === ACT.voXe || e.def === SPIT.telegraph).length < 4; n += 1) {
      m.step();
      if (m.world.heroes?.[0]) Object.assign(m.world.heroes[0], { x: m.local.x, z: m.local.z });
    }
    expect(m.beast.x).toBe(x);
    expect(m.beast.z).toBe(z);
    const strikes = m.starts().filter((e) => e.def === ACT.voXe || e.def === SPIT.telegraph);
    expect(strikes.map((e) => e.def)).toEqual([ACT.voXe, SPIT.telegraph, ACT.voXe, SPIT.telegraph]);
    expect(strikes[0]!.tick - m.start).toBeGreaterThanOrEqual(msToTicks(3000));
    // The spit's circle is locked on the hero where it stood at the start.
    const spit = strikes[1]!;
    expect(spit.shape).toBe("circle");
    expect(spit.toX).toBeCloseTo(m.local.x / 60_000, 3);
    expect(spit.toZ).toBeCloseTo(m.local.z / 60_000, 3);
    // The orb's flight is the last part of its charge: the jaw lets go travelMs before the strike tick.
    expect(spit.strikeTick - spit.tick).toBeGreaterThan(msToTicks(SPIT.travelMs));
  });

  it("hits the hero who stays in the spit's circle", () => {
    const m = setup(24);
    let spit: EventOf<"telegraph"> | undefined;
    for (let n = 0; n < msToTicks(16_000) && spit === undefined; n += 1) {
      m.step();
      spit = m.starts().find((e) => e.def === SPIT.telegraph);
    }
    expect(spit).toBeDefined();
    const hp = m.local.hp;
    while (m.world.tick <= spit!.strikeTick + 1) m.step();
    expect(m.local.hp).toBeLessThan(hp);
  });

  it("misses a hero who walks out of the 7 m circle while the head charges (owner 29/11 \"nổ to\": still dodgeable)", () => {
    const m = setup(24);
    let spit: EventOf<"telegraph"> | undefined;
    for (let n = 0; n < msToTicks(16_000) && spit === undefined; n += 1) {
      m.step();
      spit = m.starts().find((e) => e.def === SPIT.telegraph);
    }
    expect(spit).toBeDefined();
    // 8 m sideways at the 5 m/s walk is 1.6 s, well inside the 3.2 s from the call to the strike tick.
    const walkTicks = msToTicks(1600);
    expect(spit!.strikeTick - spit!.tick).toBeGreaterThan(walkTicks + msToTicks(1000));
    while (m.world.tick < spit!.tick + walkTicks) m.step();
    m.local.x += mToU(8);
    Object.assign(m.world.heroes![0]!, { x: m.local.x, z: m.local.z });
    const hp = m.local.hp;
    while (m.world.tick <= spit!.strikeTick + 1) m.step();
    expect(m.local.hp).toBe(hp);
  });

  it("throws the minions inside the orb's blast outward at the strike, without hurting them (v7)", () => {
    const m = setup(24);
    let spit: EventOf<"telegraph"> | undefined;
    for (let n = 0; n < msToTicks(16_000) && spit === undefined; n += 1) {
      m.step();
      spit = m.starts().find((e) => e.def === SPIT.telegraph);
    }
    expect(spit).toBeDefined();
    while (m.world.tick < spit!.strikeTick - 1) m.step();
    const cx = Math.round(spit!.toX * 60_000), cz = Math.round(spit!.toZ * 60_000);
    const near = spawnBeast(m.world, "phong-lang", "A", { wave: 0, x: cx + mToU(3), z: cz });
    const far = spawnBeast(m.world, "phong-lang", "A", { wave: 0, x: cx + mToU(20), z: cz });
    const hp = near.hp, x0 = near.x, farX = far.x;
    while (m.world.tick <= spit!.strikeTick + 1) m.step();
    expect(near.hp).toBe(hp);
    expect(Math.abs(near.x - x0)).toBeGreaterThan(mToU(2));
    expect(Math.abs(far.x - farX)).toBeLessThan(mToU(2));
  });

  it("keeps a locked orb intact, then burrows after the hero crosses 20 m", () => {
    const m = setup(12);
    for (let n = 0; n < msToTicks(16000) && !m.starts().some(e => e.def === SPIT.telegraph); n++) m.step();
    const spit = m.starts().find(e => e.def === SPIT.telegraph)!;
    expect(spit).toBeDefined();
    const home = { x: m.beast.x, z: m.beast.z };
    m.local.x = mToU(18);
    Object.assign(m.world.heroes![0]!, { x: m.local.x, z: m.local.z });
    while (m.world.tick < spit.strikeTick) { m.step(); expect({ x: m.beast.x, z: m.beast.z }).toEqual(home); }
    for (let n = 0; n < msToTicks(8000); n++) m.step();
    expect(m.beast.x).not.toBe(home.x);
    expect(Math.sqrt((m.beast.x - m.local.x) ** 2 + (m.beast.z - m.local.z) ** 2)).toBeLessThanOrEqual(mToU(12));
    expect(SPIT.travelMs).toBe(1000);
  });

  it("is the boss of the open-field front assault only", () => {
    const open = createWorld(stage, 7, testHeader({ mode: "survival", arena: "open", spawn: "front" }));
    expect(open.stage.boss).toBe("tuong-lieu");
    expect(createWorld(stage, 7, testHeader({ mode: "survival", arena: "open", spawn: "ring" })).stage.boss).toBe(stage.boss);
    expect(createWorld(stage, 7, testHeader({ mode: "survival", arena: "fan" })).stage.boss).toBe(stage.boss);
    expect(createWorld(stage, 7, testHeader({ mode: "survival" })).stage.boss).toBe(stage.boss);
    expect(createWorld(stage, 7, testHeader()).stage.boss).toBe(stage.boss);
    // The rule hashes with the open field only.
    expect(matchRulesHash(stage, { mode: "survival", arena: "open" })).not.toBe(matchRulesHash(stage, { mode: "survival", arena: "fan" }));
  });

  it("enters on its own after the last wave at 12 m, within the hero’s skills", () => {
    const world = createWorld(stage, 7, testHeader({ mode: "survival", arena: "open", spawn: "front" }));
    const local = createLocal(0, world.stage, world.gPm, "survival");
    local.autoNext = 1_000_000;
    world.phase = "boss";
    world.phaseEndsAt = -1;
    for (let n = 0; n < 10 && !world.waves.bossStarted; n += 1) stepMatch(world, local, [], []);
    expect(world.waves.bossStarted).toBe(true);
    for (let n = 0; n < 10 && world.boss.phase === 0; n += 1) stepMatch(world, local, [], []);
    const boss = world.beasts.list.find((b) => b.alive && b.boss)!;
    expect(boss.species).toBe("tuong-lieu");
    const hero = world.heroes![0]!;
    // Owner 29/11 "đẩy boss ra xa" (v6; v7 a little lower so the heads stay in frame): off to the side toward the centre
    // line, 34.5 m from the hero, still in bite reach.
    expect(Math.abs(hero.x - boss.x)).toBe(mToU(ACT.sideMm! / 1000));
    expect(hero.z - boss.z).toBe(mToU(ACT.aheadMm! / 1000));
    const d = Math.sqrt((hero.x - boss.x) ** 2 + (hero.z - boss.z) ** 2) / mToU(1);
    expect(d).toBe(12);
    expect(d).toBeLessThan(TELEGRAPHS[ACT.voXe]!.sizeMm.reach / 1000);
  });
});
