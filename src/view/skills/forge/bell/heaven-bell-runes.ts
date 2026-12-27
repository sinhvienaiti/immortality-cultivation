// Source: captures/tu-tien/heaven-bell/r14-final-src/heaven-bell-runes.ts sha256 605171da5a88 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Characters of light with a little depth (Claude, 24/12/2026, round 11): each is a stack of thin leaves cut from the same script as the bell's carving, dark amber
 * at the back, pale gold in front, so that it is seen to be thick when it turns. Drawn from the farther leaf to the nearer one whichever side the eye is on. */
import * as THREE from "three";
import { LIB, type Kit } from "../meteor/element-gather-kit";
import { SIGN } from "./heaven-bell-kit";

const LEAVES = 9, CAP = 48;
export class Runes {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly g = new THREE.InstancedBufferGeometry(); private n = 0;
  private readonly p = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage); private readonly q = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage); private readonly k = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3).setUsage(THREE.DynamicDrawUsage);
  constructor(parent: THREE.Object3D, kit: Kit, marks: { value: THREE.Texture | null }) {
    const P: number[] = [], I: number[] = []; for (let l = 0; l <= LEAVES; l++) { const z = Math.min(1, l / (LEAVES - 1)) * 2 - 1, o = P.length / 3, halo = l === LEAVES ? 2 : 0; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) P.push(x, y, z + halo); I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    this.g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); this.g.setIndex(I); this.g.setAttribute("iP", this.p); this.g.setAttribute("iQ", this.q); this.g.setAttribute("iK", this.k); this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uRamp: { value: kit.tone.ramp }, uNoise: kit.tone.grain, uVol: kit.vol, uTime: kit.tone.time, uMarks: marks, uGain: { value: 1 } }, vertexShader: /* glsl */ `
      attribute vec4 iP, iQ; attribute vec3 iK; varying vec2 vF; varying vec4 vI; varying float vLeaf;
      vec3 rot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      void main() { vec3 n = rot(iQ, vec3(0., 0., 1.)); float to = dot(n, cameraPosition - iP.xyz) < 0. ? -1. : 1., halo = step(1.5, position.z), z = position.z - 2. * halo; vec3 l = vec3(position.xy * .5 * mix(1., 1.12, halo), z * .085 * to) * iP.w; vF = (position.xy * mix(1., 1.12, halo)) * .5 + .5; vLeaf = z * .5 + .5; vI = vec4(iK, halo); gl_Position = projectionMatrix * viewMatrix * vec4(iP.xyz + rot(iQ, l), 1.); }`, fragmentShader: LIB + SIGN + /* glsl */ `
      uniform float uGain; varying vec2 vF; varying vec4 vI; varying float vLeaf;
      void main() { vec2 f = vF, m = glyph(vI.x, f, dFdx(f) * .6, dFdy(f) * .6) * step(abs(f.x - .5), .5) * step(abs(f.y - .5), .5); float gain = vI.z * uGain, ink = smoothstep(.44, .70, m.x);
        if (vI.w > .5) { gl_FragColor = vec4(vec3(1.2, .52, .07) * m.y * m.y * .12 * gain, 0.); return; }
        float run = texture2D(uNoise, vec2(vF.x * .5 + vI.x * .13, vF.y * .7 - uTime * .7)).r, front = smoothstep(.80, 1., vLeaf); vec3 back = mix(vec3(.16, .040, .004), vec3(.62, .20, .015), vLeaf), face = mix(vec3(1.02, .60, .12), vec3(1.45, 1.22, .72), smoothstep(.40, .70, run) * .8 + vI.y); face *= .75 + .45 * smoothstep(.50, .85, m.x); vec3 c = mix(back, face, front); float a = ink * min(1., gain * 1.15); gl_FragColor = vec4(c * a, a * .96); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 16; this.mesh.name = "bell-runes"; this.mesh.visible = false; parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  /** `at` its middle, `lie` how it is turned, `heat` 0…1, `gain` 0…1 */
  add(at: THREE.Vector3, lie: THREE.Quaternion, size: number, id: number, heat: number, gain: number) { if (this.n >= CAP || gain < .01 || size < .02) return; this.p.setXYZW(this.n, at.x, at.y, at.z, size); this.q.setXYZW(this.n, lie.x, lie.y, lie.z, lie.w); this.k.setXYZ(this.n++, id, heat, gain); }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) this.p.needsUpdate = this.q.needsUpdate = this.k.needsUpdate = true; }
}
