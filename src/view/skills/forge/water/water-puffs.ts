// Source: captures/tu-tien/element-swords/tho-r11-src/water-puffs.ts sha256 dfba17cffac0 @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** Mist of the water sword (Claude, 24/12/2026, "to 8" round 4): puffs that roll with the water, lie at its foot and catch the flash. World metres, seconds. */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { grain, OVER } from "./water-sword-body";

const grid = (A: number, B: number, wide = false) => { const p: number[] = [], ix: number[] = []; for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { p.push(wide ? a / A * 2 - 1 : a / A, b / B, 0); if (a < A && b < B) { const i = b * (A + 1) + a; ix.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } } const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.instanceCount = 0; return g; };
const attrs = (g: THREE.InstancedBufferGeometry, cap: number, names: readonly string[]) => names.map(k => { const q = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute(k, q); return q; });
const mount = (m: THREE.Mesh, parent: THREE.Object3D, order: number, name: string) => { m.frustumCulled = m.visible = false; m.renderOrder = order; m.name = name; parent.add(m); };

/** Thick mist in puffs, lit from the sun's side, that rolls with the water and lies at its foot. Written once at the cast. */
export class Puffs {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly a: THREE.InstancedBufferAttribute[]; private n = 0;
  constructor(parent: THREE.Object3D, t: Tone, order: number, readonly cap = 190, lamp: THREE.IUniform = { value: new THREE.Vector4() }) {
    const g = grid(1, 1, true); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); this.a = attrs(g, cap, ["iP", "iV", "iS"]);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, uniforms: { ...grain(t), uLamp: lamp }, vertexShader: `attribute vec4 iP, iV, iS; uniform float uTime; uniform vec4 uLamp; varying vec2 vP; varying vec4 vK; varying float vL; varying vec3 vW; // iP: from, second · iV: speed, life · iS: size at first, at last, seed, how thick
      void main() { float s = uTime - iP.w, k = s / iV.w; if (s <= 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } vec3 p = iP.xyz + iV.xyz * (1. - exp(-2.0 * s)) / 2.0; float size = mix(iS.x, iS.y, 1. - (1. - k) * (1. - k)) * 1.25; vP = position.xy; vK = vec4(k, s, iS.z, iS.w); { float d = length(uLamp.xyz - p); vL = uLamp.w * 40. / (40. + d * d); } vec4 e = viewMatrix * vec4(p, 1.); e.xy += position.xy * size * vec2(1.15, .86); e.z += size * .45; vW = (inverse(viewMatrix) * e).xyz; gl_Position = projectionMatrix * e; }`, fragmentShader: `uniform sampler2D uNoise; varying vec2 vP; varying vec4 vK; varying float vL; varying vec3 vW; uniform vec4 uKeep; float keep(vec3 p) { if (uKeep.w < .01) return 1.; vec3 d = uKeep.xyz - cameraPosition, q = p - cameraPosition; float l = length(q), t = dot(d, q) / l; return mix(1., smoothstep(.5, 1.9, length(d - q / l * t)), uKeep.w * step(l, t + 1.)); }
      void main() { float r = length(vP), k = vK.x; vec2 q = vP * .30 + vK.z * vec2(3.1, 5.7); vec2 w = texture2D(uNoise, q * .6 + vec2(.05, -.09) * vK.y).rb - .5; q += w * .10; float a = texture2D(uNoise, q - vec2(0., .10) * vK.y).r, b = texture2D(uNoise, q * 2.6 + w * .1 - vec2(.03, .22) * vK.y).g, h = a * .62 + b * .38, a2 = texture2D(uNoise, q + vec2(-.05, .07) - vec2(0., .10) * vK.y).r, d = smoothstep(.30 + .34 * k, .74 + .30 * k, h + .30 * (1. - r) - .30 * r * r) * smoothstep(1., .55, r); float lit = clamp(.42 + (a - a2) * 3.4 + .30 * vP.y, 0., 1.); vec3 c = mix(vec3(.050, .175, .225), vec3(.62, .85, .90), lit) + vec3(.62, .84, 1.05) * vL * (.25 + .75 * lit) * .55; float al = keep(vW) * d * vK.w * smoothstep(0., .10, k) * smoothstep(1., .45, k); gl_FragColor = vec4(c * al, al); }` })); mount(this.mesh, parent, order, "ws-puffs");
  }
  clear() { this.n = 0; this.mesh.visible = false; }
  add(at: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, seed: number, thick: number) { if (this.n >= this.cap) return; const i = this.n++; this.a[0]!.setXYZW(i, x, y, z, at); this.a[1]!.setXYZW(i, vx, vy, vz, life); this.a[2]!.setXYZW(i, s0, s1, seed % 1, thick); }
  flush() { for (const q of this.a) q.needsUpdate = true; this.mesh.geometry.instanceCount = this.n; }
  show(t: number) { this.mesh.visible = this.n > 0 && t > .3; }
  hide() { this.mesh.visible = false; }
}
