// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale5-storm.ts sha256 8b3ecaab5358 (26/12/2026, approved r6).
/** Vạn Phong Vân Chưởng r5: where the cloud is. As r4, but all of it lies beneath the hands: only the bulge a palm is born from is drawn over it, for its first 12 ticks, and no torn cloud is left hanging over the court. Three rings at three heights round the picture (metres in the world, so that they slide over one another as the eye moves), the bulge each palm breaks out of,
 * and the shreds it tears along. Everything is worked out from the tick alone. */
import * as THREE from "three";
import { type Blow, BORN, clamp, fell, hash, PAIR, soft, TURN, wayAt } from "./gale5-plan";
import type { Heaps } from "./gale4-clouds";
/** Height over the court, half width and half depth of the ring, billows, radius. */
const RINGS = [{ y: 3, a: 34, b: 21, n: 22, r: 8.6, z: -7, w: .55 }, { y: 19, a: 22.5, b: 13.3, n: 16, r: 5.4, z: -.2, w: 1 }, { y: 34.4, a: 10.1, b: 6.0, n: 18, r: 3.1, z: 6.4, w: 1.5 }] as const;
const P = new THREE.Vector3(), Q = new THREE.Vector3(), E = new THREE.Vector3();
/** `k` how much cloud there is, `sag` the ring presses down before the pair, `open` it is blown apart. */
export function storm(back: Heaps, front: Heaps, list: readonly Blow[], f: number, spin: number, k: number, open: number, sag: number, eye: THREE.Vector3, hz: number, few: boolean, shreds: readonly { p: THREE.Vector3; r: number; seed: number; k: number; turn: number; torn: number }[]) {
  back.begin(); front.begin(); const clear = soft((f - PAIR + 38) / 20) * (1 - soft((f - PAIR - 70) / 60)), t = f / 60, near = (p: THREE.Vector3, r: number) => soft((E.copy(p).sub(eye).length() - r * .55) / (r * 1.3 + 1));
  RINGS.forEach((R, i) => { const high = i === 2; for (let j = 0; j < R.n; j++) { const h = (q: number) => hash(j * 7.3 + q + i * 31), ang = TURN * (6.2832 * (j + .5 * h(1)) / R.n + spin * R.w * .30), c = Math.cos(ang), s = Math.sin(ang), box = 1 / Math.max(.72, (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** .2), wide = (1 + .10 * (h(2) - .4)) * (1 + open * (.9 + .8 * h(3))) * (1 - .06 * sag * (i ? 1 : 0)) * (1 + (high ? .62 : i ? .14 : 0) * clear);
      P.set(c * box * R.a * wide, R.y + (h(4) - .5) * R.r * .5 + .25 * R.r * Math.sin(t * .7 + 6 * h(5)) - sag * (high ? 3.4 : 1.2) + open * 5 * h(6), hz + R.z - s * box * R.b * wide); const r = R.r * (.82 + .5 * h(7)) * (1 + .22 * sag + .5 * open);
      back.put(P, r, j * 1.7 + i * 11, k * near(P, r) * (1 - .55 * open * h(8)) * (high ? 1 - .9 * clear : 1), E.length(), sag * .12); } });
  for (const b of list) { // the cloud swells, light comes up in it, it is torn, the shreds follow the hand and stay hanging
    const born = f - b.f0, age = born; if (age < -16 || f > b.f1 + 26) continue; const swell = soft((age + 16) / 16), tear = clamp((age - 3) / 17), S = b.size, u = fell(b, f), side = b.from.x < 0 ? -1 : 1, n = b.pair ? 11 : 7;
    for (let j = 0; j < (few ? 3 : n); j++) { const h = (q: number) => hash(b.seed * 3.7 + j * 5.1 + q), w = (j / (n - 1) - .5) * 2; // across the edge of the picture
      Q.copy(b.from).addScaledVector(b.out, .34 - .26 * swell + .10 * (h(1) - .5)); Q.z += w * S * .42; Q.y -= .6; P.copy(Q); const pull = tear * tear * (.4 + .6 * h(2)); P.x += -side * pull * S * .16; P.z += w * tear * S * .16; P.y -= pull * (b.pair ? 5 : 3);
      const r = S * (.205 + .08 * h(3)) * (.35 + .65 * swell) * (1 + .5 * tear); const out = soft((age - 3) / (BORN - 3)), whole = swell * k * (1 - soft((age - 10 - 6 * h(4)) / (b.pair ? 22 : 12))) * near(P, r), far = E.copy(P).sub(eye).length(), gold = b.pair ? .34 * swell * (1 - tear) + .08 : .20 * swell * (1 - tear) + .03;
      front.put(P, r, b.n * 3.1 + j, whole * (1 - out), far, gold, tear * .9, h(5) * 6, 1); back.put(P, r, b.n * 3.1 + j, whole * out, far, gold, tear * .9, h(5) * 6, 1); } // from tick 12 on it lies behind the hand
    if (u > 0 && b.pair) for (let j = 0; j < (few ? 2 : 8); j++) { const h = (q: number) => hash(b.seed * 9.1 + j * 3.3 + q), at = .10 + .62 * (j + h(1)) / 8, lead = u - at * .55; if (lead <= 0) continue; const gone = soft((f - b.f1 + 6) / 30), ang = 6.283 * h(2) + spin * 2; // the last pair only: the wall of cloud it has gone through
      wayAt(b, at, P); const wide = S * (.50 + .13 * h(3)) * (1 + .5 * gone); P.x += Math.cos(ang) * wide; P.z += Math.sin(ang) * wide * .8; const r = S * (.13 + .07 * h(4)) * (1 + .7 * gone); back.put(P, r, b.n * 1.3 + j * 7, .72 * k * soft(lead * 9) * (1 - gone) * near(P, r), E.copy(P).sub(eye).length(), .16, .55 + .4 * gone, ang + 1.57, 1.5); }
  }
  for (const s of shreds) back.put(s.p, s.r, s.seed, s.k, E.copy(s.p).sub(eye).length(), .12, s.torn, s.turn, 1.35);
  back.end(t); front.end(t);
}
