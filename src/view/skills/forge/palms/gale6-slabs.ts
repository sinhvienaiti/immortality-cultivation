// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale6-slabs.ts sha256 6f9261ba3b33 (26/12/2026, approved r6).
/** Vạn Phong Vân Chưởng r6: the court as broken slabs, for the last pair. The paving outside the two palms is cut into plates of real thickness (Voronoi cells that follow the rims of the hands); the vertex shader moves each as one rigid piece:
 * the rims are thrown up and lean outwards, one wave of earth runs through all of them, the second press sends a smaller one after it, and they lie down again as the court heals. */
import * as THREE from "three";
import { AGAIN, type Blow, COURT, F, hash, RUN } from "./gale6-plan";
/** Distance to the nearer palm of the pair, metres, on the CPU: the same map as in the shader. */
export class Rims {
  private readonly px: Float32Array; private readonly n: number;
  constructor(outline: THREE.DataTexture, private readonly pair: readonly Blow[]) { const d = outline.image.data as unknown as Uint16Array; this.n = outline.image.width; this.px = Float32Array.from(d, v => THREE.DataUtils.fromHalfFloat(v)); }
  one(b: Blow, x: number, z: number) { const X = x - b.x, Z = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw), q = (X * c - Z * s) / b.size * (b.left ? 1 : -1), w = (X * s + Z * c) / b.size, cl = (v: number) => Math.min(1, Math.max(-1, v)), at = (v: number) => Math.min(this.n - 1.001, Math.max(0, (cl(v) * .5 + .5) * this.n - .5)), u = at(q), v = at(w), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, P = (a: number, e: number) => this.px[Math.min(this.n - 1, e) * this.n + Math.min(this.n - 1, a)]!;
    return ((P(i, j) * (1 - f) + P(i + 1, j) * f) * (1 - g) + (P(i, j + 1) * (1 - f) + P(i + 1, j + 1) * f) * g + Math.hypot(Math.max(Math.abs(q) - 1, 0), Math.max(Math.abs(w) - 1, 0))) * b.size; }
  at(x: number, z: number) { return Math.min(this.one(this.pair[0]!, x, z), this.one(this.pair[1]!, x, z)); }
  /** Away from the palm. */
  out(x: number, z: number): [number, number] { const h = .25, a = this.at(x + h, z) - this.at(x - h, z), b = this.at(x, z + h) - this.at(x, z - h), l = Math.hypot(a, b) || 1; return [a / l, b / l]; }
}
type P2 = [number, number];
const THICK = .62;
export function cut(rims: Rims): THREE.BufferGeometry {
  const W = COURT.w, z0 = COURT.z - COURT.d, z1 = COURT.z + COURT.d, seeds: P2[] = []; let k = 0;
  for (const [step, near] of [[3.3, false], [1.75, true]] as const) for (let z = z0 - 1; z < z1 + 1; z += step) for (let x = -W - 1; x < W + 1; x += step) { k++; const X = x + (hash(k * 1.3) - .5) * step * .95, Z = z + (hash(k * 2.7 + 5) - .5) * step * .95, d = rims.at(X, Z); if (near && (d > 2.3 || d < -1.6 || hash(k * 5.1) < .30)) continue; if (seeds.some(s => Math.hypot(s[0] - X, s[1] - Z) < (near ? 1.05 : 1.5))) continue; seeds.push([X, Z]); }
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], aC: number[] = [], aN: number[] = [], aF: number[] = [];
  seeds.forEach(([sx, sz], n) => {
    if (rims.at(sx, sz) < -.35) return; let poly: P2[] = [[-W, z0], [W, z0], [W, z1], [-W, z1]];
    for (const [ox, oz] of seeds) { const dx = ox - sx, dz = oz - sz, l = dx * dx + dz * dz; if (!l || l > 49) continue; const mx = sx + dx / 2, mz = sz + dz / 2, side = (p: P2) => (p[0] - mx) * dx + (p[1] - mz) * dz, next: P2[] = []; for (let i = 0; i < poly.length; i++) { const a = poly[i]!, b = poly[(i + 1) % poly.length]!, A = side(a), B = side(b); if (A <= 0) next.push(a); if (A < 0 !== B < 0 && A !== B) { const t = A / (A - B); next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } poly = next; if (poly.length < 3) return; }
    // broken edges, none straight; along the hands they follow the rim
    const fine: P2[] = []; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(l / 1.05)), wall = Math.abs(a[0]) > W - .01 && Math.abs(b[0]) > W - .01 || (a[1] < z0 + .01 && b[1] < z0 + .01) || (a[1] > z1 - .01 && b[1] > z1 - .01); fine.push(a); for (let j = 1; j < m; j++) { const t = j / m, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, w = wall ? -.35 * hash(x * 3.1 + z * 1.7) : (hash(Math.round((x + z * 3) * 20) * .37) - .5) * .30 * (a[0] + a[1] * .37 < b[0] + b[1] * .37 ? 1 : -1); fine.push([x - (b[1] - a[1]) / l * w, z + (b[0] - a[0]) / l * w]); } });
    for (const p of fine) for (let i = 0; i < 3; i++) { const d = rims.at(p[0], p[1]); if (d >= .08) break; const o = rims.out(p[0], p[1]); p[0] += o[0] * (.08 - d); p[1] += o[1] * (.08 - d); }
    if (fine.some(p => rims.at(p[0], p[1]) < -.15)) return;
    let area = 0, cx = 0, cz = 0; fine.forEach((a, i) => { const b = fine[(i + 1) % fine.length]!, c = a[0] * b[1] - b[0] * a[1]; area += c; cx += (a[0] + b[0]) * c; cz += (a[1] + b[1]) * c; }); if (Math.abs(area) < .36) return; cx /= 3 * area; cz /= 3 * area;
    const d = Math.max(0, rims.at(cx, cz)), o = rims.out(cx, cz), r1 = hash(n * 3.7 + 1), r2 = hash(n * 9.1 + 2), rad = Math.sqrt(Math.abs(area) / 2 / Math.PI), ccw = area > 0;
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, e: number, top: number) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push((x + 20) / 40, (13 - (z - COURT.z)) / 26); aC.push(cx, cz, d, r1); aN.push(o[0], o[1], r2, rad); aF.push(top, e, -y / THICK); };
    fine.forEach((a0, i) => { const b0 = fine[(i + 1) % fine.length]!, [a, b] = ccw ? [b0, a0] : [a0, b0], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez) || 1, far = Math.abs((cx - a[0]) * ez - (cz - a[1]) * ex) / l; let nx = ez / l, nz = -ex / l; if ((a[0] - cx) * nx + (a[1] - cz) * nz < 0) { nx = -nx; nz = -nz; }
      put(cx, 0, cz, 0, 1, 0, far, 1); put(a[0], 0, a[1], 0, 1, 0, 0, 1); put(b[0], 0, b[1], 0, 1, 0, 0, 1);
      const lo = (p: P2): P2 => [cx + (p[0] - cx) * .90, cz + (p[1] - cz) * .90], A = lo(a), B = lo(b); // it narrows downwards, so that its broken side is seen from above when it leans
      put(a[0], 0, a[1], nx, .1, nz, 0, 0); put(A[0], -THICK, A[1], nx, .1, nz, 0, 0); put(b[0], 0, b[1], nx, .1, nz, 0, 0); put(b[0], 0, b[1], nx, .1, nz, 0, 0); put(A[0], -THICK, A[1], nx, .1, nz, 0, 0); put(B[0], -THICK, B[1], nx, .1, nz, 0, 0); });
  });
  const g = new THREE.BufferGeometry(), at = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n)); at("position", pos, 3); at("normal", nor, 3); at("uv", uv, 2); g.setAttribute("uv1", g.getAttribute("uv")); at("aC", aC, 4); at("aN", aN, 4); at("aF", aF, 3); return g;
}
/** Needs `whole(vec2)` and the uniforms of gale6-court. */
export const MOVE = /* glsl */ `attribute vec4 aC, aN; attribute vec3 aF; varying vec3 vF; varying float vRim, vUp, vBr; varying vec2 vTilt;
  vec3 spin(vec3 p, vec3 a, float t) { float c = cos(t), s = sin(t); return p * c + cross(a, p) * s + a * dot(a, p) * (1. - c); }
  /* one crest, steep in front, long behind: x height, y how it leans */ vec2 crest(float T, float d, float H) { if (T < 0.) return vec2(0.); float x = d - .4 - ${RUN.toFixed(1)} * T, w = x > 0. ? 1.25 : 2.3, h = H * exp(-x * x / (w * w)) * mix(1., .72, clamp(d / 9., 0., 1.)); return vec2(h, 2. * x / (w * w) * h); }
  void slab(inout vec3 p, inout vec3 n) {
    float k = smoothstep(0., 1., 1. - whole(aC.xy)) * step(0., uHit), d = aC.z, near = smoothstep(4.4, .5, d), t1 = uHit - max(d - .9, 0.) / ${RUN.toFixed(1)}, t2 = uHit2 - max(d - .9, 0.) / ${RUN.toFixed(1)};
    vec2 w = crest(uHit, d, .98) + crest(uHit2, d, .55); float s1 = t1 > 0. ? 1. - exp(-t1 * 9.) * cos(t1 * 19.) : 0., s2 = t2 > 0. ? 1. - exp(-t2 * 9.) * cos(t2 * 19.) : 0.; s1 = max(s1, .55 * smoothstep(2.6, 1.2, d)); float br = max(smoothstep(0., .05, t1), smoothstep(2.6, 1.2, d)) * k; /* whole until the wave reaches it */
    float lean = clamp(w.y * .74 + near * (.24 + .34 * aC.w) * (s1 + .38 * s2) + (aN.z - .5) * .16 * s1, -.55, .85) * k, up = (w.x + .50 * aN.w * near * (.22 + .3 * aC.w) * s1 + (aC.w - .5) * .20 * s1) * k + .60 * aN.w * abs(sin(lean));
    vec3 c = vec3(aC.x, 0., aC.y), a = normalize(vec3(aN.y, 0., -aN.x) + vec3(aN.z - .5, 0., aC.w - .5) * .7); float turn = (aC.w - .5) * .16 * near * s1 * k;
    p = c + (p - c) * vec3(1. - .05 * br, 1., 1. - .05 * br); p = c + spin(spin(p - c, vec3(0., 1., 0.), turn), a, lean); n = spin(spin(n, vec3(0., 1., 0.), turn), a, lean); p += vec3(aN.x, 0., aN.y) * near * (.16 + .34 * aN.z) * (s1 + .3 * s2) * k; p.y += up; if (k < .004) p.y = -300.;
    vF = aF; vRim = d; vUp = p.y; vBr = br; vec3 up_ = spin(vec3(0., 1., 0.), a, lean); vTilt = up_.xz; }`;
/** Seconds after the contact at which the wave comes to a place `d` metres off the rim. */
export const comes = (d: number, second = false) => Math.max(0, d - .9) / RUN + (second ? AGAIN * F : 0);
