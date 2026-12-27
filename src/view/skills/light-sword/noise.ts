import { ownedElsewhere } from "../../match-resources";
// Source: captures/tu-tien/sword-guard-v17/APPROVED-r1/sword-guard-v17-kit.ts sha256 96496269a171 @22/12/2026 (buildNoise unchanged).
/** The one grain texture of the light-sword family, shared by every kit on a stage. */
import * as THREE from "three";

/** Tileable grain: R fbm, G ridged fbm (filaments), B fine fbm, A cells. Built once per stage (createNoise). */
export function buildNoise(size = 256): THREE.DataTexture {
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
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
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
  const t = new THREE.DataTexture(px, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export interface SharedNoise {
  /** The uniform every shader reads; null until the first kit asks for it. */
  readonly uniform: { value: THREE.Texture | null };
  /** Builds the texture once (a kit does this; tens of milliseconds, so in prep). */
  ensure(): THREE.Texture;
  dispose(): void;
}

export function createNoise(build: () => THREE.Texture = buildNoise): SharedNoise {
  const uniform: { value: THREE.Texture | null } = { value: null };
  return {
    uniform,
    ensure: () => uniform.value ??= ownedElsewhere(build()),
    dispose() { uniform.value?.dispose(); uniform.value = null; },
  };
}
