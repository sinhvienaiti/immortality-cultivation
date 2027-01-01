// Source: games/.wt-ic-lab-void/src/lab/blood-moon-body.ts sha256 0db2fa32f85a @25/12/2026 (r4).
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
const OVER = { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const, ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
/** Red breath round it, and the sheet of light that leaves the open cut. */
export class Haze {
  readonly breath: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; readonly sheet: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; readonly u;
  constructor(parent: THREE.Object3D, t: Tone, order: number, basis: { s: THREE.Vector3; f: THREE.Vector3 }) {
    this.u = { uNoise: t.grain, uTime: t.time, uAt: { value: new THREE.Vector4() }, uGain: { value: new THREE.Vector4() }, uS: { value: basis.s }, uF: { value: basis.f } };
    this.breath = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: this.u, vertexShader: "uniform vec4 uAt; varying vec2 vP; void main() { vP = position.xy * 2.3; vec4 e = viewMatrix * vec4(uAt.xyz, 1.); e.xy += vP * uAt.w; gl_Position = projectionMatrix * e; }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform vec4 uGain; uniform float uTime; varying vec2 vP; void main() { float r = length(vP), a = atan(vP.y, vP.x) * .15915494; if (r > 2.3) discard; float n = texture2D(uNoise, vec2(a * 2. + uTime * .006, r * .10 - uTime * .018)).r * .6 + texture2D(uNoise, vec2(a * 5. - uTime * .010, r * .22 - uTime * .030)).g * .4, k = exp(-max(0., r - 1.) * 2.1) * smoothstep(2.3, 1.5, r) * (.35 + 1.3 * smoothstep(.35, .70, n)); gl_FragColor = vec4((vec3(.42, .020, .016) + vec3(.55, .10, .035) * exp(-max(0., r - 1.) * 9.)) * k * uGain.x, 1.); }` }));
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: this.u, vertexShader: "uniform vec4 uAt; uniform vec3 uS, uF; varying vec2 vP; void main() { vP = position.xy * 2.6; gl_Position = projectionMatrix * viewMatrix * vec4(uAt.xyz + uAt.w * (vP.x * uS + vP.y * uF), 1.); }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform vec4 uGain; uniform float uTime; varying vec2 vP; void main() { float r = length(vP), a = atan(vP.y, vP.x) * .15915494; if (r < .9) discard; float n = texture2D(uNoise, vec2(a * 1. + .1, r * .16 - uTime * .30)).r * .62 + texture2D(uNoise, vec2(a * 3. + .4, r * .34 - uTime * .55)).g * .38, k = exp(-max(0., r - 1.) * 2.6) * smoothstep(2.4, 1.3, r) * smoothstep(.40, .74, n + .34 * exp(-max(0., r - 1.) * 4.)); gl_FragColor = vec4(mix(vec3(1.1, .10, .025), vec3(2.6, 1.25, .42), k * k) * k * uGain.y, 1.); }` }));
    this.breath.renderOrder = order; this.sheet.renderOrder = order + .4; for (const m of [this.breath, this.sheet]) { m.frustumCulled = m.visible = false; parent.add(m); } this.breath.name = "bm-haze"; this.sheet.name = "bm-sheet";
  }
  show(at: THREE.Vector3, r: number, breath: number, sheet: number) { this.u.uAt.value.set(at.x, at.y, at.z, r); this.u.uGain.value.set(breath, sheet, 0, 0); this.breath.visible = breath > .01; this.sheet.visible = sheet > .01; }
  hide() { this.breath.visible = this.sheet.visible = false; }
}
