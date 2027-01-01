// Source: captures/tu-tien/element-swords/tho-r11-src/water-thrust.ts sha256 319197ce410f @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** The thrust of the water sword, r15 (Claude, 24/12/2026), after Hồi Kiếm v17 (docs/work/tasks/hoi-kiem-v17-light-sword.md): a still beat, the whole way in four frames, a dead stop. `Spear`: the way of the sword as one straight shaft
 * of light, white hot in the middle, blue at its torn edge; it does not fade out, it is eaten away along its streaks. `Echoes`: where the sword was a moment ago. The torn bell of air round it is `ShockFront` of sword-guard-v17-kit.ts
 * in the colours of the water. World metres. */
import * as THREE from "three";
import { layBlade, type Sword, type Tone } from "../light-skill-kit";
import { grain, type U } from "./water-sword-body";

const LIGHT = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending } as const;
export class Spear {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, t: Tone, order: number) {
    this.u = { ...grain(t), uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() }, uHow: { value: new THREE.Vector4() } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 1, 2, 24), new THREE.ShaderMaterial({ ...LIGHT, side: THREE.DoubleSide, uniforms: this.u, vertexShader: "uniform vec3 uFrom, uTo; uniform vec4 uHow; varying vec3 vP; void main() { float k = position.y + .5; vec3 c = mix(uFrom, uTo, k), t = normalize(uTo - uFrom), e = normalize(cross(t, cameraPosition - c)); vP = vec3(position.x, k, k * length(uTo - uFrom)); c += e * position.x * uHow.x; gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.); }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform vec4 uHow; varying vec3 vP; // width (m), how far it is eaten 0…1, gain, seed
      void main() { float x = vP.x, s = vP.z, z = uHow.w, a = texture2D(uNoise, vec2(x * .30 + z, s * .022)).r, b = texture2D(uNoise, vec2(x * .95 + z * 2., s * .060)).r, c = texture2D(uNoise, vec2(x * 2.6, s * .17 + z), .3).r, w = .10 + .90 * smoothstep(0., 5.5, s), d = abs(x) / w, have = .45 * a + .35 * b + .20 * c, eaten = smoothstep(uHow.y * .62 + .16, uHow.y * .62 + .30, have + .22 * (1. - d) * (1. - uHow.y));
        float core = smoothstep(.20, .02, d + .30 * (b - .5)), body = smoothstep(.62, .10, d + .8 * (b - .5)), air = smoothstep(1., .20, d + 1.1 * (c - .5)) * smoothstep(.46, .62, .5 * b + .5 * c); float along = smoothstep(0., .6, s) * smoothstep(1., .55, vP.y);
        gl_FragColor = vec4((vec3(3.0, 3.5, 3.7) * core * (1. - uHow.y) + vec3(.16, .62, .90) * body + vec3(.30, .50, .58) * air * .7) * eaten * along * uHow.z, 1.); }` })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "ws-spear"; parent.add(this.mesh);
  }
  show(point: THREE.Vector3, tail: THREE.Vector3, wide: number, eaten: number, gain: number, seed: number) { (this.u.uFrom!.value as THREE.Vector3).copy(point); (this.u.uTo!.value as THREE.Vector3).copy(tail); (this.u.uHow!.value as THREE.Vector4).set(wide, eaten, gain, seed); this.mesh.visible = gain > .01 && eaten < 1; }
  hide() { this.mesh.visible = false; }
}
export class Echoes {
  private readonly all: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  constructor(private readonly parent: THREE.Object3D, readonly n: number, private readonly order: number) {}
  /** Once the sword is there: its own shape, as light. */
  take(sword: Sword) { for (let i = 0; i < this.n; i++) { const m = new THREE.Mesh(sword.geometry, new THREE.ShaderMaterial({ ...LIGHT, uniforms: { uGain: { value: 1 } }, vertexShader: "varying vec3 vN, vE; void main() { vec4 w = modelMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix) * normal); vE = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: "uniform float uGain; varying vec3 vN, vE; void main() { float f = 1. - abs(dot(normalize(vN), normalize(vE))); gl_FragColor = vec4((vec3(.10, .42, .62) + vec3(.55, .95, 1.10) * f * f) * uGain, 1.); }" })); m.frustumCulled = m.visible = false; m.renderOrder = this.order; m.name = "ws-echo-" + i; this.parent.add(m); this.all.push(m); } }
  show(i: number, p: THREE.Vector3, d: THREE.Vector3, length: number, slim: number, eye: THREE.Vector3, gain: number) { const m = this.all[i]; if (!m || gain < .01) return; layBlade(m as unknown as Sword, p, d, length, eye); m.scale.set(length * slim, length, length * slim); m.material.uniforms.uGain!.value = gain; m.visible = true; }
  hide() { for (const m of this.all) m.visible = false; }
}
