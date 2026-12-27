// Source: games/.wt-ic-lab-void/src/lab/blood10-fluid.ts sha256 3b16c1067955 @25/12/2026 (r4).
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
export class Vapour {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly a: THREE.InstancedBufferAttribute[]; private n = 0;
  constructor(parent: THREE.Object3D, t: Tone, order: number, readonly cap: number) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.a = ["iP", "iV", "iS"].map(k => { const q = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute(k, q); return q; }); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uNoise: t.grain, uTime: t.time }, vertexShader: /* glsl */ `
      attribute vec4 iP, iV, iS; uniform float uTime; varying vec2 vP; varying vec4 vK; // iP: from, birth · iV: speed, life · iS: size (m), seed, how thick, how hot at birth
      void main() { float s = uTime - iP.w, k = s / iV.w; if (s < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } float run = (1. - exp(-s * 2.2)) / 2.2; vec4 e = viewMatrix * vec4(iP.xyz + iV.xyz * run, 1.); float R = iS.x * (.45 + 1.25 * sqrt(k)), a = iS.y * 6.28 + (iS.y - .5) * 1.6 * k, c = cos(a), q = sin(a); vP = position.xy; vK = vec4(k, iS.y, iS.z, iS.w); e.xy += vec2(c * position.x - q * position.y, q * position.x + c * position.y) * R; gl_Position = projectionMatrix * e; }`, fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime; varying vec2 vP; varying vec4 vK;
      void main() { float r = length(vP); if (r > 1.) discard; vec3 a = texture2D(uNoise, vP * .16 + vK.y * vec2(5.1, 2.3) + vec2(0., uTime * .03)).rgb, b = texture2D(uNoise, vP * .41 + .10 * a.rg + vK.y * vec2(1.7, 7.9)).rgb; float d = .6 * a.r + .4 * b.r, al = smoothstep(.0, .42, (1. - r) * 1.15 + 1.9 * (d - .52) - 1.15 * vK.x * vK.x) * smoothstep(0., .10, vK.x) * smoothstep(1., .55, vK.x) * vK.z, hot = vK.w * exp(-vK.x * 5.); if (al < .004) discard; vec3 c = mix(vec3(.010, .0008, .0022), vec3(.135, .0052, .0062), smoothstep(.40, .66, .5 * a.g + .5 * b.g)) + hot * vec3(1.1, .060, .020) * (.1 + 1.4 * d * d); gl_FragColor = vec4(c * al, al); }` })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "b10-vapour"; parent.add(this.mesh);
  }
  clear() { this.n = 0; this.mesh.visible = false; }
  add(at: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, seed: number, thick: number, hot: number) { if (this.n >= this.cap) return; const i = this.n++; this.a[0]!.setXYZW(i, x, y, z, at); this.a[1]!.setXYZW(i, vx, vy, vz, life); this.a[2]!.setXYZW(i, size, seed, thick, hot); }
  flush() { for (const q of this.a) q.needsUpdate = true; this.mesh.geometry.instanceCount = this.n; }
  show() { this.mesh.visible = this.n > 0; } hide() { this.mesh.visible = false; }
}
