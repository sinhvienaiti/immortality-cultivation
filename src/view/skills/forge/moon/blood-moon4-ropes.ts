// Source: captures/tu-tien/blood-sword/huyet-nguyet-r4-src/blood-moon4-ropes.ts sha256 abcd4e7c6df4 @25/12/2026 (r4).
/** The ropes of blood of Trảm Huyết Nguyệt r4 (Claude, 25/12/2026; brief docs/work/tasks/tram-huyet-nguyet-r4.md, "Film" 2): with a heartbeat a rope as thick as an arm is torn out of a foe, snaps taut to the moon, gulps run up it, then it tears off at the foe and whips in.
 * One rope is a thick strand with two thinner ones wound round it. The bones torn out of the same foe ride the same curve (`flown` in blood-moon4-spikes.ts: foot, foot→moon .30 + swing, foot→moon .78 + .35 swing, moon). World metres, seconds. */
import * as THREE from "three";
import { clamp, type Tone } from "../light-skill-kit";

export interface Rope { foe: number; /** The heartbeat's jerk (s); how long it holds before it tears off at the foe (s). */ at: number; hold: number; wide: number; seed: number; swing: THREE.Vector3; foot: THREE.Vector3 }
/** Seconds the torn rope takes to whip into the moon. */
export const WHIP = .21;
export class Ropes {
  readonly list: Rope[] = []; readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly at: THREE.InstancedBufferAttribute[]; private readonly u;
  constructor(parent: THREE.Object3D, t: Tone, order: number, private readonly cap = 180) {
    const A = 54, g = new THREE.InstancedBufferGeometry(), p: number[] = [], ix: number[] = []; for (let a = 0; a <= A; a++) { p.push(a / A, -1, 0, a / A, 1, 0); if (a < A) { const i = a * 2; ix.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); } } g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); this.at = ["iA", "iB", "iC", "iD"].map(k => { const q = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, q); return q; }); g.instanceCount = 0;
    this.u = { uNoise: t.grain, uTime: t.time, uM: { value: new THREE.Vector4() }, uGlow: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: this.u, vertexShader: /* glsl */ `
      attribute vec4 iA, iB, iC, iD; uniform sampler2D uNoise; uniform float uTime; uniform vec4 uM; varying vec3 vW, vS; varying vec4 vK; varying vec2 vF; // iA: foot, half width · iB: swing, seed · iC: tail, front, gulp, how it still shakes (m) · iD: strand 0/1/2, gain, -, -
      vec3 on(float k) { float a = 1. - k; vec3 p = iA.xyz * a * a * a + (mix(iA.xyz, uM.xyz, .30) + iB.xyz) * 3. * a * a * k + (mix(iA.xyz, uM.xyz, .78) + iB.xyz * .35) * 3. * a * k * k + uM.xyz * k * k * k; return p; }
      void main() { float k = mix(iC.x, iC.y, position.x), sd = iB.w; vec3 c = on(k), d = normalize(on(min(1., k + .02)) - on(max(0., k - .02)) + 1e-5), v = normalize(cameraPosition - c), s = normalize(cross(d, v)), up = cross(s, d);
        float n = textureLod(uNoise, vec2(k * .55 - uTime * .32 + sd, sd * 5.3 + iD.x * .37), 1.).r, bow = sin(k * 3.1416);
        float w = iA.w * (.50 + 1.05 * n + .85 * exp(-pow((k - iC.z) / .050, 2.)) + 1.3 * exp(-k * 11.) + 1.0 * smoothstep(.62, .86, k)); w *= sqrt(clamp((iC.y - k) / .06 + step(.999, iC.y), 0., 1.)) * (iC.x > 0. ? sqrt(clamp((k - iC.x) / .16, 0., 1.)) : 1.);
        c += (s * sin(k * 10. - uTime * 30. + sd * 6.) + up * cos(k * 8. - uTime * 26. + sd * 9.)) * iC.w * bow + (textureLod(uNoise, vec2(k * .30 + sd, sd * 3.1 + uTime * .05), 2.).rgb - .5) * bow * .9;
        if (iD.x > .5) { float ph = k * (8. + 4. * iD.x) + sd * 9. + iD.x * 3.14 - uTime * 3.; c += (s * cos(ph) + up * sin(ph)) * iA.w * (.55 + 1.5 * n) * (.35 + bow); w *= .26 + .20 * iD.x; }
        vW = c + s * position.y * w; vS = s; vK = vec4(k, position.y, w, sd + iD.x * .31); vF = vec2(iD.y, iC.x > 0. ? smoothstep(.45, .0, k - iC.x) : 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uGlow; uniform vec4 uM; varying vec3 vW, vS; varying vec4 vK; varying vec2 vF;
      void main() { if (length(vW - uM.xyz) < uM.w * .985) discard; float k = vK.x, y = vK.y, sd = vK.w, far = distance(vW, uM.xyz) - uM.w; vec3 v = normalize(cameraPosition - vW);
        float a = textureLod(uNoise, vec2(k * 1.1 - uTime * .55 + sd, y * .16 + sd * 3.), 0.).r, b = textureLod(uNoise, vec2(k * 3.4 - uTime * .9 + sd * 5., y * .34 + sd), 0.).g, c9 = textureLod(uNoise, vec2(k * 8. - uTime * 1.3 + sd, y * .9 + sd * 2.), 0.).b, s9 = .45 * a + .35 * b + .20 * c9;
        float have = 1.02 - abs(y) + .95 * (s9 - .5) - .75 * vF.y * smoothstep(.62, .35, a), al = smoothstep(.10, .20, have); if (al < .01) discard;
        float yy = clamp(y + .5 * (b - .5), -1., 1.); vec3 n = normalize(v * sqrt(max(.02, 1. - yy * yy)) + vS * yy + (textureLod(uNoise, vec2(k * 5. - uTime * .9 + sd, y * .7), 0.).rgb - .5) * .85), key = vec3(-.432, .823, .370), l = normalize(uM.xyz - vW); float nv = max(0., dot(n, v)), lam = max(0., dot(n, key));
        vec3 c = mix(vec3(.011, .0009, .0016), vec3(.150, .0042, .0046), smoothstep(.34, .64, s9)) * (.20 + 1.05 * lam) + uGlow * exp(-far * .16) * vec3(.42, .0095, .0060) * (.12 + .88 * max(0., dot(n, l) * .8 + .2)) * (.35 + s9);
        c += vec3(.85, .50, .48) * pow(max(0., dot(n, normalize(key + v))), 46.) * .55 + uGlow * vec3(1.1, .060, .018) * pow(1. - nv, 3.) * max(0., dot(n, l) + .3) * exp(-far * .22) * .8;
        al *= vF.x; gl_FragColor = vec4(c * al, al); }` })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "bm4-ropes"; parent.add(this.mesh);
  }
  /** `glow`: the light of the moon on them. */
  show(t: number, mid: THREE.Vector3, r: number, glow: number, all = false) {
    this.u.uM.value.set(mid.x, mid.y, mid.z, r); this.u.uGlow.value = glow; let n = 0; const A = this.at;
    for (const q of this.list) { const y = t - q.at; if (!all && (y <= 0 || y >= q.hold + WHIP)) continue; const front = 1 - (1 - clamp(y / .17)) ** 3, tail = y > q.hold ? clamp((y - q.hold) / WHIP) ** 1.6 : 0, gulp = y > .10 ? ((y - .10) / .21 + q.seed) % 1 * 1.15 - .05 : -1, amp = .42 * Math.exp(-Math.max(0, y - .08) * 7) + (tail > 0 ? .5 * tail : .03);
      for (let j = 0; j < 3 && n < this.cap; j++, n++) { A[0]!.setXYZW(n, q.foot.x, q.foot.y, q.foot.z, q.wide); A[1]!.setXYZW(n, q.swing.x, q.swing.y, q.swing.z, q.seed); A[2]!.setXYZW(n, tail, Math.max(.02, front), gulp, amp); A[3]!.setXYZW(n, j, 1, 0, 0); } }
    for (const a of A) a.needsUpdate = true; this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0;
  }
  hide() { this.mesh.visible = false; }
}
