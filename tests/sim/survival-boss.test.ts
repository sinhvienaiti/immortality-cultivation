// S8: real boss, movement, local strikes, wards and replay; no sim mocks.
import { describe, expect, it } from "vitest";
import { matchRulesHash } from "../../src/app/app";
import { BEASTS, GENERALS } from "../../src/content/data/beasts";
import { BOSSES } from "../../src/content/data/boss";
import { CONSUMABLE_DEFS } from "../../src/content/data/consumables";
import { SHOP_ITEMS } from "../../src/content/data/economy";
import { ELITE_TRAITS } from "../../src/content/data/elites";
import { MECHANISM_DEFS } from "../../src/content/data/mechanisms";
import { SCHOOL_KIEM, TAM_PHAP } from "../../src/content/data/school-kiem";
import { STAGES, THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { TELEGRAPHS } from "../../src/content/data/telegraphs";
import { BOSS, FIELD, PRESETS, RULES, SIM, SURVIVAL, TELEGRAPH, contentHash, matchMode } from "../../src/content/rules";
import type { ActiveTelegraph, EventOf, LocalInput, Preset, ReplayEntry, ReplayHeader, SimCommand, SimEvent, StageDef } from "../../src/content/types";
import { createLocal, drainLocalEvents } from "../../src/local/index";
import { insideShape } from "../../src/local/zones";
import { stepBeasts } from "../../src/sim/beasts";
import { callW100, stepBoss, summonCapW100 } from "../../src/sim/boss";
import { damageBeast } from "../../src/sim/combat";
import { dist, mToU, mmToU, msToTicks, mulDiv } from "../../src/sim/fixed";
import { HASH_SKIP, LOCAL_HASH_SKIP, hashedFloats, hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { spawnBeast } from "../../src/sim/spawn";
import { survivalTelegraphDef } from "../../src/sim/survival-strike";
import { T, answerLetters, cancelSourceTelegraphs, chargeTicks, msToTicksUp, noWordFloorMs, telegraphKPm } from "../../src/sim/telegraph";
import { createWard } from "../../src/sim/wards";
import { createWorld, runLog, stepMatch } from "../../src/sim/world";
import { testHeader } from "../local/fakes";

const DEF = BOSSES["thiet-boi-lang-vuong"];
const ACT = DEF.bossAct!;
const CHARGE = ACT.charge;
const VO_XE = ACT.voXe;

function setup(distanceM = 5, preset: Preset = "balanced", realm = stage.realm) {
  const header = testHeader({ mode: "survival", preset });
  const field = realm === stage.realm ? stage : { ...stage, realm };
  const world = createWorld(field, header.seed, header);
  const local = createLocal(0, field, world.gPm, "survival");
  local.x = mToU(8);
  local.z = mToU(-14);
  local.autoNext = 1_000_000;
  Object.assign(world.heroes![0]!, { x: local.x, z: local.z });
  const beast = spawnBeast(world, DEF.id, "A", { wave: 0, x: local.x - mToU(distanceM), z: local.z });
  world.phase = "boss";
  world.phaseEndsAt = -1;
  world.waves.bossStarted = true;
  stepBoss(world); // Let the actual stepVuong adopt the spawned Vương.
  expect(world.boss.beast).toEqual({ slot: beast.slot, serial: beast.serial });
  return { world, local, beast, events: [] as SimEvent[], fed: [] as SimCommand[] };
}
type Match = ReturnType<typeof setup>;

function tick(match: Match, inputs: LocalInput[] = []): void {
  match.fed.push(...stepMatch(match.world, match.local, inputs, []));
  match.events.push(...match.world.events.drain(), ...drainLocalEvents(match.local));
}

function until(match: Match, done: () => boolean, limit = 2000): void {
  for (let n = 0; !done() && n < limit; n += 1) tick(match);
  expect(done(), "scenario must reach its real sim condition").toBe(true);
}

function active(match: Match, id: string): ActiveTelegraph {
  until(match, () => match.world.telegraphs.active.some((t) => t.def === id));
  return match.world.telegraphs.active.find((t) => t.def === id)!;
}

function charge(preset: Preset = "balanced", realm = stage.realm): { match: Match; line: ActiveTelegraph } {
  const match = setup(8, preset, realm);
  match.beast.hp = Math.floor(match.beast.hpMax / 2);
  return { match, line: active(match, CHARGE) };
}

function resolve(match: Match, t: ActiveTelegraph): void {
  // World strikes at strikeTick; the next local tick consumes that event.
  until(match, () => match.world.tick > t.strikeTick + 1);
}

function starts(match: Match, def: string): EventOf<"telegraph">[] {
  return match.events.filter((e): e is EventOf<"telegraph"> => e.type === "telegraph" && e.stage === "start" && e.def === def);
}

describe("survival Vương chase and locked attacks (S8)", () => {
  it.each(["balanced", "challenge"] as const)("chases 20 m at 4 m/s in %s, stops at melee, freezes during a tell and never takes a ring slot", (preset) => {
    const match = setup(20, preset);
    const { world, beast, local } = match;
    beast.attackAt = 1_000_000;
    const x = beast.x;
    for (let n = 0; n < SIM.tickHz; n += 1) tick(match);
    const expected = mmToU(mulDiv(SURVIVAL.hero.speedMmPerS, SURVIVAL.boss.chaseSpeedPm, 1000));
    expect(beast.x - x).toBeGreaterThanOrEqual(expected * 0.95);
    expect(beast.x - x).toBeLessThanOrEqual(expected * 1.05);
    until(match, () => beast.mode === "hold");
    expect(Math.abs(dist(beast.x, beast.z, local.x, local.z) - mmToU(ACT.meleeMm))).toBeLessThanOrEqual(2);
    expect(world.survival!.claims[beast.slot]).toMatchObject({ hero: -1, slot: -1 });
    expect(world.survival!.slots.flat()).not.toContain(beast.serial);
    beast.attackAt = world.tick;
    const tell = active(match, VO_XE);
    const point = { x: beast.x, z: beast.z };
    until(match, () => world.tick >= tell.strikeTick);
    expect({ x: beast.x, z: beast.z }).toEqual(point);
    expect(beast.speedPm).toBe(0);
  });

  it("picks the nearest hero, including a nonzero seat, and does not separate from nearby beasts", () => {
    const match = setup(20);
    const { world, beast } = match;
    world.seats.push({ ...world.seats[0]!, seat: 3 });
    world.heroes!.push({ x: beast.x, z: beast.z - mToU(10) });
    world.survival!.slots.push(Array(SURVIVAL.seek.innerSlots).fill(-1));
    world.survival!.biteAt.push(Array(SURVIVAL.seek.innerSlots).fill(-1));
    spawnBeast(world, "phong-lang", "A", { wave: 0, x: beast.x, z: beast.z });
    const point = { x: beast.x, z: beast.z };
    stepBeasts(world);
    expect(beast.x).toBe(point.x);
    expect(beast.z).toBe(point.z - SURVIVAL.hero.speedMmPerS * SURVIVAL.boss.chaseSpeedPm / 1000);
  });

  it("starts Vồ Xé inside the 6 m reach, locks its direction, and a real walk leaves the cone", () => {
    const match = setup(5.9);
    const t = active(match, VO_XE);
    expect(t.strikeTick - t.startTick).toBe(chargeTicks(TELEGRAPHS[VO_XE]!, "balanced", telegraphKPm(match.world)));
    expect(t.strikeTick - t.startTick).toBe(msToTicks(2000));
    const locked = { ...t.to };
    const hp = match.local.hp;
    tick(match, [{ type: "arrows", mask: 1 }]);
    until(match, () => match.world.tick >= t.strikeTick);
    expect(t.to).toEqual(locked);
    tick(match, [{ type: "arrows", mask: 0 }]);
    resolve(match, t);
    expect(match.local.hp).toBe(hp);
    expect(match.events.filter((e) => e.type === "player-hit")).toEqual([]);
    expect(match.beast.attackAt).toBe(t.startTick + msToTicks(ACT.voXeEveryMs));
  });

  it.each(["balanced", "challenge"] as const)("standing in Vồ Xé loses 60 × g(K) × %s damage", (preset) => {
    const match = setup(5, preset, 1);
    const t = active(match, VO_XE);
    const hp = match.local.hp;
    resolve(match, t);
    const damage = mulDiv(mulDiv(60, match.world.gPm, 1000), PRESETS[preset].damagePm, 1000);
    expect(hp - match.local.hp).toBe(damage);
    expect(match.events).toContainEqual(expect.objectContaining({ type: "player-hit", amount: damage, blocked: false }));
  });

  it("roars for the unchanged 2.5 s without moving, damaging or leaving a previous tell", () => {
    const match = setup();
    active(match, VO_XE);
    match.beast.hp = Math.floor(match.beast.hpMax / 2);
    tick(match);
    const from = { x: match.beast.x, z: match.beast.z };
    const hp = match.local.hp;
    const roarStart = match.world.tick - 1;
    expect(match.world.boss.roarUntil - roarStart).toBe(msToTicks(BOSS.roarMs));
    expect(match.world.telegraphs.active).toEqual([]);
    until(match, () => match.world.tick >= match.world.boss.roarUntil);
    expect({ x: match.beast.x, z: match.beast.z }).toEqual(from);
    expect(match.local.hp).toBe(hp);
  });

  it("waits for the current tell before opening a due summon, retaining the movement hold", () => {
    const match = setup();
    const t = active(match, VO_XE);
    match.world.boss.nextSummon = match.world.tick;
    const point = { x: match.beast.x, z: match.beast.z };
    until(match, () => match.world.tick >= t.strikeTick);
    expect(match.beast.telegraph).toBe(t.id);
    expect(starts(match, ACT.summonCall)).toEqual([]);
    const call = active(match, ACT.summonCall);
    expect(call.startTick).toBe(t.strikeTick + 1); // Vồ Xé resolves in the sweep after stepVuong.
    expect({ x: match.beast.x, z: match.beast.z }).toEqual(point);
  });
});

describe("survival Thiết Bối Xung (S8)", () => {
  it.each(["balanced", "challenge"] as const)("keeps CB5 and PB-27 floors and deals exactly maxHP × 25%% with a 3 m knock in %s", (preset) => {
    const { match, line } = charge(preset, 1);
    const { world, local, beast } = match;
    const def = survivalTelegraphDef(CHARGE);
    const ticks = line.strikeTick - line.startTick;
    expect(ticks).toBe(chargeTicks(def, preset, telegraphKPm(world)));
    expect(ticks).toBeGreaterThanOrEqual(msToTicksUp(T(preset, answerLetters(def, preset), 0)));
    expect(ticks).toBeGreaterThanOrEqual(msToTicksUp(noWordFloorMs(def)));
    for (const k of TELEGRAPH.checkKPm) {
      expect(chargeTicks(def, preset, k)).toBeGreaterThanOrEqual(msToTicksUp(T(preset, answerLetters(def, preset), 0)));
      expect(chargeTicks(def, preset, k)).toBeGreaterThanOrEqual(msToTicksUp(noWordFloorMs(def)));
    }
    expect(def.answers).not.toContain("pillar");
    expect(line.to).toEqual({ x: local.x + mToU(3), z: local.z });
    const point = { x: local.x, z: local.z };
    const hp = local.hp;
    const heart = world.formation.heart;
    until(match, () => world.tick > line.strikeTick);
    expect({ x: beast.x, z: beast.z }).toEqual(line.to);
    tick(match);
    expect(hp - local.hp).toBe(mulDiv(local.hpMax, SURVIVAL.boss.unsolvedHpPm, 1000));
    expect(dist(local.x, local.z, point.x, point.z)).toBe(mmToU(SURVIVAL.boss.knockMm));
    expect(world.formation.heart).toBe(heart);
  });

  it("starts from walk as soon as due within 14 m, without a heart-origin hold; P3 keeps the same chase speed", () => {
    const match = setup(20, "challenge");
    match.beast.hp = Math.floor(match.beast.hpMax / 4);
    until(match, () => match.world.boss.phase === 3);
    until(match, () => match.world.tick >= match.world.boss.roarUntil);
    const point = { x: match.beast.x, z: match.beast.z };
    tick(match);
    expect(dist(point.x, point.z, match.beast.x, match.beast.z)).toBe(SURVIVAL.hero.speedMmPerS * SURVIVAL.boss.chaseSpeedPm / 1000);
    const line = active(match, CHARGE);
    const distance = dist(line.from.x, line.from.z, match.local.x, match.local.z);
    expect(distance).toBeLessThanOrEqual(mToU(14));
    expect(distance).toBeGreaterThan(mToU(13.9));
    expect(line.startTick).toBeGreaterThan(match.world.boss.roarUntil);
    expect(match.beast.mode).toBe("ram");
    expect(starts(match, CHARGE)).toHaveLength(1);
  });

  it.each(["balanced", "challenge"] as const)("an own ward halves %s damage, spends exactly one charge and keeps knock/player-hit unblocked", (preset) => {
    const { match, line } = charge(preset);
    until(match, () => match.world.tick >= line.strikeTick - 2);
    const ward = createWard(match.world, 0, { x: match.local.x, z: match.local.z });
    const before = ward.charges;
    const hp = match.local.hp;
    const position = { x: match.local.x, z: match.local.z };
    resolve(match, line);
    const damage = mulDiv(mulDiv(match.local.hpMax, SURVIVAL.boss.unsolvedHpPm, 1000), 1, 2);
    expect(hp - match.local.hp).toBe(damage);
    expect(ward.charges).toBe(before - 1);
    expect(match.fed.filter((c) => c.type === "ward-use")).toEqual([{ type: "ward-use", seat: 0, wardId: ward.id }]);
    expect(match.events.filter((e) => e.type === "ward" && e.stage === "block")).toHaveLength(1);
    expect(match.events.filter((e) => e.type === "player-hit")).toEqual([expect.objectContaining({ amount: damage, blocked: false })]);
    expect(dist(match.local.x, match.local.z, position.x, position.z)).toBe(mToU(3));
  });

  it("pays shields first after halving, while another seat's ward cannot halve", () => {
    for (const wardKind of ["own", "other"] as const) {
      const { match, line } = charge();
      until(match, () => match.world.tick >= line.strikeTick - 2);
      const ward = createWard(match.world, wardKind === "other" ? 1 : 0, { x: match.local.x, z: match.local.z });
      match.local.shield = 50;
      match.local.shieldUntil = line.strikeTick + 100;
      const hp = match.local.hp;
      resolve(match, line);
      const full = mulDiv(match.local.hpMax, SURVIVAL.boss.unsolvedHpPm, 1000);
      const amount = wardKind === "own" ? mulDiv(full, 1, 2) : full;
      expect(match.local.shield).toBe(0);
      expect(hp - match.local.hp).toBe(amount - 50);
      expect(ward.charges).toBe(SURVIVAL.ward.blocks - (wardKind === "own" ? 1 : 0));
    }
  });

  it("cancelSourceTelegraphs cancels the charge, pays no damage and schedules the next one from cancellation", () => {
    const { match, line } = charge();
    const hp = match.local.hp;
    cancelSourceTelegraphs(match.world, match.beast);
    const cancelTick = match.world.tick;
    tick(match);
    expect(match.world.boss.nextCharge).toBe(cancelTick + msToTicks(DEF.phases[1]!.chargeEveryMs!));
    resolve(match, line);
    expect(match.local.hp).toBe(hp);
    expect(match.events.filter((e) => e.type === "telegraph" && e.def === CHARGE && e.stage === "strike")).toEqual([]);
  });

  it("locks the line and misses a hero who walks out during its tell", () => {
    const { match, line } = charge();
    const locked = { ...line.to };
    const hp = match.local.hp;
    tick(match, [{ type: "arrows", mask: 1 }]);
    for (let n = 0; n < 36; n += 1) tick(match);
    tick(match, [{ type: "arrows", mask: 0 }]);
    resolve(match, line);
    expect(line.to).toEqual(locked);
    expect(match.local.hp).toBe(hp);
  });

  it("clamps a charge endpoint and the Vương to the play field", () => {
    const { match } = charge();
    cancelSourceTelegraphs(match.world, match.beast);
    tick(match);
    match.local.x = mmToU(FIELD.maxXMm - 1500);
    Object.assign(match.world.heroes![0]!, { x: match.local.x, z: match.local.z });
    match.beast.x = match.local.x - mToU(8);
    match.world.boss.nextCharge = match.world.tick;
    const line = active(match, CHARGE);
    expect(line.to).toEqual({ x: mmToU(FIELD.maxXMm), z: match.local.z });
    until(match, () => match.world.tick > line.strikeTick);
    expect({ x: match.beast.x, z: match.beast.z }).toEqual(line.to);
  });

  it("clips a diagonal at the arena edge along its locked ray and still hits a hero near the edge", () => {
    const { match } = charge();
    cancelSourceTelegraphs(match.world, match.beast);
    tick(match);
    match.local.x = mmToU(FIELD.maxXMm - 400);
    match.local.z = mmToU(FIELD.maxZMm - 400);
    Object.assign(match.world.heroes![0]!, { x: match.local.x, z: match.local.z });
    match.beast.x = match.local.x - mToU(6);
    match.beast.z = match.local.z - mToU(10);
    match.world.boss.nextCharge = match.world.tick;
    const line = active(match, CHARGE);
    const start = starts(match, CHARGE).at(-1)!;
    expect(line.to.x).toBeLessThanOrEqual(mmToU(FIELD.maxXMm));
    expect(line.to.z).toBeLessThanOrEqual(mmToU(FIELD.maxZMm));
    expect(insideShape(start, Math.round(match.local.x / SIM.uPerMm), Math.round(match.local.z / SIM.uPerMm))).toBe(true);
    const hp = match.local.hp;
    resolve(match, line);
    expect(hp - match.local.hp).toBe(mulDiv(match.local.hpMax, SURVIVAL.boss.unsolvedHpPm, 1000));
  });
});

describe("survival summons and heart invariants (S8)", () => {
  it("Gọi Đàn uses the survival ellipse for all nine beasts, holds still, and keeps the 30% W cap", () => {
    const match = setup(20);
    const { world, beast } = match;
    world.boss.nextSummon = world.tick;
    const t = active(match, ACT.summonCall);
    const point = { x: beast.x, z: beast.z };
    resolve(match, t);
    const spawns = match.events.filter((e) => e.type === "spawn" && e.summoned);
    expect(spawns).toHaveLength(9);
    for (const event of spawns) {
      if (event.type !== "spawn") continue;
      expect(dist(mToU(event.x), mToU(event.z), match.local.x, match.local.z)).toBeGreaterThanOrEqual(mToU(10));
      expect(mToU(event.x)).toBeGreaterThanOrEqual(mmToU(FIELD.minXMm + FIELD.cellMm * 2));
      expect(mToU(event.x)).toBeLessThanOrEqual(mmToU(FIELD.maxXMm - FIELD.cellMm * 2));
      expect(mToU(event.z)).toBeGreaterThanOrEqual(mmToU(FIELD.minZMm + FIELD.cellMm * 2));
      expect(mToU(event.z)).toBeLessThanOrEqual(mmToU(FIELD.maxZMm - FIELD.cellMm * 2));
    }
    // One post-strike tick can move; every warning tick stood still.
    expect(dist(point.x, point.z, beast.x, beast.z)).toBeLessThanOrEqual(SURVIVAL.hero.speedMmPerS * SURVIVAL.boss.chaseSpeedPm / 1000);
    expect(world.boss.summonedW100).toBe(callW100(DEF));
    world.boss.summonedW100 = Math.floor(summonCapW100(world, DEF) / callW100(DEF)) * callW100(DEF);
    world.boss.nextSummon = world.tick;
    tick(match);
    expect(world.boss.summonTelegraph).toBe(-1);
  });

  it("a general's Tru Đàn also spawns beyond 10 m on the ellipse instead of at its gate", () => {
    const match = setup(20);
    const general = spawnBeast(match.world, "lang-dau-dan", "A", { wave: 4, x: match.local.x, z: match.local.z - mToU(10) });
    const t = active(match, "lang-dau-dan-howl");
    resolve(match, t);
    const spawns = match.events.filter((e) => e.type === "spawn" && e.summoned);
    expect(spawns).toHaveLength(3);
    expect(general.howls).toBe(1);
    for (const event of spawns) if (event.type === "spawn") {
      expect(dist(mToU(event.x), mToU(event.z), match.local.x, match.local.z)).toBeGreaterThanOrEqual(mToU(10));
      expect(event.x).toBeGreaterThanOrEqual((FIELD.minXMm + FIELD.cellMm * 2) / 1000);
      expect(event.x).toBeLessThanOrEqual((FIELD.maxXMm - FIELD.cellMm * 2) / 1000);
      expect(event.z).toBeGreaterThanOrEqual((FIELD.minZMm + FIELD.cellMm * 2) / 1000);
      expect(event.z).toBeLessThanOrEqual((FIELD.maxZMm - FIELD.cellMm * 2) / 1000);
    }
  });

  it("preserves formation HP through an entire three-phase boss encounter including calls, charges and victory", () => {
    const match = setup();
    const { world, local, beast } = match;
    world.waves.index = world.waves.total;
    world.waves.groupsTotal = 0;
    local.shield = 1_000_000;
    local.shieldUntil = 1_000_000;
    const heart = world.formation.heart;
    world.boss.nextSummon = world.tick;
    for (let n = 0; n < 3000; n += 1) {
      if (n === 500) beast.hp = Math.floor(beast.hpMax / 2);
      if (n === 1500) beast.hp = Math.floor(beast.hpMax / 4);
      tick(match);
      expect(world.formation.heart).toBe(heart);
    }
    expect(world.boss.phase).toBe(3);
    expect(starts(match, VO_XE).length).toBeGreaterThan(0);
    expect(starts(match, CHARGE).length).toBeGreaterThan(1);
    expect(starts(match, ACT.summonCall).length).toBeGreaterThan(1);
    for (const b of world.beasts.list) if (b.alive) damageBeast(world, b, b.hpMax, "physical", { seat: 0, source: "auto", grade: null, scaled: true });
    tick(match);
    expect(world.phase).toBe("victory");
    expect(world.formation.heart).toBe(heart);
    expect(match.events.filter((e) => e.type === "formation")).toEqual([]);
  });

  it("replays a real boss-only stage through stepMatch/runLog, with movement, summons and player hits", () => {
    // Register a test-only empty opening wave; both drivers then enter the boss naturally.
    const field: StageDef = { ...stage, id: "s8-replay-boss", waves: [{ ...stage.waves[0]!, groups: [] }] };
    const stages = STAGES as Record<string, StageDef>;
    stages[field.id] = field;
    try {
      const header = testHeader({ mode: "survival", stageId: field.id });
      const world = createWorld(field, header.seed, header);
      const local = createLocal(0, field, world.gPm, "survival");
      const log: ReplayEntry[] = [];
      const events: SimEvent[] = [];
      for (let n = 0; n < 3600; n += 1) {
        const inputs: LocalInput[] = n === 900 ? [{ type: "arrows", mask: 4 }] : n === 936 ? [{ type: "arrows", mask: 0 }] : [];
        stepMatch(world, local, inputs, n === 0 ? [{ type: "start" }] : [], log);
        events.push(...world.events.drain(), ...drainLocalEvents(local));
      }
      expect(events.some((e) => e.type === "telegraph" && e.def === VO_XE && e.stage === "strike")).toBe(true);
      expect(events.some((e) => e.type === "player-hit")).toBe(true);
      expect(events.some((e) => e.type === "spawn" && e.summoned)).toBe(true);
      const replay = runLog(header, log, world.tick);
      expect(hashWorldHex(replay.world)).toBe(hashWorldHex(world));
      expect(hashLocalHex(replay.local)).toBe(hashLocalHex(local));
      expect(hashedFloats(world, HASH_SKIP)).toEqual([]);
      expect(hashedFloats(local, LOCAL_HASH_SKIP)).toEqual([]);
    } finally {
      delete stages[field.id];
    }
  });

  it.each([undefined, "heart"] as const)("keeps the pre-S8 three-phase heart boss hashes, mode %s", (mode) => {
    const header: ReplayHeader = testHeader(mode ? { mode } : {});
    const world = createWorld(stage, header.seed, header);
    const local = createLocal(0, stage, world.gPm, matchMode(header));
    const beast = spawnBeast(world, DEF.id, "A", { wave: 0, x: mToU(8), z: mToU(-6) });
    world.phase = "boss";
    world.phaseEndsAt = -1;
    world.waves.bossStarted = true;
    const events: SimEvent[] = [];
    for (let tick = 0; tick < 2400; tick += 1) {
      if (tick === 600) beast.hp = Math.floor(beast.hpMax / 2);
      if (tick === 1500) beast.hp = Math.floor(beast.hpMax / 4);
      stepMatch(world, local, [], []);
      events.push(...world.events.drain());
      drainLocalEvents(local);
    }
    expect(world.boss.phase).toBe(3);
    expect(events.some((e) => e.type === "telegraph" && e.def === CHARGE && e.stage === "strike")).toBe(true);
    expect(hashWorldHex(world)).toBe("60376317");
    expect(hashLocalHex(local)).toBe("5066ce55");
    expect(world).not.toHaveProperty("heroes");
    expect(world).not.toHaveProperty("survival");
  });

  it("keeps heart rules exactly legacy and gives the optional strike keys only to the survival charge", () => {
    const legacy = [RULES, stage, BEASTS, GENERALS, ELITE_TRAITS, BOSSES, TELEGRAPHS, SCHOOL_KIEM, TAM_PHAP, MECHANISM_DEFS, CONSUMABLE_DEFS, SHOP_ITEMS];
    expect(matchRulesHash(stage)).toBe(contentHash(legacy));
    expect(matchRulesHash(stage, { mode: "heart" })).toBe(contentHash(legacy));
    for (const def of Object.values(TELEGRAPHS)) {
      expect(def.strike).not.toHaveProperty("hpMaxPm");
      expect(def.strike).not.toHaveProperty("wardHalves");
      if (def.id !== CHARGE) expect(survivalTelegraphDef(def.id).strike).not.toHaveProperty("hpMaxPm");
    }
  });
});
