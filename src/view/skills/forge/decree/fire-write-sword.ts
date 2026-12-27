// Source: captures/tu-tien/fire-write-r5/r5-src/fire-write-sword.ts sha256 69372c418186 @25/12/2026 (adapted for the game field and clock).
/** How the fire sword moves in Hoa Tu Quyet (round 2, 25/12/2026): for every blow it stands drawn back high over the court, draws back a little more, cuts along the stroke in a few ticks, swings
 * through and is already on its way up to the next. Places are laid out in the picture of the play camera. World metres, ticks of a sixtieth. */
import * as THREE from "three";
import { BLOWS, edgeAt, LATE, strokes, WRITTEN } from "./fire-write-ink";
import { clamp } from "../light-skill-kit";

export const LONG = 12.6;
/** It gets here at tick `f`, `how` it comes, over an arc `arc` m high. */
export interface Key { f: number; h: THREE.Vector3; d: THREE.Vector3; how: "out" | "in" | "even" | "both"; arc: number }
const E = new THREE.Vector3();
/** Blow `i`, `k` 0…1 of its way: the point works along the stroke, the hilt stays on the hero's side. */
export function inBlow(PIVOT: THREE.Vector3, i: number, k: number, hilt: THREE.Vector3, dir: THREE.Vector3) {
  const b = BLOWS[i]!, u = -b.lead + k * (b.lead + strokes[i]!.long + b.past);
  edgeAt(i, u, E); dir.copy(E).sub(PIVOT).normalize(); hilt.copy(E).addScaledVector(dir, -LONG);
}
/** Held from the pivot towards `at` on the ground, raised by `el`, drawn `back` against `way`. */
function held(PIVOT: THREE.Vector3, at: THREE.Vector3, el: number, way: THREE.Vector3, back: number, reach: number) {
  const d = at.clone().sub(PIVOT).setY(0).normalize().multiplyScalar(Math.cos(el)).addScaledVector(way, -back); d.y = Math.sin(el); d.normalize();
  return { h: PIVOT.clone().addScaledVector(d, reach), d };
}
const O = new THREE.Vector3();
/** From one direction to another, on the shorter way round. */
export function turn(a: THREE.Vector3, b: THREE.Vector3, k: number, out: THREE.Vector3) {
  const c = Math.max(-1, Math.min(1, a.dot(b))), w = Math.acos(c);
  if (w < 1e-3) return out.copy(b);
  O.copy(b).addScaledVector(a, -c);
  if (O.lengthSq() < 1e-6) O.set(0, 1, 0).addScaledVector(a, -a.y);
  O.normalize();
  return out.copy(a).multiplyScalar(Math.cos(w * k)).addScaledVector(O, Math.sin(w * k)).normalize();
}
export function swordKeys(PIVOT: THREE.Vector3): Key[] {
  const keys: Key[] = [], v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), put = (f: number, h: THREE.Vector3, d: THREE.Vector3, how: Key["how"], arc = 0) => keys.push({ f, h, d: d.clone().normalize(), how, arc }), up = v(0, 1, -0.32).normalize();
  // It rises out of the hero, upright over him.
  put(0, v(PIVOT.x, -4, PIVOT.z - 1.6), up, "both"); put(40, PIVOT.clone().add(v(0, -1.2, -1.4)), up, "out");
  BLOWS.forEach((b, i) => {
    const way = v(strokes[i]!.way.x, 0, strokes[i]!.way.y).normalize(), a = v(), z = v(), last = i === 3, high = [0.40, 0.40, 0.46, 0.80][i]!;
    edgeAt(i, 0, a); edgeAt(i, strokes[i]!.long, z);
    const r = held(PIVOT, a, high, way, 0.34, 1.8), r2 = held(PIVOT, a, high + 0.10, way, 0.55, 1.0);
    put(b.ready, r.h, r.d, "both", i ? 1.2 : 0);
    if (last) put(b.cut - 6, r.h.clone().add(v(0, 0.6, 0)), r.d, "even");
    put(b.cut - 1, r2.h, r2.d, "out");
    const h0 = v(), d0 = v(), h1 = v(), d1 = v(); inBlow(PIVOT, i, 0, h0, d0); inBlow(PIVOT, i, 1, h1, d1);
    put(b.cut, h0, d0, "in"); put(b.cut + b.takes, h1, d1, "even");
    const e = held(PIVOT, z.addScaledVector(way, 5), 0.14, way, -0.25, 3.0); put(b.cut + b.takes + (last ? 10 : 7), e.h, e.d, "out");
  });
  // All is cut: it stands over him again, then goes back into his light.
  put(WRITTEN + 16, PIVOT.clone().add(v(0, -1.2, -1.4)), up, "both", 1); put(180 + LATE, PIVOT.clone().add(v(0, -0.9, -1.4)), up, "even"); put(200 + LATE, v(PIVOT.x, -3, PIVOT.z - 1.6), up, "in");
  return keys;
}

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), W = new THREE.Vector3(), M = new THREE.Matrix4();
/** How far the blade must be turned about its own length, from lying broad side to the eye, for its edge to go ahead along `way`; and which of its edges leads. */
export function edgeOn(p: THREE.Vector3, d: THREE.Vector3, way: THREE.Vector3, eye: THREE.Vector3): readonly [roll: number, lead: number] {
  Y.copy(d).negate(); X.copy(eye).sub(p); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y).normalize();
  const x = way.dot(X), z = way.dot(Z), lead = z < 0 ? -1 : 1;
  return [Math.atan2(x * lead, Math.abs(z) + 1e-6), lead];
}
/** Middle at `p`, point along `d`, turned `roll` about its length: the owner (25/12) saw a flat card in a sword that always showed its broad side. It is `stout` times as thick as the model. */
export function layTurned(mesh: THREE.Object3D, p: THREE.Vector3, d: THREE.Vector3, length: number, eye: THREE.Vector3, roll: number, stout: number) {
  Y.copy(d).negate(); X.copy(eye).sub(p); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y).normalize();
  W.copy(X).multiplyScalar(Math.cos(roll)).addScaledVector(Z, -Math.sin(roll)); Z.crossVectors(W, Y).normalize();
  mesh.quaternion.setFromRotationMatrix(M.makeBasis(W, Y, Z)); mesh.position.copy(p); mesh.scale.set(length * stout, length, length);
}
