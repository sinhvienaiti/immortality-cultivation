/** Code-drawn dragon head (owner 08/12, research DRAGON_HEAD_CODE_RESEARCH_2026-12-08, approach 1): a TypeScript SDF
 * (smooth-min unions of skull, long flat snout, flared nostrils, brow ridge, cheek fins, two curved horns, carved eye
 * sockets) baked once at load with surface nets (mikolalysenko/isosurface, MIT). The lower jaw is a separate SDF and
 * mesh, hinged at the back of the mouth. Local frame: +x forward (snout), +y up, +z side; the neck centre is the origin,
 * neck radius NECK_R; features are exaggerated so the head reads from the 55° play camera. */
import * as THREE from "three";
import { surfaceNets } from "./vendor/surfacenets";

export const NECK_R = 0.3;
type V = [number, number, number];
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
/** Polynomial smooth min (iq), k in world units. */
const smin = (a: number, b: number, k: number): number => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h); };
const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);
function sphere(p: V, c: V, r: number): number { return Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r; }
function ellipsoid(p: V, c: V, r: V): number {
  const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2];
  const k0 = Math.hypot(x, y, z), k1 = Math.hypot(x / r[0], y / r[1], z / r[2]);
  return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(...r);
}
/** Capsule a→b with radius tapering ra→rb. */
function capsule(p: V, a: V, b: V, ra: number, rb: number): number {
  const pa: V = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], ba: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const h = clamp((pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / (ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2), 0, 1);
  return Math.hypot(pa[0] - ba[0] * h, pa[1] - ba[1] * h, pa[2] - ba[2] * h) - (ra + (rb - ra) * h);
}
/** Curved horn: a chain of tapered capsules. */
function horn(p: V, pts: V[], r0: number, r1: number): number {
  let d = Infinity; const n = pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i]!, b = pts[i + 1]!, ba: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const h = clamp(((p[0] - a[0]) * ba[0] + (p[1] - a[1]) * ba[1] + (p[2] - a[2]) * ba[2]) / (ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2), 0, 1), t = (i + h) / n;
    const ridge = 1 + 0.18 * Math.max(0, Math.sin(t * Math.PI * 14)) * (1 - t); // sdf4: ring ridges, fading to the tip
    d = Math.min(d, capsule(p, a, b, r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n) - (r0 + (r1 - r0) * t) * (ridge - 1));
  }
  return d;
}
const HORN: V[] = [[0.3, 0.26, 0.15], [0.12, 0.44, 0.24], [-0.18, 0.6, 0.31], [-0.55, 0.66, 0.32], [-0.95, 0.6, 0.28]];
export const EYE: V = [0.62, 0.17, 0.22]; // socket centre (z mirrored)

/** Upper head: neck, skull, snout, nostrils, brow, cheek fins, horns; eye sockets carved; mouth slot cut. */
export function headSdf(q: V): number { // r3: pointed horns, slimmer muzzle, small nostrils, bigger fangs
  const p: V = [q[0], q[1], Math.abs(q[2])]; // mirror
  let d = capsule(p, [-0.55, 0, 0], [0.15, 0.02, 0], NECK_R, NECK_R * 1.05);                    // neck into the tube
  d = smin(d, ellipsoid(p, [0.32, 0.06, 0], [0.42, 0.3, 0.33]), 0.12);                         // skull
  const ps: V = [p[0], (p[1] + 0.03) * 1.45, p[2]];                                            // flattened snout
  d = smin(d, capsule(ps, [0.5, 0.02, 0], [1.36, -0.05, 0], 0.27, 0.085), 0.14);                 // r2: sharper muzzle
  d = smin(d, capsule(p, [1.12, 0.07, 0.07], [1.28, 0.08, 0.12], 0.035, 0.045), 0.04);               // flared nostril ridges
  d = smax(d, -sphere(p, [1.34, 0.07, 0.1], 0.045), 0.015);                                      // nostril holes
  d = smin(d, capsule(p, [0.4, 0.3, 0.1], [0.8, 0.29, 0.29], 0.12, 0.09), 0.05);             // r2: heavier brow overhanging the eye
  d = smin(d, capsule(p, [0.45, -0.04, 0.3], [-0.05, 0.06, 0.46], 0.07, 0.015), 0.06);         // cheek fin swept back
  d = smin(d, horn(p, HORN, 0.12, 0.004), 0.05);                                                // horns
  d = smax(d, -sphere(p, EYE, 0.13), 0.03);                                                   // eye socket
  d = smax(d, -capsule(p, [0.5, -0.2, -0.0], [1.5, -0.2, 0], 0.09, 0.06), 0.02); // sdf4: wider mouth line              // mouth slot
  for (const x of [0.72, 0.92, 1.12]) d = Math.min(d, capsule(p, [x, -0.13, 0.15 - (x - 0.7) * 0.12], [x + 0.05, -0.36, 0.15 - (x - 0.7) * 0.12], 0.055, 0.004)); // fangs
  return d;
}
/** Lower jaw, in its own frame (hinge at the origin): a tapering flattened capsule with a chin. */
export const JAW_HINGE: V = [0.2, -0.14, 0];
export function jawSdf(q: V): number {
  const p: V = [q[0], q[1], Math.abs(q[2])];
  const pj: V = [p[0], (p[1] + 0.06) * 1.6, p[2]];
  let d = capsule(pj, [0.0, 0, 0], [1.05, -0.02, 0], 0.2, 0.12);
  d = smin(d, capsule(p, [0.05, -0.04, 0.17], [0.55, -0.1, 0.2], 0.05, 0.03), 0.04);           // jaw line ridge
  return d;
}

function bake(f: (p: V) => number, lo: V, hi: V, n: number): THREE.BufferGeometry {
  const dims: V = [n, Math.round(n * (hi[1] - lo[1]) / (hi[0] - lo[0])), Math.round(n * (hi[2] - lo[2]) / (hi[0] - lo[0]))];
  const m = surfaceNets(dims, (x: number, y: number, z: number) => f([x, y, z]), [lo, hi]) as { positions: V[]; cells: V[] };
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(m.positions.flat(), 3));
  g.setIndex(m.cells.flat()); g.computeVertexNormals();
  return g;
}
export interface DragonHeadGeo { head: THREE.BufferGeometry; jaw: THREE.BufferGeometry; ms: number }
/** Bake both meshes; n = samples along x (~64). */
export function bakeDragonHead(n = 64): DragonHeadGeo {
  const t0 = performance.now();
  const head = bake(headSdf, [-1.05, -0.45, -0.56], [1.5, 0.82, 0.56], n);
  const jaw = bake(p => jawSdf([p[0], p[1], p[2]]), [-0.3, -0.4, -0.35], [1.3, 0.25, 0.35], Math.round(n * 0.7));
  return { head, jaw, ms: performance.now() - t0 };
}
