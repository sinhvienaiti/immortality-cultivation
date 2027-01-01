// Source: captures/tu-tien/element-swords/tho-r11-src/earth-melt.ts sha256 71aa5c7e1b72 @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** `Dents`: crushed paving where a heavy piece came down (earth sword r9, Claude, 24/12/2026). The melt is in earth-flow.ts. World metres, seconds. */
import * as THREE from "three";
import type { Mineral } from "./earth-rock";
import type { Tone } from "../light-skill-kit";

/** Crushed paving, one place for each heavy piece; the cracks are those of the ground. */
export class Dents {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private n = 0; private readonly m = new THREE.Matrix4(); private readonly k: THREE.InstancedBufferAttribute; private readonly u: Record<string, THREE.IUniform>;
  constructor(parent: THREE.Object3D, t: Tone, m: Mineral, cap: number, order: number) {
    const g: THREE.BufferGeometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.k = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); g.setAttribute("iK", this.k); this.u = { uTime: t.time, uNoise: t.grain, uSplit: m.split, uHome: { value: new THREE.Vector3(0, 0, 99) } };
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: false, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u, vertexShader: "attribute vec2 iK; varying vec2 vP, vK, vW; varying float vS; void main() { vP = position.xz; vK = iK; vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xz; vS = length(instanceMatrix[0].xyz); gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise, uSplit; uniform float uTime; uniform vec3 uHome; varying vec2 vP, vK, vW; varying float vS; // second, seed
      void main() { float s = uTime - vK.x, r = length(vP), a = atan(vP.y, vP.x), n = textureLod(uNoise, vW * .30, .5).r - .5; if (s < 0. || r > 1.) discard; float open = 1. - exp(-s * 26.), crush = smoothstep(.40, .16, r + .35 * n); float home = smoothstep(uHome.z + .5, uHome.z - 1., length(vW - uHome.xy)), al = crush * .62 * open * home; gl_FragColor = vec4(mix(vec3(.010, .008, .012), vec3(.060, .048, .046), crush * (.5 + n)), al * .94); }` }), cap); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "es-dents"; parent.add(this.mesh); this.mesh.count = 0;
  }
  clear() { this.n = 0; this.mesh.count = 0; this.mesh.visible = false; }
  add(t: number, x: number, z: number, r: number, seed: number) { if (this.n >= this.k.count) return; this.m.makeScale(r, 1, r).setPosition(x, .055, z); this.mesh.setMatrixAt(this.n, this.m); this.k.setXY(this.n++, t, seed % 1); this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = this.k.needsUpdate = true; }
  show(at: THREE.Vector3, home: number) { (this.u.uHome!.value as THREE.Vector3).set(at.x, at.z, home); this.mesh.visible = this.n > 0; }
  hide() { this.mesh.visible = false; }
}
