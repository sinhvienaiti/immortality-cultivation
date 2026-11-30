/** NGO_DAO_CANH §1.2, §4, §5.1; no mocked game systems. */
import { describe, expect, it } from "vitest";
import { TALISMANS } from "../../src/content/data/talismans";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { SURVIVAL } from "../../src/content/rules";
import type { BeastState, TalismanId, TalismanTier } from "../../src/content/types";
import { RngStream, rngState } from "../../src/kit/platform/rng";
import { createLocal, drainLocalCommands, stepLocal } from "../../src/local/index";
import { CARDS_SEED_SALT } from "../../src/sim/cards";
import { emitCast } from "../../src/sim/cast";
import { damageBeast } from "../../src/sim/combat";
import { mmToU, uToM } from "../../src/sim/fixed";
import { hashLocalHex } from "../../src/sim/hash";
import { clampToPlayfield } from "../../src/sim/survival-spawn";
import { LOOT_SEED_SALT, unlockSlot, addPity, drawTalisman, dropTalisman, onTalismanKill, stepTalismans } from "../../src/sim/talismans";
import { allocBeast, applyCommand, createWorld, step } from "../../src/sim/world";
import { castOf } from "./combat-fixture";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";

const setup = (seed = 572, seats = 1) => {
  const first = testHeader().seats[0]!;
  const h = testHeader({ seed, mode: "survival", skillMode: "talisman", deck: coldDeck(), newWordAllowance: 8,
    seats: Array.from({ length: seats }, (_, seat) => ({ ...first, seat })) });
  return createWorld(stage, h.seed, h);
};
const beastIn = (world: ReturnType<typeof setup>, props: Partial<BeastState> = {}) => Object.assign(allocBeast(world), props);
const drops = (world: ReturnType<typeof setup>) => world.events.drain().filter(event => event.type === "talisman-drop");
const tiers: readonly TalismanTier[] = ["mortal", "spirit", "heaven"];
const sources = [
  ["swarm", 30, [8000, 2000, 0]], ["small", 150, [7000, 2700, 300]],
  ["medium", 400, [5500, 3800, 700]], ["elite", 10000, [4000, 5000, 1000]],
  ["general", 10000, [0, 7000, 3000]],
] as const;

describe("T2 independent loot draws", () => {
  it.each(sources)("measures 10,000 %s rolls and 10,000 tier rolls within 1 percentage point", (source, chance, weights) => {
    const rng = new RngStream(572);
    let count = 0;
    for (let i = 0; i < 10000; i += 1) if (drawTalisman(source, rng) !== null) count += 1;
    // Tier weights are measured independently of rare drop success, with the same three draws.
    const tierRng = new RngStream(572);
    const counts = { mortal: 0, spirit: 0, heaven: 0 };
    for (let i = 0; i < 10000; i += 1) counts[TALISMANS[drawTalisman(source, tierRng, { guaranteed: true })!.talisman].tier] += 1;
    expect(Math.abs(count - chance)).toBeLessThanOrEqual(100);
    tiers.forEach((tier, index) => expect(Math.abs(counts[tier] - weights[index]!)).toBeLessThanOrEqual(100));
    console.log("T2 distribution", source, { drops: count, tiers: counts });
  });

  it("keeps equal seeds identical and advances exactly three draws, including forced rolls and misses", () => {
    expect(LOOT_SEED_SALT).not.toBe(CARDS_SEED_SALT);
    const world = setup();
    expect(world.talismans!.rng.state).toBe((world.seed ^ LOOT_SEED_SALT) >>> 0);
    const a = new RngStream(17), b = new RngStream(17), reference = new RngStream(17);
    for (let i = 0; i < 1000; i += 1) {
      const options = i % 3 === 0 ? { forceGuard: true } : i % 3 === 1 ? { guaranteed: true } : {};
      expect(drawTalisman("swarm", a, options)).toEqual(drawTalisman("swarm", b, options));
      reference.next(); reference.next(); reference.next();
      expect(a.state).toBe(reference.state);
    }
  });

  it("draws uniformly in each tier and weights both mortal guards ×3 below 40%", () => {
    const collect = (hpBand: 0 | 1) => {
      const counts: Partial<Record<TalismanId, number>> = {};
      const rng = new RngStream(572);
      for (let i = 0; i < 30000; i += 1) {
        const id = drawTalisman("swarm", rng, { guaranteed: true, hpBand })!.talisman;
        counts[id] = (counts[id] ?? 0) + 1;
      }
      return counts;
    };
    const normal = collect(0), low = collect(1);
    const mortal = (counts: Partial<Record<TalismanId, number>>) => (counts.cloudpiercer ?? 0) + (counts["sword-ward"] ?? 0) + (counts["radiant-step"] ?? 0);
    for (const id of ["cloudpiercer", "sword-ward", "radiant-step"] as const) expect(normal[id]! / mortal(normal)).toBeCloseTo(1 / 3, 1);
    for (const id of ["sword-ward", "radiant-step"] as const) expect(low[id]! / low.cloudpiercer!).toBeCloseTo(3, 0);
    expect(normal["swordfall-formation"]! / normal["crescent-barrage"]!).toBeCloseTo(1, 1);
    expect(low["swordfall-formation"]).toBe(normal["swordfall-formation"]);
    expect(low["crescent-barrage"]).toBe(normal["crescent-barrage"]);
  });
});

describe("T2 kill, pity and low HP", () => {
  it("caps team pity, guarantees the next eligible kill, spends only random or pity drops", () => {
    const world = setup(572, 2);
    addPity(world, 399); addPity(world, 1000);
    expect(world.talismans!.pityHalf).toBe(400);
    const before = rngState(world.rng);
    onTalismanKill(world, beastIn(world));
    expect(drops(world)).toHaveLength(1);
    expect(world.talismans!.pityHalf).toBe(0);
    expect(rngState(world.rng)).toEqual(before);
    for (const source of ["swarm", "elite", "general", "boss"] as const) {
      world.talismans!.pityHalf = 99;
      dropTalisman(world, "cloudpiercer", 0, 0, source);
      expect(world.talismans!.pityHalf).toBe(source === "swarm" ? 0 : 99);
    }
  });

  it("adds one half-point per kill, including the kill which fills the bar", () => {
    const world = setup();
    // Select a known miss without mocking the stream.
    while (drawTalisman("swarm", new RngStream(world.talismans!.rng.state)) !== null) world.talismans!.rng.next();
    addPity(world, 399);
    onTalismanKill(world, beastIn(world));
    expect(drops(world)).toHaveLength(0);
    expect(world.talismans!.pityHalf).toBe(400);
    onTalismanKill(world, beastIn(world));
    expect(drops(world)).toHaveLength(1);
    expect(world.talismans!.pityHalf).toBe(0);
  });

  it("guarantees a mortal guard once per wave from the killer's seat; unowned kills use band zero", () => {
    const world = setup(572, 2);
    applyCommand(world, { type: "hero-hp-band", seat: 1, band: 2 });
    const beast = beastIn(world, { killedBySeat: -1 });
    onTalismanKill(world, beast);
    expect(world.talismans!.lowHpForcedWave).toBe(-1);
    beast.killedBySeat = 0;
    onTalismanKill(world, beast);
    expect(world.talismans!.lowHpForcedWave).toBe(-1);
    beast.killedBySeat = 1;
    onTalismanKill(world, beast);
    let batch = drops(world);
    expect(batch.at(-1)).toMatchObject({ tier: "mortal" });
    expect(TALISMANS[batch.at(-1)!.talisman].kind).toBe("guard");
    expect(world.talismans!.lowHpForcedWave).toBe(world.waves.index);
    while (drawTalisman("swarm", new RngStream(world.talismans!.rng.state)) !== null) world.talismans!.rng.next();
    onTalismanKill(world, beast);
    expect(drops(world)).toHaveLength(0);
    world.waves.index += 1;
    onTalismanKill(world, beast);
    batch = drops(world);
    expect(batch).toHaveLength(1);
    expect(TALISMANS[batch[0]!.talisman].kind).toBe("guard");
  });

  it("uses elite/general tables and skips summoned beasts, their pity and their RNG", () => {
    const world = setup();
    for (const props of [{ tier: "small", elite: "cuong" }, { tier: "general" }] as const) {
      onTalismanKill(world, beastIn(world, props));
    }
    expect(drops(world).map(event => event.source)).toEqual(["elite", "general"]);
    const before = world.talismans!.rng.state;
    addPity(world, 100);
    onTalismanKill(world, beastIn(world, { tier: "general", summoned: true }));
    expect(drops(world)).toEqual([]);
    expect(world.talismans!.pityHalf).toBe(102);
    expect(world.talismans!.rng.state).toBe(before);
  });

  it("cleans two same-tick kills in store slot order, despite reversed serial order", () => {
    const world = setup();
    const a = beastIn(world, { tier: "general", alive: false, killedBy: "slot1", killedBySeat: 0 });
    const b = beastIn(world, { tier: "general", alive: false, killedBy: "slot1", killedBySeat: 0 });
    [a.serial, b.serial] = [b.serial, a.serial];
    a.x = mmToU(1000); b.x = mmToU(2000);
    const reference = new RngStream(world.talismans!.rng.state);
    const expected = [drawTalisman("general", reference)!.talisman, drawTalisman("general", reference)!.talisman];
    step(world);
    expect(drops(world).map(event => [event.uid, event.talisman, event.x])).toEqual([[1, expected[0], 1], [2, expected[1], 2]]);
    expect(world.talismans!.rng.state).toBe(reference.state);
  });

  it.each(["flash", "perfect", "good", "ok", "sloppy"] as const)("adds clean-word pity at resolved casts: %s", quality => {
    const world = setup();
    world.phase = "wave";
    unlockSlot(world, 0, 3);
    emitCast(world, castOf(world, 3, { quality }));
    expect(world.talismans!.pityHalf).toBe(quality === "flash" || quality === "perfect" ? 2 : 0);
    expect(world.stats.castsResolved).toBe(1);
  });
});

describe("T2 boss thresholds", () => {
  it("drops at exact integer 66/33 percent once each, then uses zero draws in cleanup", () => {
    const world = setup();
    const boss = beastIn(world, { tier: "boss", hp: 100, hpMax: 100 });
    const reference = new RngStream(world.talismans!.rng.state);
    const hit = (amount: number) => damageBeast(world, boss, amount, "typed", { seat: 0, grade: "perfect", source: "slot1", scaled: true });
    hit(33); expect(drops(world)).toHaveLength(0);
    hit(1); expect(drops(world).map(event => event.tier)).toEqual(["spirit"]);
    reference.next(); expect(world.talismans!.rng.state).toBe(reference.state);
    hit(32); expect(drops(world)).toHaveLength(0);
    hit(1); expect(drops(world).map(event => event.tier)).toEqual(["heaven"]);
    reference.next();
    hit(33); step(world);
    expect(drops(world)).toHaveLength(0);
    expect(world.talismans!.rng.state).toBe(reference.state);
    expect(world.talismans!.bossDrops[boss.serial]).toBe(3);
  });

  it("drops spirit then heaven before lethal cleanup, and keys flags by serial rather than slot", () => {
    const world = setup();
    const boss = beastIn(world, { tier: "boss", hp: 101, hpMax: 101 });
    damageBeast(world, boss, 101, "typed", { seat: 0, grade: "perfect", source: "slot1", scaled: true });
    expect(drops(world).map(event => [event.uid, event.tier])).toEqual([[1, "spirit"], [2, "heaven"]]);
    expect(boss.freed).toBe(false);
    step(world);
    const next = beastIn(world, { tier: "boss", hp: 101, hpMax: 101 });
    expect(next.slot).toBe(boss.slot);
    damageBeast(world, next, 35, "typed", { seat: 0, grade: "perfect", source: "slot1", scaled: true });
    expect(drops(world).map(event => event.tier)).toEqual(["spirit"]);
  });
});

describe("T2 ground lifecycle", () => {
  it("clamps field corners and the frame/HUD without a hero-distance floor", () => {
    const world = setup();
    const hero = world.heroes![0]!;
    expect(clampToPlayfield(world, hero.x, hero.z)).toEqual(hero);
    for (const sign of [-1, 1]) {
      const at = clampToPlayfield(world, sign * 99999999, sign * 99999999);
      const rule = SURVIVAL.spawn, f = stage.field;
      expect(at.x).toBe(sign < 0 ? Math.max(mmToU(f.minXMm + 1000), hero.x - mmToU(20000 - rule.frameMarginMm)) : Math.min(mmToU(f.maxXMm - 1000), hero.x + mmToU(20000 - rule.frameMarginMm)));
      expect(at.z).toBe(sign < 0 ? Math.max(mmToU(f.minZMm + 1000), hero.z - mmToU(13000 - rule.frameMarginMm)) : Math.min(mmToU(f.maxZMm - 1000), hero.z + Math.min(mmToU(13000 - rule.frameMarginMm), mmToU(rule.hudSouthLimitMm))));
      dropTalisman(world, "cloudpiercer", sign * 99999999, sign * 99999999, "swarm");
      expect(world.talismans!.ground.at(-1)).toMatchObject(at);
      expect(drops(world)[0]).toMatchObject({ x: uToM(at.x), z: uToM(at.z) });
    }
    dropTalisman(world, "cloudpiercer", hero.x, hero.z, "swarm");
    expect(world.talismans!.ground.at(-1)).toMatchObject(hero);
  });

  it("replaces the oldest lowest tier, preserving array order and heaven", () => {
    const world = setup();
    dropTalisman(world, "swordfall-formation", 0, 0, "boss");
    dropTalisman(world, "cloudpiercer", 0, 0, "swarm");
    dropTalisman(world, "celestial-sword-rain", 0, 0, "boss");
    world.tick += 1;
    dropTalisman(world, "radiant-step", 0, 0, "swarm");
    expect(world.talismans!.ground.map(item => item.uid)).toEqual([1, 3, 4]);
    expect(world.events.drain().filter(event => event.type === "talisman-replaced")).toMatchObject([{ uid: 2 }]);
  });

  it("breaks same-age ties by lower uid and discards a new drop if all three are heaven", () => {
    const world = setup();
    for (let i = 0; i < 3; i += 1) dropTalisman(world, "cloudpiercer", 0, 0, "swarm");
    world.talismans!.ground.reverse();
    dropTalisman(world, "swordfall-formation", 0, 0, "elite");
    expect(world.talismans!.ground.map(item => item.uid)).toEqual([3, 2, 4]);
    world.talismans!.ground.length = 0;
    for (let i = 0; i < 3; i += 1) dropTalisman(world, "celestial-sword-rain", 0, 0, "boss");
    world.events.drain();
    addPity(world, 20);
    dropTalisman(world, "celestial-sword-rain", 0, 0, "general");
    expect(world.talismans!.ground.map(item => item.uid)).toEqual([5, 6, 7]);
    expect(world.events.drain().filter(event => event.type.startsWith("talisman-"))).toMatchObject([{ type: "talisman-drop", uid: 8 }, { type: "talisman-replaced", uid: 8 }]);
    expect(world.talismans!.pityHalf).toBe(20);
  });

  it("blinks during the final five seconds and expires at exactly 1800/2700 ticks in array order", () => {
    const world = setup();
    for (const id of ["cloudpiercer", "swordfall-formation", "celestial-sword-rain"] as const) dropTalisman(world, id, 0, 0, "boss");
    expect(world.talismans!.ground.map(item => [item.blinkFromTick, item.expiresTick])).toEqual([[1500, 1800], [1500, 1800], [2400, 2700]]);
    world.events.drain();
    world.tick = 1799; stepTalismans(world);
    expect(world.talismans!.ground).toHaveLength(3);
    world.tick = 1800; step(world);
    expect(world.events.drain().filter(event => event.type === "talisman-expire")).toMatchObject([{ uid: 1 }, { uid: 2 }]);
    world.seats[0]!.downUntil = 3000;
    world.tick = 2699; stepTalismans(world);
    expect(world.talismans!.ground).toHaveLength(1);
    world.tick = 2700; stepTalismans(world);
    expect(world.talismans!.ground).toHaveLength(0);
    expect(world.events.drain().filter(event => event.type === "talisman-expire")).toMatchObject([{ uid: 3 }]);
  });
});

describe("T2 local HP commands", () => {
  it("emits only on band transitions, with strict 40/25 percent thresholds and no new local fields", () => {
    const world = setup();
    const local = createLocal(0, stage, world.gPm, "survival");
    local.hpMax = 1000;
    const keys = Object.keys(local);
    for (const [hp, band] of [[400, 0], [399, 1], [250, 1], [249, 2], [250, 1], [400, 0]] as const) {
      local.hp = hp;
      const before = world.talismans!.hpBand[0];
      stepLocal(local, world, []);
      const commands = drainLocalCommands(local).filter(command => command.type === "hero-hp-band");
      expect(commands).toEqual(band === before ? [] : [{ type: "hero-hp-band", seat: 0, band }]);
      for (const command of commands) applyCommand(world, command);
      expect(world.talismans!.hpBand[0]).toBe(band);
      stepLocal(local, world, []);
      expect(drainLocalCommands(local).filter(command => command.type === "hero-hp-band")).toEqual([]);
    }
    expect(Object.keys(local)).toEqual(keys);
    expect(hashLocalHex(local)).toHaveLength(8);
  });

  it.each(["heart", "survival"] as const)("never emits or stores bands in legacy %s", mode => {
    const header = testHeader({ mode });
    const world = createWorld(stage, header.seed, header);
    const local = createLocal(0, stage, world.gPm, mode);
    local.hp = 1;
    stepLocal(local, world, []);
    expect(drainLocalCommands(local).some(command => command.type === "hero-hp-band")).toBe(false);
    applyCommand(world, { type: "hero-hp-band", seat: 0, band: 2 });
    addPity(world, 400);
    onTalismanKill(world, beastIn(world, { tier: "general" }));
    dropTalisman(world, "cloudpiercer", 0, 0, "swarm");
    stepTalismans(world);
    expect(Object.hasOwn(world, "talismans")).toBe(false);
    expect(drops(world)).toEqual([]);
  });
});

it("599 a pity talisman is consumed for its tier slot without producing a talisman attack", async () => {
  const { setup: realmSetup, result } = await import("./realm-fixture");
  const { onTalismanWord } = await import("../../src/sim/talismans");
  const w = realmSetup(); w.talismans!.pityHalf = 400;
  const b = beastIn(w, { tier: "small", killedBySeat: 0 }); onTalismanKill(w, b); b.alive = false;
  const item = w.talismans!.ground[0]!; item.x = 0; item.z = 0; const uid = item.uid;
  stepTalismans(w); onTalismanWord(w, 0, uid); step(w); step(w, [result(uid)]);
  expect(w.talismans!.pouch[0]).toEqual([]);
  const events = w.events.drain(); expect(events.some(e => e.type === "talisman-cast")).toBe(false);
  expect(events.filter(e => e.type === "slot-unlocked" || e.type === "slot-upgraded")).toHaveLength(1);
});
