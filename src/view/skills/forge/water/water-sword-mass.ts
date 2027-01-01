// Source: captures/tu-tien/element-gather/water-r19-src/water-sword-mass.ts sha256 4e6b31578ab2 @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** Heavy water of the water sword (Claude, 24/12/2026, "to 8" round 2): the foam round the legs of whatever stands in it (`Collars`). Same matter as water-sword-body.ts. World metres, seconds. */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { clamp } from "../light-skill-kit";
import { grain, OVER, type U, WATER } from "./water-sword-body";

/** White water round the legs of every foe that stands in it, with a wake drawn out behind: what the current drags can be read. */
export class Collars {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly a: THREE.InstancedBufferAttribute; private readonly b: THREE.InstancedBufferAttribute; private k = 0;
  constructor(parent: THREE.Object3D, t: Tone, order: number, readonly cap = 90) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute("iA", this.a); g.setAttribute("iB", this.b); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, side: THREE.DoubleSide, uniforms: { ...grain(t) }, vertexShader: `attribute vec4 iA, iB; varying vec2 vP; varying vec4 vK; void main() { vec2 d = iB.xy, c = vec2(-d.y, d.x), p = position.xy; vP = p; vK = vec4(iA.w, iB.zw, iA.x * .37 + iA.z * .21); vec2 q = iA.xz + (d * (p.x - .42) * (1. + .9 * iB.z) + c * p.y) * iA.w * 1.35; gl_Position = projectionMatrix * viewMatrix * vec4(q.x, max(.07, iA.y), q.y, 1.); }`, fragmentShader: `uniform sampler2D uNoise; uniform float uTime; varying vec2 vP; varying vec4 vK; ${WATER()}
      void main() { vec2 p = vec2(vP.x + .30, vP.y); float r = length(p * vec2(p.x < 0. ? .72 : 1.35, 1.35)), n = texture2D(uNoise, vP * .22 + vK.w + vec2(uTime * .5, 0.)).r, ring = smoothstep(.26, .52, r) * smoothstep(1.0, .60, r), wake = smoothstep(.0, -.35, p.x) * smoothstep(-1.1, -.35, p.x) * smoothstep(.62, .10, abs(p.y) * (1. + .4 * p.x)) * vK.y; float k = (ring * .62 + wake * .55) * (.35 + 1.5 * (n - .2)) * vK.z; if (k < .04) discard; vec4 f = lather(vP * .34 + vK.w + vec2(uTime * .55, 0.), k); f.a *= smoothstep(1., .82, max(abs(vP.x), abs(vP.y))); gl_FragColor = vec4(f.rgb * f.a, f.a) * .80; }` })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "ws-collars"; parent.add(this.mesh);
  }
  begin() { this.k = 0; }
  /** Feet here, `wide` metres across, dragged along (dx, dz), `drag` 0…1. */
  add(x: number, y: number, z: number, wide: number, dx: number, dz: number, drag: number, gain: number) { if (this.k >= this.cap || gain < .05) return; const l = Math.hypot(dx, dz) || 1; this.a.setXYZW(this.k, x, y, z, wide); this.b.setXYZW(this.k++, dx / l, dz / l, clamp(drag), gain); }
  end() { this.a.needsUpdate = this.b.needsUpdate = true; this.mesh.geometry.instanceCount = this.k; this.mesh.visible = this.k > 0; }
  hide() { this.mesh.visible = false; }
}
