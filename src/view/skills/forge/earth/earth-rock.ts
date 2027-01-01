import { finish } from "../finish";
import { forMatch } from "../../../match-resources";
// Source: captures/tu-tien/element-swords/tho-r11-src/earth-rock.ts sha256 43bf503b2bd6 @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** Rock of the earth sword, r8 (Claude, 24/12/2026). `Teeth`: great teeth of layered rock that are forced up out of the court and close over it; `Blocks`: solid stones that fly, lie and roll; `Pit`: the wound in the court, strata down to
 * molten gold; `Mineral`: ambientCG Rock035 (CC0) on three sides. `value` and `chipped` are those of meteor-fall-stone.ts (Meteor Fall r14). World metres, seconds. */
import * as THREE from "three";
import { gameImages } from "../../../game-assets";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { hash, TAU, type Tone } from "../light-skill-kit";

type U = Record<string, THREE.IUniform>;
export const value = (x: number, y: number, z: number, seed = 0) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = (t: number) => t * t * (3 - 2 * t), a = s(x - X), b = s(y - Y), c = s(z - Z); let o = 0; for (let i = 0; i < 8; i++) { const q = i & 1, r = i >> 1 & 1, t = i >> 2; o += hash((X + q) * 1.31 + (Y + r) * 57.7 + (Z + t) * 113.3 + seed) * (q ? a : 1 - a) * (r ? b : 1 - b) * (t ? c : 1 - c); } return o - .5; };
/** A broken stone, radius about one: flat faces, their edges a little worn, beds that stand out in steps. */
export function chipped(seed: number, detail: number, cuts: number, rough: number, edge = 40): THREE.BufferGeometry {
  const raw = new THREE.IcosahedronGeometry(1, detail); raw.deleteAttribute("uv"); raw.deleteAttribute("normal"); const g = mergeVertices(raw, 1e-4), p = g.getAttribute("position") as THREE.BufferAttribute, d = new THREE.Vector3(), on = (k: number) => { const y = 2 * hash(k) - 1, w = TAU * hash(k + .37), r = Math.sqrt(1 - y * y); return new THREE.Vector3(r * Math.cos(w), y, r * Math.sin(w)); };
  const planes = Array.from({ length: cuts }, (_, i) => ({ n: on(seed * 13 + i * 1.7), h: .62 + .42 * hash(seed * 7 + i * 2.3) }));
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); let sum = 0; for (const { n, h } of planes) { const c = n.dot(d); if (c > .05) sum += (c / h) ** edge; } let r = Math.min(1.25, sum ** (-1 / edge)); const bed = Math.floor(d.y * r * 4.2 + .5 * value(d.x * 2, 3, d.z * 2, seed)); r *= 1 - .06 * hash(bed * 3.7 + seed); r += rough * (value(d.x * 3.1 + 9, d.y * 3.1 + 5, d.z * 3.1 + 7, seed) + .5 * value(d.x * 7.3 + 19, d.y * 7.3 + 15, d.z * 7.3 + 27, seed)); p.setXYZ(i, d.x * r, d.y * r, d.z * r); }
  g.computeVertexNormals(); return g;
}
let split: THREE.DataTexture | null = null;
/** Where stone splits: distance to the edge between two broken cells, large cells in r, small ones in g. It tiles; a crack drawn from it is as wide as one says, everywhere. */
function splits(size = 512): THREE.DataTexture { return finish(splitSteps(size)); }
export function* splitSteps(size = 512) {
  if (split) return forMatch(split); let k = 7411; const R = () => (k = k * 16807 % 2147483647) / 2147483647, out = new Uint8Array(size * size * 4).fill(255), T = Math.PI * 2; for (const [c, n] of [6, 15].entries()) { const px = Array.from({ length: n * n }, () => [.08 + .84 * R(), .08 + .84 * R()] as const); for (let y = 0; y < size; y++) {
    yield;
    for (let x = 0; x < size; x++) { const u0 = x / size, v0 = y / size, u = (u0 + .018 * Math.sin(T * (2 * v0 + u0)) + .010 * Math.sin(T * (5 * v0 - 3 * u0)) + .005 * Math.sin(T * (13 * v0 + 9 * u0))) * n, v = (v0 + .018 * Math.sin(T * (2 * u0 - v0)) + .010 * Math.sin(T * (5 * u0 + 4 * v0)) + .005 * Math.sin(T * (11 * u0 - 12 * v0))) * n, i0 = Math.floor(u), j0 = Math.floor(v); let a = 9, b = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = px[(((j0 + j) % n) + n) % n * n + (((i0 + i) % n) + n) % n]!, d = Math.hypot(i0 + i + q[0] - u, j0 + j + q[1] - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; } out[(y * size + x) * 4 + c] = Math.min(255, (b - a) * 300); }
    }
  }
  const t = new THREE.DataTexture(out, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return forMatch(split = t);
}
export interface Mineral { /** Its relief, as a normal map. */ worn: { value: THREE.Texture | null }; split: { value: THREE.Texture }; rock: { value: THREE.Texture | null }; /** Where the gold burns (world), how strong. */ lamp: { value: THREE.Vector4 }; /** Daylight left, 0…1. */ day: { value: number } }
export const mineral = (): Mineral => ({ worn: { value: null }, split: { value: splits() }, rock: { value: null }, lamp: { value: new THREE.Vector4() }, day: { value: 1 } });
export async function loadMineral(m: Mineral, base: string, upload?: (t: THREE.Texture) => void) { const from = base.replace(/forge\/vfx\/$/, "") + "third-party/ambientcg/Rock035/Rock035_", load = gameImages; [m.rock.value, m.worn.value] = await Promise.all(["2K-JPG_Color", "1K-JPG_NormalGL"].map(async n => { const t = await load.loadAsync(from + n + ".jpg"); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; upload?.(t); return t; })) as [THREE.Texture, THREE.Texture]; }
/** Slate, blue in the light, violet in the shade; ochre and pale beds; worn edges; gold from inside. L: its own metres, NL its own normal, bed: metres across the beds, open: how far its cracks have opened 0…1, heat: gold in them. */
export const ROCK = /* glsl */ `
uniform sampler2D uRock, uNoise, uWorn, uSplit; uniform float uTime, uDay; uniform vec4 uLamp; const vec3 KEY = vec3(-.449, .778, .439);
vec3 tri(vec3 p, vec3 n) { vec3 w = pow(abs(n), vec3(5.)); w /= dot(w, vec3(1.)); return min(vec3(1.5), (texture2D(uRock, p.zy).rgb * w.x + texture2D(uRock, p.xz).rgb * w.y + texture2D(uRock, p.xy).rgb * w.z) * 3.8); }
/** The rock's own relief, seen from three sides; in its own axes. */
vec3 worn(vec3 p, vec3 n, float k) { vec3 w = pow(abs(n), vec3(5.)); w /= dot(w, vec3(1.)); vec2 a = texture2D(uWorn, p.zy).xy * 2. - 1., b = texture2D(uWorn, p.xz).xy * 2. - 1., c = texture2D(uWorn, p.xy).xy * 2. - 1.; return (vec3(0., a.y, a.x) * w.x + vec3(b.x, 0., b.y) * w.y + vec3(c.x, c.y, 0.) * w.z) * k; }
vec2 cracks(vec3 p, vec3 n) { vec3 w = pow(abs(n), vec3(4.)); w /= dot(w, vec3(1.)); return texture2D(uSplit, p.zy).rg * w.x + texture2D(uSplit, p.xz).rg * w.y + texture2D(uSplit, p.xy).rg * w.z; }
vec3 PLAIN; // the last rock without its cracks
vec3 rock(vec3 L, vec3 W, mat3 R3, vec3 NL, float bed, float open, float heat, float face) {
  vec3 t1 = tri(L * .13, NL), t2 = tri(L * .41 + .3, NL); const vec3 G = vec3(.3, .5, .2); float g1 = dot(t1, G), g2 = dot(t2, G), g = .58 * g1 + .42 * g2, wav = texture2D(uNoise, L.xz * .045 + .2).r - .5, b = bed + 1.3 * wav + .25 * (g1 - .6);
  float n1 = texture2D(uNoise, vec2(b * .085, .37)).r, n2 = texture2D(uNoise, vec2(b * .31 + .4, .71)).r, line = smoothstep(.60, .74, texture2D(uNoise, vec2(b * .80, .13)).r); vec3 n = normalize(R3 * (NL * face + worn(L * .13, NL, .85) + worn(L * .41 + .3, NL, .50)));
  vec3 alb = mix(vec3(.205, .208, .232), vec3(.44, .425, .415), smoothstep(.48, .66, n1)); alb = mix(alb, vec3(.36, .245, .150), smoothstep(.60, .72, n2) * .62); alb = mix(alb, vec3(.060, .058, .068), max(line * .60, smoothstep(.42, .33, n1) * .55)); alb *= .25 + 1.45 * smoothstep(.10, 1.05, g);
  vec3 v = normalize(cameraPosition - W); float key = max(0., dot(n, KEY)), sky = .5 + .5 * n.y, up = smoothstep(.55, .95, n.y) * smoothstep(.45, .8, g); alb = mix(alb, vec3(.42, .36, .30) * (.4 + .8 * g), up * .40); // dust lies on its ledges
  vec3 c = alb * 1.15 * uDay * (vec3(1.0, 1.03, 1.14) * key * 2.7 + vec3(.20, .185, .31) * (.18 + .62 * sky)) + vec3(.70, .82, 1.1) * pow(max(0., dot(n, normalize(KEY + v))), 24.) * g * .20 * uDay + vec3(.30, .29, .46) * pow(1. - max(0., dot(n, v)), 4.) * .20 * uDay;
  vec3 l = uLamp.xyz - W; float d = length(l), near = uLamp.w * 34. / (34. + d * d); c += (alb * 1.5 + .025) * vec3(2.6, 1.22, .30) * near * (max(0., dot(n, l / d)) + .06);
  PLAIN = c;
  // Cracks: dark while they are cold, then gold comes up in them.
  if (open > .01) { vec2 d2 = cracks(L * .062 + .05 * wav, NL); float some = smoothstep(.42, .60, texture2D(uNoise, L.yz * .035 + L.x * .02).r + .22 * open), wide = .020 + .055 * open, k1 = smoothstep(wide, wide * .35, d2.r) * some, k2 = smoothstep(wide * .8, wide * .2, d2.g) * some * smoothstep(.35, .9, open), at = max(k1, k2 * .8), near2 = (exp(-d2.r * 9.) + .5 * exp(-d2.g * 11.)) * some;
    c *= 1. - .88 * at; c += heat * (at * mix(vec3(1.2, .28, .03), vec3(4.2, 2.6, .95), smoothstep(.25, 1.1, heat)) + near2 * vec3(.85, .28, .045) * (.25 + 1.2 * g) * heat); }
  return c;
}`;
const shared = (t: Tone, m: Mineral): U => ({ uTime: t.time, uNoise: t.grain, uRock: m.rock, uWorn: m.worn, uSplit: m.split, uLamp: m.lamp, uDay: m.day });
const mesh = (parent: THREE.Object3D, g: THREE.BufferGeometry, mat: THREE.ShaderMaterialParameters, order: number, name: string) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial(mat)); m.frustumCulled = m.visible = false; m.renderOrder = order; m.name = name; parent.add(m); return m; };

// ── The teeth ────────────────────────────────────────────────────────────────────────────────────────────────────────
export const TEETH = 9;
/** Bearing (rad), radius of its foot (m), length, half its breadth, thickness. The ring is flat toward the hero, who stands outside it. */
export interface Tooth { w: number; R: number; len: number; half: number; thick: number; seed: number }
export const ring = (seed: number): Tooth[] => Array.from({ length: TEETH }, (_, i) => { const h = (k: number) => hash(seed * 3.1 + i * 7.7 + k), w = TAU * (i + .42 * (h(1) - .5)) / TEETH + .3, R = (8.7 - 2.6 * Math.sin(w)) * (.95 + .10 * h(2)); return { w, R, len: R * (1.74 + .22 * h(3)), half: Math.PI * R / TEETH * (1.20 + .24 * h(4)) * (i === 0 || i === 4 ? 1.24 : i === 5 || i === 8 ? 1.06 : .95), thick: 1.15 + .13 * R * (.8 + .5 * h(5)), seed: i * 3.7 + 1 + seed }; });
/** rise 0…1 out of the ground, lean at the foot and curl to the tip (rad, inward), shift outward (m). */
export interface Pose { rise: number; lean: number; curl: number; out: number }
export function* toothGeometry(ts: readonly Tooth[]) {
  const pos: number[] = [], own: number[] = [], ix: number[] = [], A = 60, B = 104;
  for (const [id, t] of ts.entries()) {
    const h = (k: number) => hash(t.seed * 5.3 + k), first = pos.length / 3, K = 7, planes = Array.from({ length: K }, (_, k) => ({ a: TAU * (k + .8 * (h(k) - .5)) / K, d: .70 + .34 * h(k + 20), lean: .55 * (h(k + 30) - .5) })), beds = Math.round(t.len / 2.1), tipA = TAU * h(50), tilt = .10 * (h(51) - .5);
    for (let b = 0; b <= B; b++) {
      if (b % 16 === 0) yield;
      const s0 = -.16 + 1.16 * b / B; for (let a = 0; a < A; a++) {
      const w = TAU * a / A, c = Math.cos(w), q = Math.sin(w); let sum = 0; for (const p of planes) { const e = Math.cos(w - p.a - .25 * s0); if (e > .05) sum += (e / (p.d + p.lean * s0)) ** 44; } let r = Math.min(1.25, sum ** (-1 / 44));
      const top = 1 - .10 * h(52) - .085 * (1 + Math.cos(w - tipA)) * (.6 + h(53)) - .05 * value(c * 2 + 5, q * 2, t.seed) - (id === 5 ? .36 * Math.exp(-(((q - .12) / .34) ** 2)) : 0) - (id === 8 ? .27 + .16 * value(c * 2.6, q * 2.6, 3.1) + .07 * q : 0), s = Math.min(s0, top), over = Math.max(0, s0 - top), y = s * t.len, wavy = .5 * value(c * 1.5, y * .1, q * 1.5, t.seed), bed = Math.floor((s + tilt * q) * beds + wavy);
      r *= (1 - .075 * hash(bed * 2.9 + t.seed) - .13 * hash(Math.floor((s0 + .3 * q) * beds * .55) * 7.1 + Math.floor(w * 1.27 + .4) * 3.3 + t.seed)) * (1 - Math.min(1, over / Math.max(.02, 1 - top)) ** 1.5); const taper = Math.max(0, 1 - Math.max(0, s)) ** .62 * .90 + .10, half = t.half * taper, thick = t.thick * (1 - .55 * Math.max(0, s)); let x = thick * r * c + .42 * value(bed * 1.7, 2, t.seed), z = half * r * q + .30 * value(bed * 2.3, 9, t.seed);
      const n = .85 * value(x * .38, y * .30, z * .38, t.seed) + .20 * value(x * 1.3 + 7, y * .8, z * 1.3, t.seed) + .09 * value(x * 3.3, y * 2.1 + 3, z * 3.3, t.seed); x += n * c * 1.3; z += n * q * 1.3; pos.push(x, y - over * .3 * t.len, z); own.push(id, Math.abs(z) / Math.max(.3, half), s, t.seed % 17);
      if (b < B) { const i = first + b * A + a, j = first + b * A + (a + 1) % A; ix.push(i, i + A, j, j, i + A, j + A); } } }
  }
  yield;
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aOwn", new THREE.Float32BufferAttribute(own, 4)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
/** Middle line of a tooth, y metres along it from the ground: how far inward, how high, which way it points. */
const line = (t: Tooth, p: Pose, y: number) => { const k = p.curl / t.len, a = p.lean + k * Math.max(0, y); return y <= 0 || Math.abs(k) < 1e-4 ? { i: Math.sin(p.lean) * y, h: Math.cos(p.lean) * y, a } : { i: (Math.cos(p.lean) - Math.cos(a)) / k, h: (Math.sin(a) - Math.sin(p.lean)) / k, a }; };
export class Teeth {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U; readonly poses: Pose[] = Array.from({ length: TEETH }, () => ({ rise: 0, lean: 0, curl: 0, out: 0 })); private readonly b = Array.from({ length: TEETH }, () => new THREE.Vector4()); private readonly p = Array.from({ length: TEETH }, () => new THREE.Vector4());
  constructor(parent: THREE.Object3D, t: Tone, m: Mineral, readonly all: readonly Tooth[], order: number, shape?: THREE.BufferGeometry) {
    this.u = { ...shared(t, m), uAt: { value: new THREE.Vector3() }, uBase: { value: this.b }, uPose: { value: this.p }, uOpen: { value: 0 }, uHeat: { value: 0 }, uJoint: { value: 0 }, uFoot: { value: 0 } }; all.forEach((x, i) => this.b[i]!.set(x.w, x.R, x.len, x.seed));
    this.mesh = mesh(parent, shape ?? finish(toothGeometry(all)), { side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: /* glsl */ `
      attribute vec4 aOwn; uniform vec3 uAt; uniform vec4 uBase[${TEETH}], uPose[${TEETH}]; varying vec3 vW, vL, vNL; varying mat3 vR; varying vec4 vO;
      void main() { int i = int(aOwn.x + .5); vec4 B = uBase[i], P = uPose[i]; float y = position.y - (1. - P.x) * B.z * 1.06, k = P.z / B.z, a = P.y + k * max(0., y); vec2 c = y <= 0. || abs(k) < 1e-4 ? vec2(sin(P.y), cos(P.y)) * y : vec2(cos(P.y) - cos(a), sin(a) - sin(P.y)) / k, o = vec2(-cos(a), sin(a)); c += o * position.x;
        vec3 dir = vec3(cos(B.x), 0., sin(B.x)), side = vec3(-dir.z, 0., dir.x); vW = uAt + dir * (B.y + P.w - c.x) + side * position.z + vec3(0., c.y, 0.); vR = mat3(dir * -o.x + vec3(0., o.y, 0.), dir * -sin(a) + vec3(0., cos(a), 0.), side); vL = position + B.w * 7.; vNL = normal; vO = vec4(aOwn.yz, B.w, position.x); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: ROCK + /* glsl */ `
      uniform float uOpen, uHeat, uJoint, uFoot; varying vec3 vW, vL, vNL; varying mat3 vR; varying vec4 vO; // edge 0…1, height 0…1, seed, across
      void main() { if (vW.y < -.04) discard; vec3 nl = normalize(vNL); vec3 c = rock(vL, vW, vR, nl, vL.y + .22 * vL.z, uOpen, uHeat, dot(vR * nl, cameraPosition - vW) < 0. ? -1. : 1.);
        c *= mix(.35, 1., smoothstep(-.1, 2.2, vW.y)); float grit = texture2D(uNoise, vL.zy * .22).r, edge = smoothstep(.80 - .10 * uJoint, 1.02, vO.x + .30 * (grit - .5)) ; c += uJoint * edge * mix(vec3(1.3, .42, .06), vec3(4.4, 2.9, 1.15), edge * min(1., uJoint)) * (.30 + 1.1 * grit); if (uFoot > .01) { float low = exp(-max(0., vW.y) * .62) * smoothstep(-.1, 1.0, vW.y + 1.5 * (grit - .62)), k9 = exp(-cracks(vL * .075, nl).r * 8.) + .35 * exp(-cracks(vL * .075, nl).g * 9.); c += uFoot * low * (vec3(.75, .20, .022) * (.25 + .8 * grit) + mix(vec3(1.3, .36, .03), vec3(3.4, 2.0, .55), low) * k9 * 1.1); } gl_FragColor = vec4(c, 1.); }` }, order, "es-teeth");
    // Resolve self-occlusion before sampling the rock on both sides of the
    // folded teeth. Keep the exact ground cut and the same animated vertices.
    const depth = mesh(this.mesh, this.mesh.geometry, {
      uniforms: this.u, vertexShader: this.mesh.material.vertexShader,
      fragmentShader: "varying vec3 vW; void main() { if (vW.y < -.04) discard; gl_FragColor = vec4(0.); }",
      side: THREE.DoubleSide, colorWrite: false,
    }, order - .001, "es-teeth-depth");
    depth.visible = true;
  }
  show(at: THREE.Vector3, o: { open: number; heat: number; joint: number }) { (this.u.uAt!.value as THREE.Vector3).copy(at); this.poses.forEach((q, i) => this.p[i]!.set(q.rise, q.lean, q.curl, q.out)); this.u.uOpen!.value = o.open; this.u.uHeat!.value = o.heat; this.u.uJoint!.value = o.joint; this.mesh.visible = this.poses.some(q => q.rise > .002); }
  hide() { this.mesh.visible = false; }
  /** A place on tooth i: s along it 0…1, z across it −1…1. */
  place(i: number, s: number, z: number, out: THREE.Vector3) { const t = this.all[i]!, p = this.poses[i]!, q = line(t, p, s * t.len - (1 - p.rise) * t.len * 1.06), r = t.R + p.out - q.i, c = Math.cos(t.w), n = Math.sin(t.w), b = z * t.half * (Math.max(0, 1 - s) ** .62 * .90 + .10); return out.set(c * r - n * b, q.h, n * r + c * b).add(this.u.uAt!.value as THREE.Vector3); }
}

// ── Solid stones ─────────────────────────────────────────────────────────────────────────────────────────────────────
type Cut = { cuts: number; rough: number; edge: number };
export const hugeCut = { cuts: 11, rough: .075, edge: 95 };
export function* blockShapes(detail: number, form?: Cut) {
  const shapes: THREE.BufferGeometry[] = [];
  for (const [i, seed] of [3, 11, 23].entries()) {
    yield;
    shapes.push(form ? chipped(seed + 40, detail, form.cuts + i, form.rough, form.edge) : chipped(seed, detail, 20 + i * 3, .13));
  }
  return shapes;
}
export function* earthBlocks() {
  const big = yield* blockShapes(9), small = yield* blockShapes(3), huge = yield* blockShapes(12, hugeCut);
  return { big, small, huge };
}
export type EarthBlocks = Record<"big" | "small" | "huge", THREE.BufferGeometry[]>;

export class Blocks {
  readonly meshes: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>[]; private readonly heat: THREE.InstancedBufferAttribute[]; private readonly n: number[] = [0, 0, 0]; private readonly m = new THREE.Matrix4(); readonly u: U;
  constructor(parent: THREE.Object3D, t: Tone, m: Mineral, readonly cap: number, order: number, detail = 9, name = "es-blocks", form?: Cut, shapes?: THREE.BufferGeometry[]) {
    this.u = { ...shared(t, m), uTint: { value: new THREE.Vector3(1, 1, 1) }, uTorn: { value: 0 }, uFore: { value: 0 } }; const each = Math.ceil(cap / 3) + 2; this.heat = []; this.meshes = (shapes ?? finish(blockShapes(detail, form))).map((g, i) => { const h = new THREE.InstancedBufferAttribute(new Float32Array(each * 2), 2); h.setUsage(THREE.DynamicDrawUsage); g.setAttribute("iHeat", h); this.heat.push(h);
      const q = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: /* glsl */ `attribute vec2 iHeat; uniform float uFore; varying vec3 vW, vL, vNL; varying mat3 vR; varying vec2 vH; void main() { vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xyz; mat3 r = mat3(instanceMatrix); vec3 s = vec3(length(r[0]), length(r[1]), length(r[2])); vR = mat3(r[0] / s.x, r[1] / s.y, r[2] / s.z); vL = position * s + iHeat.y * 11.; vNL = normalize(normal / s); vH = iHeat; vec4 e9 = viewMatrix * w; gl_Position = projectionMatrix * e9; if (uFore > .01) { e9.z += uFore; vec4 f9 = projectionMatrix * e9; gl_Position.z = f9.z / f9.w * gl_Position.w; } }`, fragmentShader: ROCK + /* glsl */ `uniform float uTorn; uniform vec3 uTint; varying vec3 vW, vL, vNL; varying mat3 vR; varying vec2 vH; void main() { vec3 nl = normalize(vNL), c = rock(vL, vW, vR, nl, vL.y, .06 + .26 * smoothstep(.02, .6, vH.x), vH.x, 1.) * uTint; if (uTorn > .01) { float g9 = texture2D(uNoise, vL.xz * .30 + vL.y * .1).r, f9 = smoothstep(.15, .80, -nl.y + .9 * (g9 - .5)) * uTorn * min(1.2, vH.x * 1.5); c = mix(c, mix(vec3(.30, .022, .002), mix(vec3(1.15, .22, .010), vec3(2.3, 1.15, .20), smoothstep(.62, 1.0, g9 + .30 * vH.x)), smoothstep(.34, .66, g9 + .22 * vH.x)), min(1., f9)); } gl_FragColor = vec4(c, 1.); }` }), each); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.frustumCulled = q.visible = false; q.renderOrder = order; q.name = name + i; q.count = 0; parent.add(q); return q; });
  }
  begin() { this.n.fill(0); }
  add(i: number, p: THREE.Vector3, q: THREE.Quaternion, size: THREE.Vector3, heat: number) { const k = i % 3, n = this.n[k]!; if (n >= this.meshes[k]!.instanceMatrix.count) return; this.m.compose(p, q, size); this.meshes[k]!.setMatrixAt(n, this.m); this.heat[k]!.setXY(n, heat, hash(i * 1.7)); this.n[k] = n + 1; }
  end() { this.meshes.forEach((m, k) => { m.count = this.n[k]!; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = this.heat[k]!.needsUpdate = true; }); }
  hide() { for (const m of this.meshes) m.visible = false; }
}

// ── The wound ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** How far the hole reaches at a bearing against its mean radius; the same in the shader. */
export const rim = (w: number) => 1 + .17 * Math.sin(2 * w + .8) + .11 * Math.sin(3 * w + 2.4) + .07 * Math.sin(5 * w + .5) + .045 * Math.sin(9 * w + 1.9);
export const RIM = "float rimAt(float w) { return 1. + .17 * sin(2. * w + .8) + .11 * sin(3. * w + 2.4) + .07 * sin(5. * w + .5) + .045 * sin(9. * w + 1.9); }";
export class Pit {
  readonly u: U; private readonly parts: THREE.Mesh[]; /** Its light comes from the bottom only. */ private readonly lamp = new THREE.Vector4();
  constructor(parent: THREE.Object3D, t: Tone, m: Mineral, orders: readonly [number, number, number]) {
    this.u = { ...shared(t, m), uLamp: { value: this.lamp }, uAt: { value: new THREE.Vector3() }, uR: { value: 0 }, uDeep: { value: 9 }, uHot: { value: 1 }, uBury: { value: 0 }, uBulge: { value: 0 } }; const A = 132, B = 40, p: number[] = [], ix: number[] = []; for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { p.push(a / A, b / B, 0); if (a < A && b < B) { const i = b * (A + 1) + a; ix.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const cap = mesh(parent, g, { side: THREE.DoubleSide, colorWrite: false, depthFunc: THREE.AlwaysDepth, uniforms: this.u, vertexShader: RIM + "uniform vec3 uAt; uniform float uR; void main() { float w = position.x * 6.2831853, r = position.y * uR * rimAt(w); gl_Position = projectionMatrix * viewMatrix * vec4(uAt + vec3(cos(w) * r, .02, sin(w) * r), 1.); gl_Position.z = gl_Position.w * .99999; }", fragmentShader: "void main() { gl_FragColor = vec4(0.); }" }, orders[0], "es-pit-cap");
    const wall = mesh(parent, g, { side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: RIM + /* glsl */ `
      uniform sampler2D uNoise; uniform vec3 uAt; uniform float uR, uDeep; varying vec3 vW, vN; varying vec2 vP;
      vec3 at(float w, float v) { float bed = floor(v * 9. + 1.2 * textureLod(uNoise, vec2(w * .159 * 2., .3), 3.).r), step1 = fract(sin(bed * 12.99) * 43758.5), n = textureLod(uNoise, vec2(w * .159 * 6., v * .9), 2.).r - .5, n2 = textureLod(uNoise, vec2(w * .159 * 17., v * 2.6), 1.6).r - .5; float lean = smoothstep(.2, 4.2, uDeep), r = uR * rimAt(w) * (1.01 - lean * (.26 * v + .13 * step1 * smoothstep(0., .1, v)) + lean * (.26 * n + .13 * n2) * smoothstep(0., .08, v)); return vec3(cos(w) * r, -v * uDeep + .02, sin(w) * r); }
      void main() { float w = position.x * 6.2831853, v = position.y; vec3 p = at(w, v), a = at(w + .03, v) - at(w - .03, v), b = at(w, min(1., v + .012)) - at(w, max(0., v - .012)); vN = normalize(cross(b, a) + 1e-6); vW = uAt + p; vP = vec2(w, v); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: ROCK + /* glsl */ `
      uniform float uDeep, uHot; varying vec3 vW, vN; varying vec2 vP; void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vW); if (dot(n, v) < 0.) n = -n; float dark = exp(-vP.y * 4.4); vec3 L = vec3(vW.x, vW.y, vW.z); vec3 c = rock(L, vW, mat3(1.), n, vW.y * 1.2, .45, .55 * uHot * smoothstep(.30, .95, vP.y), 1.); c *= .08 + .68 * dark; c += PLAIN * vec3(1.6, .55, .11) * pow(vP.y, 3.6) * 1.3 * uHot; c += vec3(1.5, .50, .07) * uHot * pow(vP.y, 6.) * .55 * (.4 + texture2D(uNoise, vec2(vP.x * .96, vP.y * 1.6)).r); gl_FragColor = vec4(c, 1.); }` }, orders[1], "es-pit-wall");
    const gold = mesh(parent, g, { side: THREE.DoubleSide, uniforms: this.u, vertexShader: RIM + "uniform vec3 uAt; uniform float uR, uDeep, uBulge; varying vec3 vW; varying vec2 vQ; void main() { float w = position.x * 6.2831853, r = position.y * uR * rimAt(w) * mix(1.0, .80, smoothstep(.4, 2.6, uDeep)); vQ = vec2(cos(w), sin(w)) * r; float k9 = dot(vQ, vQ) / 9.5; vW = uAt + vec3(vQ.x, -uDeep * .93 + uBulge * exp(-k9) * (1. + .16 * sin(vQ.x * 2.1 + vQ.y * 1.3)), vQ.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise, uSplit, uRock; uniform float uTime, uHot, uBury, uDay, uBulge; varying vec2 vQ; vec3 lake(vec2 q, float ph) { vec2 p = q * exp(-.38 * ph), w = textureLod(uNoise, p * .066 + ph * .01, 0.).rb - .5; return vec3(textureLod(uNoise, p * .143 + w * .35, .7).r, textureLod(uNoise, p * .30 - w * .5, 1.6).g, textureLod(uSplit, p * .033 + w * .06, 0.).g); } void main() { vec2 q = vQ * .11; vec2 w = texture2D(uNoise, q * .6 + vec2(.02, -.013) * uTime).rb - .5; float ph1 = fract(uTime * .55), ph2 = fract(uTime * .55 + .5), w9 = 1. - abs(2. * ph1 - 1.), turn9 = texture2D(uNoise, vQ * .21 + .37).g * .7 + texture2D(uNoise, vQ * .57).r * .3; float m9 = smoothstep(-.05, .05, w9 * 1.5 - .25 - turn9); vec3 l9 = m9 > .999 ? lake(vQ, ph1) : m9 < .001 ? lake(vQ * 1.07 + 3.1, ph2) : mix(lake(vQ * 1.07 + 3.1, ph2), lake(vQ, ph1), m9); float a = l9.x, b = l9.y; // one skin is torn up in patches and the next lies under it: both stay sharp
      float some = smoothstep(.36, .66, .6 * a + .4 * b), sp = l9.z + .16 * (b - .5), wide9 = mix(.03, .22, some) + .30 * min(1.2, uBulge) * exp(-dot(vQ, vQ) / 12.), plate = smoothstep(wide9, wide9 + .22, sp), hot = clamp(.62 + 1.5 * (a - .5) + .5 * (b - .5) + .35 * exp(-max(0., sp) * 9.), 0., 1.3); // the same matter as what runs over the lip: a skin in plates that drift on it
      vec3 c = mix(mix(vec3(.62, .050, .004), vec3(1.65, .42, .020), smoothstep(.15, .62, hot)), vec3(3.3, 2.0, .52), smoothstep(.66, 1.15, hot)) * 1.25; c = mix(c, mix(vec3(.050, .026, .018), vec3(.70, .13, .010), exp(-max(0., sp - wide9) * 5.)), plate * .90); c *= uHot; if (uBury > .001) { // rubble of the fallen lip: stones of many sizes in dark earth, a few embers between them that die
        vec3 g1 = texture2D(uNoise, vQ * .10 + .3).rgb, g2 = texture2D(uNoise, vQ * .37).rgb; vec2 p1 = vQ * .072 + .12 * (g1.rg - .5), p2 = vQ * .205 + .10 * (g2.rg - .5) + .3; float a1 = texture2D(uSplit, p1).g, b1 = texture2D(uSplit, p2).g, lie = smoothstep(.44, .56, .6 * g1.b + .4 * g2.r); // large stones here, small ones there
        float h9 = mix(.80 * smoothstep(.06, .34, b1), smoothstep(.05, .20, a1), lie), lit9 = mix(clamp(.45 + 1.5 * (b1 - texture2D(uSplit, p2 + vec2(-.012, .011)).g), .08, 1.2), clamp(.45 + 1.7 * (a1 - texture2D(uSplit, p1 + vec2(-.010, .009)).g), .08, 1.2), lie), over9 = smoothstep(1. - uBury * 1.5, 1.25 - uBury * 1.5, .6 * g2.r + .4 * b);
        vec3 r9 = mix(vec3(.020, .014, .012), vec3(.215, .175, .150) * (.55 + 1.7 * dot(texture2D(uRock, vQ * .21).rgb, vec3(.33))) * (.30 + 1.15 * lit9) * (.7 + .6 * g2.b), h9) * (.30 + .85 * uDay); r9 += vec3(1.5, .36, .02) * uHot * (1. - h9) * smoothstep(.54, .70, g1.r) * (1. - .7 * smoothstep(.6, 1., uBury)); c = mix(c, r9, over9); } gl_FragColor = vec4(c, 1.); }` }, orders[2], "es-pit-gold"); this.parts = [cap, gold, wall];
  }
  show(at: THREE.Vector3, R: number, deep: number, hot: number, bury = 0, bulge = 0) { this.u.uBury!.value = bury; this.u.uBulge!.value = bulge; (this.u.uAt!.value as THREE.Vector3).copy(at).setY(0); this.u.uR!.value = R; this.u.uDeep!.value = Math.max(.2, deep); this.u.uHot!.value = hot; this.lamp.set(at.x, -deep, at.z, .9 * hot); for (const m of this.parts) m.visible = R > .15; }
  hide() { for (const m of this.parts) m.visible = false; }
}

/** Soft shadows of stones in the air and on the ground: the higher the stone, the wider and paler; thrown away from the light. */
export class Shadows {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private n = 0; private readonly m = new THREE.Matrix4(); private readonly k: THREE.InstancedBufferAttribute;
  constructor(parent: THREE.Object3D, cap: number, order: number) { const g: THREE.BufferGeometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.k = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); g.setAttribute("iK", this.k); this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: "attribute float iK; varying vec2 vP; varying float vK; void main() { vP = position.xz; vK = iK; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }", fragmentShader: "varying vec2 vP; varying float vK; void main() { float r = length(vP); gl_FragColor = vec4(.004, .003, .010, vK * smoothstep(1., .15, r)); }" }), cap); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "es-shadows"; parent.add(this.mesh); }
  begin() { this.n = 0; }
  add(x: number, y: number, z: number, r: number, gain = 1) { if (this.n >= this.k.count || y < -.2) return; const w = r * (1.25 + .10 * y); this.m.makeScale(w, 1, w).setPosition(x + .30 * y, .06, z - .26 * y); this.mesh.setMatrixAt(this.n, this.m); this.k.setX(this.n++, .72 * gain / (1 + .11 * y)); }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = this.k.needsUpdate = true; }
  hide() { this.mesh.visible = false; }
}
