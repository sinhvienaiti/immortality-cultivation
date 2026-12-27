import { forMatch } from "../match-resources";
/** 64³ tileable noise shared by the marched skills and the open court: R smooth fbm, G billows (1 on the bumps, 0 in the creases), B fine billows, A ridged threads. Built once.
 * Moved out of the Sea of Fire (lab fire-sea-body.ts, 24/12/2026), number for number. */
import * as THREE from "three";
import { hash } from "./forge/light-skill-kit";
let grain3: THREE.Data3DTexture | null = null;
export function volumeNoise(): THREE.Data3DTexture {
  if (grain3) return forMatch(grain3);
  const S = 64,
    px = new Uint8Array(S ** 3 * 4),
    perm = new Uint8Array(512);
  {
    let s = 977;
    const a = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      s = (s * 16807) % 2147483647;
      const j = s % (i + 1);
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    for (let i = 0; i < 512; i++) perm[i] = a[i & 255]!;
  }
  const h3 = (x: number, y: number, z: number, n: number) =>
    perm[perm[perm[((x % n) + n) % n]! + (((y % n) + n) % n)]! + (((z % n) + n) % n)]!;
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10),
    mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const grad = (h: number, x: number, y: number, z: number) => {
    const g = h & 15,
      u = g < 8 ? x : y,
      v = g < 4 ? y : g === 12 || g === 14 ? x : z;
    return (g & 1 ? -u : u) + (g & 2 ? -v : v);
  };
  const perlin = (x: number, y: number, z: number, n: number) => {
    const X = Math.floor(x),
      Y = Math.floor(y),
      Z = Math.floor(z),
      a = x - X,
      b = y - Y,
      c = z - Z,
      u = f(a),
      v = f(b),
      w = f(c),
      g = (i: number, j: number, k: number) => grad(h3(X + i, Y + j, Z + k, n), a - i, b - j, c - k);
    return mix(
      mix(mix(g(0, 0, 0), g(1, 0, 0), u), mix(g(0, 1, 0), g(1, 1, 0), u), v),
      mix(mix(g(0, 0, 1), g(1, 0, 1), u), mix(g(0, 1, 1), g(1, 1, 1), u), v),
      w,
    );
  };
  const seeds = (n: number, k: number) => {
    const p = new Float32Array(n ** 3 * 3);
    for (let i = 0; i < p.length; i++) p[i] = hash(i * 1.37 + k);
    return p;
  };
  const p4 = seeds(4, 3),
    p8 = seeds(8, 71),
    p16 = seeds(16, 191);
  const worley = (x: number, y: number, z: number, n: number, p: Float32Array) => {
    const X = Math.floor(x),
      Y = Math.floor(y),
      Z = Math.floor(z);
    let d = 9;
    for (let k = -1; k < 2; k++)
      for (let j = -1; j < 2; j++)
        for (let i = -1; i < 2; i++) {
          const a = (((X + i) % n) + n) % n,
            b = (((Y + j) % n) + n) % n,
            c = (((Z + k) % n) + n) % n,
            q = (a + b * n + c * n * n) * 3,
            dx = X + i + p[q]! - x,
            dy = Y + j + p[q + 1]! - y,
            dz = Z + k + p[q + 2]! - z;
          d = Math.min(d, dx * dx + dy * dy + dz * dz);
        }
    return 1 - Math.min(1, Math.sqrt(d) * 0.98);
  };
  for (let z = 0, o = 0; z < S; z++)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++, o += 4) {
        const u = x / S,
          v = y / S,
          w = z / S,
          a = perlin(u * 4, v * 4, w * 4, 4),
          b = perlin(u * 8, v * 8, w * 8, 8),
          c = perlin(u * 16, v * 16, w * 16, 16);
        const w4 = worley(u * 4, v * 4, w * 4, 4, p4),
          w8 = worley(u * 8, v * 8, w * 8, 8, p8),
          w16 = worley(u * 16, v * 16, w * 16, 16, p16);
        const put = (k: number, q: number) => {
          px[o + k] = Math.max(0, Math.min(255, Math.round(q * 255)));
        };
        put(0, 0.5 + 0.5 * (a + 0.5 * b + 0.25 * c) * 1.05);
        put(1, w4 * 0.68 + w8 * 0.32 + 0.1);
        put(2, w8 * 0.55 + w16 * 0.45 + 0.08);
        put(3, ((1 - Math.abs(a) * 1.7) * 0.5 + (1 - Math.abs(b) * 1.7) * 0.32 + (1 - Math.abs(c) * 1.7) * 0.18) ** 2.2);
      }
  const t = new THREE.Data3DTexture(px, S, S, S);
  t.format = THREE.RGBAFormat;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return forMatch(grain3 = t);
}
