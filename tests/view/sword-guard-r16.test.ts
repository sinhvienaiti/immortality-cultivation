import { existsSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { SimEvent, World } from "../../src/content/types";
import { resolveCast, stepSkills } from "../../src/sim/skills";
import { GUARD_ART, GUARD_END, GuardCastView } from "../../src/view/skills/sword-guard-r16";
import type { CrescentW1Host } from "../../src/view/skills/crescent-barrage-w1";
import { addBeast, advance, at, castOf, makeWorld } from "../sim/combat-fixture";

type Fx = Extract<SimEvent, { type: "skill-fx" }>;
type Model = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

function makeView(feet = new THREE.Vector3()) {
  const camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400);
  camera.position.set(0, 61.6, 43.1); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
  const slams: [number, number, number][] = [], lights: number[] = [];
  const host: Omit<CrescentW1Host, "time"> = { layer: new THREE.Group(), camera, reduced: () => false,
    hand: (_s, out) => { out.set(0, 1.2, 0); }, feet: (_s, out) => { out.copy(feet); },
    light: (_at, gain) => { lights.push(gain); }, slam: (s, ms, px) => { slams.push([s, ms, px]); } };
  const maps = new Map<string, THREE.Texture>();
  for (const path of [...GUARD_ART.parts, GUARD_ART.trace, GUARD_ART.mineral]) { const t = new THREE.Texture(); t.image = { width: 64, height: 64 }; maps.set(path, t); }
  const mesh = (): Model => new THREE.Mesh(new THREE.BoxGeometry(.2, 2, .05), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
  const view = new GuardCastView(host, { maps, sword: mesh(), rocks: [mesh(), mesh(), mesh()] }, 0);
  return { view, host, slams, lights };
}

/** A real sim cast; returns its aegis events in order. */
function simCast(ticks: number, act?: (w: World, tick: number) => void, mode: "heart" | "survival" = "heart"): Fx[] {
  const { world, of } = makeWorld({ mode });
  world.seats[0]!.loadout = { guard: "ward", tamPhap: "kiem-tam", slot4: "lac-kiem-tran" };
  for (const hero of world.heroes ?? []) { hero.x = 0; hero.z = 0; }
  for (let i = 0; i < 6; i += 1) { const b = addBeast(world, "thach-thu", { x: -2 + i * .6, z: -11 }); b.hp = b.hpMax = 1e8; }
  expect(resolveCast(world, castOf(world, 3, { origin: at(0, 0) }))).toBe(true);
  for (let k = 0; k < ticks; k += 1) { act?.(world, k); advance(world, 1, [stepSkills]); }
  return of("skill-fx").filter(e => e.skill === "hoi-kiem-ho-than");
}

/** Feeds events on their tick and draws each frame at the last stepped tick. */
function drive(view: GuardCastView, events: readonly Fx[], until: number, each?: (tick: number) => void) {
  for (let tick = 0; tick <= until; tick += 1) {
    for (const e of events) if (e.tick === tick) { if (e.stage === "aegis-open") view.cast(e); else view.onEvent(e); }
    view.update(tick / 60);
    each?.(tick);
  }
}
const blades = (view: GuardCastView) => view.group.children.filter(o => o.name === "aegis-blade");

describe("Sword Ward r16 view", () => {
  it("ships every art file the view loads", () => {
    const root = "../../public/assets/immortality-cultivation/fx/sword-guard-r16/vfx/";
    for (const path of [...GUARD_ART.parts, GUARD_ART.trace, GUARD_ART.mineral]) expect(existsSync(new URL(root + path, import.meta.url)), path).toBe(true);
  });

  it("orbits three swords, launches one each 5 s and plants them at the sim's land points", () => {
    const { view, slams } = makeView();
    const events = simCast(800);
    const strikes = events.filter(e => e.stage === "aegis-strike");
    const states: Record<number, string[]> = {};
    drive(view, events, 1020, tick => { if ([30, 70, 150, 185, 200, 500, 800, 1015].includes(tick)) states[tick] = [...view.state]; });
    expect(states[30]).toEqual(["emerge", "emerge", "emerge"]);
    expect(states[70]!.filter(s => s === "detach").length).toBe(1);
    expect(states[150]!.filter(s => s === "aim" || s === "spin").length).toBe(1);
    expect(states[185]!.filter(s => s === "fly").length).toBe(1);
    expect(states[200]!.filter(s => s === "planted").length).toBe(1);
    expect(states[500]!.filter(s => s === "planted").length).toBe(2);
    expect(states[800]!.filter(s => s === "planted").length).toBe(3);
    expect(states[1015]!.filter(s => s === "gone").length).toBe(3);
    // Each blast lands where the sim said; the last shakes hardest (lab quake 60 / 65 ms, 10 / 14 px).
    expect(view.impacts.map(i => [i.land.x, i.land.z])).toEqual(strikes.map(e => [e.toX, e.toZ]));
    expect(slams.filter(([, ms]) => ms > 0)).toEqual([[0, 60, 10], [0, 60, 10], [0, 65, 14]]);
    expect(view.rubble.minClearance).toBeGreaterThanOrEqual(2.5);
    expect(view.active).toBe(true);
    view.update(GUARD_END);
    expect(view.active).toBe(false);
    expect(view.group.visible).toBe(false);
  });

  it("a cancel fades the swords not yet shot and skips their blasts", () => {
    const { view, slams } = makeView();
    const events = simCast(800, (w, tick) => { if (tick === 300) w.seats[0]!.downUntil = w.tick + 900; });
    expect(events.filter(e => e.stage === "aegis-cancel").map(e => e.aegis!.k)).toEqual([1]);
    drive(view, events, 900);
    expect(slams.filter(([, ms]) => ms > 0).length).toBe(1);
    expect(view.state.filter(s => s === "planted").length).toBe(1);
    expect(blades(view).filter(b => b.visible).length).toBe(1);
  });

  it("scales each blast to the sim's strike radius (card area, grade, slot upgrades)", () => {
    const base = makeView();
    const events = simCast(800);
    const strikes = events.filter(e => e.stage === "aegis-strike");
    expect(strikes.map(e => e.radiusM)).toEqual([8.5, 8.5, 11]);
    drive(base.view, events, 900);
    expect(base.view.scale).toEqual([1, 1, 1]);
    // Heaven-Sent talisman: sizePm 1300 → 11–14.3 m damage area; the drawn ring must grow with it.
    const big = makeView();
    drive(big.view, events.map(e => e.stage === "aegis-strike" ? { ...e, radiusM: e.radiusM! * 1.3 } : e), 900);
    for (const s of big.view.scale) expect(s).toBeCloseTo(1.3, 6);
  });

  it("grows every drawn blast layer linearly with the strike radius, never by its square", () => {
    const events = simCast(800);
    /** Records the width of every card each pool draws, in call order. */
    const record = (k: number) => {
      const { view } = makeView();
      const widths: Record<string, number[]> = {};
      const cards = (view as unknown as { cards: Record<string, { ground: (...a: unknown[]) => void; billboard: (...a: unknown[]) => void }> }).cards;
      for (const [name, pool] of Object.entries(cards)) {
        const ground = pool.ground.bind(pool), billboard = pool.billboard.bind(pool);
        pool.ground = (...a: unknown[]) => { (widths[name] ??= []).push(a[1] as number); ground(...a); };
        pool.billboard = (...a: unknown[]) => { (widths[name] ??= []).push(a[2] as number); billboard(...a); };
      }
      drive(view, events.map(e => e.stage === "aegis-strike" ? { ...e, radiusM: e.radiusM! * k } : e), 900);
      return widths;
    };
    const base = record(1);
    for (const k of [1.3, .8]) {
      const scaled = record(k), lo = Math.min(1, k) - 1e-6, hi = Math.max(1, k) + 1e-6;
      for (const [name, list] of Object.entries(base)) {
        expect(scaled[name]!.length, name).toBe(list.length);
        list.forEach((w, i) => { if (w > 0) { const r = scaled[name]![i]! / w; expect(r, name).toBeGreaterThanOrEqual(lo); expect(r, name).toBeLessThanOrEqual(hi); } });
      }
      // The shock rings (A and B) track the damage area: 1.3× radius draws them about 1.3× wide, not 1.69×.
      const shock = base.shock!.map((w, i) => scaled.shock![i]! / w);
      const near = k > 1 ? Math.min(...shock) : Math.max(...shock), far = k > 1 ? Math.max(...shock) : Math.min(...shock);
      expect(far).toBeCloseTo(k, 6);
      expect(Math.abs(near - k)).toBeLessThan(.05);
    }
  });

  it("survival: the ring follows the hero's feet", () => {
    const feet = new THREE.Vector3(3, 0, 2);
    const { view } = makeView(feet);
    const events = simCast(100, undefined, "survival");
    expect(events[0]!.aegis!.follow).toBe(true);
    drive(view, events, 60);
    expect([view.origin.x, view.origin.z]).toEqual([3, 2]);
    feet.set(5, 0, 1);
    view.update(61 / 60);
    expect([view.origin.x, view.origin.z]).toEqual([5, 1]);
  });
});
