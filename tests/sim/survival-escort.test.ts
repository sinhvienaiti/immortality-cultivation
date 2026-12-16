// xa87: rebaseline after the approved 6 m -> 11 m radius in 0c5514c; see ../xa87-evidence.md.
// S7: real escort mechanisms, formation removal, body collision and replay.
import { describe, expect, it } from "vitest";
import { matchRulesHash } from "../../src/app/app";
import { BEASTS, GENERALS } from "../../src/content/data/beasts";
import { BOSSES } from "../../src/content/data/boss";
import { CONSUMABLE_DEFS } from "../../src/content/data/consumables";
import { SHOP_ITEMS } from "../../src/content/data/economy";
import { ELITE_TRAITS } from "../../src/content/data/elites";
import { MECHANISM_DEFS } from "../../src/content/data/mechanisms";
import { SCHOOL_KIEM, TAM_PHAP } from "../../src/content/data/school-kiem";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { TELEGRAPHS } from "../../src/content/data/telegraphs";
import { RULES, SURVIVAL, contentHash, matchMode } from "../../src/content/rules";
import type { LocalInput, MechanismId, ReplayEntry, ReplayHeader, SimCommand, World } from "../../src/content/types";
import { createLocal, drainLocalEvents } from "../../src/local/index";
import { moveBody, resolveBody, startDash } from "../../src/local/player";
import { strikePlayer } from "../../src/local/zones";
import { slowFactorPm, stepBeasts } from "../../src/sim/beasts";
import { addSlow, bucketPm, tamNhanOn } from "../../src/sim/combat";
import { dist, mToU, mmToU } from "../../src/sim/fixed";
import { damageFormation, pillarOnSegment, stepFormation } from "../../src/sim/formation";
import { HASH_SKIP, LOCAL_HASH_SKIP, hashedFloats, hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { slotPoint, stepMechanisms } from "../../src/sim/mechanisms";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { dealCleanse, stepWords } from "../../src/sim/words";
import { applyCommand, createWorld, runLog, stepMatch } from "../../src/sim/world";
import { testHeader as localHeader } from "../local/fakes";
import { addBeast, advance, castOf, makeWorld, setTamNhan } from "./combat-fixture";

function escort() {
  const made = makeWorld({ mode: "survival", phase: "prep" });
  made.world.economy.wallets[0]!.linhSa = 5000;
  // Away from the heart, so heart-distance and hero-distance disagree.
  made.world.heroes![0]!.x = mToU(10);
  made.world.heroes![0]!.z = mToU(3); // Fixed spot (the survival start moved to the field centre on 24/11).
  return made;
}

function place(world: World, slot: number, mech: MechanismId): void {
  applyCommand(world, { type: "place", seat: 0, slot, mech });
}

function match(header: ReplayHeader = localHeader({ mode: "survival" })) {
  const world = createWorld(stage, header.seed, header);
  return { world, local: createLocal(0, stage, world.gPm, matchMode(header)) };
}

describe("survival escort mechanisms (S7)", () => {
  it("keeps six state slots but places three points 120 degrees apart, north first, following 5 m of walking", () => {
    const { world, local } = match();
    const before = [0, 1, 2].map((i) => slotPoint(world, i));
    const hero = { ...world.heroes![0]! };
    expect(world.mechanisms.slots).toHaveLength(6);
    expect(before[0]).toEqual({ x: hero.x, z: hero.z - mmToU(3500) });
    for (let i = 0; i < 3; i += 1) {
      const a = before[i]!;
      const b = before[(i + 1) % 3]!;
      const ra = dist(a.x, a.z, hero.x, hero.z);
      const rb = dist(b.x, b.z, hero.x, hero.z);
      expect(Math.abs(ra - mmToU(3500))).toBeLessThanOrEqual(mmToU(10));
      const dot = (a.x - hero.x) * (b.x - hero.x) + (a.z - hero.z) * (b.z - hero.z);
      expect(Math.acos(dot / (ra * rb)) * 180 / Math.PI).toBeCloseTo(120, 1);
    }
    expect(before[1]!.x).toBeGreaterThan(hero.x);
    expect(before[2]!.x).toBeLessThan(hero.x);
    for (let i = 0; i < 60; i += 1) {
      stepMatch(world, local, i === 0 ? [{ type: "arrows", mask: 8 }] : [], []);
      for (let slot = 0; slot < 3; slot += 1) {
        expect(slotPoint(world, slot)).toEqual({ x: before[slot]!.x + local.x - hero.x, z: before[slot]!.z });
      }
    }
    expect(local.x - hero.x).toBe(mToU(5));
  });

  it.each(["kiem-thung", "loi-phu-tru", "phong-an-vong"] as const)("places %s in every escort slot, rejecting 3–5 with slot", (mech) => {
    const { world, of } = escort();
    for (let slot = 0; slot < 6; slot += 1) place(world, slot, mech);
    expect(world.mechanisms.slots.map((s) => s.mech)).toEqual([mech, mech, mech, null, null, null]);
    expect(of("rejected").map((e) => e.reason)).toEqual(["slot", "slot", "slot"]);
    expect(of("mechanism").map((e) => ({ x: e.x, z: e.z }))).toEqual([0, 1, 2].map((i) => {
      const p = slotPoint(world, i);
      return { x: p.x / 60_000, z: p.z / 60_000 };
    }));
  });

  it("keeps prices, upgrades and same-break/older-break refunds", () => {
    const { world } = escort();
    place(world, 0, "loi-phu-tru");
    applyCommand(world, { type: "upgrade", seat: 0, slot: 0 });
    expect(world.economy.wallets[0]!.linhSa).toBe(5000 - 300 - 210);
    applyCommand(world, { type: "sell", seat: 0, slot: 0 });
    expect(world.economy.wallets[0]!.linhSa).toBe(5000);
    place(world, 1, "kiem-thung");
    world.shop.breakId += 1;
    applyCommand(world, { type: "sell", seat: 0, slot: 1 });
    expect(world.economy.wallets[0]!.linhSa).toBe(5000 - 45);
  });

  it("slows the hero's 3.5 m circle by 25 percent and pulses 0.05 W each second, skipping outside and flyers", () => {
    const { world, of } = escort();
    place(world, 0, "kiem-thung");
    const hero = world.heroes![0]!;
    const inside = addBeast(world, "phong-lang", { x: 11, z: 3 });
    const edge = addBeast(world, "phong-lang", { x: 13.5, z: 3 });
    const outside = addBeast(world, "phong-lang", { x: 13.51, z: 3 });
    const nearOldSlot = addBeast(world, "phong-lang", { x: -2.79, z: -30 });
    const crow = addBeast(world, "hoa-nha", { x: 11, z: 3, gate: "sky" });
    advance(world, 1, [stepMechanisms]);
    expect(slowFactorPm(world, inside)).toBe(750);
    expect(slowFactorPm(world, edge)).toBe(750);
    expect(slowFactorPm(world, outside)).toBe(1000);
    advance(world, 120, [stepMechanisms]);
    expect(inside.hpMax - inside.hp).toBe(15);
    expect(edge.hpMax - edge.hp).toBe(15);
    for (const b of [outside, nearOldSlot, crow]) expect(b.hp).toBe(b.hpMax);
    expect(of("mechanism").filter((e) => e.stage === "trigger").map((e) => e.tick)).toEqual([0, 60, 120]);
    expect(of("hit").every((e) => e.damageType === "physical" && e.amount === 5)).toBe(true);
    // The ring's centre follows the hero, independently of the visual stake slot.
    hero.x += mToU(5);
    advance(world, 2, [stepMechanisms]);
    expect(slowFactorPm(world, inside)).toBe(1000);
    expect(slowFactorPm(world, outside)).toBe(750);
  });

  it("two stakes keep one strongest slow while both retain their damage and upgrade scaling", () => {
    const { world } = escort();
    place(world, 0, "kiem-thung");
    place(world, 1, "kiem-thung");
    applyCommand(world, { type: "upgrade", seat: 0, slot: 1 });
    const beast = addBeast(world, "phong-lang", { x: 11, z: 3 });
    advance(world, 1, [stepMechanisms]);
    expect(beast.hpMax - beast.hp).toBe(5 + 7);
    expect(beast.slows).toHaveLength(1);
    expect(slowFactorPm(world, beast)).toBe(750);
  });

  it("chains the nearest three ground beasts to the hero in 7 m, every 4 seconds", () => {
    const { world, of } = escort();
    place(world, 0, "loi-phu-tru");
    const nearHeart = addBeast(world, "nham-vien", { x: 4, z: 3 });
    const first = addBeast(world, "nham-vien", { x: 11, z: 3 });
    const second = addBeast(world, "nham-vien", { x: 8, z: 3 });
    const third = addBeast(world, "nham-vien", { x: 10, z: 6 });
    const far = addBeast(world, "nham-vien", { x: 10, z: -5 });
    const crow = addBeast(world, "hoa-nha", { x: 10, z: 3, gate: "sky" });
    advance(world, 241, [stepMechanisms]);
    expect(of("hit").map((e) => e.beast.serial)).toEqual([first, second, third, first, second, third].map((b) => b.serial));
    for (const b of [first, second, third]) expect(b.hpMax - b.hp).toBe(46);
    for (const b of [nearHeart, far, crow]) expect(b.hp).toBe(b.hpMax);
    expect(of("mechanism").filter((e) => e.stage === "trigger").map((e) => e.tick)).toEqual([0, 240]);
  });

  it("includes the 7 m boundary and breaks equal-distance chain ties by serial", () => {
    const { world, of } = escort();
    place(world, 1, "loi-phu-tru");
    const first = addBeast(world, "nham-vien", { x: 13, z: 3 });
    const second = addBeast(world, "nham-vien", { x: 7, z: 3 });
    const boundary = addBeast(world, "nham-vien", { x: 17, z: 3 });
    const outside = addBeast(world, "nham-vien", { x: 17.01, z: 3 });
    advance(world, 1, [stepMechanisms]);
    expect(of("hit").map((e) => e.beast.serial)).toEqual([first.serial, second.serial, boundary.serial]);
    expect(outside.hp).toBe(outside.hpMax);
  });

  it("snares the highest W within the hero's 7 m for 3 s, posture minus 15, every 10 s", () => {
    const { world, of } = escort();
    place(world, 2, "phong-an-vong");
    const light = addBeast(world, "phong-lang", { x: 11, z: 3 });
    const heavy = addBeast(world, "nham-vien", { x: 17, z: 3, elite: "thiet-bi" });
    const outside = addBeast(world, "lang-dau-dan", { x: 10, z: -5 });
    const posture = heavy.posture!.value;
    world.tick = 600;
    advance(world, 1, [stepMechanisms]);
    expect(heavy.hardUntil).toBe(781);
    expect(heavy.posture!.value).toBe(posture - 15);
    expect(light.hardUntil).toBe(-1);
    expect(outside.hardUntil).toBe(-1);
    expect(world.mechanisms.slots[2]!.nextFire).toBe(1200);
    advance(world, 180, [stepBeasts, stepMechanisms]);
    expect(heavy.hardTicks).toBe(180);
    world.tick = 1200;
    stepMechanisms(world);
    expect(of("mechanism").filter((e) => e.stage === "trigger").map((e) => e.tick)).toEqual([600, 1200]);
  });

  it("breaks equal-W net ties by hero distance and then serial, and can pull down flyers", () => {
    const { world } = escort();
    place(world, 0, "phong-an-vong");
    const nearHeart = addBeast(world, "phong-lang", { x: 4, z: 3 });
    const first = addBeast(world, "phong-lang", { x: 12, z: 3 });
    const second = addBeast(world, "phong-lang", { x: 8, z: 3 });
    world.tick = 600;
    stepMechanisms(world);
    expect(first.hardUntil).toBe(781);
    expect(second.hardUntil).toBe(-1);
    expect(nearHeart.hardUntil).toBe(-1);
    for (const b of [nearHeart, first, second]) b.alive = false;
    const crow = addBeast(world, "hoa-nha", { x: 11, z: 3, gate: "sky" });
    world.tick = 1800;
    stepMechanisms(world);
    advance(world, 1, [stepBeasts]);
    expect(crow.y).toBe(0);
    expect(crow.hardTicks).toBe(1);
  });

  it("two upgraded nets never hard-control more than 35 percent of a beast's lifetime", () => {
    const { world } = escort();
    for (const slot of [0, 1]) {
      place(world, slot, "phong-an-vong");
      applyCommand(world, { type: "upgrade", seat: 0, slot });
      applyCommand(world, { type: "upgrade", seat: 0, slot });
    }
    const beast = addBeast(world, "phong-lang", { x: 11.4, z: 3 });
    for (let i = 0; i < 7200; i += 1) {
      advance(world, 1, [stepBeasts, stepMechanisms]);
      expect(beast.hardTicks * 100).toBeLessThanOrEqual(35 * (world.tick - beast.bornAt));
    }
    expect(beast.hardTicks).toBeGreaterThan(0);
    expect(beast.alive).toBe(true);
  });

  it("removes both positional and explicit barrier slows but keeps other slow sources", () => {
    const { world } = escort();
    const b = addBeast(world, "phong-lang", { x: 0, z: 0 });
    expect(slowFactorPm(world, b)).toBe(1000);
    addSlow(world, b, "barrier", 90);
    expect(slowFactorPm(world, b)).toBe(1000);
    addSlow(world, b, "kiem-thung", 25);
    expect(slowFactorPm(world, b)).toBe(750);
  });

  it("never damages or regrows the heart and never deals a cleanse word in survival", () => {
    const { world, of } = escort();
    world.phase = "wave";
    stepWords(world);
    world.formation.heart = 500;
    world.seats[0]!.lastResolvedTick = 0;
    const before = { ...world.formation };
    const wordsBefore = world.words.live.map((word) => ({ ...word }));
    expect(damageFormation(world, 10_000, "test")).toBe(0);
    expect(dealCleanse(world, 0, world.formation.nodes[0]!.id)).toBe(-1);
    advance(world, 241, [stepFormation]);
    expect(world.formation).toEqual(before);
    expect(world.stats.heartLost).toBe(0);
    expect(world.words.seats[0]!.cleanse).toBe(-1);
    expect(world.words.live).toEqual(wordsBefore);
    expect(of("formation")).toEqual([]);
  });

  it("always gives skills the base 8 percent even with the node dark, leaving other damage sources unchanged", () => {
    const { world, of } = escort();
    setTamNhan(world, false);
    expect(tamNhanOn(world)).toBe(true);
    expect(bucketPm(world, 0, "slot2")).toBe(80);
    expect(bucketPm(world, 0, "mechanism")).toBe(0);
    const beast = addBeast(world, "lang-dau-dan", { x: 14, z: 3 });
    beast.hp = beast.hpMax = 10_000;
    expect(resolveCast(world, castOf(world, 2, { origin: { ...world.heroes![0]! }, quality: "good" }))).toBe(true);
    advance(world, 100, [stepSkills]);
    const hits = of("hit").filter((e) => e.source === "slot2");
    // Ticket 560: 8 W × survival 1.5, then Công +8 %, with half-up rounding.
    expect(hits.map((e) => e.amount)).toEqual([1166]);
  });

  it("starts with no pillars and removes segment interception", () => {
    const { world } = escort();
    expect(world.formation.pillars).toEqual([]);
    const p = stage.field.pillars[0]!;
    expect(pillarOnSegment(world, { x: mmToU(p.at.xMm), z: mmToU(p.at.zMm) - mToU(3) },
      { x: mmToU(p.at.xMm), z: mmToU(p.at.zMm) + mToU(3) })).toBeNull();
  });

  it.each(["arrows", "path", "dash"] as const)("ignores pillars through %s movement while keeping field collision", (kind) => {
    const { world, local } = match();
    const p = stage.field.pillars[0]!;
    const x = mmToU(p.at.xMm), z = mmToU(p.at.zMm);
    local.x = x;
    local.z = z + mToU(3);
    if (kind === "arrows") local.arrows = 1;
    if (kind === "path") local.path.push({ x, z: z - mToU(3) });
    if (kind === "dash") {
      local.facingZ = -1000;
      startDash(local);
    }
    for (let tick = 0; tick < (kind === "dash" ? 18 : 72); tick += 1) {
      stepMatch(world, local, [], []);
    }
    expect(local.x).toBe(x);
    expect(local.z).toBeLessThan(z - mToU(1.9));
    moveBody(local, stage, mToU(1000), 0, true);
    expect(local.x).toBe(mmToU(stage.field.maxXMm - 400));
    const out = { x: 0, z: 0 };
    resolveBody(stage, x, z, out, true);
    expect(out).toEqual({ x, z });
    resolveBody(stage, x, z, out);
    expect(out).not.toEqual({ x, z });
  });

  it("passes ignorePillars through telegraphed knock-back in local zones", () => {
    const { world, local } = match();
    const p = stage.field.pillars[0]!;
    const x = p.at.xMm / 1000, z = p.at.zMm / 1000;
    local.x = mToU(x);
    local.z = mToU(z + 3);
    local.tick = 1;
    strikePlayer(local, world, [{ type: "telegraph", stage: "strike", id: 1, def: "thiet-giap-tru-ram", shape: "line",
      x: x - 2, z: z + 4, toX: x + 2, toZ: z + 4, reachM: 4, widthM: 4, strikeTick: 0, answers: [], source: null, tick: 0 }]);
    expect(local.x).toBe(mToU(x));
    expect(local.z).toBe(mToU(z));
    expect(local.hp).toBeLessThan(local.hpMax);
  });

  it("replays escort placement, moving slots and triggers with identical integer hashes", () => {
    const header = localHeader({ mode: "survival" });
    const { world, local } = match(header);
    const log: ReplayEntry[] = [];
    let triggers = 0;
    for (let tick = 0; tick < 2400; tick += 1) {
      const commands: SimCommand[] = tick === 0 ? [{ type: "place", seat: 0, slot: 0, mech: "kiem-thung" }]
        : tick === 1 ? [{ type: "start" }] : [];
      const inputs: LocalInput[] = tick === 600 ? [{ type: "arrows", mask: 8 }] : tick === 660 ? [{ type: "arrows", mask: 0 }] : [];
      stepMatch(world, local, inputs, commands, log);
      triggers += world.events.drain().filter((e) => e.type === "mechanism" && e.stage === "trigger").length;
      drainLocalEvents(local);
    }
    expect(triggers).toBeGreaterThan(0);
    const replay = runLog(header, log, world.tick);
    expect(hashWorldHex(replay.world)).toBe(hashWorldHex(world));
    expect(hashLocalHex(replay.local)).toBe(hashLocalHex(local));
    expect(replay.world.survival).toEqual(world.survival);
    expect(hashedFloats(world, HASH_SKIP)).toEqual([]);
    expect(hashedFloats(local, LOCAL_HASH_SKIP)).toEqual([]);
  });

  it.each([undefined, "heart"] as const)("preserves pre-S7 heart hashes over 600 ticks with a placed mechanism, mode %s", (mode) => {
    const { world, local } = match(localHeader(mode ? { mode } : {}));
    let built = 0;
    for (let tick = 0; tick < 600; tick += 1) {
      const commands: SimCommand[] = tick === 0 ? [{ type: "place", seat: 0, slot: 0, mech: "kiem-thung" }]
        : tick === 1 ? [{ type: "start" }] : [];
      stepMatch(world, local, [], commands);
      built += world.events.drain().filter((e) => e.type === "mechanism" && e.stage === "built").length;
      drainLocalEvents(local);
    }
    expect(built).toBe(1);
    expect(hashWorldHex(world)).toBe("094c8a41");
    expect(hashLocalHex(local)).toBe("2d5a4c76");
    expect("heroes" in world).toBe(false);
    expect("survival" in world).toBe(false);
    expect("survival" in local).toBe(false);
  });

  it("keeps the heart rules hash byte-for-byte equal to legacy content", () => {
    const legacy = [RULES, stage, BEASTS, GENERALS, ELITE_TRAITS, BOSSES, TELEGRAPHS, SCHOOL_KIEM, TAM_PHAP, MECHANISM_DEFS, CONSUMABLE_DEFS, SHOP_ITEMS];
    expect(matchRulesHash(stage)).toBe(contentHash(legacy));
    expect(matchRulesHash(stage, { mode: "heart" })).toBe(contentHash(legacy));
    expect(contentHash(legacy)).toBe("c62a636f");
    expect(SURVIVAL.escort.slots).toBe(3);
  });
});
