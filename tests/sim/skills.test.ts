// Lane 4 skills.ts (canon §12.1, §23.3) on the real world: hit ticks, bands, line falloff, zone and ultimate caps,
// cooldowns, Kiếm Tâm, Tích Kiếm, ground aims, and resolveCast changing nothing when it answers false.
import { describe, expect, it } from "vitest";
import { SCHOOL_KIEM, TAM_PHAP, kiemSkill } from "../../src/content/data/school-kiem";
import { CHAN_NGUYEN, DASH, SLOT3_DASH_COOLDOWN_MS, SLOTS, SLOWS } from "../../src/content/rules";
import type { World } from "../../src/content/types";
import { applyAuto, stepAutoHits, wordDamage } from "../../src/sim/combat";
import { createPosture } from "../../src/sim/posture";
import { hashWorldHex } from "../../src/sim/hash";
import { resolveCast, stepSkills, tichKiemPmFor } from "../../src/sim/skills";
import { addBeast, advance, at, castOf, makeWorld, setTamNhan } from "./combat-fixture";

const slot1Ticks = (world: World, of: ReturnType<typeof makeWorld>["of"]) => of("hit").filter((hit) => hit.source === "slot1").map((hit) => hit.tick);

describe("the Kiếm table (data/school-kiem.ts) agrees with rules.ts", () => {
  it("cooldowns match SLOTS; thân pháp matches DASH; slows match SLOWS", () => {
    for (const slot of [1, 2, 4] as const) expect(kiemSkill(slot).cooldownMs).toBe(SLOTS[slot].cooldownMs);
    expect(kiemSkill(3, "ward").cooldownMs).toBe(SLOTS[3].cooldownMs);
    expect(kiemSkill(3, "dash").cooldownMs).toBe(SLOT3_DASH_COOLDOWN_MS);
    const dash = kiemSkill(3, "dash").effect;
    expect(dash).toMatchObject({ kind: "dash", distanceMm: DASH.distanceMm, unpushableMs: DASH.unpushableMs });
    expect(kiemSkill(4).effect).toMatchObject({ kind: "zone", slowPct: SLOWS.lacKiemPct });
    expect(SCHOOL_KIEM.filter((skill) => skill.slot === 3)).toHaveLength(2);
    expect(TAM_PHAP["kiem-tam"].kind).toBe("S");
    expect(TAM_PHAP["tich-kiem"].kind).toBe("R");
  });
});

describe("resolveCast with no target changes nothing and answers false (the Cast stays held)", () => {
  it("ô 1, ô 2, ô 4 without aim, ô 5, Ấn, Tẩy on an empty field", () => {
    const { world } = makeWorld();
    world.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full * 1000;
    const before = hashWorldHex(world);
    for (const slot of [1, 2, 4, 5] as const) expect(resolveCast(world, castOf(world, slot))).toBe(false);
    expect(resolveCast(world, castOf(world, "seal", { target: { slot: 0, serial: 99 } }))).toBe(false);
    expect(resolveCast(world, castOf(world, "cleanse", { node: "tam-nhan" }))).toBe(false);
    expect(hashWorldHex(world)).toBe(before);
    expect(world.seats[0]!.chanNguyenPm).toBe(CHAN_NGUYEN.full * 1000);
  });

  it("a beast out of range is no target (ô 1 12 m, ô 2 14 m from the Cast's origin)", () => {
    const { world } = makeWorld();
    addBeast(world, "phong-lang", { x: 0, z: -15 });
    const before = hashWorldHex(world);
    expect(resolveCast(world, castOf(world, 1))).toBe(false);
    expect(resolveCast(world, castOf(world, 2))).toBe(false);
    expect(hashWorldHex(world)).toBe(before);
    expect(resolveCast(world, castOf(world, 1, { origin: at(0, -5) }))).toBe(true);
  });

  it("nothing resolves while the seat is down", () => {
    const { world } = makeWorld();
    addBeast(world, "phong-lang");
    world.seats[0]!.downUntil = world.tick + 100;
    expect(resolveCast(world, castOf(world, 1))).toBe(false);
    expect(resolveCast(world, castOf(world, 3))).toBe(false);
  });
});

describe("cooldowns start on resolve (skills.seats[].cooldownUntil, read by words.ts)", () => {
  it("ô 2 6 s, ô 3 Hộ thân 15 s or thân pháp 8 s, ô 4 12 s, ô 1 and ô 5 none", () => {
    const { world } = makeWorld();
    addBeast(world, "nham-vien");
    world.tick = 100;
    const cd = world.skills.seats[0]!.cooldownUntil;
    expect(resolveCast(world, castOf(world, 2))).toBe(true);
    expect(cd[2]).toBe(100 + 360);
    expect(resolveCast(world, castOf(world, 3))).toBe(true);
    expect(cd[3]).toBe(100 + 900);
    expect(resolveCast(world, castOf(world, 4))).toBe(true);
    expect(cd[4]).toBe(100 + 720);
    expect(resolveCast(world, castOf(world, 1))).toBe(true);
    expect(cd[1]).toBe(100);
    const dash = makeWorld({ guard: "dash" }).world;
    dash.tick = 100;
    expect(resolveCast(dash, castOf(dash, 3))).toBe(true);
    expect(dash.skills.seats[0]!.cooldownUntil[3]).toBe(100 + 480);
    expect(dash.wards.list).toHaveLength(0);
  });
});

describe("ô 1 Sword Command line volley", () => {
  it("five swords launched together hit at +15…+19; two words cast together end at +38", () => {
    const { world, of } = makeWorld();
    setTamNhan(world, false);
    addBeast(world, "nham-vien");
    expect(resolveCast(world, castOf(world, 1))).toBe(true);
    expect(resolveCast(world, castOf(world, 1))).toBe(true);
    expect(world.skills.seats[0]!.bandEnd).toBe(38);
    advance(world, 63, [stepSkills]);
    expect(slot1Ticks(world, of)).toEqual([15, 16, 17, 18, 19, 34, 35, 36, 37, 38]);
    expect(world.skills.seats[0]!.bands).toBe(0);
  });

  it("holds the third band without mutation, then admits it when the first ends", () => {
    const { world } = makeWorld();
    addBeast(world, "nham-vien");
    expect(resolveCast(world, castOf(world, 1))).toBe(true);
    expect(resolveCast(world, castOf(world, 1))).toBe(true);
    const third = castOf(world, 1);
    const before = hashWorldHex(world);
    expect(resolveCast(world, third)).toBe(false);
    expect(hashWorldHex(world)).toBe(before);
    expect(world.skills.seats[0]!.bands).toBe(2);
    advance(world, 19, [stepSkills]);
    expect(world.skills.seats[0]!.bands).toBe(2);
    advance(world, 1, [stepSkills]);
    expect(world.skills.seats[0]!.bands).toBe(1);
    expect(resolveCast(world, third)).toBe(true);
    expect(world.skills.seats[0]!.bandEnd).toBe(57);
    advance(world, 62, [stepSkills]);
    expect(world.skills.seats[0]!.bands).toBe(0);
  });

  it("aims at the soft target in 12 m, else nearest to the heart; never retargets after Cast", () => {
    const { world } = makeWorld();
    setTamNhan(world, false);
    const near = addBeast(world, "nham-vien", { z: -4 });
    const soft = addBeast(world, "nham-vien", { x: 6, z: -8 });
    expect(resolveCast(world, castOf(world, 1))).toBe(true);
    expect(world.skills.strikes.every(s => s.target === null && s.to.x === 0 && s.to.z === at(0, -20).z)).toBe(true);
    advance(world, 32, [stepSkills]);
    expect(near.hpMax - near.hp).toBe(90);
    world.seats[0]!.softTarget = { slot: soft.slot, serial: soft.serial };
    expect(resolveCast(world, castOf(world, 1))).toBe(true);
    expect(world.skills.strikes.every(s => s.to.x === at(12, 0).x && s.to.z === at(0, -16).z)).toBe(true);
    world.seats[0]!.softTarget = { slot: near.slot, serial: near.serial };
    advance(world, 16, [stepSkills]);
    expect(soft.hpMax - soft.hp).toBe(18);
    expect(near.hpMax - near.hp).toBe(90);
  });

  it.each([
    { falloffPct: 8, floorPct: 50, shares: [18, 17, 15, 14, 12, 11] },
    { falloffPct: 12, floorPct: 40, shares: [18, 16, 14, 12, 9, 7] },
  ])("every sword hits all six beasts in line order: $falloffPct % falloff, $floorPct % floor", ({ falloffPct, floorPct, shares }) => {
    const effect = kiemSkill(1).effect;
    if (effect.kind !== "line-volley") throw new Error("line volley required");
    // Cover the original recipe (100/92/84/76/68/60 %) and its permitted CB3 tuning.
    const saved = { ...effect };
    Object.assign(effect, { falloffPct, floorPct });
    try {
      const { world, of } = makeWorld();
      setTamNhan(world, false);
      const line = [2, 4, 6, 8, 10, 13].map(z => addBeast(world, "nham-vien", { z: -z, elite: "thiet-bi" }));
      for (const beast of line) beast.hp = beast.hpMax = 10_000;
      const aside = addBeast(world, "nham-vien", { x: 1.26, z: -5 });
      const beyond = addBeast(world, "nham-vien", { z: -20.1 });
      const behind = addBeast(world, "nham-vien", { z: 1 });
      world.seats[0]!.softTarget = { slot: line[0]!.slot, serial: line[0]!.serial };
      const posture = line.map(b => b.posture?.value);
      expect(posture).toEqual([40, 40, 40, 40, 40, 40]);
      expect(resolveCast(world, castOf(world, 1, { quality: "ok" }))).toBe(true);
      expect(world.skills.strikes.every(s => s.posture === 0)).toBe(true);
      advance(world, 32, [stepSkills]);
      const hits = of("hit").filter(h => h.source === "slot1");
      expect(hits).toHaveLength(30);
      for (const tick of [15, 16, 17, 18, 19]) {
        expect(hits.filter(h => h.tick === tick).map(h => [h.beast.serial, h.amount])).toEqual(line.map((b, i) => [b.serial, shares[i]]));
      }
      expect(line.map(b => b.hpMax - b.hp)).toEqual(shares.map(d => d * 5));
      expect(line.every(b => b.alive)).toBe(true);
      // No skill posture: only the shared 1 Thế per whole W of typed damage applies.
      expect(line.map(b => b.posture?.value)).toEqual([39, 40, 40, 40, 40, 40]);
      expect([aside, beyond, behind].every(b => b.hp === b.hpMax)).toBe(true);
    } finally { Object.assign(effect, saved); }
  });

  it("one word on one beast equals wordDamage, including grade, element and bucket exactly once", () => {
    for (const quality of ["ok", "good", "flash"] as const) {
      const { world, of } = makeWorld({ tamPhap: "tich-kiem" });
      addBeast(world, "nham-vien");
      const total = wordDamage(world, 0, quality, "tho");
      expect(resolveCast(world, castOf(world, 1, { quality }))).toBe(true);
      advance(world, 32, [stepSkills]);
      expect(of("hit").filter(h => h.source === "slot1").reduce((n, h) => n + h.amount, 0)).toBe(total);
    }
  });

  it("one word over five beasts deals less than one 8 W Cloudpiercer cast", () => {
    const totals = [1, 2].map(slot => {
      const { world, of } = makeWorld();
      setTamNhan(world, false);
      for (const z of [2, 4, 6, 8, 10]) {
        const beast = addBeast(world, "nham-vien", { z: -z });
        beast.hp = beast.hpMax = 10_000;
      }
      expect(resolveCast(world, castOf(world, slot as 1 | 2, { quality: "ok" }))).toBe(true);
      advance(world, 73, [stepSkills]);
      return of("hit").reduce((sum, h) => sum + h.amount, 0);
    });
    expect(totals[0]).toBeLessThan(totals[1]!);
  });

  it("launches once even after launchTick, hashes that flag, and completes an empty band", () => {
    const { world, of } = makeWorld();
    const beast = addBeast(world, "nham-vien");
    expect(resolveCast(world, castOf(world, 1))).toBe(true);
    beast.alive = false;
    world.tick = 2; // No step ran at launchTick 0.
    const first = world.skills.strikes[0]!;
    const before = hashWorldHex(world);
    first.launched = true;
    expect(hashWorldHex(world)).not.toBe(before);
    first.launched = false;
    advance(world, 30, [stepSkills, stepSkills]);
    expect(of("skill-fx").filter(f => f.stage === "volley").map(f => [f.tick, f.count, f.x, f.z, f.toX, f.toZ])).toEqual([2, 2, 2, 3, 4].map(t => [t, 1, 0, 0, 0, -20]));
    expect(of("hit")).toHaveLength(0);
    expect(first.target).toBeNull();
    expect(world.skills.strikes).toHaveLength(0);
    expect(world.skills.seats[0]!.bands).toBe(0);
  });

  it("uses the victims' positions at each hit tick, with a frozen Cast origin and direction", () => {
    const { world, of } = makeWorld();
    setTamNhan(world, false);
    const target = addBeast(world, "nham-vien");
    const moving = addBeast(world, "nham-vien", { x: 2, z: -8 });
    const origin = { x: 0, z: 0 };
    const cast = castOf(world, 1, { origin });
    expect(resolveCast(world, cast)).toBe(true);
    origin.x = at(4, 0).x;
    advance(world, 16, [stepSkills]);
    expect(moving.hp).toBe(moving.hpMax);
    moving.x = 0;
    advance(world, 4, [stepSkills]);
    expect(of("hit").filter(h => h.tick === 19).map(h => h.beast.serial)).toEqual([target.serial, moving.serial]);
    expect(world.skills.strikes.every(s => s.at.x === 0 && s.to.x === 0 && s.target === null)).toBe(true);
  });

  it("Kiếm Tâm adds 1/3 of a flash word alongside the fifth sword, once per 3 s", () => {
    const { world, of } = makeWorld({ tamPhap: "kiem-tam" });
    setTamNhan(world, false);
    const durable = addBeast(world, "nham-vien");
    durable.hp = durable.hpMax = 10_000;
    expect(resolveCast(world, castOf(world, 1, { quality: "flash" }))).toBe(true);
    advance(world, 32, [stepSkills]);
    expect(of("hit").map(h => [h.tick, h.amount])).toEqual([[15, 25], [16, 25], [17, 25], [18, 25], [19, 25], [19, 42]]);
    expect(world.skills.seats[0]!.bands).toBe(0);
    expect(resolveCast(world, castOf(world, 1, { quality: "flash" }))).toBe(true);
    advance(world, 32, [stepSkills]);
    expect(of("hit").filter(h => h.source === "slot1")).toHaveLength(11);
    const r = makeWorld({ tamPhap: "tich-kiem" });
    addBeast(r.world, "nham-vien");
    expect(resolveCast(r.world, castOf(r.world, 1, { quality: "flash" }))).toBe(true);
    advance(r.world, 32, [stepSkills]);
    expect(r.of("hit").filter(h => h.source === "slot1")).toHaveLength(5);
  });
});

describe("ô 2 Nhất Tuyến Xuyên Vân", () => {
  it("+72: 8 W on the first beast (owner 23/11: stronger ô 2), −15 % each next, floor 40 %; Thế −20", () => {
    const { world, of } = makeWorld();
    setTamNhan(world, false);
    const line = [2, 4, 6, 8, 10, 12].map((m) => addBeast(world, "thiet-boi-lang-vuong", { z: -m }));
    const elite = addBeast(world, "nham-vien", { elite: "thiet-bi", x: 0.3, z: -13 });
    const aside = addBeast(world, "nham-vien", { x: 2, z: -5 });
    const t0 = world.tick;
    expect(resolveCast(world, castOf(world, 2, { quality: "good" }))).toBe(true);
    advance(world, 72, [stepSkills]);
    expect(of("skill-fx").filter(e => e.stage === "line").map(e => e.tick)).toEqual([t0]);
    expect(of("hit")).toHaveLength(0);
    advance(world, 1, [stepSkills]);
    expect(of("hit").every((hit) => hit.tick === t0 + 72)).toBe(true);
    expect(line.map(b => b.x)).toEqual([0, 0, 0, 0, 0, 0]);
    // P 720: 720, 612, 504, 396, 288, 288, then the elite at 288 (floor).
    expect(line.map((beast) => beast.hpMax - beast.hp)).toEqual([720, 612, 504, 396, 288, 288]);
    expect(elite.hpMax - elite.hp).toBe(288);
    // Thế −20 plus the shared 1 per whole W of typed damage (288 HP = 3 W).
    expect(elite.posture?.value).toBe(40 - 20 - 3);
    expect(aside.hp).toBe(aside.hpMax);
  });
});

describe("ô 4 Lạc Kiếm Trận", () => {
  it("opens immediately, a beat every 30 ticks for 5 s, slows 20 %, at most 16 W a cast over all beasts", () => {
    const { world, of } = makeWorld();
    setTamNhan(world, false);
    const many = Array.from({ length: 10 }, (_, k) => addBeast(world, "thiet-boi-lang-vuong", { x: (k % 5) * 0.5, z: -6 - Math.floor(k / 5) * 0.5 }));
    const t0 = world.tick;
    expect(resolveCast(world, castOf(world, 4, { quality: "good", aim: at(1, -6) }))).toBe(true);
    advance(world, 400, [stepSkills]);
    const hits = of("hit").filter((hit) => hit.source === "slot4");
    const dealt = hits.reduce((sum, hit) => sum + hit.amount, 0);
    // 16 W = 1 440 HP at K0; 0.60 W beats on 10 beasts: the cap binds before the zone closes.
    expect(dealt).toBe(1440);
    expect(hits[0]!.tick - t0).toBe(96);
    expect(new Set(hits.map((hit) => (hit.tick - t0 - 96) % 30))).toEqual(new Set([0]));
    expect(of("skill-fx").filter((fx) => fx.stage === "zone-open")[0]!.tick - t0).toBe(0);
    expect(of("skill-fx").filter((fx) => fx.stage === "zone-close")[0]!.tick - t0).toBe(384);
    expect(many.every((beast) => beast.alive)).toBe(true);
  });

  it("beats deal 0.60 W × M_q to each beast inside while under the cap; slows them while open", () => {
    const { world, of } = makeWorld();
    setTamNhan(world, false);
    const vuong = addBeast(world, "thiet-boi-lang-vuong", { z: -6 });
    expect(resolveCast(world, castOf(world, 4, { quality: "good" }))).toBe(true);
    advance(world, 97, [stepSkills]);
    expect(vuong.slows.some((slow) => slow.source === "lac-kiem-tran" && slow.pct === 20)).toBe(true);
    advance(world, 300, [stepSkills]);
    const hits = of("hit").filter((hit) => hit.source === "slot4");
    expect(hits).toHaveLength(11);
    expect(hits.slice(0, 10).every((hit) => hit.amount === 54)).toBe(true);
    expect(hits[10]!.amount).toBe(180);
  });

  it("the key's aim on the field places it with no beast; off the field it takes the densest cluster, none: held", () => {
    const { world } = makeWorld();
    expect(resolveCast(world, castOf(world, 4, { aim: at(5, -5) }))).toBe(true);
    expect(resolveCast(world, castOf(world, 4, { aim: at(50, -5) }))).toBe(false);
  });
});

describe("ô 5 Thiên Hà Kiếm Vũ", () => {
  it("needs a full Chân Nguyên and spends it; volleys +30/+75/+120; ≤ 2.5 W a beast", () => {
    const { world, of } = makeWorld();
    setTamNhan(world, false);
    const vuong = addBeast(world, "thiet-boi-lang-vuong", { z: -6 });
    expect(resolveCast(world, castOf(world, 5))).toBe(false);
    world.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full * 1000;
    const t0 = world.tick;
    expect(resolveCast(world, castOf(world, 5, { quality: "good" }))).toBe(true);
    expect(world.seats[0]!.chanNguyenPm).toBe(0);
    advance(world, 130, [stepSkills]);
    const hits = of("hit").filter((hit) => hit.source === "slot5");
    expect(hits.map((hit) => hit.tick - t0)).toEqual([30, 75, 120]);
    // One beast alone: 2.5 W = 225 HP, not the 10 W pool.
    expect(vuong.hpMax - vuong.hp).toBe(225);
  });

  it("10 W shared evenly over many beasts; Thế −40 over the three volleys", () => {
    const { world } = makeWorld();
    setTamNhan(world, false);
    const crowd = Array.from({ length: 8 }, (_, k) => addBeast(world, "thiet-boi-lang-vuong", { x: (k % 4) - 1.5, z: -6 - Math.floor(k / 4) }));
    const elite = addBeast(world, "nham-vien", { elite: "thiet-bi", z: -5 });
    world.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full * 1000;
    expect(resolveCast(world, castOf(world, 5, { quality: "good", aim: at(0, -6) }))).toBe(true);
    advance(world, 130, [stepSkills]);
    // 300 HP a volley over 9 beasts: 33 each (≤ 75), 99 over three volleys.
    for (const beast of crowd) expect(beast.hpMax - beast.hp).toBe(99);
    expect(elite.hpMax - elite.hp).toBe(99);
    expect(elite.posture?.value).toBe(40 - 40 - 0);
  });
});

describe("ô 3, Ấn, Tẩy", () => {
  it("Hộ thân makes a ward at the Cast's origin (r 2 m, 5 s, 3 blocks)", () => {
    const { world, of } = makeWorld();
    expect(resolveCast(world, castOf(world, 3, { origin: at(1, 2) }))).toBe(true);
    expect(world.wards.list).toEqual([{ id: 1, seat: 0, originU: at(1, 2), radiusU: at(2, 0).x, untilTick: world.tick + 300, charges: 3 }]);
    expect(of("ward")[0]).toMatchObject({ stage: "start", wardId: 1, charges: 3 });
  });

  it("an Ấn resolves while its beast lives (its Thế is cast.ts's)", () => {
    const { world } = makeWorld();
    const elite = addBeast(world, "phong-lang", { elite: "cuong" });
    expect(resolveCast(world, castOf(world, "seal", { target: { slot: elite.slot, serial: elite.serial } }))).toBe(true);
    elite.alive = false;
    expect(resolveCast(world, castOf(world, "seal", { target: { slot: elite.slot, serial: elite.serial } }))).toBe(false);
  });

  it("Tẩy resolves only on a captured (dark) node", () => {
    const { world } = makeWorld();
    expect(resolveCast(world, castOf(world, "cleanse", { node: "tam-nhan" }))).toBe(false);
    world.formation.nodes[0]!.on = false;
    expect(resolveCast(world, castOf(world, "cleanse", { node: "tam-nhan" }))).toBe(true);
    expect(world.formation.nodes[0]!.relightAt).toBe(world.tick + 60);
  });
});

describe("Tích Kiếm, đánh nền", () => {
  it("Tích Kiếm: −8 % in wave 1, +4 % a wave held, ≤ +24 %", () => {
    const { world } = makeWorld({ tamPhap: "tich-kiem" });
    expect(tichKiemPmFor(world)).toBe(-80);
    world.waves.endedThrough = 3;
    expect(tichKiemPmFor(world)).toBe(40);
    world.waves.endedThrough = 20;
    expect(tichKiemPmFor(world)).toBe(240);
    stepSkills(world);
    expect(world.skills.seats[0]!.tichKiemPm).toBe(240);
  });

  it("đánh nền: range from `origin`, the school's rate, not while down; lands +18 ticks later, 0.25 W physical (armour applies)", () => {
    const { world, of } = makeWorld();
    setTamNhan(world, false);
    const tru = addBeast(world, "thiet-giap-tru", { z: -5 });
    const far = addBeast(world, "phong-lang", { z: -11 });
    const auto = (beast: typeof tru, origin = at(0, 0)) => applyAuto(world, { type: "auto", seat: 0, beast: { slot: beast.slot, serial: beast.serial }, origin });
    const t0 = world.tick;
    auto(tru);
    auto(tru);
    expect(of("rejected").map((event) => event.reason)).toEqual(["cooldown"]);
    advance(world, 19, [stepAutoHits]);
    // 0.25 W = 23 HP; Thiết Giáp Trư G2 −55 %: 10.
    expect(of("hit").map((hit) => [hit.tick - t0, hit.amount, hit.damageType, hit.source])).toEqual([[18, 10, "physical", "auto"]]);
    world.tick = t0 + 72;
    auto(far);
    expect(of("rejected").map((event) => event.reason)).toEqual(["cooldown", "range"]);
    world.seats[0]!.downUntil = world.tick + 10;
    auto(tru);
    expect(of("rejected").map((event) => event.reason)).toEqual(["cooldown", "range", "down"]);
    world.seats[0]!.downUntil = -1;
    auto(far, at(0, -5));
    expect(world.skills.strikes).toHaveLength(1);
  });

  it("a target that died before the hit: 50 % to the nearest within 4 m", () => {
    const { world, of } = makeWorld();
    setTamNhan(world, false);
    const wolf = addBeast(world, "phong-lang", { z: -5 });
    const other = addBeast(world, "phong-lang", { x: 2, z: -5 });
    applyAuto(world, { type: "auto", seat: 0, beast: { slot: wolf.slot, serial: wolf.serial }, origin: at(0, 0) });
    wolf.alive = false;
    advance(world, 19, [stepAutoHits]);
    // 23 × 50 % = 11.5 → 12.
    expect(of("hit").map((hit) => [hit.beast.serial, hit.amount])).toEqual([[other.serial, 12]]);
    expect(createPosture(40).value).toBe(40);
  });
});
