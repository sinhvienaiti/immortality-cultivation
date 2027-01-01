// Source: captures/tu-tien/one-thought/r5-src/one-thought-wreck.ts sha256 bb456d925c97 (25/12/2026, adapted to the game stage).
/** Nhat Niem r2 (25/12/2026), what the thrust does to the world: the court caves in round the blade in plates of its own paving, pillars of light break out of the eight cuts from the middle outwards,
 * a front of stone dust lit by them, trees torn out or thrown over, leaves. The cells of the paving are those of the earth sword (earth-ground.ts r11). */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { clamp, ease, hash, TAU } from "../light-skill-kit";
import { BURST, CUTS, fromPicture, MARK, MEND, nearOf, REACH, slow, UP_FROM } from "./one-thought-plan";

import type { Rows } from "../space/void-world";
const V = () => new THREE.Vector3();
export const rim = (w: number) => 1 + 0.17 * Math.sin(2 * w + 0.8) + 0.11 * Math.sin(3 * w + 2.4) + 0.07 * Math.sin(5 * w + 0.5) + 0.045 * Math.sin(9 * w + 1.9);
export class Pillars {
  readonly mesh; private readonly u; readonly lit = CUTS.map(() => 0);
  constructor(parent: THREE.Object3D, t: Tone, cam: THREE.IUniform<THREE.Vector3>) {
    const P: number[] = [], K: number[] = [], L: number[] = [], ix: number[] = [], S = 84, H = 6, a = V(), b = V(), p = V();
    CUTS.forEach((c, i) => { fromPicture(...c.a, 0, a); fromPicture(...c.b, 0, b); const l = a.distanceTo(b), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, kc = nearOf(i); for (let n = 0; n < 3; n++) { const first = P.length / 3; for (let j = 0; j <= S; j++) { p.lerpVectors(a, b, j / S); for (let h = 0; h <= H; h++) { P.push(p.x, h / H, p.z); K.push((j / S - kc) * l, h / H, i, n - 1); L.push(-dz, dx, c.force, Math.min(1, 9 * Math.min(j / S, 1 - j / S))); if (j < S && h < H) { const k = first + j * (H + 1) + h; ix.push(k, k + 1, k + H + 1, k + 1, k + H + 2, k + H + 1); } } } } });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aK", new THREE.Float32BufferAttribute(K, 4)); g.setAttribute("aL", new THREE.Float32BufferAttribute(L, 4)); g.setIndex(ix);
    this.u = { uNoise: t.grain, uC: { value: CUTS.map(() => -1) }, uCam: cam, uGain: { value: 1 }, /** Runs on while they stand, so that they keep streaming. */ uRun: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: /* glsl */ `
      attribute vec4 aK, aL; uniform sampler2D uNoise; uniform float uC[8], uRun; varying vec4 vK; varying float vT, vS, vE; varying vec3 vW;
      void main() { float t = uC[int(aK.z + .5)] - abs(aK.x) / 2.3; vT = t; vK = aK; vE = aL.w; if (t <= 0. || t > 46.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float big = smoothstep(.38, .62, textureLod(uNoise, vec2(aK.x * .026 + aK.z * .37, aK.z * .21 + .1), 1.).r), k = (1. - exp(-t / 2.2)), h = (1.3 + 13. * big * big) * (.55 + .5 * aL.z) * k * (1. - .5 * smoothstep(10., 40., t)); vS = big; float v = aK.y, sway = (textureLod(uNoise, vec2(aK.x * .05 + aK.w * .3, v * .22 - uRun * .012), 1.).g - .5) * 2.4 * v;
        vec3 w = vec3(position.x + aL.x * (aK.w * (.16 + .40 * v * (1. + 1.2 * big)) + sway * .5), v * h, position.z + aL.y * (aK.w * (.16 + .40 * v * (1. + 1.2 * big)) + sway * .5)); vW = w; gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.); }`, fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uGain, uRun; varying vec4 vK; varying float vT, vS, vE; varying vec3 vW;
      void main() { float v = vK.y, i = vK.z * .31 + vK.w * .23, age = vT / 46., r1 = texture2D(uNoise, vec2(vK.x * .085 + i, v * .30 - uRun * .022), .6).g, r2 = texture2D(uNoise, vec2(vK.x * .050 + i, v * .42 - uRun * .030 + i), .6).r, r3 = texture2D(uNoise, vec2(vK.x * .16 + i, v * .55 - uRun * .045), 1.).r, ray = smoothstep(.40, .64, .42 * r1 + .38 * r2 + .20 * r3), top = smoothstep(1.02, .25 + .35 * r2, v), tear = smoothstep(age * 1.05 - .10, age * 1.05 + .22, r2 * .7 + r1 * .3 + .25 * (1. - v));
        float hot = exp(-v * (5.5 - 2.5 * vS)), new1 = exp(-vT / 5.); vec3 c = mix(vec3(.80, .52, .24), vec3(1.4, 1.16, .74), hot + .4 * new1) * (.015 + .80 * ray * ray) * (.18 + .82 * vS) * mix(.22, 1., smoothstep(2.5, 9., abs(vK.x))) + vec3(2.6, 2.15, 1.35) * hot * hot * (.04 + ray * ray) * (.10 + 1.1 * new1) * smoothstep(0., .05, v); /* r4: no glowing line on the ground: the light stands in the depth */ gl_FragColor = vec4(c * top * tear * (vK.w == 0. ? .72 : .36) * vE * (1. - smoothstep(.72, 1., age)) * uGain, 1.); }` }));
    this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = 6; parent.add(this.mesh);
  }
  /** The cuts fire one after another, the one nearest the blade first. */
  update(f: number, starts: readonly number[]) { const o = f - BURST, till = UP_FROM - BURST; this.mesh.visible = o > 0 && o < till + 76; this.u.uRun.value = o; this.u.uGain.value = 1 - 0.42 * ease((o - 14) / 24); CUTS.forEach((_, i) => { const t = (this.u.uC.value[i] = slow(o - starts[i]!, 13, till + starts[i]! * 0.8)); this.lit[i] = t < 0 ? 0 : Math.min(1, t / 3) * Math.exp(-Math.max(0, t - 12) / 26); }); }
  hide() { this.mesh.visible = false; }
}

/** Stone dust: heavy rolling heads, dark within, the key light of the court on their shoulders, the gold of the cuts on the side that faces them. */
export class Fog {
  readonly mesh; private readonly u;
  constructor(parent: THREE.Object3D, t: Tone, starts: readonly number[], uA: THREE.IUniform, uB: THREE.IUniform, n: number) {
    const g = new THREE.InstancedBufferGeometry(), A: number[] = [], B: number[] = [], a = V(), b = V(), p = V(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); const rows: number[][] = [];
    for (let i = 0; i < n; i++) { const h = (k: number) => hash(i * 2.9 + k * 1.7 + 60), s = h(2); if (i % 5 < 3) { // out of the middle, in lobes
        const w = Math.floor(h(0) * 9) * (TAU / 9) + 0.55 * (h(1) - 0.5), lobe = 0.6 + 0.8 * hash(Math.floor(h(0) * 9) * 3.3); rows.push([MARK.x + Math.cos(w) * 2.4, MARK.z + Math.sin(w) * 2.4, 0.012 + 0.09 * h(3), s, Math.cos(w), Math.sin(w), (8 + 16 * h(4)) * lobe, 1.9 + 2.6 * h(5)]); }
      else { const c = i % 8, k0 = nearOf(c), k = k0 + (h(0) < 0.5 ? -1 : 1) * (0.08 + 0.38 * h(1)); fromPicture(...CUTS[c]!.a, 0, a); fromPicture(...CUTS[c]!.b, 0, b); const l = a.distanceTo(b), kk = Math.min(0.97, Math.max(0.03, k)); p.lerpVectors(a, b, kk); const dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, sd = h(3) < 0.5 ? -1 : 1; rows.push([p.x, p.z, (starts[c]! + (Math.abs(kk - k0) * l) / 2.3) / 60 + 0.02, s * 0.5, -dz * sd + dx * 0.4 * Math.sign(kk - k0), dx * sd + dz * 0.4 * Math.sign(kk - k0), 3 + 6 * h(4), 1.1 + 1.5 * h(5)]); } }
    rows.sort((x, y) => x[1]! + x[5]! * x[6]! - y[1]! - y[5]! * y[6]!); for (const r of rows) { A.push(...r.slice(0, 4)); B.push(...r.slice(4)); } g.setAttribute("iA", new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute("iB", new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = n;
    this.u = { uNoise: t.grain, uT: { value: 0 }, uDay: { value: 1 }, uA, uB, uLamp: { value: new THREE.Vector4() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: /* glsl */ `
      attribute vec4 iA, iB; uniform float uT; uniform vec4 uA[8], uB[8], uLamp; varying vec2 vP; varying float vA, vS, vT; varying vec4 vL;
      void main() { float s = iA.w, a = uT - iA.z, life = .85 + 1.0 * s; vP = position.xy; vS = s; vT = a; vA = a / life; if (a <= 0. || vA >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float go = 1. - exp(-a * 3.6), size = iB.w * (.30 + 1.05 * (1. - exp(-a * 3.2)) + .22 * a); vec3 c = vec3(iA.x + iB.x * (iB.z * go + .8 * a), size * (.50 + .2 * s) + (.2 + 1.5 * s) * (1. - exp(-a * 1.8)), iA.y + iB.y * (iB.z * go + .8 * a));
        vec3 R = vec3(modelViewMatrix[0][0], modelViewMatrix[1][0], modelViewMatrix[2][0]), U = vec3(modelViewMatrix[0][1], modelViewMatrix[1][1], modelViewMatrix[2][1]), D = vec3(0.); float sum = 0.;
        for (int i = 0; i < 8; i++) { vec2 d = uB[i].xy - uA[i].xy; float t = clamp(dot(c.xz - uA[i].xy, d) / dot(d, d), 0., 1.); vec2 q = uA[i].xy + d * t - c.xz; float w = max(0., uA[i].w) * 7. / (7. + dot(q, q)); sum += w; D += w * normalize(vec3(q.x, -.8 * size, q.y)); } { vec3 q = uLamp.xyz - c; float w = uLamp.w * 22. / (22. + dot(q, q)); sum += w; D += w * normalize(q); }
        D = normalize(D + 1e-4); vL = vec4(dot(D, R), dot(D, U), dot(D, cross(R, U)), min(sum, 2.2)); gl_Position = projectionMatrix * modelViewMatrix * vec4(c + (R * vP.x * 1.22 + U * vP.y) * size, 1.); }`, fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uDay; varying vec2 vP; varying float vA, vS, vT; varying vec4 vL;
      float den(vec2 p) { vec2 w = texture2D(uNoise, p * .11 + vS * 5. - vec2(0., vT * .06)).rg - .5; vec2 q = p + w * .55; float a = texture2D(uNoise, q * .13 + vS * 7. - vec2(0., vT * .05)).r, b = texture2D(uNoise, q * .29 + vS * 3. - vec2(0., vT * .09)).g, c = texture2D(uNoise, q * .70 + vS * 11. - vec2(0., vT * .12)).r; return (1. - dot(p, p)) * 1.15 + (a - .5) * 1.7 + (b - .5) * .55 + (c - .5) * .10 - .34; }
      void main() { float gone = smoothstep(.18, 1., vA), d = den(vP) - .95 * gone; if (d < .01) discard; /* it tears into rags, it does not turn into a veil */ const vec2 K = vec2(-.56, .70); vec2 g = vec2(den(vP + vec2(.10, 0.)) - d - .95 * gone, den(vP + vec2(0., .10)) - d - .95 * gone) / .10; vec3 n = normalize(vec3(-g * .75, 1.)); float way = den(vP + K * .30) - .95 * gone, shade = clamp(1.05 - .75 * max(0., way), .12, 1.), key = pow(max(0., .42 + .58 * dot(n, normalize(vec3(K, .45)))), 1.8) * shade, core = smoothstep(.15, .95, d);
        float glow = max(0., .25 + .75 * dot(n, vL.xyz)), thin = 1. - core; vec3 c = mix(vec3(.085, .088, .108), vec3(.012, .012, .018), core) * uDay + vec3(.98, .98, 1.02) * key * uDay + vec3(1.75, 1.02, .40) * vL.w * glow * glow * (.30 + .70 * thin) + vec3(1.0, .52, .16) * vL.w * .16 * thin;
        gl_FragColor = vec4(c, smoothstep(0., .30, d) * .92 * smoothstep(0., .05, vA) * smoothstep(1., .55, vA)); }` }));
    this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = 5; parent.add(this.mesh);
  }
  update(f: number, day: number, lamp: number) { const o = (f - BURST) / 60; this.u.uT.value = o; this.u.uDay.value = day; this.u.uLamp.value.set(MARK.x, 1.6, MARK.z, lamp); this.mesh.visible = o > 0 && o < 2.7; }
  hide() { this.mesh.visible = false; }
}

/** Trees, bushes and rocks of the court: near the blow torn out and thrown, farther off thrown over; they lie where they fall. Leaves fly from the crowns. */
export class Wrecked {
  private rows: { m: Rows; base: Float32Array; tree: boolean; stone: boolean }[] = []; private readonly a = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly q2 = new THREE.Quaternion(); private readonly t = new THREE.Matrix4(); private readonly ax = V(); private live = false; readonly crowns: { x: number; z: number; y: number; at: number; violet: number }[] = [];
  start(list: Rows[]) { this.stop(); this.crowns.length = 0; this.rows = list.map((m) => { const tree = /tree/.test(m.name), stone = /rock|cliff/.test(m.name), base = new Float32Array(m.instanceMatrix.array); if (!stone) for (let i = 0; i < m.count; i++) { const x = base[i * 16 + 12]!, z = base[i * 16 + 14]!; if (!this.crowns.some((c) => Math.abs(c.x - x) + Math.abs(c.z - z) < 0.1)) this.crowns.push({ x, z, y: tree ? 3 : 0.6, at: Math.hypot(x - MARK.x, z - MARK.z) / 84, violet: /violet/.test(m.name) ? 1 : 0 }); } return { m, base, tree, stone }; }); }
  update(f: number, few: boolean) {
    const out = (f - BURST) / 60; if (out <= 0) { if (this.live) this.stop(false); return; } this.live = true;
    for (const { m, base, tree, stone } of this.rows) { for (let i = 0; i < m.count; i++) { this.a.fromArray(base, i * 16); const e = this.a.elements, x = e[12]! - MARK.x, z = e[14]! - MARK.z, r = Math.hypot(x, z) || 1, b = out - r / 84; if (b <= 0) continue; const h = (k: number) => hash(i * 3.3 + k * 1.9 + Math.round(r * 7)), dx = x / r, dz = z / r; let px = e[12]!, py = e[13]!, pz = e[14]!, ang = 0;
        const near = !few && r < (tree ? 13 : stone ? 12 : 19); this.ax.set(dz + 0.5 * (h(1) - 0.5), 0, -dx + 0.5 * (h(2) - 0.5)).normalize();
        if (near) { const vy = (stone ? 4 : 7) + 7 * h(3), v = (stone ? 4 : 8) + 9 * h(4), land = (2 * vy) / 24, k = Math.min(b, land), rest = 1 - Math.exp(-Math.max(0, b - land) * 7); px += dx * (v * k + 1.4 * rest); pz += dz * (v * k + 1.4 * rest); py += vy * k - 12 * k * k + (tree ? 0.5 * Math.min(1, b * 4) : 0); const full = stone ? 2.4 + 3 * h(5) : (Math.floor(h(5) * 2) + 0.48) * 3.1416; ang = full * (k / land) + 0.12 * rest * (1 - rest) * 4; }
        else { const goal = few ? 0.4 : stone ? 0.10 + 0.22 * h(3) : 1.28 + 0.24 * h(3), k = clamp(b / (0.34 + 0.2 * h(4))), fall = k * k * (3 - 2 * k), past = Math.max(0, b - 0.45); ang = goal * (fall - (k >= 1 ? 0.07 * Math.exp(-past * 5) * Math.abs(Math.sin(past * 13)) : 0)); px += dx * (stone ? 0.5 : 0.9) * fall; pz += dz * (stone ? 0.5 : 0.9) * fall; }
        this.t.makeRotationFromQuaternion(this.q.setFromAxisAngle(this.ax, ang).multiply(this.q2.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, near ? 1.4 * (h(6) - 0.5) * Math.min(b, 1) : 0))); this.a.setPosition(0, 0, 0).premultiply(this.t).setPosition(px, py, pz); this.a.toArray(m.instanceMatrix.array, i * 16); } m.instanceMatrix.needsUpdate = true; }
  }
  stop(drop = true) { if (this.live) for (const { m, base } of this.rows) { m.instanceMatrix.array.set(base); m.instanceMatrix.needsUpdate = true; } this.live = false; if (drop) this.rows = []; }
}
