import { finish } from "../finish";
// Meteor Fall r14. These computations run unchanged on a worker or the page.
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const TAU = Math.PI * 2;
const hash = (x: number) => { const v = Math.sin(311.7 + x * 127.1) * 43758.5453; return v - Math.floor(v); };
export const REST = { axis: new THREE.Vector3(.5, .3, -.8).normalize(), angle: 4.65 };
export const ways = ([[-.66, .02, .26, .34, .11], [.26, .06, .64, .46, .15], [.70, .04, -.22, .30, .12], [-.16, .10, -.66, .16, .05]] as const).map(([x, y, z, tilt, slide]) => ({ seed: new THREE.Vector3(x, y, z), d: new THREE.Vector3(x, 0, z).normalize(), tilt, slide }));

/** Value noise, −.5 … .5. */
export const grain = (x: number, y: number, z: number, seed = 0) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = (t: number) => t * t * (3 - 2 * t), a = s(x - X), b = s(y - Y), c = s(z - Z); let o = 0; for (let i = 0; i < 8; i++) { const q = i & 1, r = i >> 1 & 1, t = i >> 2; o += hash((X + q) * 1.31 + (Y + r) * 57.7 + (Z + t) * 113.3 + seed) * (q ? a : 1 - a) * (r ? b : 1 - b) * (t ? c : 1 - c); } return o - .5; };
/** Flat broken faces, rounded a little, with the hollows a fall through air melts into a meteorite. Radius about one. */
export function chipped(...args: Parameters<typeof chipSteps>) { return finish(chipSteps(...args)); }
function* chipSteps(seed: number, detail: number, cuts: number, dents: number, rough: number) {
  const raw = new THREE.IcosahedronGeometry(1, detail); raw.deleteAttribute("uv"); raw.deleteAttribute("normal");
  yield;
  const g = mergeVertices(raw, 1e-4), p = g.getAttribute("position") as THREE.BufferAttribute, d = new THREE.Vector3(), on = (k: number, out = new THREE.Vector3()) => { const y = 2 * hash(k) - 1, w = TAU * hash(k + .37), r = Math.sqrt(1 - y * y); return out.set(r * Math.cos(w), y, r * Math.sin(w)); };
  const planes = Array.from({ length: cuts }, (_, i) => ({ n: on(seed * 13 + i * 1.7), h: .70 + .34 * hash(seed * 7 + i * 2.3) })), pits = Array.from({ length: dents }, (_, i) => ({ n: on(seed * 31 + i * 3.1), a: .16 + .22 * hash(seed + i * 5.3), k: .05 + .08 * hash(seed + i * 7.9) }));
  const noise = (x: number, y: number, z: number) => grain(x, y, z, seed);
  for (let i = 0; i < p.count; i++) {
    if (i % 256 === 0) yield;
    d.fromBufferAttribute(p, i).normalize(); let sum = 0;
    for (const { n, h } of planes) { const c = n.dot(d); if (c > .05) sum += (c / h) ** 46; }
    let r = Math.min(1.3, sum ** (-1 / 46));
    for (const { n, a, k } of pits) { const w = Math.acos(Math.min(1, n.dot(d))) / a; if (w < 1.35) r += w < 1 ? -k * (1 - w * w) : k * .22 * Math.sin((w - 1) / .35 * Math.PI); }
    r += rough * (noise(d.x * 3.1 + 9, d.y * 3.1 + 5, d.z * 3.1 + 7) + .5 * noise(d.x * 7.3 + 19, d.y * 7.3 + 15, d.z * 7.3 + 27) + .26 * noise(d.x * 16 + 39, d.y * 16 + 35, d.z * 16 + 47));
    p.setXYZ(i, d.x * r, d.y * r, d.z * r);
  }
  g.computeVertexNormals(); return g;
}

interface Cut { n: THREE.Vector3; keep: 1 | -1; h: number; salt: number }
/** One part of the boulder `src` as it lies (turned by `rest`): what is on the wrong side of a cut is folded onto a rough broken face, so the part stays closed and fits its neighbours. */
function* part(src: THREE.BufferGeometry, rest: THREE.Quaternion, cuts: readonly Cut[]) {
  const p = src.getAttribute("position") as THREE.BufferAttribute, n = p.count, pos = new Float32Array(n * 3), cut = new Float32Array(n), way = new Float32Array(n * 3), v = new THREE.Vector3(), t = new THREE.Vector3(), back = rest.clone().invert();
  for (let i = 0; i < n; i++) {
    if (i % 512 === 0) yield;
    v.fromBufferAttribute(p, i).applyQuaternion(rest); let c = 0;
    for (let pass = 0; pass < 3; pass++) for (const k of cuts) { const s = v.dot(k.n); t.copy(v).addScaledVector(k.n, -s); const j = k.h + .20 * grain(t.x * 1.7 + k.salt, t.y * 1.7 + 5, t.z * 1.7 + 9) + .09 * grain(t.x * 4.6 + k.salt * 2, t.y * 4.6 + 15, t.z * 4.6 + 19) + .035 * grain(t.x * 12 + k.salt, t.y * 12 + 25, t.z * 12 + 29), over = (s - j) * k.keep; if (over > 0) { v.addScaledVector(k.n, -over * k.keep); way.set([k.n.x * k.keep, k.n.y * k.keep, k.n.z * k.keep], i * 3); c = Math.max(c, Math.min(1, over * 9)); } }
    pos.set([v.x, v.y, v.z], i * 3); cut[i] = c;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(src.index); g.computeVertexNormals();
  const nn = g.getAttribute("normal") as THREE.BufferAttribute, no = new Float32Array(n * 3); for (let i = 0; i < n; i++) { v.fromBufferAttribute(nn, i).applyQuaternion(back); no.set([v.x, v.y, v.z], i * 3); }
  g.setAttribute("aCn", new THREE.BufferAttribute(way, 3)); g.setAttribute("aO", p); g.setAttribute("aNo", new THREE.BufferAttribute(no, 3)); g.setAttribute("aCut", new THREE.BufferAttribute(cut, 1)); return g;
}


export function boulders() { return finish(wholeSteps()); }
function* wholeSteps() {
  return [yield* chipSteps(3, 34, 26, 15, .10), yield* chipSteps(11, 34, 20, 19, .12), yield* chipSteps(23, 34, 30, 12, .13)];
}

export function fragments(src: THREE.BufferGeometry) { return finish(splitSteps(src)); }
function* splitSteps(src: THREE.BufferGeometry) {
  const rest = new THREE.Quaternion().setFromAxisAngle(REST.axis, REST.angle);
  const cuts = ways.map((w, i) => ways.flatMap((o, j): Cut[] => { if (i === j) return []; const a = i < j ? w.seed : o.seed, b = i < j ? o.seed : w.seed, n = b.clone().sub(a).normalize(); return [{ n, keep: i < j ? 1 : -1, h: n.dot(a.clone().add(b).multiplyScalar(.5)), salt: 3 + 7 * Math.min(i, j) + 2.3 * Math.max(i, j) }]; }));
  const result = [];
  for (const c of cuts) result.push(yield* part(src, rest, c));
  return result;
}

export type StoneMesh = {
  index: THREE.TypedArray;
  attributes: { name: string; data: THREE.TypedArray; size: number }[];
};
export function bakeStones() { return finish(stoneSteps()); }
export function* stoneSteps() {
  const whole = yield* wholeSteps();
  const broken = yield* splitSteps(whole[1]!);
  const transfer = new Set<ArrayBuffer>();
  function pack(g: THREE.BufferGeometry): StoneMesh {
    const index = g.index!.array;
    transfer.add(index.buffer as ArrayBuffer);
    const attributes = Object.entries(g.attributes).map(([name, a]) => {
      transfer.add(a.array.buffer as ArrayBuffer);
      return { name, data: a.array, size: a.itemSize };
    });
    return { index, attributes };
  }
  const data = { whole: whole.map(pack), broken: broken.map(pack) };
  return { data, transfer: [...transfer] };
}
