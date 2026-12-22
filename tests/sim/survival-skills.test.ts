// S6: real skills, movement, wards and replay; beasts are spawned during prep.
import { describe, expect, it } from "vitest";
import { matchRulesHash } from "../../src/app/app";
import { BEASTS, GENERALS } from "../../src/content/data/beasts";
import { BOSSES } from "../../src/content/data/boss";
import { CONSUMABLE_DEFS } from "../../src/content/data/consumables";
import { SHOP_ITEMS } from "../../src/content/data/economy";
import { ELITE_TRAITS } from "../../src/content/data/elites";
import { MECHANISM_DEFS } from "../../src/content/data/mechanisms";
import { SCHOOL_KIEM, TAM_PHAP, kiemSkill } from "../../src/content/data/school-kiem";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { TELEGRAPHS } from "../../src/content/data/telegraphs";
import { CHAN_NGUYEN, FIELD, RULES, SURVIVAL, contentHash, matchMode } from "../../src/content/rules";
import type { Cast, Grade, LocalInput, Preset, ReplayEntry, ReplayHeader, SimCommand, SlotId, SpeciesId } from "../../src/content/types";
import { stepAuto } from "../../src/local/auto";
import { createLocal, drainLocalEvents } from "../../src/local/index";
import { dist, mToU, mmToU, msToTicks } from "../../src/sim/fixed";
import { HASH_SKIP, LOCAL_HASH_SKIP, hashedFloats, hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { stepBeastAttacks } from "../../src/sim/pressure";
import { resolveCast, skillTarget, stepSkills } from "../../src/sim/skills";
import { spawnBeast } from "../../src/sim/spawn";
import { prepareSurvivalSeek, pushBeast } from "../../src/sim/survival-seek";
import { densestPoint, nearestToHero } from "../../src/sim/targeting";
import { createWard, stepWards, useWard } from "../../src/sim/wards";
import { createWorld, runLog, stepMatch } from "../../src/sim/world";
import { testHeader } from "../local/fakes";
import { castOf, setTamNhan } from "./combat-fixture";

function setup(header: ReplayHeader = testHeader({ mode: "survival" }), realm = 0) {
  const field = realm === stage.realm ? stage : { ...stage, realm };
  const world = createWorld(field, header.seed, header);
  const local = createLocal(header.seats[0]!.seat, field, world.gPm, matchMode(header));
  return { world, local };
}
type Match = ReturnType<typeof setup>;

function beastAt(match: Match, species: SpeciesId, x: number, z = 0) {
  expect(match.world.phase).toBe("prep");
  return spawnBeast(match.world, species, "A", { wave: 1, x: match.local.x + mToU(x), z: match.local.z + mToU(z) });
}

function cast(match: Match, slot: SlotId, options: Partial<Cast> = {}): boolean {
  return resolveCast(match.world, castOf(match.world, slot, { origin: { x: match.local.x, z: match.local.z }, ...options }));
}

function skillsThrough(match: Match, tick: number): void {
  while (match.world.tick <= tick) {
    stepSkills(match.world);
    match.world.events.endTick?.();
    match.world.tick += 1;
  }
}

function advance(match: Match, ticks: number): void {
  for (let i = 0; i < ticks; i += 1) stepMatch(match.world, match.local, [], []);
}

const deck = ["apple", "beacon", "cloud", "dream", "eagle", "flame", "grace", "heart"].map((text) => ({
  wordId: text, text, group: "known" as const, mastery: 0, recalls: 0, assumed: true,
}));

function typingCommands(match: Match): SimCommand[] {
  const { world, local } = match;
  const commands: SimCommand[] = world.tick === 0 ? [{ type: "start" }] : [];
  if (world.tick % 6 === 0) {
    const seat = world.words.seats[0]!;
    const word = seat.locked >= 0 ? world.words.live[seat.locked] : world.words.live.find((w) => w.state === "ready");
    if (word) commands.push({ type: "key", seat: 0, letter: word.text.charCodeAt(word.typed) - 97,
      ms: world.tick * 17, origin: { x: local.x, z: local.z }, aim: null });
  }
  return commands;
}

describe("survival skills (S6)", () => {
  it("aims ô 1 east at five rats 9 m away rather than the lone wolf 3 m west", () => {
    const match = setup();
    for (let i = 0; i < 5; i += 1) beastAt(match, "thach-thu", 9, (i - 2) * 0.1);
    beastAt(match, "phong-lang", -3);
    expect(cast(match, 1)).toBe(true);
    const swords = match.world.skills.strikes;
    expect(swords).toHaveLength(5);
    expect(swords.every((s) => s.to.x > s.at.x && Math.abs(s.to.z - s.at.z) < mToU(1))).toBe(true);
  });

  it("lets a live soft target beat the cluster; dead and out-of-range soft targets lose", () => {
    for (const state of ["live", "dead", "far"] as const) {
      const match = setup();
      for (let i = 0; i < 5; i += 1) beastAt(match, "thach-thu", 9, i * 0.1);
      const wolf = beastAt(match, "phong-lang", state === "far" ? -13 : -3);
      if (state === "dead") wolf.alive = false;
      match.world.seats[0]!.softTarget = { slot: wolf.slot, serial: wolf.serial };
      expect(cast(match, 1)).toBe(true);
      expect(Math.sign(match.world.skills.strikes[0]!.to.x - match.local.x)).toBe(state === "live" ? -1 : 1);
    }
  });

  it("selects by hero distance and serial, independently of the attack origin and heart", () => {
    const match = setup();
    match.local.x = mToU(10);
    match.world.heroes![0]!.x = match.local.x;
    const nearHeart = beastAt(match, "phong-lang", -6);
    const nearHero = beastAt(match, "phong-lang", 3);
    const origin = { x: mToU(7), z: match.local.z };
    expect(nearestToHero(match.world, 0, origin, mToU(15))).toBe(nearHero);
    expect(skillTarget(match.world, 0, origin, mToU(15))).toBe(nearHero);
    expect(densestPoint(match.world, match.world.heroes![0]!, mToU(12), mToU(1))).toEqual({ x: nearHero.x, z: nearHero.z });
    nearHeart.x = match.local.x - mToU(3);
    expect(skillTarget(match.world, 0, origin, mToU(15))).toBe(nearHeart);
    expect(densestPoint(match.world, match.world.heroes![0]!, mToU(12), mToU(1))).toEqual({ x: nearHeart.x, z: nearHeart.z });
    match.world.seats[0]!.softTarget = { slot: nearHero.slot, serial: nearHero.serial };
    expect(skillTarget(match.world, 0, origin, mToU(15))).toBe(nearHero);
    match.world.seats[0]!.softTarget = null;
    nearHeart.x = mToU(4);
    stepAuto(match.local, match.world);
    expect(match.local.outbox).toContainEqual(expect.objectContaining({ type: "auto", beast: { slot: nearHero.slot, serial: nearHero.serial } }));
  });

  it("pushes a surviving small beast only 0.6 m across two adjacent sword hits, and prunes old pairs", () => {
    const match = setup();
    const wolf = beastAt(match, "phong-lang", 6);
    expect(cast(match, 1)).toBe(true);
    const strikes = match.world.skills.strikes;
    const firstTick = strikes[0]!.tick;
    const initial = wolf.x;
    skillsThrough(match, firstTick + 1);
    expect(wolf.alive).toBe(true);
    expect(Math.abs(wolf.x - initial - mmToU(600))).toBeLessThanOrEqual(mmToU(10));
    expect(match.world.survival!.slot1Pushes).toEqual([[wolf.serial, firstTick]]);
    // A later word may push again exactly at the 30-tick boundary.
    match.world.skills.strikes.length = 0;
    match.world.skills.seats[0]!.bands = 0;
    match.world.skills.seats[0]!.bandEnd = -1;
    match.world.tick = firstTick + msToTicks(SURVIVAL.pushes.slot1.perBeastGapMs) - 15;
    wolf.hp = wolf.hpMax;
    expect(cast(match, 1)).toBe(true);
    skillsThrough(match, firstTick + 30);
    expect(wolf.x - initial).toBe(mmToU(1200));
    expect(match.world.survival!.slot1Pushes).toEqual([[wolf.serial, firstTick + 30]]);
  });

  it("cleaves across the locked axis at +72, including both ties, with the damage floor", () => {
    const match = setup();
    const foes = [0.2, -0.2, 0, 0, 0.3, -0.3].map((z, i) => beastAt(match, "lang-dau-dan", 2 + i, z));
    for (const b of foes) b.hp = b.hpMax = 10_000;
    const before = foes.map(({x,z}) => ({x,z}));
    expect(cast(match, 2, { aim: { x: match.local.x + mToU(10), z: match.local.z } })).toBe(true);
    skillsThrough(match, 71);
    expect(foes.map(({x,z}) => ({x,z}))).toEqual(before);
    skillsThrough(match, 72);
    for (const [i,b] of foes.entries()) {
      const p = before[i]!, dx = b.x - p.x, dz = b.z - p.z;
      expect(Math.sign(dz)).toBe(Math.sign(p.z - match.local.z) || (b.serial % 2 ? -1 : 1));
      expect(dx / Math.abs(dz)).toBeCloseTo(24 / 97, 3);
      expect(Math.hypot(dx, dz) / mToU(1)).toBeCloseTo(6.2 * Math.max(.4, 1 - .15 * i), 4);
    }
  });

  it("counts a killed first ô 2 victim when pushing the next survivor", () => {
    const match = setup();
    const first = beastAt(match, "phong-lang", 3);
    const second = beastAt(match, "lang-dau-dan", 6);
    const { x, z } = second;
    second.hp = second.hpMax = 10_000;
    expect(cast(match, 2)).toBe(true);
    skillsThrough(match, match.world.skills.strikes[0]!.tick);
    expect(first.alive).toBe(false);
    expect(dist(x, z, second.x, second.z)).toBeCloseTo(mToU(5.27), -1);
  });

  it("creates a 2.5 m ward for 5 seconds, pushes beasts to the ring, follows 3 m of walking, cooldown 8 s", () => {
    const match = setup();
    const near = beastAt(match, "phong-lang", 1);
    const diagonal = beastAt(match, "phong-lang", 0.5, 0.5);
    const onHero = beastAt(match, "thach-thu", 0);
    const outside = beastAt(match, "phong-lang", 3);
    expect(cast(match, 3)).toBe(true);
    const ward = match.world.wards.list[0]!;
    const centre = { ...ward.originU };
    expect(ward.radiusU).toBe(mmToU(2500));
    expect(ward.untilTick).toBe(300);
    expect(ward.charges).toBe(4);
    expect(match.world.skills.seats[0]!.cooldownUntil[3]).toBe(480);
    for (const b of [near, diagonal, onHero]) expect(dist(b.x, b.z, centre.x, centre.z)).toBeGreaterThanOrEqual(mmToU(2500));
    expect(outside.x - match.local.x).toBe(mToU(3));
    const originObject = ward.originU;
    stepMatch(match.world, match.local, [{ type: "arrows", mask: 8 }], []);
    advance(match, 35);
    expect(match.local.x - centre.x).toBe(mToU(3));
    expect(ward.originU).toBe(originObject);
    expect(ward.originU).toEqual(match.world.heroes![0]);
    expect(ward.originU).toEqual({ x: match.local.x, z: match.local.z });
    match.world.tick = ward.untilTick;
    stepWards(match.world);
    expect(match.world.wards.list).toEqual([]);
  });

  it("blocks exactly four of six staggered wolves, with block ticks at least 18 apart", () => {
    const match = setup();
    match.local.autoNext = 1_000_000;
    const xs = [1_000_000, 500_000, -500_000, -1_000_000, -500_000, 500_000];
    const zs = [0, 866_025, 866_025, 0, -866_025, -866_025];
    for (let i = 0; i < 6; i += 1) beastAt(match, "phong-lang", xs[i]! * 1.4 / 1_000_000, zs[i]! * 1.4 / 1_000_000);
    expect(cast(match, 3)).toBe(true);
    advance(match, 40);
    expect(match.world.survival!.slots[0]!.filter((s) => s >= 0)).toHaveLength(6);
    match.world.survival!.biteAt[0] = xs.map((_, i) => match.world.tick + i * 18);
    match.world.events.drain();
    advance(match, 100);
    const events = match.world.events.drain();
    const blocks = events.filter((e) => e.type === "ward" && e.stage === "block");
    expect(blocks).toHaveLength(4);
    for (let i = 1; i < blocks.length; i += 1) expect(blocks[i]!.tick - blocks[i - 1]!.tick).toBeGreaterThanOrEqual(18);
    expect(events.some((e) => e.type === "hero-strike")).toBe(true);
    expect(events.filter((e) => e.type === "ward" && e.stage === "end")).toHaveLength(1);
    expect(match.world.wards.list).toEqual([]);
  });

  it("lets melee through the ward gap without spending a charge, while ward-use always spends", () => {
    const match = setup();
    const wolf = beastAt(match, "phong-lang", 1.4);
    prepareSurvivalSeek(match.world);
    wolf.mode = "bite";
    const state = match.world.survival!;
    const slot = state.claims[wolf.slot]!.slot;
    const ward = createWard(match.world, 0, match.world.heroes![0]!);
    for (const tick of [0, 1, 18, 19]) {
      match.world.tick = tick;
      state.biteAt[0]![slot] = tick;
      stepBeastAttacks(match.world);
    }
    const events = match.world.events.drain();
    expect(events.filter((e) => e.type === "ward" && e.stage === "block").map((e) => e.tick)).toEqual([0, 19]);
    expect(events.filter((e) => e.type === "hero-strike").map((e) => e.tick)).toEqual([1]);
    expect(ward.charges).toBe(2);
    match.world.tick = 20;
    useWard(match.world, { type: "ward-use", seat: 0, wardId: ward.id });
    useWard(match.world, { type: "ward-use", seat: 0, wardId: ward.id });
    expect(ward.charges).toBe(0);
    expect(state.wardLastBlockTick![0]).toBe(20);
    stepWards(match.world);
    expect(match.world.wards.list).toEqual([]);
  });

  it("keeps both local ward-use commands for simultaneous telegraphed hits, regardless of the melee gap", () => {
    const match = setup();
    match.local.autoNext = 1_000_000;
    beastAt(match, "nham-vien", 10);
    beastAt(match, "nham-vien", -10);
    expect(cast(match, 3)).toBe(true);
    const ward = match.world.wards.list[0]!;
    const uses: number[] = [];
    for (let i = 0; i < 150; i += 1) {
      const tick = match.world.tick;
      for (const command of stepMatch(match.world, match.local, [], [])) if (command.type === "ward-use") uses.push(tick);
    }
    expect(uses).toHaveLength(2);
    expect(uses[1]).toBe(uses[0]);
    expect(ward.charges).toBe(2);
    expect(match.world.survival!.wardLastBlockTick![0]).toBe(uses[0]);
    expect(match.local.hp).toBe(match.local.hpMax);
    expect(drainLocalEvents(match.local).filter((e) => e.type === "player-hit" && e.blocked)).toHaveLength(2);
  });

  it.each([4, 5] as const)("limits ô %s automatic cluster range and preserves explicit ground aim", (slot) => {
    const limit = slot === 4 ? 14000 : SURVIVAL.pushes.ultimate.clusterRangeMm;
    for (const explicit of [false, true]) {
      const match = setup();
      beastAt(match, "phong-lang", limit / 1000 + 1);
      match.world.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full * 1000;
      expect(cast(match, slot, explicit ? { aim: { x: match.local.x + mmToU(limit + 1000), z: match.local.z } } : {})).toBe(explicit);
    }
  });

  it("uses the authored 18 m Crescent range so the 12 m boss is selectable", () => {
    for (const distance of [18, 18.01]) {
      const match = setup(testHeader({ mode: "survival", loadout: { guard: "ward", tamPhap: "kiem-tam", slot4: "nguyet-nhan-lien-hoan" } }));
      beastAt(match, "phong-lang", distance);
      expect(cast(match, 4)).toBe(distance === 18);
      expect(match.world.skills.crescents?.length ?? 0).toBe(distance === 18 ? 1 : 0);
    }
  });

  it("pushes live beasts within 4 m an extra 3 m only on the final ultimate volley", () => {
    const match = setup();
    const near = beastAt(match, "lang-dau-dan", 3);
    const boundary = beastAt(match, "lang-dau-dan", -4);
    const outside = beastAt(match, "lang-dau-dan", -4.01);
    const boss = beastAt(match, "thiet-boi-lang-vuong", 2);
    for (const b of [near, boundary, outside, boss]) b.hp = b.hpMax = 100_000;
    match.world.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full * 1000;
    expect(cast(match, 5)).toBe(true);
    const effect = kiemSkill(5).effect;
    if (effect.kind !== "ultimate") throw new Error("ultimate");
    const lastTick = effect.hitTicks.at(-1)!;
    skillsThrough(match, lastTick - 1);
    expect(near.x - match.local.x).toBe(mToU(3));
    skillsThrough(match, lastTick);
    expect(near.x - match.local.x).toBe(mToU(6));
    expect(boundary.x - match.local.x).toBe(-mToU(7));
    expect(outside.x - match.local.x).toBe(-mToU(4.01));
    expect(boss.x - match.local.x).toBe(mToU(2));
  });

  it("clears near the current hero even when the final ultimate's remote aimed zone is empty", () => {
    const match = setup();
    const near = beastAt(match, "phong-lang", -3);
    const far = beastAt(match, "phong-lang", 14);
    match.world.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full * 1000;
    expect(cast(match, 5, { aim: { x: far.x, z: far.z } })).toBe(true);
    far.alive = false;
    skillsThrough(match, 120);
    expect(near.x - match.local.x).toBe(-mToU(6));
  });

  it("clamps integer pushes to the field, skips bosses, and releases distant ring claims", () => {
    const match = setup();
    const wolf = beastAt(match, "phong-lang", 1.4);
    prepareSurvivalSeek(match.world);
    const state = match.world.survival!;
    expect(state.claims[wolf.slot]!.slot).toBeGreaterThanOrEqual(0);
    pushBeast(match.world, wolf, match.world.heroes![0]!, mToU(3));
    expect(state.claims[wolf.slot]).toEqual({ serial: wolf.serial, hero: -1, slot: -1 });
    expect(state.slots[0]).not.toContain(wolf.serial);
    expect(wolf.cell).toBe(-1);
    pushBeast(match.world, wolf, match.world.heroes![0]!, mToU(1000));
    expect(wolf.x).toBe(mmToU(stage.field.maxXMm - FIELD.cellMm * 2));
    expect(Number.isInteger(wolf.x) && Number.isInteger(wolf.z)).toBe(true);
    const boss = beastAt(match, "thiet-boi-lang-vuong", 1);
    const before = { x: boss.x, z: boss.z };
    pushBeast(match.world, boss, match.world.heroes![0]!, mToU(3));
    expect({ x: boss.x, z: boss.z }).toEqual(before);
  });

  it.each(["relax", "balanced", "challenge", "learn"] as const)("keeps the existing rat/two-sword and small/whole-word kill invariants in %s", (preset: Preset) => {
    for (const realm of [0, 1]) for (const quality of ["flash", "perfect", "good", "ok"] as Grade[]) {
      for (const species of ["thach-thu", "phong-lang"] as const) {
        const match = setup(testHeader({ mode: "survival", preset }), realm);
        setTamNhan(match.world, false);
        const beast = beastAt(match, species, 6);
        expect(cast(match, 1, { quality })).toBe(true);
        const first = match.world.skills.strikes[0]!.tick;
        skillsThrough(match, first + (species === "thach-thu" ? 1 : 4));
        expect(beast.alive, `${preset} K${realm} ${quality} ${species}`).toBe(false);
      }
    }
  });

  it("replays typing, movement, ward-use and pushes through stepMatch/runLog with identical hashes", () => {
    const header = testHeader({ mode: "survival", deck });
    const match = setup(header);
    const log: ReplayEntry[] = [];
    let blocks = 0;
    let pushes = 0;
    let casts = 0;
    for (let tick = 0; tick < 2400; tick += 1) {
      const inputs: LocalInput[] = tick === 700 ? [{ type: "arrows", mask: 8 }] : tick === 736 ? [{ type: "arrows", mask: 0 }] : [];
      const commands = typingCommands(match);
      // Explicit local-protocol commands exercise both repeated spending and its hashed clock in replay.
      if (tick === 100 || tick === 101) commands.push({ type: "ward-use", seat: 0, wardId: match.world.wards.list[0]!.id });
      stepMatch(match.world, match.local, inputs, commands, log);
      for (const event of match.world.events.drain()) if (event.type === "ward" && event.stage === "block") blocks += 1;
      pushes += match.world.survival!.slot1Pushes?.length ?? 0;
      casts = match.world.casts.resolved;
      drainLocalEvents(match.local);
    }
    expect(casts).toBeGreaterThan(0);
    expect(pushes).toBeGreaterThan(0);
    expect(blocks).toBeGreaterThan(0);
    const replay = runLog(header, log, match.world.tick);
    expect(hashWorldHex(replay.world)).toBe(hashWorldHex(match.world));
    expect(hashLocalHex(replay.local)).toBe(hashLocalHex(match.local));
    expect(replay.world.survival).toEqual(match.world.survival);
    expect(hashedFloats(match.world, HASH_SKIP)).toEqual([]);
    expect(hashedFloats(match.local, LOCAL_HASH_SKIP)).toEqual([]);
  });

  it.each([undefined, "heart"] as const)("preserves pre-S6 heart hashes for a fixed 600 ticks with typing, mode %s", (mode) => {
    const match = setup(testHeader({ ...(mode ? { mode } : {}), deck }));
    let grades = 0;
    for (let tick = 0; tick < 600; tick += 1) {
      stepMatch(match.world, match.local, [], typingCommands(match));
      grades += match.world.events.drain().filter((e) => e.type === "grade").length;
      drainLocalEvents(match.local);
    }
    expect(grades).toBe(10);
    expect(match.world.casts.resolved).toBe(1);
    expect(hashWorldHex(match.world)).toBe("8ce8fe61");
    expect(hashLocalHex(match.local)).toBe("2d5a4c76");
    expect("survival" in match.world).toBe(false);
    const ward = createWard(match.world, 0, { x: 0, z: 0 });
    expect(ward.radiusU).toBe(mToU(2));
    expect(ward.charges).toBe(3);
  });

  it("preserves the heart rules hash as exactly the legacy content tables", () => {
    const legacy = [RULES, stage, BEASTS, GENERALS, ELITE_TRAITS, BOSSES, TELEGRAPHS, SCHOOL_KIEM, TAM_PHAP, MECHANISM_DEFS, CONSUMABLE_DEFS, SHOP_ITEMS];
    expect(matchRulesHash(stage)).toBe(contentHash(legacy));
    expect(matchRulesHash(stage, { mode: "heart" })).toBe(contentHash(legacy));
  });
});
