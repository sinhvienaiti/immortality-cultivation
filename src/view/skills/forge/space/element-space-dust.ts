// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-space-dust.ts sha256 fc7134039560 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Space, what the stones of the court do when they come home (Claude, 24/12/2026, round 13): each one drives dust out of its joint as it locks, and crumbs of stone jump and roll. */
import * as THREE from "three";
import { hash, TAU } from "../light-skill-kit";
import { OVER } from "./element-space-end";
import { Splinters } from "./element-space-sword";
import type { HoleFrame, U } from "./element-space-hole";

/** A stone and when it locks: place from the middle (m), seconds after the slam, half its size. */
export interface Landing { readonly x: number; readonly z: number; readonly T: number; readonly r: number }
/** Splinters as plain stone: no glass, light only on what has just been broken. */
export function asStone(p: Splinters) { const m = p.mesh.material, put = (a: string, b: string) => { if (!m.fragmentShader.includes(a)) throw new Error("element-space-dust: the splinters moved: " + a); m.fragmentShader = m.fragmentShader.replace(a, b); }; put("vec3(.16, .06, .72) * cloud * cloud", "vec3(.17, .16, .20) * (.35 + 1.1 * cloud) * (.35 + .9 * max(dot(n, vec3(-.35, .80, .49)), 0.))"); put("vec3(1.2, 1.1, 1.9) * st", "vec3(0.) * st"); put("lip * (.35 + vHot)", "lip * vHot * smoothstep(.40, .70, cloud + .12)"); put("vec3(1.2, 1.05, 2.0) * sheen", "vec3(.10, .09, .13) * sheen"); }

export class Dust {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly crumbs: Splinters; private readonly u: U;
  constructor(parent: THREE.Object3D, f: HoleFrame, at: readonly Landing[], each: number) {
    const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.instanceCount = at.length; g.setAttribute("iA", new THREE.InstancedBufferAttribute(new Float32Array(at.flatMap(p => [p.x, p.z, p.T, p.r])), 4)); this.u = { uNoise: f.noise, uAt: { value: f.centre }, uC: { value: -1 }, uLit: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, uniforms: this.u, vertexShader: "attribute vec4 iA; uniform vec3 uAt; uniform float uC; varying vec2 vP; varying float vK, vS; void main() { float k = (uC - iA.z) / (.55 + .10 * fract(iA.x * 3.1)); if (k <= 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } float r = iA.w * (.95 + 1.15 * (1. - pow(1. - k, 3.))); vP = position.xy * 1.35; vK = k; vS = fract(iA.x * 7.3 + iA.y * 3.7); gl_Position = projectionMatrix * viewMatrix * vec4(uAt.x + iA.x + vP.x * r, .22 + .5 * k, uAt.z + iA.y + vP.y * r, 1.); }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uLit; varying vec2 vP; varying float vK, vS;
      void main() { float r = length(vP), n = textureLod(uNoise, vP * .16 + vS, 1.).g, m = textureLod(uNoise, vP * .42 / (1. + vK) + vS * 3., 1.).r, d = smoothstep(.30, .72, n * .6 + m * .45), ring = exp(-pow((r - .80 - .12 * (n - .5)) / .26, 2.)) + .30 * smoothstep(.9, .2, r), al = ring * d * pow(1. - vK, 1.4) * smoothstep(0., .08, vK) * .62; vec3 c = mix(vec3(.20, .18, .26), vec3(.44, .40, .56), m) * uLit + vec3(.55, .42, 1.1) * pow(1. - vK, 5.) * .5; gl_FragColor = vec4(c * al, al); }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 7; this.mesh.name = "space-dust"; parent.add(this.mesh);
    this.crumbs = new Splinters(parent, f, at.length * each, { uAt: { value: f.centre }, uC: { value: -1 } }, "uniform vec3 uAt; uniform float uC;\n", /* glsl */ `
        float t = uC - iA.z, L = .45 + .35 * iA.w; if (t > 0. && t < L) { float vy = 3.2 + 3.8 * iA.w, up = vy / 24., t1 = 2. * up, y; if (t < t1) y = vy * t - 12. * t * t; else { float t2 = t - t1, v2 = vy * .36; y = max(0., v2 * t2 - 12. * t2 * t2); } float go = 1. - exp(-t * 4.5); vec3 dir = vec3(cos(iB.x), 0., sin(iB.x)); c = uAt + vec3(iA.x, .10 + y, iA.y) + dir * iB.y * go; size = iB.z * smoothstep(0., .02, t) * (1. - smoothstep(L * .7, L, t)); spin = iB.w * 20. + 14. * go; hot = 1.2 * exp(-t * 9.); }`, 7); asStone(this.crumbs);
    at.forEach((p, i) => { for (let j = 0; j < each; j++) { const h = (k: number) => hash(i * 5.1 + j * 2.9 + k * 1.7), a = TAU * h(0); this.crumbs.put(i * each + j, [p.x + Math.cos(a) * p.r * .85, p.z + Math.sin(a) * p.r * .85, p.T + .02 * h(1), h(2)], [a + (h(3) - .5) * .8, .5 + 1.7 * h(4), .10 + .22 * h(5) ** 2, h(6)]); } }); this.crumbs.done();
  }
  show(c: number, lit: number) { const on = c > 0 && c < 3.9; this.u.uC!.value = this.crumbs.u.uC!.value = c; this.u.uLit!.value = lit; this.mesh.visible = this.crumbs.mesh.visible = on; }
}
