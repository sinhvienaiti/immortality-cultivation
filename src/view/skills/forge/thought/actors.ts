// Source: r5-src/one-thought.ts body, foes and fly. The renderer owns the
// pose, the event owns the victim. No distances are tested a second time.
import * as THREE from "three";
import { ONE_THOUGHT, ONE_THOUGHT_SCALE as scale } from "../../../../content/data/one-thought";
import { MARK } from "../../../../content/data/one-thought-clock";
import type { ForgeFx } from "../../../../content/types";
import type { HeroA3Animator } from "../../../anim/hero-a3-animator";
import type { CrowdInstance } from "../../../crowd";
import { burnsFor } from "../lab/herd";

export type Gesture = (body: HeroA3Animator, f: number, previous: number, x: number, z: number) => void;
export const onThoughtRim = new WeakMap<THREE.Scene, () => void>();
export const gestures = new WeakMap<THREE.Scene, Gesture>();
type Strike = Extract<ForgeFx, {stage: "forge-strike"}>;
export type Flight = ReturnType<typeof launch>;
export const flights = new WeakMap<THREE.Scene, Map<number, Flight>>();
const hash = (x: number) => { const v = Math.sin(311.7 + x * 127.1) * 43758.5453; return v - Math.floor(v); };

export function openThought(scene: THREE.Scene, move: Gesture) {
  gestures.set(scene, move);
  flights.set(scene, new Map());
}
export function closeThought(scene: THREE.Scene) {
  gestures.delete(scene);
  flights.delete(scene);
}

export function launch(slot: number, tick: number, x: number, z: number, dx: number, dz: number, heavy: boolean, dead: boolean, cut: boolean) {
  const h = (k: number) => hash(slot * 3.7 + k + 37);
  const d = Math.hypot(dx, dz) || 1;
  dx /= d; dz /= d;
  const weight = heavy ? .6 : 1;
  const speed = (11 + 13 * h(1) + 8 * Math.exp(-d / (6 * scale))) * weight;
  const vy = (9 + 10 * h(4)) * weight;
  return { tick, x, z, dead, cut, vy, land: vy / 11, seconds: 1.5 + .5 * h(0),
    vx: (dx + .5 * (h(2)-.5)) * speed, vz: (dz + .5 * (h(3)-.5)) * speed,
    axis: new THREE.Vector3(dz + h(5)-.5, .6*(h(6)-.5), -dx + h(7)-.5).normalize(), spin: 5 + 7*h(8) };
}

export function thoughtHit(scene: THREE.Scene, strike: Strike, serial: number, slot: number,
    x: number, z: number, heavy: boolean, dead: boolean) {
  const list = flights.get(scene);
  if (!list || list.get(serial)?.dead) return;
  const blow = ONE_THOUGHT.effect.strikes[strike.k]!;
  const prev = list.get(serial);
  // At crossings one impulse survives. A lethal thrust or wave takes over.
  if (prev && !dead) return;
  const dx = x - strike.x / 1000 + blow.acrossMm / 1000 - MARK.x * scale;
  const dz = z - strike.z / 1000 - blow.alongMm / 1000;
  list.set(serial, launch(slot, strike.castTick + blow.tick, x, z, dx, dz, heavy, dead, !!blow.aside));
}
const up = new THREE.Vector3();
export function flight(scene: THREE.Scene, serial: number) { return flights.get(scene)?.get(serial); }
export function poseFlight(scene: THREE.Scene, serial: number, frame: number, drawn: CrowdInstance, reduced: boolean) {
  const o = flight(scene, serial);
  if (!o) return;
  const t = Math.max(0, (frame - o.tick) / 60), b = Math.min(t, o.land);
  if (t >= o.land && !o.dead) { flights.get(scene)?.delete(serial); return; }
  if (o.dead && o.cut) {
    drawn.burn = burnsFor(scene).cleave(serial, Math.atan2(o.vz, o.vx));
    const u = drawn.dissolve;
    drawn.dissolve = u < .6 ? .06 + .16 * (1 - (1 - Math.min(1, u/.36))**3) : .22 + .78 * ((u-.6)/.4)**1.6;
  }
  if (reduced) return;
  // A survivor keeps the sim's horizontal displacement and lands upright.
  if (o.dead) {
    drawn.x = o.x + scale * o.vx * b;
    drawn.z = o.z + scale * o.vz * b;
  }
  up.set(0,1,0).applyAxisAngle(o.axis, o.spin * b);
  const weight = o.dead ? 1 : Math.sin(Math.PI * b / o.land);
  drawn.lift = (drawn.lift ?? 0) + scale * Math.max(0, o.vy*b - 11*b*b);
  drawn.heading += Math.atan2(up.x, up.z) * weight;
  drawn.lean = -Math.acos(THREE.MathUtils.clamp(up.y,-1,1)) * weight;
  drawn.stride = 0;
}
