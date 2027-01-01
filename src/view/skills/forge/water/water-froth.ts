import { finish } from "../finish";
import { forMatch } from "../../../match-resources";
// Source: captures/tu-tien/element-gather/water-r19-src/water-froth.ts sha256 73d347b22a63 @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** Foam with body for the water sword, r16 (Claude, 24/12/2026). A grain of round bubbles in three sizes and of the thin walls between them, worked out once; `FROTH`: from how thick the foam lies (0…1) to its colour and cover. Where it is thick it is a
 * lumpy white mass, where it thins the bubbles open one by one, and round it the water is milky: nowhere an edge. Metres. */
import * as THREE from "three";

let made: THREE.DataTexture | null = null;
/** r: how high the bubbles stand; g: the walls between them. It tiles. */
export function frothGrain(size = 512): THREE.DataTexture { return finish(foamSteps(size)); }
export function* foamSteps(size = 512) {
  if (made) return forMatch(made); let s = 90210; const R = () => (s = s * 16807 % 2147483647) / 2147483647, up = new Float32Array(size * size), web = new Float32Array(size * size), T = Math.PI * 2;
  for (const [n, k, w] of [[13, .46, .44], [31, .32, .34], [73, .22, .22]] as const) {
    const px = new Float32Array(n * n), py = new Float32Array(n * n), big = new Float32Array(n * n); for (let i = 0; i < n * n; i++) { px[i] = .12 + .76 * R(); py[i] = .12 + .76 * R(); big[i] = .74 + .5 * R(); }
    for (let y = 0; y < size; y++) {
      yield;
      for (let x = 0; x < size; x++) {
      const u0 = x / size, v0 = y / size, u = (u0 + .010 * Math.sin(T * (3 * v0 + 2 * u0)) + .006 * Math.sin(T * (7 * v0 - 5 * u0))) * n, v = (v0 + .010 * Math.sin(T * (4 * u0 - v0)) + .006 * Math.sin(T * (6 * u0 + 5 * v0))) * n, ix = Math.floor(u), iy = Math.floor(v); let a = 9, b = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = ((iy + j) % n + n) % n * n + ((ix + i) % n + n) % n, d = Math.hypot(ix + i + px[q]! - u, iy + j + py[q]! - v) / big[q]!; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      const o = y * size + x; up[o] = up[o]! + k * Math.sqrt(Math.max(0, 1 - (a / .82) ** 2)); web[o] = web[o]! + w * Math.max(0, 1 - (b - a) / .30);
    }
  }
    }
  const px = new Uint8Array(size * size * 4); for (let i = 0; i < size * size; i++) { px[i * 4] = Math.min(255, up[i]! * 255); px[i * 4 + 1] = Math.min(255, web[i]! * 255); px[i * 4 + 2] = 0; px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return forMatch(made = t);
}
export const FROTH = /* glsl */ `
uniform sampler2D uFroth;
/** p: metres on the water; D: how thick the foam lies there, 0…1. */
vec4 froth(vec2 p, float D) {
  vec2 q = p * .118; vec2 t1 = texture2D(uFroth, q).rg, t2 = texture2D(uFroth, q * .43 + .37).rg; float up = .60 * t1.r + .40 * t2.r, web = .58 * t1.g + .42 * t2.g, lit = t1.r - texture2D(uFroth, q + vec2(-.0042, -.0090)).r + .8 * (t2.r - texture2D(uFroth, q * .43 + .37 + vec2(-.0036, -.0078)).r);
  float body = smoothstep(.66, 1.16, D + .75 * (up - .46)), lace = smoothstep(.70, 1.06, D * 1.02 + 1.05 * web + .30 * (up - .46)), milk = smoothstep(.0, .80, D);
  return vec4(mix(vec3(.070, .330, .420), vec3(.90, 1.07, 1.12), clamp(.16 + .52 * max(body, .85 * lace) + lit * 2.1 + 1.15 * (up - .46), 0., 1.)), clamp(max(max(body * .95, lace * .84 * smoothstep(.04, .30, D)), milk * .30), 0., 1.));
}`;
/** Which size of the grain to read when it is laid k times round a circle of r metres, so that it never sparkles near the middle. */
export const ROUND = "float Lo(float k, float r) { return clamp(log2(k * 256. / (6.2832 * max(r, .6) * 45.)) + .8, .3, 6.); }";
/** The film of water that still runs outward over the stone (r19). x: it lies there; y: the light that travels along it; z: the white it carries. */
export const STREAMS = /* glsl */ `
vec3 streams(vec2 P, float t) { float r = length(P), a = atan(P.y, P.x) * .15915494 + .5; vec2 w = textureLod(uNoise, P * .09, 1.).rg - .5; float s1 = textureLod(uNoise, vec2(a * 6. + .06 * w.x, r * .021 - t * .27), Lo(6., r)).g, s2 = textureLod(uNoise, vec2(a * 17. + .11 * w.y, r * .036 - t * .47), Lo(17., r)).g, lit = textureLod(uNoise, vec2(a * 11. + .3, r * .060 - t * .80), Lo(11., r)).r, x = smoothstep(-.07, .10, .54 * s1 + .46 * s2 - .470);
  return vec3(x, x * smoothstep(.40, .72, .60 * lit + .40 * s2), x * x * .55 * smoothstep(.66, .90, .5 * s2 + .5 * lit + .2 * w.x)); }`;
