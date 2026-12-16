// xa87: rebaseline after the approved 6 m -> 11 m radius in 0c5514c; see ../xa87-evidence.md.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import { balanceSummary, compareChoices, evaluate, matrix } from "../../scripts/balance/survival-gates";
import { matchRulesHash } from "../../src/app/app";
import { kiemSkill } from "../../src/content/data/school-kiem";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { SURVIVAL } from "../../src/content/rules";
import type { Grade, MatchMode, PointU, World } from "../../src/content/types";
import { createLocal } from "../../src/local/index";
import { scaleHit, wHpOf } from "../../src/sim/combat";
import { mulDiv } from "../../src/sim/fixed";
import { hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { groundPoint, resolveCast, stepSkills } from "../../src/sim/skills";
import { speciesDef } from "../../src/sim/targeting";
import { createWorld, stepMatch } from "../../src/sim/world";
import { testHeader } from "../local/fakes";
import { addBeast, advance, at, castOf, makeWorld, setTamNhan } from "./combat-fixture";

const ID = "nguyet-nhan-lien-hoan";
const options = { seed: 1, preset: "balanced", bot: "standard", policy: "stand" } as const;
function setup(mode: MatchMode) {
  const fx = makeWorld({ mode });
  fx.world.seats[0]!.loadout = { guard: "ward", tamPhap: "kiem-tam", slot4: ID };
  for (const hero of fx.world.heroes ?? []) { hero.x = 0; hero.z = 0; }
  setTamNhan(fx.world, false);
  return fx;
}
function fire(world: World, aim: PointU | null = at(0, -18), origin = at(0, 0), quality: Grade = "good") {
  expect(resolveCast(world, castOf(world, 4, { origin, aim, actionId: 561, quality }))).toBe(true);
  return world.skills.crescents![0]!;
}
const effect = (() => {
  const e = kiemSkill(4, "ward", ID).effect;
  if (e.kind !== "crescent-barrage") throw new Error("effect");
  return e;
})();
function victim(world: World, point: PointU) {
  const b = addBeast(world, "nham-vien");
  b.x = point.x; b.z = point.z; b.hp = b.hpMax = 100000;
  return b;
}
const angle = (a: PointU, b: PointU) => Math.atan2(b.z - a.z, b.x - a.x) * 180 / Math.PI;
const delta = (a: number, b: number) => ((a - b + 540) % 360) - 180;

describe("561 Crescent Barrage survival", () => {
  it.each(["heart", "survival"] as const)("scales regular and heavy hits only in %s", (mode) => {
    for (const index of [0, 5]) {
      const { world, of } = setup(mode);
      const state = fire(world);
      const blade = state.blades[index]!;
      state.blades.splice(0, state.blades.length, blade);
      const b = victim(world, at(0, -6));
      const pm = mode === "survival" ? SURVIVAL.skillDamagePm.crescent : 1000;
      const amount = scaleHit(world, 0, mulDiv(wHpOf(world, index === 0 ? effect.w100 : effect.heavyW100), pm, 1000), "good", "slot4", speciesDef(b.species).element);
      advance(world, 400, [stepSkills]);
      expect(of("hit").map(h => h.amount)).toEqual([amount]);
    }
  });

  it.each(["heart", "survival"] as const)("scales the cast and per-beast caps only in %s", (mode) => {
    const pm = mode === "survival" ? SURVIVAL.skillDamagePm.crescent : 1000;
    for (const count of [1, 4]) {
      const { world, of } = setup(mode);
      const beasts = Array.from({ length: count }, (_, i) => victim(world, at(0, -4 - i)));
      fire(world, at(0, -18), at(0, 0), "flash");
      advance(world, 400, [stepSkills]);
      const hits = of("hit");
      const beastCap = mulDiv(wHpOf(world, effect.beastCapW100), pm, 1000);
      const perBeast = beasts.map(b => hits.filter(h => h.beast.serial === b.serial).reduce((s, h) => s + h.amount, 0));
      if (count === 1) expect(perBeast).toEqual([beastCap]);
      else expect(perBeast.reduce((s, n) => s + n, 0)).toBe(mulDiv(wHpOf(world, effect.castCapW100), pm, 1000));
      expect(Math.max(...perBeast)).toBeLessThanOrEqual(beastCap);
    }
  });

  it("aims straight at the automatic cluster, keeping all approved relative angles", () => {
    const { world, of } = setup("survival");
    const origin = at(2, -1);
    for (let i = 0; i < 5; i += 1) victim(world, at(2 + i * 0.1, 5));
    victim(world, at(2, -4));
    const cluster = groundPoint(world, null, origin, effect.aimRangeMm * 60, effect.aimRadiusMm * 60)!;
    expect(cluster.z).toBeGreaterThan(origin.z);
    const state = fire(world, null, origin);
    const axis = of("skill-fx").find(e => e.stage === "crescent-charge")!;
    const axisAngle = angle(origin, at(axis.toX, axis.toZ));
    expect(delta(axisAngle, angle(origin, cluster))).toBeCloseTo(0, 6);
    for (const blade of state.blades) expect(delta(angle(at(0, 0), { x: blade.dirX1e6, z: blade.dirZ1e6 }), axisAngle)).toBeCloseTo(blade.angleMdeg / 1000, 3);
    expect(state.blades.map(b => b.angleMdeg)).toEqual([...effect.anglesMdeg]);
    expect(state.blades.map(b => b.launchTick)).toEqual([...effect.launchTicks]);
    expect(state.blades.map(b => b.widthMm)).toEqual([...Array(5).fill(25_000), 41_600]);
  });

  it("treats an out-of-field aim as automatic, but preserves a valid manual aim", () => {
    for (const aim of [at(100, 100), at(0, -6)]) {
      const { world, of } = setup("survival");
      victim(world, at(0, 6));
      fire(world, aim);
      const charge = of("skill-fx").find(e => e.stage === "crescent-charge")!;
      expect(angle(at(0, 0), at(charge.toX, charge.toZ))).toBeCloseTo(aim.x === 0 ? -90 : 90, 3);
    }
  });

  it("keeps the heart automatic axis and the no-target held cast unchanged", () => {
    const { world, of } = setup("heart");
    victim(world, at(0, 6));
    fire(world, null);
    expect(of("skill-fx").find(e => e.stage === "crescent-charge")).toMatchObject({ toX: 0, toZ: 6 });
    for (const mode of ["heart", "survival"] as const) {
      const empty = setup(mode).world;
      const before = hashWorldHex(empty);
      expect(resolveCast(empty, castOf(empty, 4, { actionId: 561, aim: null }))).toBe(false);
      expect(hashWorldHex(empty)).toBe(before);
      fire(empty); // A manual on-field aim still launches without beasts.
      const blade = empty.skills.crescents![0]!.blades[0]!;
      expect(angle(at(0, 0), { x: blade.dirX1e6, z: blade.dirZ1e6 })).toBeCloseTo(-98, 3);
    }
    const far = setup("survival").world;
    victim(far, at(0, 18.01));
    expect(resolveCast(far, castOf(far, 4, { actionId: 561, aim: null }))).toBe(false);
  });

  it("pins the 600-tick heart run with an actual w1 Crescent cast", () => {
    const header = testHeader({ loadout: { guard: "ward", tamPhap: "kiem-tam", slot4: ID }, deck: ["apple", "beacon", "cloud", "dream", "eagle", "flame", "grace", "heart"].map(text => ({ wordId: text, text, group: "known", mastery: 0, recalls: 0, assumed: true })) });
    const world = createWorld(stage, header.seed, header);
    const local = createLocal(0, stage, world.gPm);
    let crescents = 0;
    for (let i = 0; i < 600; i += 1) {
      if (i === 360) { fire(world, at(0, -6), { x: local.x, z: local.z }); crescents += 1; }
      const word = world.words.live.find(w => w.state === "typing") ?? world.words.live.find(w => w.state === "ready");
      stepMatch(world, local, i === 30 ? [{ type: "arrows", mask: 8 }] : i === 120 ? [{ type: "arrows", mask: 0 }] : [],
        i === 0 ? [{ type: "start" }] : i % 6 === 0 && word ? [{ type: "key", seat: 0, letter: word.text.charCodeAt(word.typed) - 97, ms: i * 17, origin: { x: local.x, z: local.z }, aim: null }] : []);
    }
    expect(crescents).toBe(1);
    expect([hashWorldHex(world), hashLocalHex(local), matchRulesHash(stage)]).toEqual(["e8935c1a", "c9b3348b", "c62a636f"]);
  });

  it("keeps the default bot loadout bytes and opts in to Crescent only when requested", () => {
    const before = JSON.parse(readFileSync(new URL("../../../../docs/codex-queue/560-gates.json", import.meta.url), "utf8"));
    const header = survivalHeader(options);
    const baseline = before.runs.find((r: typeof options) => r.seed === options.seed && r.preset === options.preset && r.bot === options.bot && r.policy === options.policy).header;
    // SURVIVAL's content hash changes with a new table entry; every other header byte stays fixed.
    expect(JSON.stringify({ ...header, rulesHash: baseline.rulesHash })).toBe(JSON.stringify(baseline));
    expect(survivalHeader({ ...options, slot4: ID }).loadout.slot4).toBe(ID);
    expect(header.loadout).toEqual({ guard: "ward", tamPhap: "kiem-tam" });
  });

  it("isolates both gate populations and rejects stronger win rates outside the CB10 band", () => {
    const baseline = JSON.parse(readFileSync(new URL("../../../../docs/codex-queue/560-gates.json", import.meta.url), "utf8"));
    const lac = baseline.runs;
    const moon = lac.map((r: import("../../scripts/balance/survival-bot").SurvivalRun) => ({ ...r, header: { ...r.header, loadout: { ...r.header.loadout, slot4: ID as typeof ID } } }));
    const mixed = [...lac, ...moon];
    expect(matrix(20, ID)).toHaveLength(200);
    expect(matrix(1, ID).every(o => o.slot4 === ID)).toBe(true);
    expect(matrix(1).every(o => !Object.hasOwn(o, "slot4"))).toBe(true);
    expect(evaluate(mixed)).toEqual(evaluate(lac));
    expect(evaluate(mixed, 20, ID)).toEqual(evaluate(lac));
    expect(balanceSummary(mixed, ID)).toEqual(balanceSummary(lac));
    expect(compareChoices(mixed).every(g => g.pass)).toBe(true);
    for (const r of moon) if (r.bot === "standard" && r.policy === "stand" && r.preset === "balanced") r.outcome = "victory";
    expect(compareChoices(mixed).find(g => g.id === "561 · CB10 không xấu hơn")?.pass).toBe(false);
    expect(compareChoices([]).every(g => !g.pass)).toBe(true);
  });
});
