import { finish } from "./finish";
// Unchanged pixel computations from sword-guard-v17-kit and the two identical element-gather kits.
// No renderer or DOM dependencies: the same code serves the worker and synchronous hosts.
export function flat(size: number) { return finish(flatSteps(size)); }
export function* flatSteps(size: number) {
  const perm = new Uint8Array(512);
  { let s = 4711; const a = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { s = s * 16807 % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; }
    for (let i = 0; i < 512; i++) perm[i] = a[i & 255]!; }
  const g = (h: number, x: number, y: number) => { const a = h / 256 * Math.PI * 2; return Math.cos(a) * x + Math.sin(a) * y; };
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const perlin = (x: number, y: number, n: number, seed: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
    const at = (i: number, j: number) => perm[perm[(((i % n) + n) % n + seed) & 255]! + ((j % n) + n) % n]!;
    const a = g(at(xi, yi), u, v), b = g(at(xi + 1, yi), u - 1, v), c = g(at(xi, yi + 1), u, v - 1), d = g(at(xi + 1, yi + 1), u - 1, v - 1);
    const s = f(u), t = f(v), l = a + (b - a) * s, m = c + (d - c) * s;
    return (l + (m - l) * t) * 1.45;
  };
  const px = new Uint8Array(size * size * 4), pts = Array.from({ length: 64 }, (_, i) => [perm[i]! / 256, perm[i + 100]! / 256]);
  for (let y = 0; y < size; y++) {
    yield;
    for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let fbm = 0, ridge = 0, fine = 0, a = .5;
    for (let o = 0, n = 4; o < 5; o++, n *= 2, a *= .52) {
      fbm += a * perlin(u * n, v * n, n, o * 31);
      ridge += a * (1 - Math.abs(perlin(u * n, v * n, n, 90 + o * 17)) * 2.1);
      if (o > 1) fine += a * 3 * perlin(u * n * 2, v * n * 2, n * 2, 160 + o * 13);
    }
    let cell = 1;
    for (const [cx, cy] of pts) { let dx = Math.abs(u - cx!), dy = Math.abs(v - cy!); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); cell = Math.min(cell, Math.hypot(dx, dy) * 7); }
    const i = 4 * (y * size + x), put = (k: number, w: number) => { px[i + k] = Math.max(0, Math.min(255, Math.round(w * 255))); };
    put(0, .5 + fbm * .82); put(1, Math.max(0, ridge / .95) ** 1.7); put(2, .5 + fine * .7); put(3, 1 - cell);
  }
  }
  return px;
}

export function volume() { return finish(volumeSteps()); }
export function* volumeSteps() {
  const hash = (x: number) => { const v = Math.sin(311.7 + x * 127.1) * 43758.5453; return v - Math.floor(v); };
  const S = 64, px = new Uint8Array(S ** 3 * 4), perm = new Uint8Array(512);
  { let s = 977; const a = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { s = s * 16807 % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; } for (let i = 0; i < 512; i++) perm[i] = a[i & 255]!; }
  const h3 = (x: number, y: number, z: number, n: number) => perm[perm[perm[((x % n) + n) % n]! + ((y % n) + n) % n]! + ((z % n) + n) % n]!;
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const grad = (h: number, x: number, y: number, z: number) => { const g = h & 15, u = g < 8 ? x : y, v = g < 4 ? y : g === 12 || g === 14 ? x : z; return (g & 1 ? -u : u) + (g & 2 ? -v : v); };
  const perlin = (x: number, y: number, z: number, n: number) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = x - X, b = y - Y, c = z - Z, u = f(a), v = f(b), w = f(c), g = (i: number, j: number, k: number) => grad(h3(X + i, Y + j, Z + k, n), a - i, b - j, c - k);
    return mix(mix(mix(g(0, 0, 0), g(1, 0, 0), u), mix(g(0, 1, 0), g(1, 1, 0), u), v), mix(mix(g(0, 0, 1), g(1, 0, 1), u), mix(g(0, 1, 1), g(1, 1, 1), u), v), w);
  };
  const seeds = (n: number, k: number) => { const p = new Float32Array(n ** 3 * 3); for (let i = 0; i < p.length; i++) p[i] = hash(i * 1.37 + k); return p; };
  const p4 = seeds(4, 3), p8 = seeds(8, 71), p16 = seeds(16, 191);
  const worley = (x: number, y: number, z: number, n: number, p: Float32Array) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let d = 9;
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const a = ((X + i) % n + n) % n, b = ((Y + j) % n + n) % n, c = ((Z + k) % n + n) % n, q = (a + b * n + c * n * n) * 3, dx = X + i + p[q]! - x, dy = Y + j + p[q + 1]! - y, dz = Z + k + p[q + 2]! - z;
      d = Math.min(d, dx * dx + dy * dy + dz * dz);
    }
    return 1 - Math.min(1, Math.sqrt(d) * .98);
  };
  for (let z = 0, o = 0; z < S; z++) for (let y = 0; y < S; y++) {
    if (y % 8 === 0) yield;
    for (let x = 0; x < S; x++, o += 4) {
    const u = x / S, v = y / S, w = z / S, a = perlin(u * 4, v * 4, w * 4, 4), b = perlin(u * 8, v * 8, w * 8, 8), c = perlin(u * 16, v * 16, w * 16, 16);
    const w4 = worley(u * 4, v * 4, w * 4, 4, p4), w8 = worley(u * 8, v * 8, w * 8, 8, p8), w16 = worley(u * 16, v * 16, w * 16, 16, p16);
    const put = (k: number, q: number) => { px[o + k] = Math.max(0, Math.min(255, Math.round(q * 255))); };
    put(0, .5 + .5 * (a + .5 * b + .25 * c) * 1.05); put(1, w4 * .68 + w8 * .32 + .10); put(2, w8 * .55 + w16 * .45 + .08); put(3, ((1 - Math.abs(a) * 1.7) * .5 + (1 - Math.abs(b) * 1.7) * .32 + (1 - Math.abs(c) * 1.7) * .18) ** 2.2);
  }
  }
  return px;
}

/** Unchanged 72³ billows from palms/gale2-clouds. */
export function cloud() { return finish(cloudSteps()); }
export function* cloudSteps() {
  const S = 72, d = new Uint8Array(S ** 3 * 4), rnd = (x: number, y: number, z: number, k: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 53.3) * 43758.5453; return v - Math.floor(v); };
  for (const [c, n] of [4, 9, 19].entries()) { const pt = new Float32Array(n ** 3 * 3); for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 3; k++) pt[(z * n * n + y * n + x) * 3 + k] = rnd(x, y, z, k + c * 7);
    for (let z = 0; z < S; z++) {
      yield;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const px = (x + .5) / S * n, py = (y + .5) / S * n, pz = (z + .5) / S * n, ix = Math.floor(px), iy = Math.floor(py), iz = Math.floor(pz); let m = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) { const q = (((iz + a + n) % n) * n * n + ((iy + b + n) % n) * n + ((ix + e + n) % n)) * 3, dx = ix + e + pt[q]! - px, dy = iy + b + pt[q + 1]! - py, dz = iz + a + pt[q + 2]! - pz, r = dx * dx + dy * dy + dz * dz; if (r < m) m = r; } d[(z * S * S + y * S + x) * 4 + c] = 255 * Math.max(0, 1 - Math.sqrt(m)); }
    }
  }
  return d;
}
