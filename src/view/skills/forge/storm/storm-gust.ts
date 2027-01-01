// Source: captures/tu-tien/sword-storm/r6-src/storm-gust.ts sha256 ad08e431d700 (25/12/2026).
/** What the wind and the charge draw (Claude, 25/12/2026): slanting sheets of rain that sweep over the court with each gust, and the charge that jumps from sword to sword. */
import * as THREE from "three";
import type { Kit } from "../meteor/element-gather-kit";
import { WAYS } from "./storm-swords";

/** One gust is three sheets of rain, one behind the other, on the slant of its swords. */
export class Curtains {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(3 * 4), 4); private readonly u: Record<string, THREE.IUniform>;
  constructor(parent: THREE.Object3D, kit: Kit, order: number) {
    const q = new THREE.PlaneGeometry(2, 2, 14, 1), g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.setAttribute("iA", this.a); g.instanceCount = 3;
    this.u = { uNoise: kit.tone.grain, uTime: kit.tone.time, uWay: { value: new THREE.Vector3() }, uGain: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: "attribute vec4 iA; uniform vec3 uWay; uniform sampler2D uNoise; varying vec3 vP; varying float vK; void main() { vec2 h = normalize(uWay.xz); vec3 U = vec3(-h.y, 0., h.x); float bow = texture2D(uNoise, vec2(position.x * .35 + iA.w * 3.1, iA.w)).r - .5; vec3 p = vec3(0., 0., -5.5) + vec3(h.x, 0., h.y) * (iA.x + 9. * bow) + U * position.x * 30. - uWay * (position.y * .5 + .5) * 34.; vP = vec3(position.x, position.y * .5 + .5, iA.w); vK = iA.y; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }",
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uGain; varying vec3 vP; varying float vK; void main() { float a = texture2D(uNoise, vec2(vP.x * 5.2 + vP.z * 3.7, vP.y * .34 + uTime * 1.9)).r, b = texture2D(uNoise, vec2(vP.x * 13. + vP.z * 1.9, vP.y * .55 + uTime * 2.7)).g, mass = texture2D(uNoise, vec2(vP.x * 1.1 + vP.z * 5.1, vP.y * .22 + uTime * .8)).b, line = smoothstep(.54, .80, a * .55 + b * .45), veil = smoothstep(.30, .72, mass), edge = smoothstep(1., .62, abs(vP.x)) * smoothstep(1., .55, vP.y) * smoothstep(0., .05, vP.y); float k = (line * .55 + veil * .13) * (.45 + .75 * veil) * edge * vK * uGain; gl_FragColor = vec4(mix(vec3(.24, .33, .41), vec3(.86, .98, 1.08), line) * k, k * .55); }` }));
    this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "storm-curtains"; parent.add(this.mesh);
  }
  hide() { this.mesh.visible = false; }
  /** Gust `k`, `e` 0…1 of its way over the court. */
  show(k: number, e: number, gain: number) { (this.u.uWay!.value as THREE.Vector3).copy(WAYS[k]!); this.u.uGain!.value = gain; for (let i = 0; i < 3; i++) { const u = e * 1.25 - i * .11; this.a.setXYZW(i, -25 + 50 * u, Math.max(0, Math.min(1, u * 6)) * Math.max(0, Math.min(1, (1.12 - u) * 5)) * [1, .7, .5][i]!, 0, k * 3 + i + .37); } this.a.needsUpdate = true; this.mesh.visible = gain > .01; }
}

const STEPS = 13, EDGES = 760;
/** The charge on its way: thick broken arcs, drawn as the owner likes them in Hồi Kiếm (a hard core and a heavy glow, thick here and thin there), each lives a moment. Placed once a cast. */
export class Chain {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private n = 0; private readonly at: THREE.BufferAttribute[]; private readonly p = Array.from({ length: STEPS }, () => new THREE.Vector3()); private readonly d = new THREE.Vector3(); private readonly o = new THREE.Vector3(); private readonly w = new THREE.Vector3();
  constructor(parent: THREE.Object3D, kit: Kit, order: number) {
    const V = EDGES * STEPS * 2, g = new THREE.BufferGeometry(), ix = new Uint32Array(EDGES * (STEPS - 1) * 6); for (let e = 0, k = 0; e < EDGES; e++) for (let j = 0; j < STEPS - 1; j++) { const v = (e * STEPS + j) * 2; for (const i of [v, v + 1, v + 2, v + 2, v + 1, v + 3]) ix[k++] = i; }
    this.at = [3, 3, 4, 4].map(s => new THREE.BufferAttribute(new Float32Array(V * s), s)); ["position", "aT", "aS", "aL"].forEach((n, i) => g.setAttribute(n, this.at[i]!)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, uniforms: { uTime: kit.tone.time },
      vertexShader: `attribute vec3 aT; attribute vec4 aS, aL; uniform float uTime; varying vec3 vK; float h1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); } // aS: side, along, half width, seed · aL: when, how long, how strong, how far it jumps about
      void main() { float t = uTime - aL.x, u = aS.y, q = clamp(t / aL.y, 0., 1.), beat = floor(max(0., t) * 32.); if (t < 0. || t > aL.y) { gl_Position = vec4(2., 2., 2., 1.); vK = vec3(0.); return; }
        float id = aS.w * 57. + floor(u * 12.5) + beat * 7.3, env = sin(3.14159 * u); vec3 j = (vec3(h1(id), h1(id + 1.7), h1(id + 3.9)) - .5) * aL.w * env, p = position + j, side = normalize(cross(aT, cameraPosition - p)); float knot = h1(aS.w * 13. + floor(u * 6.) + beat), w = aS.z * (.55 + .9 * knot) * mix(1.1, .45, u * u); vK = vec3(aS.x, aL.z * step(u, t / .035 + .08) * (1. - q * q) * (.55 + .75 * knot), u); gl_Position = projectionMatrix * viewMatrix * vec4(p + side * aS.x * w, 1.); }`,
      fragmentShader: "varying vec3 vK; void main() { float s = abs(vK.x), core = 1. - smoothstep(.16, .34, s), halo = pow(max(0., 1. - s), 2.4); gl_FragColor = vec4((vec3(2.5, 2.4, 3.5) * core + vec3(.40, .38, 1.02) * halo * .62) * vK.y, 1.); }" }));
    this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "storm-chain"; parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(a: THREE.Vector3, b: THREE.Vector3, when: number, life: number, width: number, gain: number, seed: number) {
    if (this.n >= EDGES) return; const { p, d, o, w } = this, h = (x: number) => { const v = Math.sin(x * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v) - .5; }, len = a.distanceTo(b); d.subVectors(b, a).normalize(); o.set(0, 1, 0).addScaledVector(d, -d.y).normalize(); w.crossVectors(d, o);
    // Two or three great bends, and small ones on them: a stroke, not a saw.
    const bend = (j: number, k: number) => { const q = j / 3.4, i = Math.floor(q), f = q - i; return (h(i * 1.7 + k) * (1 - f) + h((i + 1) * 1.7 + k) * f) + .32 * h(j * 2.9 + k + 5); };
    for (let j = 0; j < STEPS; j++) { const u = j / (STEPS - 1), env = Math.sin(Math.PI * u) ** .6; p[j]!.copy(a).lerp(b, u).addScaledVector(o, env * len * (.12 + .40 * bend(j, 0))).addScaledVector(w, env * len * .40 * bend(j, 31)); if (p[j]!.y < .1) p[j]!.y = .1; }
    for (let j = 0; j < STEPS; j++) { d.subVectors(p[Math.min(STEPS - 1, j + 1)]!, p[Math.max(0, j - 1)]!); for (const s of [0, 1]) { const v = (this.n * STEPS + j) * 2 + s; this.at[0]!.setXYZ(v, p[j]!.x, p[j]!.y, p[j]!.z); this.at[1]!.setXYZ(v, d.x, d.y, d.z); this.at[2]!.setXYZW(v, s * 2 - 1, j / (STEPS - 1), width, seed); this.at[3]!.setXYZW(v, when, life, gain, len * .055); } } this.n++;
  }
  end() { for (const a of this.at) a.needsUpdate = true; this.mesh.geometry.setDrawRange(0, this.n * (STEPS - 1) * 6); }
  show(on: boolean) { this.mesh.visible = on && this.n > 0; }
}

/** Mist under the clouds, so they have no lower edge: it lies on the far side of the court and thins out towards us. */
export class Mist {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private readonly u: Record<string, THREE.IUniform>;
  constructor(parent: THREE.Object3D, kit: Kit, order: number) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, .10, 0, 1, .10, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.u = { uNoise: kit.tone.grain, uTime: kit.tone.time, uK: { value: 0 }, uLit: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u, vertexShader: "varying vec2 vS; void main() { vS = position.xy; gl_Position = vec4(position.xy, 0., 1.); }",
      fragmentShader: "uniform sampler2D uNoise; uniform float uTime, uK, uLit; varying vec2 vS; void main() { float y = 1. - vS.y; vec2 p = vec2(vS.x * .42 + uTime * .030, y * .55 - uTime * .012); float n = texture2D(uNoise, p).r * .6 + texture2D(uNoise, p * 2.7 + .3).g * .4, a = smoothstep(.62, .06, y + .55 * (.5 - n)) * (.30 + .75 * n) * uK; gl_FragColor = vec4((mix(vec3(.040, .054, .072), vec3(.110, .140, .175), n) + vec3(.55, .56, .95) * uLit * exp(-y * 5.)) * a, a * .80); }" }));
    this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "storm-mist"; parent.add(this.mesh);
  }
  hide() { this.mesh.visible = false; }
  show(k: number, lit: number) { this.u.uK!.value = k; this.u.uLit!.value = lit; this.mesh.visible = k > .01; }
}
