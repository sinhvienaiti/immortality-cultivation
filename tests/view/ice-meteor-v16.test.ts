/** The game wears the approved slow lotus rain (lab v16s1) on the sim's own schedule: the contacts, snow from the first frame, small
 * lotuses as projectiles, the light count, reduced motion, older replays, and nothing left over. */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FROST_LANCE, LOTUS_RAIN } from "../../src/content/data/frost-lance";
import type { FrostChargeFx } from "../../src/content/types";
import { labPlan } from "../../src/lab/ice-meteor-v13";
import { Rand } from "../../src/view/skills/fxkit";
import { darkSeconds, gamePlan, IceMeteorV13Skill, type IceMeteorHost } from "../../src/view/skills/ice-meteor-v13";
import { bloom, hand } from "../../src/view/skills/ice-meteor-v13/lotus-rain";
import { FINISH } from "../../src/view/skills/ice-meteor-v13/meteor";
import { density } from "../../src/view/skills/ice-meteor-v13/snow";
import { FLIGHT, clocked, flown, paced } from "../../src/view/skills/ice-meteor-v13/tempo";
import { inside, labCamera, stubLoaders } from "./fixtures/ice-meteor-v13-harness";

let stub: ReturnType<typeof stubLoaders>;
beforeEach(() => { stub = stubLoaders(); });
afterEach(() => stub.restore());

/** The film's own cast on the sim's table. */
function film(castId = 0, castTick = 0): FrostChargeFx {
  const rng = new Rand(191); labPlan(rng); labPlan(rng);
  const at = new Map(labPlan(rng).map(s => [s.k, s])), place = (k: number) => ({ x: Math.round(at.get(k)!.x * 1000), z: Math.round(at.get(k)!.z * 1000) });
  return { stage: "frost-charge", castId, castTick, x: 0, z: 0, centreX: 0, centreZ: -9000, strikes: [
    ...LOTUS_RAIN.rain.map(([launch, flower, , , k]) => ({ k, launchTick: castTick + launch, hitTick: castTick + launch + LOTUS_RAIN.fallTicks, flower, ...place(k), radiusMm: 3100 })),
    { k: FINISH, launchTick: castTick + LOTUS_RAIN.finishLaunch, hitTick: castTick + LOTUS_RAIN.finishTick, flower: 0, ...place(FINISH), radiusMm: 16_000 }].sort((a, b) => a.k - b.k) };
}
function older(): FrostChargeFx {
  return { ...film(), strikes: labPlan(new Rand(7)).map(s => ({ k: s.k, launchTick: Math.round(s.start * 60), hitTick: Math.round(s.hit * 60), flower: s.flower, x: Math.round(s.x * 1000), z: Math.round(s.z * 1000), radiusMm: 3100 })) };
}
async function make(reduced = false) {
  const layer = new THREE.Group(), calls: unknown[][] = [], lamps: number[][] = [];
  const host: IceMeteorHost = { layer, hand: out => { out.set(0, 1.2, 0); }, slam: (...a) => { calls.push(["slam", ...a]); }, rumble: (...a) => { calls.push(["rumble", ...a]); }, punch: (...a) => { calls.push(["punch", ...a]); },
    darken: (...a) => { calls.push(["dark", ...a]); }, holdDark: level => { calls.push(["hold", level]); }, lamp: (i, _at, _c, power) => { lamps.push([i, power]); } };
  const skill = new IceMeteorV13Skill(host); await skill.ready; skill.setReduced(reduced); calls.length = 0;
  const camera = labCamera();
  const count = (name: string): number => { let n = 0; layer.traverse(o => { if (o.name.endsWith(name)) n += (o as THREE.InstancedMesh).count ?? 0; }); return n; };
  return { skill, layer, calls, camera, lamps, count, to: (tick: number, alpha = 0) => { skill.update(tick + 1, alpha, camera); } };
}
const lights = (o: THREE.Object3D): number => { let n = 0; o.traverse(c => { if ((c as THREE.Light).isLight) n += 1; }); return n; };

it("gives the first cast of a match the film's own flowers: seeds, sizes, order", () => {
  const rng = new Rand(191); labPlan(rng); labPlan(rng);
  const want = paced(labPlan(rng), 1.2, FINISH), mine = new Rand(191); for (let i = 0; i < 2 * 163; i += 1) mine.next();
  const plan = gamePlan(film(), mine);
  expect(plan.map(s => s.k)).toEqual(want.map(s => s.k));
  plan.forEach((s, i) => { for (const key of ["start", "hit", "seed", "size"] as const) expect(s[key], key + i).toBeCloseTo(want[i]![key], 9); });
});

it("lands its 41 blows on the sim's ticks and ends with it: 127 … 489, 564, gone at 741", async () => {
  const { skill, to, layer } = await make(), e = film(), landed = new Map<number, number>();
  skill.charge(e, undefined, labCamera());
  const drops = inside(skill.casts[0]!).drops;
  for (let tick = 0; tick < 741; tick += 1) {
    to(tick); expect(skill.live, "tick " + tick).toBe(1);
    drops.forEach((d, k) => { if (!landed.has(k) && skill.casts[0]!.time >= d.hit - 1e-9) landed.set(k, tick); });
  }
  expect([...landed].sort((a, b) => a[0] - b[0])).toEqual(e.strikes.map(s => [s.k, s.hitTick]));
  to(741); expect(skill.live).toBe(0);
  layer.traverseVisible(o => { expect((o as THREE.Mesh).isMesh ?? false, o.name).toBe(false); });
  skill.dispose(); expect(layer.children).toHaveLength(0);
});

// Reuse the identical full-motion run for the reduced-motion comparison.
let fullCounts: ReturnType<typeof sampleFull> | undefined;
async function sampleFull() {
  const { skill, to, count } = await make(), n: number[] = [], lotus: number[] = [];
  skill.charge(film());
  let sparkle = 0;
  for (let tick = 0; tick < 741; tick += 1) {
    to(tick);
    n[tick] = count("/snowfall");
    lotus[tick] = count("/small-lotus");
    if (tick === 420) sparkle = count("sparkle");
  }
  skill.dispose();
  return { n, lotus, sparkle };
}

it("snows from the start, thicker to the burst, and small lotuses fall instead of meteors", async () => {
  const { n, lotus } = await (fullCounts ??= sampleFull());
  expect(n[6]).toBeGreaterThan(20); expect(n[30]).toBeGreaterThan(200); expect(n[470]).toBeGreaterThan(n[60]! * 1.4);
  expect(Math.max(...n.slice(564, 610))).toBeGreaterThan(n[470]!); expect(Math.max(...n)).toBeLessThan(1900); expect(n[735]).toBeLessThan(n[640]! * .4);
  expect(Math.max(...lotus.slice(0, 60))).toBe(0); expect(Math.min(...lotus.slice(90, 480))).toBeGreaterThan(0);
  const c = { gather: 490 / 60, hit: 564 / 60, end: 741 / 60 };
  expect(density(0, c)).toBe(0); expect(density(.5, c)).toBeCloseTo(.30, 2);
});

it("keeps the snow in the frame when the camera follows the hero, without passing a kick on to it", async () => {
  const { skill, to, camera, layer } = await make(); skill.charge(film());
  for (let tick = 0; tick < 200; tick += 1) to(tick);
  const flakes = (): THREE.Vector3[] => { const out: THREE.Vector3[] = [], m = new THREE.Matrix4(); layer.updateMatrixWorld(true);
    layer.traverse(o => { const mesh = o as THREE.InstancedMesh; if (o.name.endsWith("/snowfall")) for (let i = 0; i < mesh.count; i += 1) { mesh.getMatrixAt(i, m); out.push(new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(mesh.matrixWorld).project(camera)); } }); return out; };
  // The hero walks 10 m; the camera goes with him.
  for (let tick = 200; tick < 320; tick += 1) { camera.position.x += 10 / 120; camera.updateMatrixWorld(true); to(tick); }
  for (let tick = 320; tick < 420; tick += 1) to(tick);
  const all = flakes(), side = (s: number) => all.filter(p => p.x * s > .5).length;
  expect(all.length).toBeGreaterThan(300); for (const p of all) expect(Math.max(Math.abs(p.x), Math.abs(p.y))).toBeLessThan(1.15);
  expect(side(1) / side(-1)).toBeGreaterThan(.7); expect(side(1) / side(-1)).toBeLessThan(1.4);
  skill.dispose();
});

it("adds no light to the scene and burns through the stage's lamps", async () => {
  const { skill, to, layer, lamps } = await make(); expect(lights(layer)).toBe(0);
  skill.charge(film(1)); for (let tick = 0; tick < 741; tick += 1) { if (tick === 454) skill.charge(film(2, 454)); to(tick); expect(lights(layer)).toBe(0); }
  expect(lamps.some(([, power]) => power! > 20)).toBe(true);
  skill.clear(); expect(lamps.slice(-2).every(([, power]) => power === 0)).toBe(true); skill.dispose();
});

it("shakes with the weight of each blow, darkens for the longer rain, and lifts the dark at the finish", async () => {
  const { skill, calls, to } = await make(), e = film(); skill.charge(e);
  expect(calls.splice(0)).toEqual([["dark", .2, darkSeconds(564 / 60)], ["hold", .45]]);
  expect(darkSeconds(494 / 60) * 60).toBeCloseTo(628, 9); expect(Math.round(darkSeconds(564 / 60) * 60)).toBe(717);
  const felt = e.strikes.filter(s => s.k !== FINISH).sort((a, b) => a.hitTick - b.hitTick).map(s => { calls.length = 0; skill.impact({ k: s.k, castId: 0 }); return calls[0]!; });
  felt.forEach((c, i) => expect(c, "strike " + i).toEqual(i % 4 === 0 ? ["slam", 0, 6.5, .16, .10] : ["rumble", 4.2 + (i % 4 === 2 ? 1.4 : 0), .075]));
  calls.length = 0; skill.impact({ k: FINISH, castId: 0 }); expect(calls).toEqual([["slam", 70, 18, .46, .37], ["punch", .046, .34]]);
  calls.length = 0; for (let tick = 0; tick < 564; tick += 1) to(tick); expect(calls.filter(c => c[0] === "hold")).toEqual([]);
  to(564); expect(calls.filter(c => c[0] === "hold")).toEqual([["hold", 0]]); skill.dispose();
});

describe("reduced motion", () => {
  it("keeps every contact, thins the snow and the stars, never darkens and stops the world once", async () => {
    const full = await (fullCounts ??= sampleFull()), calm = await make(true);
    calm.skill.charge(film());
    expect(calm.calls).toEqual([]);
    for (let tick = 0; tick <= 420; tick += 1) calm.to(tick);
    expect(calm.count("/snowfall")).toBeGreaterThan(50);
    expect(calm.count("/snowfall")).toBeLessThan(full.n[420]! * .6); expect(calm.count("sparkle")).toBeLessThan(full.sparkle);
    for (const s of film().strikes) calm.skill.impact({ k: s.k, castId: 0 });
    expect(calm.calls.filter(c => c[0] !== "hold")).toEqual([["slam", 70, 0]]);
    for (let tick = 421; tick <= 741; tick += 1) calm.to(tick);
    expect(calm.skill.live).toBe(0); calm.skill.dispose();
  });
});

it("wears the same look on an older replay's faster rain and ends with it", async () => {
  const { skill, to, count } = await make(); skill.charge(older());
  let seen = 0; for (let tick = 0; tick < 671; tick += 1) { to(tick); seen = Math.max(seen, count("/small-lotus")); }
  expect(seen).toBeGreaterThan(40); expect(skill.live).toBe(1); to(FROST_LANCE.effect.endTick); expect(skill.live).toBe(0); skill.dispose();
});

it("deals six shapes, never the same twice running, and flies them slow at first, at full speed into the ground", () => {
  const kinds = Array.from({ length: 40 }, (_, i) => hand(i)); expect(new Set(kinds).size).toBe(6);
  for (let i = 1; i < 40; i += 1) expect(kinds[i]).not.toBe(kinds[i - 1]);
  const sizes = kinds.map((_, i) => bloom(i, i * .7, undefined, true).size); expect(Math.min(...sizes)).toBeGreaterThanOrEqual(.75); expect(Math.max(...sizes)).toBeLessThanOrEqual(1.35);
  const flight = LOTUS_RAIN.fallTicks / 60; expect(flown(0, flight)).toBeCloseTo(0, 9); expect(flown(flight, flight)).toBeCloseTo(FLIGHT, 9);
  expect(flown(flight - .02, flight) - flown(flight - .1, flight)).toBeCloseTo(.08, 9); expect((flown(.3, flight) - flown(.1, flight)) / .2).toBeLessThan(1 / 1.2);
  expect(clocked(flown(.5, flight), flight)).toBeCloseTo(.5, 7);
});

it("raises no negative base to a power in any of the rain's shaders", async () => {
  const { skill, layer } = await make(), text = new Set<string>();
  layer.traverse(o => { const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined; if (m?.isShaderMaterial) { text.add(m.vertexShader); text.add(m.fragmentShader); } });
  expect(text.size).toBeGreaterThan(10);
  /** Bases that cannot be negative: clamped, or a sine wave lifted to 0 … 1. */
  const safe = /^(max\(|clamp\(|abs\(|pow\()/, bad: string[] = [];
  for (const source of text) for (const m of source.matchAll(/\bpow\(/g)) {
    const from = m.index + 4; let depth = 0, to = from;
    for (; to < source.length; to += 1) { const c = source[to]!; if (c === "(") depth += 1; else if (c === ")") depth -= 1; else if (c === "," && depth === 0) break; }
    const base = source.slice(from, to).trim(); if (!safe.test(base)) bad.push(base);
  }
  expect([...new Set(bad)]).toEqual([]);
  skill.dispose();
});
