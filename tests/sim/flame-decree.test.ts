import { describe, expect, it } from "vitest";
import { rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";
import { BLAST, BLOWS, BREAKS, BURST, END, LATE, LEFT, SINKS, STAY, WRITTEN, FRONT, PACE, strokes as table } from "../../src/content/data/flame-decree-clock";
import { FLAME_DECREE } from "../../src/content/data/flame-decree";
import type { SkillSet } from "../../src/content/types";
import { stepSkills } from "../../src/sim/skills";
import { applyCommand, step } from "../../src/sim/world";
import { addBeast, advance, at, castOf, makeWorld } from "./combat-fixture";

const skills: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "hoa-tu-quyet"];
function cast(start = 0, heroZ = 0) {
  const match = makeWorld({ mode: "survival", skills }), { world } = match;
  world.tick = start;
  Object.assign(world.heroes![0]!, at(0, heroZ));
  world.seats[0]!.chanNguyenPm = 100_000;
  world.casts.prepared[0] = castOf(world, 5);
  applyCommand(world, { type: "ultimate", seat: 0, origin: at(3, heroZ - 7), aim: at(9, heroZ + 3) });
  expect(world.casts.prepared[0]).toBeNull();
  return match;
}

// Independent r5 reference from fire-write-ink.ts. Only the tests project the painted control points.
const clamp = (x: number) => Math.min(1, Math.max(0, x));
type Row = readonly [x: number, y: number, half: number];
/** From where to where (px), half the width of the brush there (m): press, pull, turn, lift. */
const DRAWN: readonly (readonly Row[])[] = [
  // A heavy drop, squat, pressed hard at its foot.
  [[566, 322, 0.3], [604, 372, 1.1], [664, 452, 1.5], [722, 524, 1.4], [752, 572, 0.72], [760, 600, 0.12]],
  // Quick: pressed once and flicked towards the stem.
  [[1356, 262, 0.35], [1330, 306, 1.2], [1274, 390, 1.0], [1204, 470, 0.62], [1132, 534, 0.3], [1086, 566, 0.08]],
  // The stem and the long left leg.
  [[1018, 156, 0.35], [996, 194, 1.5], [974, 284, 1.1], [964, 394, 0.8], [938, 512, 0.98], [868, 636, 1.2], [752, 756, 1.32], [606, 852, 1.12], [466, 914, 0.6], [388, 934, 0.1]],
  // Starts thin off the stem, presses all its weight into the foot, lifts out to the right.
  [[968, 428, 0.3], [1004, 528, 0.72], [1080, 640, 0.98], [1186, 746, 1.3], [1310, 836, 1.95], [1410, 884, 1.85], [1520, 902, 0.8], [1606, 892, 0.1]],
];
const EYE = { y: 43.8316, z: 26.5016, sin: 0.819152, cos: 0.573576, fx: 2.256064, fy: 4.010781 };
const toCourt = (px: number, py: number): [number, number] => {
  const x = (px / 960 - 1) / EYE.fx,
    y = (1 - py / 540) / EYE.fy,
    dy = -EYE.sin + y * EYE.cos,
    dz = -EYE.cos - y * EYE.sin,
    t = -EYE.y / dy;
  return [x * t, EYE.z + dz * t];
};
interface Knot { x: number; z: number; w: number; u: number }
interface Stroke { knots: Knot[]; long: number }
const smooth = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const strokes: readonly Stroke[] = DRAWN.map((rows) => {
  const at = rows.map(([px, py, w]) => [...toCourt(px, py), w]),
    knots: Knot[] = [];
  let u = 0;
  for (let i = 0; i < at.length - 1; i++) {
    const a = at[Math.max(0, i - 1)]!, b = at[i]!, c = at[i + 1]!, d = at[Math.min(at.length - 1, i + 2)]!, n = 9;
    for (let j = i ? 1 : 0; j <= n; j++) {
      const [x, z, w] = [0, 1, 2].map((k) => smooth(a[k]!, b[k]!, c[k]!, d[k]!, j / n)) as [number, number, number], last = knots[knots.length - 1];
      if (last) u += Math.hypot(x - last.x, z - last.z);
      knots.push({ x, z, w: Math.max(0.06, w), u });
    }
  }
  return { knots, long: u };
});
/** A place on stroke `i`, `u` metres along: its middle, half width, the way it goes. */
const onStroke = (i: number, u: number, out = { x: 0, z: 0, w: 0, dx: 0, dz: 0 }) => {
  const { knots } = strokes[i]!;
  let k = 1;
  while (k < knots.length - 1 && knots[k]!.u < u) k++;
  const a = knots[k - 1]!, b = knots[k]!, t = clamp((u - a.u) / (b.u - a.u)), l = b.u - a.u;
  out.x = a.x + (b.x - a.x) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.w = a.w + (b.w - a.w) * t;
  out.dx = (b.x - a.x) / l;
  out.dz = (b.z - a.z) / l;
  return out;
};

const pace = (x: number) => clamp(x) ** 1.45;
const passes = (i: number, u: number) => {
  const b = BLOWS[i]!;
  return b.cut + b.takes * clamp((u + b.lead) / (b.lead + strokes[i]!.long + b.past)) ** (1 / 1.45);
};
const outAt = (tick: number) => tick < BLAST ? 0 : 24 * (1 - Math.exp(-(tick - BLAST) / 24));

const { strikes } = FLAME_DECREE.effect;
function target(world: ReturnType<typeof cast>["world"], x: number, z: number) {
  const foe = addBeast(world, "nham-vien", { x, z });
  foe.hp = foe.hpMax = 1_000_000;
  return foe;
}

describe("Flame Decree", () => {
  it("keeps the r5 clock in ticks, including the extra hold after the last wave", () => {
    expect(FLAME_DECREE.effect).toMatchObject({ north: true, minMm: 9100, maxMm: 9100, clusterMm: 19500, releaseTick: 70, endTick: 640 });
    expect([LATE, STAY, WRITTEN, SINKS, BREAKS, BLAST, END]).toEqual([68, 80, 220, 265, 292, 345, 640]);
    expect(LEFT).toEqual([[470, 34], [488, 36], [508, 40], [530, 44]]);
    expect(BLOWS.map(b => [b.cut, b.takes, b.lead, b.past])).toEqual([[70, 10, 3.2, 4.2], [107, 9, 3, 3.6], [145, 13, 4, 4.4], [200, 13, 3.4, 4.4]]);
    expect(BURST.map(b => [b.at, b.run])).toEqual([[292, 1.6], [302, 1.9], [313, 2.8], [330, 2.5]]);
    expect([PACE, FRONT.reach, FRONT.decayTicks]).toEqual([1.45, 24, 24]);
    for (const wave of strikes.slice(-3)) {
      const middle = (wave.innerMm! + wave.radiusMm) / 2600;
      expect(Math.abs(outAt(wave.tick) - middle)).toBeLessThan(.5);
    }
    expect(strikes).toHaveLength(97);
    expect(strikes.map(b => b.tick)).toEqual(strikes.map(b => b.tick).sort((a, b) => a - b));
    expect(strikes.every(b => !b.pullMm && b.pushMm > 0 && !!b.great === (b.once === 8))).toBe(true);
    expect(strikes.slice(-3).map(b => [b.tick, b.innerMm, b.radiusMm, b.w100])).toEqual([
      [349, 0, 10400, 60], [361, 10400, 19500, 60], [380, 19500, 28600, 60],
    ]);
  });

  it("matches every painted centre, half width, tangent and time of passage", () => {
    const mm = (v: number) => Math.round(1300 * v);
    const spots = [];
    for (const [i, { long }] of strokes.entries()) {
      const row = table[i]!, n = row.length - 1, b = BLOWS[i]!, burst = BURST[i]!;
      expect(long / n).toBeGreaterThanOrEqual(1.5);
      expect(long / n).toBeLessThanOrEqual(2);
      const cuts = strikes.filter(s => s.once === i + 1), bursts = strikes.filter(s => s.once === i + 5);
      for (let j = 0; j <= n; j++) {
        const u = j * long / n, { x, z, w, dx, dz } = onStroke(i, u);
        const tangent = { dx: Math.round(dx * 1e6), dz: Math.round(dz * 1e6) };
        const time = passes(i, u);
        expect(row[j]).toEqual([...[u, x, z, w].map(v => +v.toFixed(7)), tangent.dx, tangent.dz, Math.round(time)]);
        const position = { acrossMm: mm(x), alongMm: mm(-(z + 4)) };
        spots.push({ ...position, halfMm: mm(w) });
        const ratio = (u + b.lead) / (b.lead + long + b.past);
        expect(pace((time - b.cut) / b.takes)).toBeCloseTo(ratio, 7);
        expect(cuts[j]).toMatchObject({ ...position, aside: tangent, tick: Math.round(time),
          radiusMm: mm(w + [1.2, 1, 1.3, 1.7][i]!), w100: i === 3 ? 110 : 60 });
        expect(bursts[j]).toMatchObject({ ...position, aside: tangent, tick: Math.round(burst.at + u / burst.run),
          radiusMm: mm(w + [3.6, 2.1, 3, 4.4][i]!), w100: 110 });
      }
    }
    for (const band of strikes.slice(-3)) expect(band.spots).toEqual(spots);
  });

  it.each([
    [-9.770, -12.877, 75, 293], [8.986, -13.336, 112, 305],
    [2.127, -26.537, 148, 313], [6.627, -1.962, 207, 332],
  ])("cuts (%s, %s) once, erupts once and still catches it in the wave", (x, z, cut, burst) => {
    const start = 37, { world, of } = cast(start);
    expect(of("skill-fx")[0]?.forge).toMatchObject({ stage: "forge-cast", x: 0, z: 0, toX: 0, toZ: -9100 });
    Object.assign(world.heroes![0]!, at(5, 3));
    const foe = target(world, x, z);
    foe.tier = "general";
    advance(world, 641, [stepSkills]);
    expect(foe).toMatchObject(at(x, z));
    expect(of("hit").map(e => e.tick - start)).toEqual([cut, burst, 349]);
    expect(of("skill-fx").at(-1)).toMatchObject({ tick: start + 640, stage: "forge-end" });
    expect(world.skills.forge).toHaveLength(0);
  });

  it("misses the gap between the legs and keeps separate hits where strokes cross", () => {
    const { world, of } = cast();
    const gap = target(world, 0, 4), joint = target(world, 0, -6);
    joint.tier = "general";
    advance(world, 349, [stepSkills]);
    expect(gap.hp).toBe(gap.hpMax);
    expect(of("hit").map(e => e.tick)).toEqual([153, 206, 318, 331]);
  });

  it("pushes normal to the brush, breaking a centre tie by serial parity", () => {
    const { world } = cast(), first = strikes[0]!, { dx, dz } = first.aside!;
    const x = first.acrossMm / 1000, z = (-9100 - first.alongMm) / 1000;
    const foes = [-.4, .4, 0, 0].map(offset => target(world, x + offset, z));
    const boss = target(world, x, z);
    boss.boss = true;
    advance(world, 74, [stepSkills]);
    expect(boss).toMatchObject(at(x, z));
    for (const [i, foe] of foes.entries()) {
      const before = at(x + ([-.4, .4, 0, 0][i]!), z);
      const side = i < 2 ? (i === 0 ? 1 : -1) : foe.serial % 2 === 0 ? 1 : -1;
      expect(foe.x - before.x).toBeCloseTo(-side * dz * .09, 0);
      expect(foe.z - before.z).toBeCloseTo(side * dx * .09, 0);
    }
  });

  it("measures from the glyph edge, pushes from its centre and never double-hits across bands", () => {
    // Keep all four targets inside the arena (south wall at +8 m).
    const { world, of } = cast(0, -30);
    world.tick = 349;
    const foes = [8, 14, 22, 35].map(z => target(world, 0, z - 30));
    advance(world, 32, [stepSkills]);
    expect(of("hit").map(e => [e.tick, e.beast.serial])).toEqual([349, 361, 380].map((t, i) => [t, foes[i]!.serial]));
    expect(foes[0]).toMatchObject(at(0, -20.5));
    expect(foes[3]!.hp).toBe(foes[3]!.hpMax);
  });

  it("excludes every inner disc even for a late arrival that never met the previous band", () => {
    const { world, of } = cast();
    world.tick = 361;
    const inside = target(world, 0, 8);
    advance(world, 20, [stepSkills]);
    expect(inside.hp).toBe(inside.hpMax);
    expect(of("hit")).toHaveLength(0);
  });

  it("cancels pending samples, eruptions and waves during a cut", () => {
    const { world, of } = cast();
    advance(world, 76, [stepSkills]);
    step(world, [{ type: "down", seat: 0, origin: at(0, 0) }]);
    expect(world.phase).toBe("defeat");
    expect(of("skill-fx").at(-1)?.forge).toMatchObject({ stage: "forge-end", cancelled: true });
    const late = target(world, 10, -14);
    advance(world, 640, [stepSkills]);
    expect(late.hp).toBe(late.hpMax);
    // The defeat step resolves its own tick before cancelling the cast.
    expect(of("skill-fx").filter(e => e.stage === "forge-strike").map(e => e.tick)).toEqual([73, 74, 75, 76]);
  });

  it("replays a real cast through the last landing with identical world and local hashes", () => {
    let landed = false;
    const run = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", arena: "open", skills,
      iceRain: "lotus", recordLog: true, maxTicks: 15_000 }, world => {
      landed = world.events.lastTick().some(e => e.type === "skill-fx" && e.skill === "hoa-tu-quyet" && e.forge?.stage === "forge-strike" && e.forge.k === strikes.length - 1);
      return landed;
    });
    expect(landed).toBe(true);
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  });
});
