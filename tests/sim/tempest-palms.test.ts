import { describe, expect, it } from "vitest";
import { rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";
import { AGAIN, BLOWS, DROP, END, FIRST, HANG, HIT, HUSH, LATE, OPENS, PAIR, PRESS, STOP, WAVE } from "../../src/content/data/tempest-palms-clock";
import { TEMPEST_PALMS } from "../../src/content/data/tempest-palms";
import type { SkillSet } from "../../src/content/types";
import { stepSkills } from "../../src/sim/skills";
import { applyCommand, step } from "../../src/sim/world";
import { addBeast, advance, at, castOf, makeWorld } from "./combat-fixture";

const skills: SkillSet = ["nguyet-nhan-lien-hoan", "hoi-kiem-ho-than", "frost-lance", "van-phong-van"];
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

const { strikes } = TEMPEST_PALMS.effect;
function target(world: ReturnType<typeof cast>["world"], x: number, z: number) {
  const foe = addBeast(world, "nham-vien", { x, z });
  foe.hp = foe.hpMax = 1_000_000;
  return foe;
}

// Contact columns from gale4-plan, with the nine gale5-plan overrides applied.
// x, z, tick, projected palm length (pixels), yaw, heavy palm.
const rows = [
  [-7, -7, 116, 430, -.36, 1], [8, -6, 147, 430, .30, 1], [0, -10, 178, 430, -.28, 1],
  [-11.7, 0, 188, 412, -.08, 0], [1.6, -4.5, 197, 389, .06, 0], [-14, -12, 206, 386, -.37, 1],
  [7.3, -1.7, 216, 393, .34, 0], [-5.6, -3.9, 225, 397, -.4, 0], [9.7, -11.6, 234, 398, .5, 0],
  [-13.9, 0, 243, 410, -.29, 0], [13.6, 0, 252, 392, .42, 1], [-8.8, -12, 261, 393, -.3, 0],
  [3.1, -6.2, 271, 398, .21, 0], [-6.8, 0, 280, 404, -.07, 0], [12.9, -11.2, 289, 407, .46, 0],
  [-1.2, -12, 298, 394, -.5, 1], [9, 0, 307, 388, .36, 0], [-8.9, -9, 316, 390, -.17, 0],
  [5, -10, 326, 390, .26, 0], [-14, -3, 335, 403, -.45, 0], [13.4, -4.5, 344, 401, .5, 1],
] as const;

function palmLength(x: number, z: number, tick: number, px: number, yaw: number) {
  // In this interval the camera pitch is fixed and both ends of the rise have zero slope.
  const u = Math.max(0, Math.min(1, (tick - 176) / 50)), rise = u * u * (3 - 2 * u);
  const yEye = 46 + 4 * rise, zEye = 3 + 12.3 + .7 * rise;
  const scale = 540 / Math.tan((33 + .15 * rise) * Math.PI / 360);
  const pitch = -67 * Math.PI / 180, c = Math.cos(pitch), s = Math.sin(pitch);
  let size = 13;
  function project(l: number) {
    const dx = x + Math.sin(yaw) * l * size, dy = .25 + .08 * size - yEye, dz = z + Math.cos(yaw) * l * size - zEye;
    const k = scale / (s * dy - c * dz);
    return { x: k * dx, y: k * (c * dy + s * dz) };
  }
  for (let i = 0; i < 4; i++) {
    const tip = project(-.51), heel = project(.46);
    size *= px / Math.hypot(tip.x - heel.x, tip.y - heel.y);
  }
  return size;
}

describe("Thousand Tempest Palms", () => {
  it("reprojects all 21 palms at contact on the r6 court", () => {
    expect(BLOWS).toHaveLength(21);
    expect(TEMPEST_PALMS.effect).toMatchObject({ north: true, minMm: 10400, maxMm: 10400, clusterMm: 19500, releaseTick: 116, endTick: 855 });
    for (const [i, [x, z, tick, px, yaw, heavy]] of rows.entries()) {
      const size = palmLength(x, z, tick, px, yaw);
      expect(BLOWS[i]).toEqual({ x, z, tick, yaw, great: !!heavy, size: +size.toFixed(9) });
      expect(strikes[i]).toMatchObject({ tick, acrossMm: Math.round(x * 1300), alongMm: Math.round(-(z + 5) * 1300),
        radiusMm: Math.round(size * .58 * 1300), once: 1 + Math.floor(i / 7), w100: heavy ? 60 : 40, pushMm: heavy ? 1350 : 900 });
    }
  });

  it("holds the pair in the air, stops for three ticks, then presses on the real clock", () => {
    expect([FIRST, OPENS, HUSH, HANG, DROP, HIT, STOP, PAIR, LATE, AGAIN, WAVE, PRESS, END])
      .toEqual([116, 188, 354, 406, 434, 448, 3, 430, 21, 27, 470, 478, 855]);
    expect(PRESS).toBe(HIT + STOP + AGAIN);
    expect(strikes).toHaveLength(26);
    expect(strikes.every(b => !b.pullMm && b.tick <= 478)).toBe(true);
    expect(strikes.filter(b => b.great || b.pin)).toEqual(strikes.slice(21, 23));
    const spots = [-19110, 19110].map(acrossMm => ({ acrossMm, alongMm: 0, halfMm: 20540 }));
    for (const [i, { acrossMm }] of spots.entries()) {
      const disc = { acrossMm, alongMm: 0, radiusMm: 20540 };
      expect(strikes[21 + i]).toMatchObject({ ...disc, tick: 448, once: 4, w100: 120, great: true, pin: 478 });
      expect(strikes[24 + i]).toMatchObject({ ...disc, tick: 478, once: 5, w100: 40 });
    }
    expect(strikes[23]).toMatchObject({ tick: 470, once: 4, innerMm: 0, spots, radiusMm: 28600 - 20540, w100: 60 });
  });

  it("hits only once per seven palms and once per pair even where both hands overlap", () => {
    const { world, of } = cast(37);
    expect(of("skill-fx")[0]?.forge).toMatchObject({ stage: "forge-cast", toX: 0, toZ: -10400 });
    Object.assign(world.heroes![0]!, at(5, 3));
    const centre = target(world, 0, -10.4), miss = target(world, 0, -40);
    centre.tier = "general";
    advance(world, 856, [stepSkills]);
    expect(of("hit").map(e => [e.tick - 37, e.beast.serial])).toEqual([116, 225, 298, 448, 478].map(t => [t, centre.serial]));
    expect(miss.hp).toBe(miss.hpMax);
    expect(of("skill-fx").filter(e => e.stage === "forge-strike").map(e => e.tick - 37)).toEqual(strikes.map(b => b.tick));
    expect(of("skill-fx").at(-1)).toMatchObject({ tick: 892, stage: "forge-end" });
    expect(world.skills.forge).toHaveLength(0);
  });

  it("pushes away from each palm and misses one millimetre past its edge", () => {
    for (const b of strikes.slice(0, 21)) {
      const { world, of } = cast();
      world.tick = b.tick;
      const x = b.acrossMm / 1000, z = (-10400 - b.alongMm) / 1000;
      const left = target(world, x - .5, z), right = target(world, x + .5, z);
      const outside = target(world, x, z - (b.radiusMm + 1) / 1000);
      advance(world, 1, [stepSkills]);
      expect(of("hit")).toHaveLength(2);
      expect(outside.hp).toBe(outside.hpMax);
      expect(left).toMatchObject(at(x - .5 - b.pushMm / 1000, z));
      expect(right).toMatchObject(at(x + .5 + b.pushMm / 1000, z));
    }
  });

  it("counts the wave from either hand, sharing its hit with the slam but not the press", () => {
    for (const x of [-19.11, 19.11]) {
      const { world, of } = cast();
      world.tick = 448;
      const foes = [20.54, 20.541, 28.6, 28.601].map(r => target(world, x, -10.4 - r));
      advance(world, 31, [stepSkills]);
      expect(of("hit").map(e => [e.tick, e.beast.serial])).toEqual([
        [448, foes[0]!.serial], [470, foes[1]!.serial], [470, foes[2]!.serial], [478, foes[0]!.serial],
      ]);
      expect(foes[1]!.z).toBeLessThan(at(x, -30.941).z);
      expect(foes[3]!.hp).toBe(foes[3]!.hpMax);
    }
  });

  it("pins only eligible ordinary beasts during the thirty ticks between the two contacts", () => {
    const { world } = cast(1000);
    world.tick += 448;
    const ordinary = target(world, 0, -10.4), boss = target(world, 1, -10), general = target(world, -1, -10);
    const elite = addBeast(world, "nham-vien", { x: 0, z: -9, elite: "cuong" });
    boss.boss = true;
    general.tier = "general";
    for (const foe of [ordinary, boss, general, elite]) foe.bornAt = 0;
    const fresh = target(world, 0, -10.4);
    advance(world, 31, [stepSkills]);
    expect(ordinary.hardUntil).toBe(1478);
    for (const foe of [boss, general, elite, fresh]) expect(foe.hardUntil).toBeLessThanOrEqual(1448);
  });

  it("releases the pin and cancels the wave and press on defeat", () => {
    const { world, of } = cast();
    const foe = target(world, 0, -10.4);
    const previous = foe.hardUntil;
    world.tick = 448;
    advance(world, 1, [stepSkills]);
    expect(foe.hardUntil).toBe(478);
    step(world, [{ type: "down", seat: 0, origin: at(0, 0) }]);
    expect(world.phase).toBe("defeat");
    expect(foe.hardUntil).toBe(previous);
    expect(of("skill-fx").at(-1)?.forge).toMatchObject({ stage: "forge-end", cancelled: true });
    advance(world, END, [stepSkills]);
    expect(of("hit").filter(e => e.skill === "van-phong-van").map(e => e.tick)).toEqual([448]);
  });

  it("replays a real cast through the last landing with identical world and local hashes", () => {
    let landed = false;
    const run = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", arena: "open", skills,
      iceRain: "lotus", recordLog: true, maxTicks: 15_000 }, world => {
      landed = world.events.lastTick().some(e => e.type === "skill-fx" && e.skill === "van-phong-van" && e.forge?.stage === "forge-strike" && e.forge.k === strikes.length - 1);
      return landed;
    });
    expect(landed).toBe(true);
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  });
});
