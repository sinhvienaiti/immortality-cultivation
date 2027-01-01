import { backstage } from "../../../backstage";
// The same measurements, colour samples and distance fields on either thread.
// Compressed sidecars cannot supply the embedded bitmap read by paint().
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { prepareBlade, bladeSteps } from "../sword-guard-v17-kit";
import type { Sheaths } from "./storm-forge";

export async function bakeBlades(urls: string[], sheaths: Sheaths) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const models = [];
  // Keep only one decoded GLB and its temporary triangle arrays live at a time.
  for (const url of urls) {
    const { scene } = await loader.loadAsync(url);
    scene.updateMatrixWorld(true);
    const src = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    // The dedicated worker has no frame loop. A retry on the page shares the prep budget.
    const page = typeof document !== "undefined";
    const blade = page ? await backstage.steps(bladeSteps(src, 1)) : prepareBlade(src, 1);
    if (page) await backstage.turn(true);
    const { full, lite } = paint(blade.geometry, src.geometry.index, blade.guard, blade.profile, src.material.map!);
    if (page) await backstage.turn(true);
    const fine = keen(full, blade.guard), plain = keen(lite, blade.guard);
    if (page) await backstage.turn(true);
    sheaths.bake(fine, models.length, Math.max(1, .0335 / fine.userData.half));
    models.push({ fine, plain });
  }
  return models;
}

/** The sword of the held picture: its own hilt, and below the guard a straight, slender, keen blade of the same breadth, two planes and a ridge, a little longer than the model's. Length stays 1, the point at −½. */
function keen(g: THREE.BufferGeometry, guard: number) {
  const LONG = 1.20, k = 1 / LONG, p = g.getAttribute("position"), n = g.getAttribute("normal"), b = g.getAttribute("aBlade"), t = g.getAttribute("aTint"), ix = g.index!, wide: number[] = []; for (let i = 0; i < p.count; i++) { const L = p.getY(i) + .5; if (L > guard * .45 && L < guard * .82) wide.push(Math.abs(p.getZ(i))); } wide.sort((x, y) => x - y); const half = Math.min(.040, wide[Math.floor(wide.length * .93)] ?? .03) * k, G = 1 - (1 - guard) * k;
  const P: number[] = [], N: number[] = [], B: number[] = [], T: number[] = [], I: number[] = [], to = new Map<number, number>(); for (let i = 0; i < ix.count; i += 3) { const c = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (!c.some(j => b.getX(j) > .01)) continue; for (const j of c) { let q = to.get(j); if (q === undefined) { to.set(j, q = P.length / 3); P.push(p.getX(j) * k, .5 - (.5 - p.getY(j)) * k, p.getZ(j) * k); N.push(n.getX(j), n.getY(j), n.getZ(j)); B.push(b.getX(j), 0); T.push(t.getX(j), t.getY(j), t.getZ(j)); } I.push(q); } }
  const ROWS = 30, cols = [-1, -.74, 0, .74, 1]; for (const face of [1, -1]) { const from = P.length / 3; for (let r = 0; r <= ROWS; r++) { const u = (r / ROWS) ** 1.35, L = u * (G + .01), tip = Math.min(1, L / .15), w = half * (.80 + .20 * Math.min(1, L / (G * .9))) * (1 - (1 - tip) ** 2) ** .72; for (const c of cols) { P.push(face * half * .26 * (c === 0 ? 1 : Math.abs(c) < 1 ? .42 : 0) * Math.min(1, w / half + .02), L - .5, c * w); N.push(face, 0, 0); B.push(0, c); T.push(.5, .55, .6); } } for (let r = 0; r < ROWS; r++) for (let c = 0; c < 4; c++) { const q = from + r * 5 + c; I.push(q, q + 1, q + 5, q + 1, q + 6, q + 5); } }
  const o = new THREE.BufferGeometry(); o.userData.half = half; o.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); o.setAttribute("aBlade", new THREE.Float32BufferAttribute(B, 2)); o.setAttribute("aTint", new THREE.Float32BufferAttribute(T, 3)); o.setIndex(I); console.info("[storm-swords] keen", "half", half.toFixed(4), "guard", G.toFixed(3), "tri", I.length / 3); return o;
}
/** The painted colour of a sword laid into its corners, how far each lies from the ridge towards the edge, and what is hilt; and the same sword again with a tenth of the corners. */
function paint(flat: THREE.BufferGeometry, index: THREE.BufferAttribute | null, guard: number, profile: THREE.DataTexture, map: THREE.Texture) {
  const S = 256, c = typeof document === "undefined" ? new OffscreenCanvas(S, S) : document.createElement("canvas"); c.width = c.height = S; const ctx = c.getContext("2d", { willReadFrequently: true })!; ctx.drawImage(map.image as CanvasImageSource, 0, 0, S, S); const px = ctx.getImageData(0, 0, S, S).data, lin = (v: number) => (v / 255) ** 2.2, rows = profile.image.data as unknown as Uint16Array, clamp = (x: number) => Math.max(0, Math.min(1, x));
  const fp = flat.getAttribute("position"), fn = flat.getAttribute("normal"), fu = flat.getAttribute("uv"); let n = fp.count; const id = index ? index.array : Array.from({ length: n }, (_, i) => i); if (index) { n = 0; for (let i = 0; i < index.count; i++) n = Math.max(n, index.getX(i) + 1); }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), B = new Float32Array(n * 2), T = new Float32Array(n * 3); for (let i = 0; i < id.length; i++) { const j = id[i]!; P.set([fp.getX(i), fp.getY(i), fp.getZ(i)], j * 3); N.set([fn.getX(i), fn.getY(i), fn.getZ(i)], j * 3); const x = Math.min(S - 1, Math.max(0, Math.floor((((fu.getX(i) % 1) + 1) % 1) * S))), y = Math.min(S - 1, Math.max(0, Math.floor((((fu.getY(i) % 1) + 1) % 1) * S))), o = (y * S + x) * 4; T.set([lin(px[o]!), lin(px[o + 1]!), lin(px[o + 2]!)], j * 3); }
  const kind = (x: number, y: number, z: number): [number, number] => { const L = y + .5, half = THREE.DataUtils.fromHalfFloat(rows[Math.max(0, Math.min(rows.length - 1, Math.floor(L * rows.length)))]!); void x; return [clamp((L - guard + .035) / .03), clamp(Math.abs(z) / Math.max(.004, half))]; };
  for (let j = 0; j < n; j++) B.set(kind(P[j * 3]!, P[j * 3 + 1]!, P[j * 3 + 2]!), j * 2); const make = (p: Float32Array, nn: Float32Array, b: Float32Array, t: Float32Array, ix: number[] | ArrayLike<number>) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nn, 3)); g.setAttribute("aBlade", new THREE.BufferAttribute(b, 2)); g.setAttribute("aTint", new THREE.BufferAttribute(t, 3)); g.setIndex(Array.from(ix)); return g; };
  const cell = new Map<string, number>(), to = new Int32Array(n), sum: number[][] = [], many: number[] = []; for (let j = 0; j < n; j++) { const y = P[j * 3 + 1]!, hilt = y + .5 > guard - .04, key = [Math.round(P[j * 3]! / (hilt ? .016 : .011)), Math.round(y / (hilt ? .016 : .034)), Math.round(P[j * 3 + 2]! / (hilt ? .015 : .0095))].join(); let i = cell.get(key); if (i === undefined) { cell.set(key, i = many.length); many.push(0); sum.push(new Array<number>(9).fill(0)); } to[j] = i; many[i]!++; for (let k = 0; k < 3; k++) { sum[i]![k]! += P[j * 3 + k]!; sum[i]![3 + k]! += N[j * 3 + k]!; sum[i]![6 + k]! += T[j * 3 + k]!; } }
  const m = many.length, p2 = new Float32Array(m * 3), n2 = new Float32Array(m * 3), b2 = new Float32Array(m * 2), t2 = new Float32Array(m * 3), out: number[] = []; for (let i = 0; i < m; i++) { const s = sum[i]!, w = 1 / many[i]!; p2.set([s[0]! * w, s[1]! * w, s[2]! * w], i * 3); const l = Math.hypot(s[3]!, s[4]!, s[5]!) || 1; n2.set([s[3]! / l, s[4]! / l, s[5]! / l], i * 3); t2.set([s[6]! * w, s[7]! * w, s[8]! * w], i * 3); b2.set(kind(p2[i * 3]!, p2[i * 3 + 1]!, p2[i * 3 + 2]!), i * 2); }
  const seen = new Set<string>(); for (let i = 0; i < id.length; i += 3) { const a = to[id[i]!]!, b = to[id[i + 1]!]!, d = to[id[i + 2]!]!; if (a === b || b === d || a === d) continue; const key = [a, b, d].sort((x, y) => x - y).join(); if (seen.has(key)) continue; seen.add(key); out.push(a, b, d); } flat.dispose();
  console.info("[storm-swords] light sword", out.length / 3, "triangles"); return { full: make(P, N, B, T, id), lite: make(p2, n2, b2, t2, out) };
}
