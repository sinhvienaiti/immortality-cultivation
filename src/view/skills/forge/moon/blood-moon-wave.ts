// Source: games/.wt-ic-lab-void/src/lab/blood-moon-wave.ts sha256 0b749af75cba @25/12/2026 (r4).
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
const OVER = { transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
/** The shadow a falling mass throws on the stones under it: dark, soft, closing as it comes down. */
export class Shadow {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; readonly u;
  constructor(parent: THREE.Object3D, t: Tone, order: number) {
    this.u = { uNoise: t.grain, uAt: { value: new THREE.Vector4() }, uGain: { value: 0 } }; this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...OVER, depthWrite: false, depthTest: false, uniforms: this.u, vertexShader: "uniform vec4 uAt; varying vec2 vP; void main() { vP = position.xy * 1.6; gl_Position = projectionMatrix * viewMatrix * vec4(uAt.x + vP.x * uAt.w * 1.15, .06, uAt.z + vP.y * uAt.w, 1.); }", fragmentShader: "uniform sampler2D uNoise; uniform vec4 uAt; uniform float uGain; varying vec2 vP; void main() { float r = length(vP) + .22 * (texture2D(uNoise, vP * .12 + uAt.xz * .03).r - .5), al = smoothstep(1.35, .35, r) * uGain; gl_FragColor = vec4(vec3(.010, .0006, .0010) * al, al); }" })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "bm-shadow"; parent.add(this.mesh);
  }
  show(at: THREE.Vector3, r: number, gain: number) { this.u.uAt.value.set(at.x, 0, at.z, r); this.u.uGain.value = gain; this.mesh.visible = gain > .01; } hide() { this.mesh.visible = false; }
}
