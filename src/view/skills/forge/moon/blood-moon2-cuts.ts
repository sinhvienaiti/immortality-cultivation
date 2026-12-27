// Source: games/.wt-ic-lab-void/src/lab/blood-moon2-cuts.ts sha256 640d2a5d9a99 @25/12/2026 (r4).
import { CUTS as times } from "../../../../content/data/blood-moon-clock";
/** The cuts of Trảm Huyết Nguyệt r2 (Claude, 25/12/2026): a storm of blows. The first is the sweep of r1; after a beat come seven more, each from another side and at another slant, faster and faster, before the moon, behind it and through it; the last comes
 * straight down through the whole of it and stands in the stones before us. Where they ran the ball will part: `LEAVES` are its pieces, each named by the side of every cut it lies on. `Cuts` draws the blades of light. World metres; the ball in units of its radius.
 * A cut: `n` its normal, `s` the way the sword goes, `f` toward the viewer; it lies `d` radii from the middle. The sword is `x` m along `s`, and `arc(x)` m along `f`. */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { clamp } from "../light-skill-kit";

const RIGHT = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, .5736, -.8192), EYE = new THREE.Vector3(0, .8192, .5736);
export interface Cut { readonly n: THREE.Vector3; readonly s: THREE.Vector3; readonly f: THREE.Vector3; readonly d: number; /** Second it starts, seconds it takes. */ readonly at: number; readonly takes: number; /** m along `s`. */ readonly from: number; readonly to: number; /** a + b x + c x². */ readonly a: number; readonly b: number; readonly c: number; readonly wide: number; /** How much of the slope of its arc the sword follows. */ readonly lean: number; /** Seconds its light stands. */ readonly stands: number }
const F = 1 / 60;
/** `way` on the picture (°, 90 up), a point it passes (m from the middle of the moon), its slant toward the viewer (°). */
const cut = (way: number, px: number, py: number, slant: number, tick: number, frames: number, from: number, to: number, a: number, b: number, c: number, wide: number, stands: number, lean = .5): Cut => {
  const w = way * Math.PI / 180, q = slant * Math.PI / 180, up = RIGHT.clone().multiplyScalar(-Math.sin(w)).addScaledVector(UP, Math.cos(w)), n = up.clone().multiplyScalar(Math.cos(q)).addScaledVector(EYE, Math.sin(q)), s = RIGHT.clone().multiplyScalar(Math.cos(w)).addScaledVector(UP, Math.sin(w)), f = EYE.clone().multiplyScalar(Math.cos(q)).addScaledVector(up, -Math.sin(q));
  return { n, s, f, d: (px * RIGHT.dot(n) + py * UP.dot(n)) / 5.31, at: times[tick]!, takes: frames * F, from, to, a, b, c, wide, stands, lean };
};
/** Before the moon, behind it, or through it. */
export const CUTS: readonly Cut[] = [
  cut(-15, 0, 0, 18, 0, 6, -14.4, 13, 6.7, 0, -.034, 3.8, .30, 0),
  cut(160, 0, 1.1, -16, 1, 4, -13, 12, -6.6, 0, .030, 3.0, .17),
  cut(-48, -1.2, 0, 14, 2, 4, -11.5, 11, 6.6, 0, -.034, 3.2, .16),
  cut(112, 2.4, 0, -20, 3, 3, -10.5, 10.5, 1.5, -.10, 0, 2.8, .14),
  cut(-103, -2.9, 0, 18, 4, 3, -10.5, 10.5, 6.2, 0, -.030, 2.9, .13),
  cut(24, 0, -2.3, -14, 5, 3, -11, 11, -6.2, 0, .030, 2.8, .12),
  cut(188, 0, 3.0, 20, 6, 2, -11, 11, 6.0, 0, -.034, 2.8, .11),
  cut(-9, 0, -3.6, 16, 7, 2, -11, 11, 1.2, .08, 0, 2.7, .11),
  cut(-88, .5, 0, 14, 8, 4, -14.5, 7.5, 5.7, -.985, -.0580, 7.0, .15, 1),
];
export const LAST = CUTS[CUTS.length - 1]!, STILL = LAST.at + LAST.takes;
/** Which cuts part which piece: [cut, the side its normal points to, the other side]. */
type Tree = string | readonly [number, Tree, Tree];
const TREE: Tree = [1, [9, [7, "crown", [6, "brow", "cheek"]], [3, [5, "mantle", "wing"], [2, "wedge", "ear"]]], [4, [6, "nape", [9, "jaw", "chin"]], "hip"]];
export interface Leaf { readonly name: string; /** −1, 0 (does not bound it), 1 for every cut. */ readonly side: number[]; readonly upper: boolean; /** Its middle and its share of the ball. */ readonly mid: THREE.Vector3; share: number }
export const LEAVES: readonly Leaf[] = (() => {
  const out: Leaf[] = [], walk = (t: Tree, side: number[]) => { if (typeof t === "string") { out.push({ name: t, side, upper: side[0]! > 0, mid: new THREE.Vector3(), share: 0 }); return; } const a = side.slice(), b = side.slice(); a[t[0] - 1] = 1; b[t[0] - 1] = -1; walk(t[1], a); walk(t[2], b); }; walk(TREE, CUTS.map(() => 0));
  const m = new THREE.Vector3(); let all = 0; for (let i = 0; i < 17; i++) for (let j = 0; j < 17; j++) for (let k = 0; k < 17; k++) { m.set(i / 8 - 1, j / 8 - 1, k / 8 - 1); const l = m.length(); if (l > 1 || l < .55) continue; all++; const leaf = out.find(q => inside(q, m)); if (leaf) { leaf.mid.add(m); leaf.share++; } } for (const q of out) { q.mid.divideScalar(Math.max(1, q.share)); q.share /= all; } return out;
})();
export function inside(q: Leaf, m: THREE.Vector3) { for (let i = 0; i < CUTS.length; i++) { const s = q.side[i]!; if (s && (m.dot(CUTS[i]!.n) - CUTS[i]!.d) * s < 0) return false; } return true; }
/** Where the sword of a cut is, `x` m along. */
export const arcAt = (c: Cut, x: number) => c.a + c.b * x + c.c * x * x;
export function on(c: Cut, x: number, mid: THREE.Vector3, r: number, out: THREE.Vector3) { return out.copy(mid).addScaledVector(c.n, c.d * r).addScaledVector(c.s, x).addScaledVector(c.f, arcAt(c, x)); }
export function heads(c: Cut, x: number, out: THREE.Vector3) { return out.copy(c.s).addScaledVector(c.f, c.lean * (c.b + 2 * c.c * x)).normalize(); }
/** How far it has come (m along `s`); −99 before. */
export const head = (c: Cut, t: number) => t < c.at ? -99 : c.from + (c.to - c.from) * clamp((t - c.at) / c.takes);

/** The blades of light: for every cut the blade itself and three torn red after-images behind it. Each is a curved sheet in the plane of its cut that embraces the moon from before or behind, so the moon hides what is inside it. */
export class Cuts {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly u;
  constructor(parent: THREE.Object3D, t: Tone, order: number) {
    const N = CUTS.length, g = new THREE.InstancedBufferGeometry(), A = 120, B = 8, p: number[] = [], ix: number[] = []; for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { p.push(a / A, b / B, 0); if (a < A && b < B) { const i = b * (A + 1) + a; ix.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } } g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.instanceCount = N * 4;
    this.u = { uNoise: t.grain, uTime: t.time, uAt: { value: new THREE.Vector4() }, uN: { value: CUTS.map(c => c.n) }, uS: { value: CUTS.map(c => c.s) }, uF: { value: CUTS.map(c => c.f) }, uArc: { value: CUTS.map(c => new THREE.Vector4(c.a, c.b, c.c, c.d)) }, uHow: { value: CUTS.map(() => new THREE.Vector4()) }, uMore: { value: CUTS.map(() => new THREE.Vector4()) }, uBroad: { value: CUTS.map((_, i) => i === N - 1 ? 1.25 : .50) } }; // uHow: head, tail (m along s), widest (m), gain · uMore: eaten 0…1, how far the after-images trail 0…1, seed, –
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: this.u, vertexShader: /* glsl */ `
      uniform vec4 uAt, uArc[${N}], uHow[${N}], uMore[${N}]; uniform float uBroad[${N}]; uniform vec3 uN[${N}], uS[${N}], uF[${N}]; uniform sampler2D uNoise; varying vec3 vP; varying vec4 vI; varying float vW;
      void main() { int c = gl_InstanceID / 4; vec4 how = uHow[c], more = uMore[c], arc = uArc[c]; if (how.w < .01 || how.x <= how.y) { gl_Position = vec4(2., 2., 2., 1.); return; } float i = float(gl_InstanceID - c * 4), k = position.x, u = position.y, lag = i * more.y, head = how.x - lag * 2.0, tail = how.y + lag * .8, x = mix(tail, max(tail, head), k), w = how.z * (1. - .16 * i) * pow(max(0., sin(3.14159 * pow(k, 1.55))), .72), sd = arc.x < 0. ? -1. : 1.;
        float off = arc.x + arc.y * x + arc.z * x * x + sd * (-lag * (1.2 + .5 * i) + .5 * lag * (textureLod(uNoise, vec2(k * .9 + i * .3, more.z), 1.).r - .5)); vec3 p = uAt.xyz + uN[c] * (arc.w * uAt.w + uBroad[c] * w * pow(1. - u, 1.3) + lag * .30 * i) + uS[c] * x + uF[c] * (off - sd * .85 * w * (1. - u)); vP = vec3(k, u, x); vI = vec4(i, how.w * (i > .5 ? more.w : 1.), more.x, more.z); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; varying vec3 vP; varying vec4 vI; varying float vW;
      void main() { float k = vP.x, u = vP.y, x = vP.z, i = floor(vI.x + .5), d = (1. - u) * vW; float a = texture2D(uNoise, vec2(x * .016 + vI.w + i * .31, d * .22)).r, b = texture2D(uNoise, vec2(x * .040 + i * .17, d * .62 + vI.w)).r, c = texture2D(uNoise, vec2(x * .11, d * 1.7 + i), .3).r, s = .45 * a + .35 * b + .20 * c, late = vI.z + (1. - k) * .55 * vI.z, eaten = smoothstep(late * .80 - .02, late * .80 + .12, s * .9 + .35 * u);
        vec3 col; if (i < .5) { float edge = exp(-d * 5.5), lip = exp(-d * 1.35), tooth = smoothstep(.42, .60, s); col = vec3(7.4, 7.0, 6.7) * edge + vec3(1.9, 1.55, 1.50) * lip * lip * tooth + vec3(.75, .10, .075) * lip * tooth * smoothstep(0., .35, u); } else col = (vec3(1.7, .13, .06) * exp(-d * 3.2) + vec3(.62, .020, .015) * exp(-d * .9) * smoothstep(.48, .60, s)) * smoothstep(0., .3, u) * (1.05 - .22 * i);
        gl_FragColor = vec4(col * eaten * vI.y * smoothstep(0., .05, k) * smoothstep(0., .06, vW), 1.); }` })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "bm2-cuts"; parent.add(this.mesh);
  }
  /** All of them at second `t`, round the moon at `mid`, radius `r`. */
  show(t: number, mid: THREE.Vector3, r: number, seed: number, still = 1) { let any = false; this.u.uAt.value.set(mid.x, mid.y, mid.z, r); CUTS.forEach((c, i) => { const how = this.u.uHow.value[i]!, rest = t - c.at - c.takes, late = clamp((rest - .02) / c.stands); if (t < c.at || late >= 1) { how.w = 0; return; } any = true; const h = head(c, t) + 2.0; how.set(h, Math.max(c.from - 1, h - 24), c.wide, still); this.u.uMore.value[i]!.set(late * 1.15, clamp((t - c.at) / .12), (seed + i * .37) % 1, i === 0 || i === CUTS.length - 1 ? 1 : .55); }); this.mesh.visible = any; }
  hide() { this.mesh.visible = false; }
}
