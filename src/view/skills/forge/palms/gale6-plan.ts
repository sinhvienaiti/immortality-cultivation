// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale6-plan.ts sha256 7fe26a29a577 (26/12/2026, approved r6).
/** Vạn Phong Vân Chưởng r6: r5 to the tick, but for the last pair. Two clocks: the real tick f, and the tick of r5 (`event`), on which the whole of r5 runs. They are the same until the pair has gathered (406); then r5's clock
 * all but stands still while the hands hang, runs out in the fall, stands for three frames at the contact, and goes on 21 ticks late. */
import * as THREE from "three";
import { type Blow, clamp, COURT, F, film as film5, hash, LAST, PAIR, poseAt as pose5, soft } from "./gale5-plan";
export * from "./gale5-plan";
/** Real ticks: they hang still · are hurled · strike · the world stands · all over. */
export const HANG = 406, DROP = 434, HIT = 448, STOP = 3, LATE = HIT + STOP - PAIR, END = LAST + LATE;
/** r5 ticks after the contact at which the hands press once more. */
export const AGAIN = 27;
/** Metres a second the wave of earth runs. */
export const RUN = 15;
export const event = (f: number) => f <= HANG ? f : f < DROP ? HANG + 2 * soft((f - HANG) / (DROP - HANG)) : f < HIT ? HANG + 2 + (PAIR - HANG - 2) * ((f - DROP) / (HIT - DROP)) ** 1.25 : f <= HIT + STOP ? PAIR : f - LATE;
/** The tick by which the hands of the pair are laid: dead still while they hang, never slower before the stone: from high above the picture shrinks ever more slowly, so the fall is a cube (the last third of the way takes two frames). */
export const pairTick = (f: number) => f <= HANG ? f : f < DROP ? HANG : f < HIT ? HANG + (PAIR - HANG) * ((f - DROP) / (HIT - DROP)) ** 1.68 : event(f);
/** How deep the court has been driven in, metres, `a` r5 ticks after the contact. */
export function sinkAt(a: number) {
  if (a < 0) return 0; const first = .70 + .85 * (1 - Math.exp(-a * .62)) + .10 * Math.exp(-(((a - 5) / 2.5) ** 2)), lift = .22 * soft((a - AGAIN + 9) / 6) * (1 - soft((a - AGAIN + 1.5) / 2)), more = .52 * (a < AGAIN - 1 ? 0 : 1 - Math.exp(-(a - AGAIN + 1) * .8));
  return first - lift + more;
}
export function poseAt(b: Blow, f: number, e: number, pos: THREE.Vector3, q: THREE.Quaternion) {
  if (!b.pair) return pose5(b, e, pos, q); const p = pairTick(f), o = pose5(b, p, pos, q);
  pos.y += 1.5 * soft((f - HANG) / (DROP - HANG - 4)) * (1 - o.u) - sinkAt(e - PAIR); return o;
}
/** Seconds of r5 since the contact, and since the second press; below 0 before. */
export const since = (e: number, hit: boolean) => hit ? (e - PAIR) * F : -1;
/** How far the sea of cloud is thrown back from the court, metres. */
export const partAt = (s: number) => s <= 0 ? 0 : 17.5 * (1 - Math.exp(-s * 5)) * (1 - soft((s - 1.35) / 2.5)) + 1.8 * soft((s - AGAIN * F) / .12) * (1 - soft((s - AGAIN * F - .12) / .8));
/** r5's camera on r5's clock; at the contact, and less at the second press, it is knocked down and comes back. It never turns. */
export function film(cam: THREE.PerspectiveCamera, f: number, on: boolean, hero: THREE.Vector3, still: boolean, shake = 0) {
  const e = event(f); film5(cam, e * F, on, hero); if (!on || still || f <= HIT + STOP) return;
  const kick = (s: number) => s < 0 || s > .42 ? 0 : s < .05 ? soft(s / .05) : (1 - soft((s - .05) / .22)) - .16 * Math.sin(3.1416 * clamp((s - .24) / .18)), s = (e - PAIR) * F, k = .5 * kick(s) + .26 * kick(s - AGAIN * F); if (!k && shake < .4) return; if (shake > .4) { const n = Math.floor(f), m = shake / 30 * .62; cam.position.x += (hash(n * 1.7) - .5) * 2 * m; cam.position.z += (hash(n * 2.9 + 4) - .5) * 2 * m; } // the eye itself shakes, metres: no smeared edge of the picture
  cam.position.y -= k; cam.position.z += k * .8; cam.updateMatrixWorld(true); // down and back on its own heels, so that the court is seen to jump
}
export { COURT };
