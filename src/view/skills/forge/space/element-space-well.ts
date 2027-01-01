// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-space-well.ts sha256 f095482642dc @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Space, what is still alive in the wound after the burst (Claude, 24/12/2026, round 16; both judges on round 15: "the energy drops off a cliff"). Star dust and light well up out of the deep between the walls, thinner and thinner;
 * a few late bolts run along the torn rim and across the gap and die out one by one. The heat of the rim itself is in element-space-rent.ts; all of it follows one line, `wellAt`. World metres. */
import * as THREE from "three";
import { hash } from "../light-skill-kit";
import { v3, type HoleFrame, type U } from "./element-space-hole";
import { AXIS, HEALS, JERK1, JERK2, SHUTS, STEPS_IN, TORN } from "./element-space-clock";
import { holds, kinkAt, lipAt, slipOf } from "./element-space-rent";
import type { Bolts } from "../sword-guard-v17-kit";

/** Dust that rises: each from its own place in the deep, fast at first, then it hangs and goes out over the court. */
export class Well {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly u: U;
  constructor(parent: THREE.Object3D, f: HoleFrame, n: number) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2), a = new Float32Array(n * 4), b = new Float32Array(n * 4); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.instanceCount = n;
    for (let i = 0; i < n; i++) { const h = (k: number) => hash(i * 2.93 + k * 1.57 + 8), late = h(0) ** 1.35, birth = TORN - .06 + (1.80 - TORN) * late, u = (h(1) + h(2) - 1) * 10.5 * (1 - .35 * late) + .6, w = Math.min(lipAt(u, 1, birth + .3), lipAt(u, -1, birth + .3)), y = kinkAt(u, birth) + (h(3) - .5) * 1.5 * w; a.set([u, y, birth, .70 + .75 * h(4)], i * 4); b.set([-3 - 9 * h(5), (1.2 + 4.6 * h(6) ** 1.6) * (1 - .45 * late), .022 + .105 * h(7) ** 3.0, h(8)], i * 4); }
    g.setAttribute("iA", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("iB", new THREE.InstancedBufferAttribute(b, 4)); this.u = { uAt: { value: f.centre }, uAxis: { value: new THREE.Vector2(AXIS.dx, AXIS.dz) }, uC: { value: -1 }, uGain: { value: 1 }, uNoise: f.noise };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: /* glsl */ `
      attribute vec4 iA, iB; uniform vec3 uAt; uniform vec2 uAxis; uniform float uC; uniform sampler2D uNoise; varying vec2 vP; varying float vA, vH;
      // iA: along the wound, across it, when, how long · iB: from how deep, how high, size, seed
      vec3 way(float q) { float up = 1. - pow(1. - q, 2.6); vec2 sw = (textureLod(uNoise, vec2(iB.w * 7. + q * .22, iB.w * 3.), 2.).rg - .5) * 3.2 * q; vec2 o = uAxis * (iA.x + sw.x) + vec2(-uAxis.y, uAxis.x) * (iA.y * (1. + .35 * q) + sw.y); return vec3(uAt.x + o.x, mix(iB.x, iB.y, up), uAt.z + o.y); }
      void main() { float q = (uC - iA.z) / iA.w; if (q <= 0. || q >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } vec3 p = way(q), p0 = way(max(0., q - .03)); vec4 v = viewMatrix * vec4(p, 1.), w = viewMatrix * vec4(p0, 1.); vec2 d = v.xy - w.xy; float run = length(d), s = iB.z * (.75 + .5 * sin(uC * (9. + 12. * iB.w) + iB.w * 50.)); d = run > 1e-4 ? d / run : vec2(0., 1.);
        v.xy += d * position.x * (s + min(run * .7, .30)) + vec2(-d.y, d.x) * position.y * s; vP = position.xy; vH = iB.w; vA = smoothstep(0., .10, q) * (1. - smoothstep(.55, 1., q)) * mix(.35, 1., smoothstep(-9., 0., p.y)); gl_Position = projectionMatrix * v; }`, fragmentShader: "uniform float uGain; varying vec2 vP; varying float vA, vH; void main() { float r = length(vP), a = 1. - smoothstep(.10, 1., r); vec3 c = vH < .10 ? vec3(2.6, 1.7, .85) : vH < .22 ? vec3(2.3, .85, 1.7) : mix(vec3(.85, .62, 2.6), vec3(2.3, 2.1, 3.2), fract(vH * 7.3)); gl_FragColor = vec4(c * a * a * vA * uGain, 1.); }" }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 9; this.mesh.name = "space-well"; parent.add(this.mesh);
  }
  show(c: number, gain: number) { this.u.uC!.value = c; this.u.uGain!.value = gain; this.mesh.visible = c > .14 && c < SHUTS + .3 && gain > .01; }
}

/** The breath before the burst: the last streaks run into the one point and grow shorter and shorter; when the last is in, it bursts. */
export class Last {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly u: U;
  constructor(parent: THREE.Object3D, n: number, until: number) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 2, 6, 1).translate(.5, 0, 0), a = new Float32Array(n * 4), b = new Float32Array(n * 4); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.instanceCount = n;
    for (let i = 0; i < n; i++) { const h = (k: number) => hash(i * 2.71 + k * 1.83 + 13), len = .26 + .16 * h(0), end = until - .02 - .17 * h(1) ** 1.4; a.set([6.2832 * ((i * .61803 + .1 * h(2)) % 1), 4.5 + 10 * h(3), end - len, len], i * 4); b.set([2.2 + 5.0 * h(4), .040 + .11 * h(5) ** 2, h(6), h(7)], i * 4); }
    g.setAttribute("iA", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("iB", new THREE.InstancedBufferAttribute(b, 4)); this.u = { uP: { value: v3() }, uT: { value: 0 }, uGain: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: "attribute vec4 iA, iB; uniform vec3 uP; uniform float uT; varying vec2 vP; varying float vQ, vH; void main() { float q = (uT - iA.z) / iA.w; if (q <= 0. || q >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } float in1 = 1. - q * q * (.35 + .65 * q), head = iA.y * in1, tail = head + iB.x * pow(1. - q, .7) * (.35 + 1.5 * q * (1. - q)); vec2 d = vec2(cos(iA.x), sin(iA.x) * .86); vec4 v = viewMatrix * vec4(uP, 1.); v.xy += d * mix(head, tail, position.x) + vec2(-d.y, d.x) * position.y * iB.y * (1. - .7 * position.x); vP = position.xy; vQ = q; vH = iB.z; gl_Position = projectionMatrix * v; }", fragmentShader: "uniform float uGain; varying vec2 vP; varying float vQ, vH; void main() { float y = 1. - vP.y * vP.y, k = y * y * pow(1. - vP.x, 1.3) * smoothstep(0., .10, vP.x + .02); vec3 c = vH < .20 ? vec3(3.4, 1.9, .8) : mix(vec3(1.1, .7, 3.0), vec3(2.9, 2.7, 3.8), fract(vH * 5.7)); gl_FragColor = vec4(c * k * smoothstep(0., .25, vQ) * (.6 + 1.2 * vQ) * uGain, 1.); }" }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 21; this.mesh.name = "space-last-streaks"; parent.add(this.mesh);
  }
  show(age: number, at: THREE.Vector3, gain: number) { (this.u.uP!.value as THREE.Vector3).copy(at); this.u.uT!.value = age; this.u.uGain!.value = gain; this.mesh.visible = gain > .01; }
}

/** Where the halves meet the seam is welded: at both fronts sparks spring from the joint, bounce once and go out. */
export class Weld {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly u: U;
  constructor(parent: THREE.Object3D, f: HoleFrame, n: number) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2), a = new Float32Array(n * 4), b = new Float32Array(n * 4); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.instanceCount = n;
    for (let i = 0; i < n; i++) { const h = (k: number) => hash(i * 3.17 + k * 1.41 + 21), step = STEPS_IN[Math.floor(h(0) * 6)]!, birth = h(1) < .62 ? step + .14 * h(2) : HEALS + (SHUTS - HEALS) * h(2), u = (i % 2 ? 1 : -1) * Math.min(14, holds(birth)) + .5 * (h(3) - .5), w = 6.2832 * h(4), v = 1.2 + 4.2 * h(5) ** 1.6; a.set([u, kinkAt(u, birth), birth, .22 + .34 * h(6)], i * 4); b.set([Math.cos(w) * v, 2.2 + 4.6 * h(7), Math.sin(w) * v, .016 + .040 * h(8) ** 2.4], i * 4); }
    g.setAttribute("iA", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("iB", new THREE.InstancedBufferAttribute(b, 4)); this.u = { uAt: { value: f.centre }, uAxis: { value: new THREE.Vector2(AXIS.dx, AXIS.dz) }, uC: { value: -1 }, uGain: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: /* glsl */ `
      attribute vec4 iA, iB; uniform vec3 uAt; uniform vec2 uAxis; uniform float uC; varying vec2 vP; varying float vQ;
      vec3 way(float t) { float up = 2. * iB.y / 15., y = t < up ? iB.y * t - 7.5 * t * t : .45 * iB.y * (t - up) - 7.5 * (t - up) * (t - up); vec2 o = uAxis * iA.x + vec2(-uAxis.y, uAxis.x) * iA.y + iB.xz * t * (1. - .5 * t); return vec3(uAt.x + o.x, .08 + max(0., y), uAt.z + o.y); }
      void main() { float t = uC - iA.z, q = t / iA.w; if (q <= 0. || q >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } vec4 v = viewMatrix * vec4(way(t), 1.), w = viewMatrix * vec4(way(max(0., t - .022)), 1.); vec2 d = v.xy - w.xy; float run = length(d); d = run > 1e-4 ? d / run : vec2(0., 1.); v.xy += d * position.x * (iB.w + run * .6) + vec2(-d.y, d.x) * position.y * iB.w; vP = position.xy; vQ = q; gl_Position = projectionMatrix * v; }`, fragmentShader: "uniform float uGain; varying vec2 vP; varying float vQ; void main() { float r = length(vP), a = 1. - smoothstep(.1, 1., r); gl_FragColor = vec4(mix(vec3(4.2, 3.2, 3.4), vec3(1.5, .55, 1.9), vQ) * a * a * (1. - vQ * vQ) * uGain, 1.); }" }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 13; this.mesh.name = "space-weld"; parent.add(this.mesh);
  }
  show(c: number, gain: number) { this.u.uC!.value = c; this.u.uGain!.value = gain; this.mesh.visible = c > HEALS && c < SHUTS + .6 && gain > .01; }
}

/** The late bolts: when, where on the wound it starts, on which lip, which way and how far it runs (m), how long, how strong. Each later one is shorter and weaker. */
const RUNS = [[1.06, -2.0, -1, -1, 8.5, .30, 1.15], [1.14, 3.0, 1, 1, 7.5, .28, 1.10], [1.22, 2.5, -1, 1, 8.5, .30, 1.05], [JERK1, -.5, -1, -1, 9.5, .34, 1.10], [JERK1 + .05, 1.0, -1, 1, 8.0, .32, 1.00], [1.52, -6.5, 1, 1, 6.5, .28, .85], [JERK2, 4.0, -1, -1, 9.0, .34, .95], [JERK2 + .06, -1.0, 1, -1, 7.0, .30, .85], [1.92, 5.5, -1, -1, 6.0, .28, .68], [2.14, -5.0, -1, 1, 5.0, .26, .55], [2.36, 3.0, 1, -1, 4.0, .24, .44], [2.58, -2.5, -1, 1, 3.4, .22, .34], [2.80, 1.2, -1, -1, 2.0, .20, .26]] as const;
/** From lip to lip: when, where, how strong. */
const LEAPS = [[1.10, 1.5, 1.0], [JERK1 + .02, -3.2, 1.0], [JERK2 + .02, 2.6, .85], [2.02, -1.2, .55], [2.44, .8, .38]] as const;
const a = v3(), b = v3(), out = v3();
export function lateBolts(bolts: Bolts, c: number, centre: THREE.Vector3, gain: number, seed: number) {
  const rim = (u: number, side: number, high: number, into: THREE.Vector3) => { const w = u + slipOf(side, c), y = kinkAt(u, c) + side * lipAt(u, side, c); return into.set(centre.x + AXIS.dx * w - AXIS.dz * y, high, centre.z + AXIS.dz * w + AXIS.dx * y); }, frame = Math.round(c * 60);
  RUNS.forEach(([T, u0, side, way, far, life, power], i) => { const q = (c - T) / life; if (q <= 0 || q >= 1) return; const head = Math.min(1, q * 1.7), tail = Math.max(0, q * 1.7 - .75), L = far * (head - tail), n = Math.max(1, Math.round(L / 2.6)), g = power * gain * Math.min(1, (1 - q) * 3) * (hash(i * 7 + frame) > .15 ? 1 : .4); if (L < .3) return;
    for (let j = 0; j < n; j++) { const s0 = u0 + way * far * (tail + (head - tail) * j / n), s1 = u0 + way * far * (tail + (head - tail) * (j + 1) / n), id = seed + i * 41 + j * 13; rim(s0, side, .22, a); rim(s1, side, .22, b); out.set(-AXIS.dz * side * .55, .85, AXIS.dx * side * .55).normalize();
      bolts.arc(a, b, out, .16 + .30 * hash(id + 1), .62, .34, 1.15 * g, .97, id, frame, 1, .9); bolts.arc(a, b, out, .05, .40, .20, .85 * g, .92, id + 5, frame, 0, .9); } });
  LEAPS.forEach(([T, u, power], i) => { const q = (c - T) / .20; if (q <= 0 || q >= 1) return; const g = power * gain * (1 - q * q) * (hash(i * 5 + frame) > .2 ? 1 : .35), id = seed + 700 + i * 29; rim(u - .8, -1, .15, a); rim(u + .9, 1, .15, b); out.set(0, 1, 0); bolts.arc(a, b, out, .9, .85, .36, 1.2 * g, .98, id, frame, 2, .95); bolts.arc(a, b, out, .5, .6, .20, .9 * g, .92, id + 7, frame, 1, .95); });
}
