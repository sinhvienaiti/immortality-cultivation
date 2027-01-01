// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale6-light.ts sha256 b793d83f33e1 (26/12/2026, approved r6).
/** Vạn Phong Vân Chưởng r6, the last pair: `shade`, the two shadows that grow dark and sharp on the court while the hands hang, and `rays`, short light that breaks out from under the rims, flat on the stone. Both lie beneath the hands. */
import * as THREE from "three";
import { type Blow, COURT } from "./gale6-plan";
import { grainMap, NOISE_GLSL, SPAN } from "./gale2-hands";
const PRE = { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
export class PairLight {
  readonly shade: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly rays: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly u = { uHi: { value: 1 }, uDark: { value: 0 }, uHit: { value: -1 }, uHit2: { value: -1 }, uGain: { value: 1 } };
  private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(8), 4); private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(4), 2);
  constructor(parent: THREE.Object3D, outline: THREE.Texture) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.instanceCount = 2; g.setAttribute("iA", this.a); g.setAttribute("iB", this.b);
    const u = { ...this.u, uGrain: { value: grainMap() }, tOut: { value: outline } };
    const vert = (R: string, y: string, off: string, div: string) => `attribute vec4 iA; attribute vec2 iB; uniform float uHi; varying vec2 vQ, vW; varying vec4 vA; varying vec2 vB; void main() { vA = iA; vB = iB; vec2 m = position.xz * iA.z * ${R}; float c = cos(iA.w), n = sin(iA.w); vQ = vec2(m.x * c - m.y * n, m.x * n + m.y * c) / iA.z; vQ.x *= iB.x; ${div} vec2 at = iA.xy ${off}; vW = at + m; gl_Position = projectionMatrix * viewMatrix * vec4(vW.x, ${y}, vW.y, 1.); }`;
    const head = NOISE_GLSL + `varying vec2 vQ, vW; varying vec4 vA; varying vec2 vB; uniform sampler2D tOut; uniform float uHi, uDark, uHit, uHit2, uGain; float sd(vec2 q) { return texture2D(tOut, clamp(q / ${SPAN.toFixed(1)}, -1., 1.) * .5 + .5).r + length(max(abs(q) - ${SPAN.toFixed(1)}, 0.)); }
      float shore(vec2 w) { return smoothstep(.4, -.8, max(abs(w.x) - ${COURT.w.toFixed(1)}, abs(w.y - (${COURT.z.toFixed(1)})) - ${COURT.d.toFixed(1)})); }`;
    this.shade = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PRE, uniforms: u, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, vertexShader: vert("1.05", ".08", "+ vec2(iB.x * .50, .13) * uHi * iA.z", "vQ /= mix(1., .62, uHi);"),
      fragmentShader: head + `void main() { float d = sd(vQ), s = .012 + .20 * uHi, a = smoothstep(s, -s * .6, d) * (.95 - .22 * uHi) * uDark * mix(.35, 1., shore(vW)); gl_FragColor = vec4(vec3(.030, .016, .004) * a, a); }` }));
    // From every place of the rim straight out from it: broad and narrow, long and short by turns, brightest at the stone's edge.
    this.rays = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PRE, uniforms: u, vertexShader: vert("1.15", ".35", "", ""),
      fragmentShader: head + `void main() { float d = sd(vQ); if (d < -.02 || d > .32) discard; float h = .012; vec2 g = vec2(sd(vQ + vec2(h, 0.)) - sd(vQ - vec2(h, 0.)), sd(vQ + vec2(0., h)) - sd(vQ - vec2(0., h))); g /= max(length(g), .001);
        vec2 root = (vQ - g * d) * vA.z; float n = fb(root * .55 + vB.y), m = fb(root * 1.9 + vB.y * 3.), life = max(exp(-max(uHit, 0.) * 5.5) * step(0., uHit), .62 * exp(-max(uHit2, 0.) * 7.) * step(0., uHit2)), D = max(d, 0.) * vA.z, reach = mix(.35, 6.2, pow(smoothstep(.36, .64, n * .45 + m * .55), 1.6)) * (.55 + .45 * life);
        float x = clamp(1. - D / reach, 0., 1.), ray = x * sqrt(x) * (.20 + 1.1 * smoothstep(.38, .62, m)), root_ = exp(-D * 2.6); float I = (ray * .85 + root_ * .30) * life * uGain * shore(vW); vec3 c = mix(vec3(1.30, .66, .15), vec3(2.5, 1.95, .98), clamp(root_ * 1.1 * life + ray * .25, 0., 1.)); float seam = exp(-pow(D / .34, 2.)) * smoothstep(-.02, .0, d) * life; /* a dark seam along the hand keeps the fingers apart */ gl_FragColor = vec4(c * I * (1. - .85 * exp(-pow(D / .30, 2.))), clamp(.30 * min(I, 1.) + .78 * seam, 0., 1.)); }` }));
    this.shade.renderOrder = 3.1; this.rays.renderOrder = 3.7; this.shade.name = "pair-shade"; this.rays.name = "pair-rays"; for (const m of [this.shade, this.rays]) { m.frustumCulled = false; m.visible = false; parent.add(m); }
  }
  plan(pair: readonly Blow[]) { pair.forEach((b, i) => { this.a.setXYZW(i, b.x, b.z, b.size, b.yaw); this.b.setXY(i, b.left ? 1 : -1, b.seed); }); this.a.needsUpdate = this.b.needsUpdate = true; }
  hide() { this.shade.visible = this.rays.visible = false; }
}
