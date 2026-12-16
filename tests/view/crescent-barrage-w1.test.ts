import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { kiemSkill } from "../../src/content/data/school-kiem";
import type { BeastRef, SimEvent, World } from "../../src/content/types";
import { crescentReach, crescentSagU } from "../../src/sim/crescent-barrage";
import { mToU, uToM } from "../../src/sim/fixed";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { CRESCENT_W1_ART, CRESCENT_W1_LIFE_S, CrescentBarrageW1, type CrescentW1Host } from "../../src/view/skills/crescent-barrage-w1";
import { FAN_DEG, finalRun, giantSpan, sag, span, travel } from "../../src/view/skills/crescent-w1-parts";
import { advance, at, castOf, makeWorld } from "../sim/combat-fixture";

type Fx = Extract<SimEvent, { type: "skill-fx" }>;
const SKILL = "nguyet-nhan-lien-hoan";
const effect = kiemSkill(4, "ward", SKILL).effect;
if (effect.kind !== "crescent-barrage") throw new Error("effect");

async function makeView(over: Partial<CrescentW1Host> = {}) {
  const camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400);
  camera.position.set(0, 61.6, 43.1); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
  const slams: [number, number, number][] = [], loaded: string[] = [];
  const host: CrescentW1Host = { layer: new THREE.Group(), camera, time: 0, reduced: () => false,
    hand: (_s, out) => { out.set(.4, 1.2, -.3); }, feet: (_s, out) => { out.set(0, 0, 0); }, light: () => {}, slam: (s, ms, px) => { slams.push([s, ms, px]); }, ...over };
  const view = new CrescentBarrageW1(host, async url => { loaded.push(url); const t = new THREE.Texture(); t.image = { width: 64, height: 64 }; return t; });
  await view.ready;
  return { view, host, slams, loaded };
}

/** A real cast of the sim, its events and nothing else. */
function simCast(dx: number, dz: number, ticks = 400, act?: (w: World, tick: number) => void): Fx[] {
  const { world, of } = makeWorld();
  world.seats[0]!.loadout = { ...world.seats[0]!.loadout, slot4: SKILL };
  expect(resolveCast(world, castOf(world, 4, { origin: at(0, -8), aim: at(dx, dz - 8), actionId: 530 }))).toBe(true);
  if (act) for (let k = 0; k < ticks; k += 1) { act(world, k); advance(world, 1, [stepSkills]); } else advance(world, ticks, [stepSkills]);
  return of("skill-fx").filter(e => e.skill === SKILL);
}
const roots = (host: CrescentW1Host) => host.layer.children as THREE.Group[];
const shown = (o: THREE.Object3D): number => { let n = 0; o.traverseVisible(m => { if ((m as THREE.Mesh).isMesh) n += 1; }); return n; };
const named = (root: THREE.Object3D, name: string) => root.getObjectByName("crescent-w1-" + name) as THREE.InstancedMesh;

describe("Crescent Barrage w1 view", () => {
  it("loads each image once, all from its own folder, and shows nothing until a cast", async () => {
    const { view, host, loaded } = await makeView();
    expect(new Set(loaded).size).toBe(Object.keys(CRESCENT_W1_ART).length);
    expect(loaded.every(u => /^\/assets\/immortality-cultivation\/fx\/crescent-w1\/[\w.-]+\.webp$/.test(u))).toBe(true);
    expect(roots(host)).toHaveLength(2);
    expect(shown(host.layer)).toBe(0);
    view.dispose();
    expect(host.layer.children).toHaveLength(0);
  });

  it("draws the edge on the sim's edge in eight cast directions, every sweep", async () => {
    const { view, host } = await makeView();
    for (let k = 0; k < 8; k += 1) {
      const a = k * Math.PI / 4, events = simCast(12 * Math.sin(a), -12 * Math.cos(a));
      const cast = events[0]!, t0 = cast.crescent!.castTick;
      let cursor = 0, checked = 0;
      for (let tick = t0; tick < t0 + 400; tick += 1) {
        host.time = tick / 60;
        while (cursor < events.length && events[cursor]!.tick <= tick) view.onEvent(events[cursor++]!);
        view.update();
        const root = roots(host).find(r => r.visible)!;
        for (const e of events) {
          if (e.stage !== "crescent-launch") continue;
          const c = e.crescent!, age = tick - e.tick;
          if (age !== 5 && age !== 40) continue;
          const reach = crescentReach(effect, c.shot === 5, c.sizePm, age);
          const body = root.children[c.shot]!.children[0] as THREE.Mesh;
          // Apex and right horn of the drawn blade against the sim's integers, metres on the ground.
          for (const x of [0, .45]) {
            const p = body.localToWorld(new THREE.Vector3(x, 0, sag(2 * x)));
            const across = Math.round(x * reach.widthU), along = reach.apexU - crescentSagU(reach.widthU, across);
            const dx = c.dirX1e6 / 1e6, dz = c.dirZ1e6 / 1e6;
            const want = { x: e.x + uToM(along) * dx - uToM(across) * dz, z: e.z + uToM(along) * dz + uToM(across) * dx };
            expect(Math.hypot(p.x - want.x, p.z - want.z)).toBeLessThan(.06);
            checked += 1;
          }
        }
      }
      expect(checked).toBe(24);
      view.clear();
    }
    view.dispose();
  }, 30_000);

  it("keeps the lab's curves: widths, runs and headings the sim was given", () => {
    expect(FAN_DEG.map(d => d * 1000)).toEqual(effect.anglesMdeg);
    expect(span(1)).toBeCloseTo(effect.widthMm / 1000, 6);
    expect(giantSpan(1)).toBeCloseTo(effect.heavyWidthMm / 1000, 6);
    expect(travel(1)).toBeCloseTo(25.3, 6);
    expect(finalRun(1)).toBeCloseTo(37.68, 6);
  });

  it("scales the whole picture with sizePm, and both camera-facing offsets with it", async () => {
    const { view, host } = await makeView();
    const [charge] = simCast(0, -12, 1);
    view.onEvent({ ...charge!, crescent: { ...charge!.crescent!, sizePm: 667 } });
    const root = roots(host).find(r => r.visible)!, units: number[] = [];
    expect(root.scale.x).toBeCloseTo(.667, 6);
    root.traverse(o => { const u = ((o as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms?.unit; if (u) units.push(u.value); });
    expect(units).toEqual([.667, .667]);
    view.dispose();
  });

  it("answers hits only from crescent-hit: sparks, up to four cracks a sweep, one stop and shake a sweep", async () => {
    const { view, host, slams } = await makeView({ locate: (_r: BeastRef, out) => { out.y = 1; return true; } });
    const events = simCast(0, -12);
    const t0 = events[0]!.crescent!.castTick, launch = events.find(e => e.stage === "crescent-launch")!;
    const hits: Fx[] = Array.from({ length: 9 }, (_, i) => ({ ...launch, stage: "crescent-hit", tick: launch.tick + 12, toX: -8 + 2 * i, toZ: -6,
      crescent: { ...launch.crescent!, beast: { slot: i, serial: 100 + i } } }));
    view.onEvent(events[0]!); view.onEvent(launch);
    host.time = (launch.tick + 11) / 60; view.update();
    const root = roots(host).find(r => r.visible)!;
    expect(named(root, "shard").count).toBe(0);
    for (const hit of hits) view.onEvent(hit);
    host.time = (launch.tick + 18) / 60; view.update();
    expect(named(root, "shard").count).toBe(36);
    expect(["crack", "crackB", "crackE", "branch"].map(n => named(root, n).count)).toEqual([1, 1, 1, 1]);
    expect(slams).toEqual([[0, 0, 2], [0, 50, 4]]);
    expect(host.time).toBeGreaterThan(t0 / 60);
    view.dispose();
  });

  it("burns out at 8.8 s, holds still on a frozen clock, and lets a third cast take the oldest", async () => {
    const { view, host } = await makeView();
    const events = simCast(0, -12), t0 = events[0]!.crescent!.castTick;
    const shift = (by: number, id: number): Fx[] => events.map(e => ({ ...e, tick: e.tick + by, crescent: { ...e.crescent!, castId: id, castTick: t0 + by, launchTick: e.crescent!.launchTick + by } }));
    for (const e of events) view.onEvent(e);
    host.time = t0 / 60 + 5.9; view.update();
    const root = roots(host).find(r => r.visible)!, before = named(root, "star").count, matrix = [...named(root, "star").instanceMatrix.array.slice(0, 64)];
    expect(before).toBeGreaterThan(0);
    for (let i = 0; i < 20; i += 1) view.update();
    expect(named(root, "star").count).toBe(before);
    expect([...named(root, "star").instanceMatrix.array.slice(0, 64)]).toEqual(matrix);
    view.onEvent(shift(300, 9001)[0]!);
    expect(view.live).toBe(2);
    view.onEvent(shift(340, 9002)[0]!);
    expect(view.live).toBe(2);
    expect(view.capacity).toBe(2);
    host.time = (t0 + 340) / 60 + CRESCENT_W1_LIFE_S + .01; view.update();
    expect(view.live).toBe(0);
    expect(shown(host.layer)).toBe(0);
    view.dispose();
  });

  it("stops the giant's funnel when its sweep is called off and fades after the last sweep that flew", async () => {
    const { view, host } = await makeView();
    const events = simCast(0, -12, 400, (w, k) => { if (k === 285) (w.seats[0] as { downUntil: number }).downUntil = w.tick + 600; });
    const cancelled = events.filter(e => e.crescent!.cancelled);
    expect(cancelled.map(e => e.crescent!.shot)).toEqual([5]);
    const t0 = events[0]!.crescent!.castTick;
    let cursor = 0, funnel = false, after = false;
    for (let tick = t0; tick < t0 + 470; tick += 1) {
      host.time = tick / 60;
      while (cursor < events.length && events[cursor]!.tick <= tick) view.onEvent(events[cursor++]!);
      view.update();
      const root = roots(host).find(r => r.visible);
      const gather = root?.children.find(o => ((o as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms?.power);
      if (gather?.visible) { if (tick > cancelled[0]!.tick) after = true; else funnel = true; }
    }
    expect(funnel).toBe(true);
    expect(after).toBe(false);
    expect(view.live).toBe(0);
    view.dispose();
  });

  it("launches from where the hero stands then, not from where the word was typed", async () => {
    const { view, host } = await makeView();
    const events = simCast(0, -12, 60), launch = events.find(e => e.stage === "crescent-launch")!;
    view.onEvent(events[0]!); view.onEvent({ ...launch, x: launch.x + 3, z: launch.z - 2 });
    host.time = launch.tick / 60; view.update();
    const p = roots(host).find(r => r.visible)!.children[0]!.getWorldPosition(new THREE.Vector3());
    const dx = launch.crescent!.dirX1e6 / 1e6, dz = launch.crescent!.dirZ1e6 / 1e6;
    expect(p.x).toBeCloseTo(launch.x + 3 + .5 * dx * roots(host)[0]!.scale.x, 4);
    expect(p.z).toBeCloseTo(launch.z - 2 + .5 * dz * roots(host)[0]!.scale.x, 4);
    expect(mToU(1)).toBeGreaterThan(0);
    view.dispose();
  });
});
