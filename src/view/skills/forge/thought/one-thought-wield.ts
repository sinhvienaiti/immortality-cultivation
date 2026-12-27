// Source: captures/tu-tien/one-thought/r5-src/one-thought-wield.ts sha256 b9704c712529 (25/12/2026, adapted to the game stage).
/** Nhat Niem r3 (25/12/2026): how the hero wields the sword. As in Hoa Tu Quyet r5, which the owner approved, the blade always lies on the line from PIVOT, over his shoulder, to the place where its point works: hilt on
 * his side, point away. The eight cuts are four breaths of one dance: a great sweep to the right, one back to the left, a pull in and a lunge out, a full turn about himself through three cuts, and, after a long
 * drawing back, the greatest. Then it rises over his shoulder and grows. World metres, ticks. */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { clamp, ease } from "../light-skill-kit";
import { BACK, CUTS, cutAt, DRAW, edgeOf, GO, HOME, LONG as GREAT, MARK, PIVOT, REARED, WAY } from "./one-thought-plan";

/** Length of the steel in the cuts; in the thrust it is GREAT. */
export const STEEL = 11.6;
const V = () => new THREE.Vector3(), RAD = Math.PI / 180, E = V();
/** Heading round him (0 away from the eye, + to the right, unwound), height of the point (rad), how far the hilt is from the pivot, how far from the hilt the light of the point works (m). */
type State = [number, number, number, number];
/** The order of the blows, and about where each begins (degrees, unwound). */
const ORDER = [[0, -99], [1, 86], [3, -61], [4, 41], [6, 103], [5, -28], [2, -213], [7, -442]] as const;
export const BLOWS = ORDER.map(([i]) => ({ i, at: CUTS[i]!.at, end: CUTS[i]!.at + CUTS[i]!.takes }));
function inCut(n: number, f: number, pivot = PIVOT): State {
  const [i] = ORDER[n]!; edgeOf(i, 0.02 + 0.96 * cutAt(i, f), E).sub(pivot); const D = E.length(); let a = Math.atan2(E.x, -E.z); a += Math.round((START[n]! - a) / (2 * Math.PI)) * 2 * Math.PI;
  const h = Math.max(0.4, Math.min(D - STEEL, 4.4)); return [a, Math.asin(E.y / D), h, D - h];
}
/** Each cut's middle, unwound: the cut itself never turns through more than half a circle. */
const START = ORDER.map(([i, near]) => { edgeOf(i, 0.5, E).sub(PIVOT); const m = Math.atan2(E.x, -E.z); edgeOf(i, 0.02, E).sub(PIVOT); let a = Math.atan2(E.x, -E.z); a += Math.round((near * RAD - a) / (2 * Math.PI)) * 2 * Math.PI; return a + Math.atan2(Math.sin(m - a), Math.cos(m - a)); });
interface Knot { f: number; v: State; d?: State; cut?: number }
const knots: Knot[] = [];
{
  const deg = (f: number, a: number, e: number, h: number, l = STEEL * 1.05) => knots.push({ f, v: [a * RAD, e * RAD, h, l] }), step = (p: State, q: State, t: number) => p.map((x, i) => (q[i]! - x) / t) as State;
  const cut = (n: number) => { const b = BLOWS[n]!, s = inCut(n, b.at), z = inCut(n, b.end); knots.push({ f: b.at, v: s, d: step(s, inCut(n, b.at + 0.7), 0.7), cut: n }, { f: b.end, v: z, d: step(inCut(n, b.end - 0.7), z, 0.7) }); };
  deg(0, 0, 72, 0); deg(DRAW, 0, 72, 0); deg(DRAW + 3, -12, 62, -2.4); deg(DRAW + 9, -122, 15, 0.2); cut(0); deg(BLOWS[0]!.end + 5, 92, 17, 1.0); cut(1); deg(BLOWS[1]!.end + 4, -80, 15, 1.0); cut(2); cut(3); deg(BLOWS[3]!.end + 4, 108, 15, 1.2); cut(4); cut(5); cut(6);
  // Out of the full turn it swings on, slower and higher, till it stands drawn back on his left; there it waits.
  deg(BLOWS[6]!.end + 7, -414, 20, 1.2); deg(BLOWS[6]!.end + 12, -458, 27, -0.4); deg(BLOWS[7]!.at - 3, -466, 25, -1.0); cut(7);
  deg(BLOWS[7]!.end + 6, -274, 22, 1.0); deg(HOME + 8, -312, 30, 1.0); deg(HOME + 17, -364, 15, 0.6); deg(HOME + 26, -364, 11, 0.5); deg(BACK, -363, 10, 0.4);
}
const zero: State = [0, 0, 0, 0];
const slope = (n: number): State => { const k = knots[n]!; if (k.d) return k.d; const p = knots[n - 1], q = knots[n + 1]; if (!p || !q || p.f === 0) return zero; return k.v.map((x, i) => { const a = (x - p.v[i]!) / (k.f - p.f), b = (q.v[i]! - x) / (q.f - k.f); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); }) as State; };
const slopes = knots.map((_, n) => slope(n));
function state(f: number, pivot: THREE.Vector3): State {
  if (f <= 0) return knots[0]!.v; let n = 0; while (n < knots.length - 2 && f >= knots[n + 1]!.f) n++;
  const k = knots[n]!, q = knots[n + 1]!; if (k.cut !== undefined && f <= q.f) return inCut(k.cut, f, pivot);
  const T = q.f - k.f, t = clamp((f - k.f) / T), a = slopes[n]!, b = slopes[n + 1]!, h1 = (1 + 2 * t) * (1 - t) ** 2, h2 = t * (1 - t) ** 2, h3 = t * t * (3 - 2 * t), h4 = t * t * (t - 1);
  return k.v.map((x, i) => h1 * x + h2 * T * a[i]! + h3 * q.v[i]! + h4 * T * b[i]!) as State;
}
/** Over his right shoulder, for the thrust. */
const SHOULDER = new THREE.Vector3(2.5, 0.5, 1.4), REAR = MARK.clone().addScaledVector(WAY, REARED - GREAT);
export interface Pose { hilt: THREE.Vector3; dir: THREE.Vector3; long: number; light: number; heading: number }
export const pose = (): Pose => ({ hilt: V(), dir: V(), long: STEEL, light: STEEL, heading: 0 });
/** Where the sword is at tick `f` (up to GO): in its sheath over him, in the cuts, over his shoulder, drawn back. */
export function wield(f: number, out: Pose, pivot = PIVOT): Pose {
  const [a, e, h, l] = state(Math.min(f, BACK), pivot); out.heading = a; out.dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); const up = ease((f - HOME - 2) / 15), grown = ease((f - HOME - 3) / 19);
  out.long = STEEL + (GREAT - STEEL) * grown; out.light = l; out.hilt.copy(pivot).addScaledVector(SHOULDER, up).addScaledVector(out.dir, h);
  if (f > BACK) { const k = ease((f - BACK) / (GO - BACK)); out.hilt.lerp(REAR, k); out.dir.lerp(WAY, k).normalize(); }
  return out;
}
const A = pose(), B = pose(), P = V(), Q = V();
/** The way the fore part of the blade goes, and how fast (m a tick). */
export function going(f: number, way: THREE.Vector3, pivot = PIVOT): number { wield(f - 0.3, A, pivot); wield(f + 0.3, B, pivot); P.copy(A.hilt).addScaledVector(A.dir, A.long * 0.8); Q.copy(B.hilt).addScaledVector(B.dir, B.long * 0.8); way.subVectors(Q, P); const l = way.length(); if (l > 1e-4) way.divideScalar(l); else way.set(1, 0, 0); return l / 0.6; }

/** What his body does: he goes first by some ticks, the same way as the sword, and looks where it strikes. */
export interface Gesture { from: number; at: number; slot: string }
export const GESTURES: readonly Gesture[] = [
  { from: DRAW + 1, at: BLOWS[0]!.at - 4, slot: "k4" }, { from: BLOWS[0]!.end - 1, at: BLOWS[1]!.at - 4, slot: "k4" }, { from: BLOWS[1]!.end, at: BLOWS[2]!.at - 4, slot: "k4" }, { from: BLOWS[3]!.end, at: BLOWS[4]!.at - 4, slot: "k4" }, { from: BLOWS[6]!.end + 5, at: BLOWS[7]!.at - 4, slot: "k4" }];

/** The wake of the swung blade: a torn, combed sheet of silver and gold along the arc it has just come, brightest at the point; and the light in his palm. */
export class Wake {
  readonly mesh; readonly palm; private readonly u; private readonly p: THREE.BufferAttribute; private readonly k: THREE.BufferAttribute; private readonly s = pose();
  constructor(parent: THREE.Object3D, t: Tone) {
    const g = new THREE.BufferGeometry(), n = (J + 1) * (R + 1), v = new Float32Array(n * 2), ix: number[] = []; for (let j = 0; j <= J; j++) for (let r = 0; r <= R; r++) { const i = j * (R + 1) + r; v[i * 2] = j / J; v[i * 2 + 1] = r / R; if (j < J && r < R) ix.push(i, i + 1, i + R + 1, i + 1, i + R + 2, i + R + 1); }
    g.setAttribute("position", (this.p = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage))); g.setAttribute("aK", (this.k = new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage))); g.setAttribute("aV", new THREE.BufferAttribute(v, 2)); g.setIndex(ix);
    const ADD = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true } as const; this.u = { uNoise: t.grain, uGain: { value: 1 } };
    // aV: age 0…1, along the blade 0…1. aK: metres of the arc, how fast it was.
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: "attribute vec2 aK, aV; varying vec4 vK; void main() { vK = vec4(aV, aK); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uGain; varying vec4 vK; void main() { float a = vK.x, v = vK.y, n1 = texture2D(uNoise, vec2(vK.z * .012, v * 1.7 + .13)).r, n2 = texture2D(uNoise, vec2(vK.z * .030 + .4, v * 4.6)).g, n3 = texture2D(uNoise, vec2(vK.z * .07, v * 11.)).r, comb = smoothstep(.40, .68, .40 * n1 + .36 * n2 + .24 * n3), torn = smoothstep(a * 1.15 - .16, a * 1.15 + .14, .5 * n1 + .5 * n2 + .30 * v * v), tip = v * v;
        vec3 c = mix(vec3(.30, .36, .54), vec3(1.5, 1.12, .58), smoothstep(.55, 1., v) * (1. - a)) * comb * comb * (.18 + .95 * tip) + vec3(3.0, 2.5, 1.6) * smoothstep(.86, .97, v) * smoothstep(1., .985, v) * exp(-a * 5.) * (.3 + comb) + vec3(1.3, 1.15, .85) * exp(-a * 26.) * (.3 + .7 * tip);
        gl_FragColor = vec4(c * torn * vK.w * smoothstep(0., .22, v) * smoothstep(1., .55, a) * uGain, 1.); }` }));
    this.palm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...ADD, uniforms: { uG: { value: 0 } }, vertexShader: "varying vec2 vP; void main() { vP = position.xy; vec4 p = viewMatrix * modelMatrix * vec4(0., 0., 0., 1.); p.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * p; }", fragmentShader: "uniform float uG; varying vec2 vP; void main() { float r = length(vP), k = max(0., 1. - r), s = exp(-abs(vP.x) * 26.) * exp(-abs(vP.y) * 3.4) + exp(-abs(vP.y) * 26.) * exp(-abs(vP.x) * 3.4); gl_FragColor = vec4((vec3(1.5, 1.1, .55) * k * k * .7 + vec3(5., 4.4, 3.) * pow(k, 9.) + vec3(1.8, 1.5, .9) * s * k) * uG, 1.); }" }));
    [this.mesh, this.palm].forEach((m, i) => { m.frustumCulled = m.visible = false; m.renderOrder = [13, 23][i]!; parent.add(m); });
  }
  update(f: number, hand: THREE.Vector3, light: number, pivot = PIVOT) {
    const on = f > DRAW && f < GO; this.mesh.visible = on; this.palm.visible = light > 0.02; if (this.palm.visible) { this.palm.position.copy(hand); this.palm.scale.setScalar(0.24 + 0.36 * light); this.palm.material.uniforms.uG!.value = 0.25 + 0.6 * light; } if (!on) return;
    const P3 = this.p.array as Float32Array, K = this.k.array as Float32Array, { hilt, dir } = this.s; let run = 0; const last = V(), tip = V();
    for (let j = 0; j <= J; j++) {
      const at = Math.max(DRAW, f - j * STEP); wield(at, this.s, pivot); tip.copy(hilt).addScaledVector(dir, this.s.long); const d = j ? tip.distanceTo(last) : 0; run += d; last.copy(tip); const fast = clamp(((j ? d / STEP : going(f, Q, pivot)) - 0.55) / 1.6), end = Math.min(this.s.light, this.s.long * 1.04);
      for (let r = 0; r <= R; r++) { const i = j * (R + 1) + r, x = this.s.long * 0.30 + (end - this.s.long * 0.30) * (r / R); P3[i * 3] = hilt.x + dir.x * x; P3[i * 3 + 1] = Math.max(0.1, hilt.y + dir.y * x); P3[i * 3 + 2] = hilt.z + dir.z * x; K[i * 2] = travelled(f) - run; K[i * 2 + 1] = at <= DRAW ? 0 : fast; }
    }
    this.p.needsUpdate = this.k.needsUpdate = true;
  }
  hide() { this.mesh.visible = this.palm.visible = false; }
}
const J = 34, R = 10, STEP = 0.36;
/** Metres the point has come since the draw, so that the grain of the wake stays in the air where it was. */
const far: number[] = (() => { const o = [0], s = pose(), a = V(), b = V(); wield(DRAW, s); a.copy(s.hilt).addScaledVector(s.dir, s.long); for (let f = DRAW + 0.25; f <= GO; f += 0.25) { wield(f, s); b.copy(s.hilt).addScaledVector(s.dir, s.long); o.push(o[o.length - 1]! + a.distanceTo(b)); a.copy(b); } return o; })();
const travelled = (f: number) => { const x = clamp((f - DRAW) / (GO - DRAW)) * (far.length - 1), i = Math.min(far.length - 2, Math.floor(x)); return far[i]! + (far[i + 1]! - far[i]!) * (x - i); };
