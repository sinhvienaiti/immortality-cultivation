// Source: captures/tu-tien/heaven-bell/r14-final-src/heaven-bell-wave.ts sha256 78fa19d2de8b @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** What the bursting bell sends over the court (Claude, 24/12/2026, rounds 11 to 13): one thick low wave of gold, uneven in height. It has a face, a crest that curls over, a long back
 * drawn out in streaks; towards its front it has no rim: it thins out into spray that is torn off along the way it runs; and it runs the way the bell was turning, so its back lags behind and its tongues lean. With it goes its own light over the stones: bright
 * under the crest, behind it streaks of gold that cool. A form with a surface, not a card. Metres, seconds. Comments inside the shaders: between stars only. */
import * as THREE from "three";
import { LIB, type Kit } from "../meteor/element-gather-kit";
import { clamp, ease, fade, TAU } from "../light-skill-kit";
import { GOLD } from "./heaven-bell-forms";
import { LEAN } from "./heaven-bell-forms-shape";

const ROUND = 300, ACROSS = 30;
const SHAPE = /* glsl */ `
  uniform float uFar, uHigh, uAge, uSwirl, uSeed; uniform vec3 uFoot;
  /* it runs out round; towards the eye, where the court is short, it is a flatter half of the same oval: no corner where the halves meet */
  float squash(float a) { return sin(a) > 0. ? .60 : .94; }
  /* thins out before the borders of the court: 1 inside … 0 at them */
  float inside(vec2 p) { return 1. - smoothstep(.66, .98, length(vec2(p.x / 20.5, p.y / (p.y > 0. ? 7.4 : 20.5)))); }
  float reach(float a) { vec3 q = vec3(cos(a), sin(a), 0.) * .23 + vec3(uSeed, uSeed * .7, uAge * .10); vec4 n = textureLod(uVol, q, 0.), m = textureLod(uVol, q * 2.7 + .3, 0.), k = textureLod(uVol, q * 7.3 + .6, 0.); float wild = smoothstep(.05, .45, uAge); return uFar * (.86 + mix(.30, .50, wild) * (n.r - .5) + mix(.34, .52, wild) * (m.g - .5) + .30 * wild * (k.r - .5)); } /* tongues run ahead */`;
const VERT = /* glsl */ `
  attribute vec2 aW; ${SHAPE} varying vec3 vN, vV, vQ; varying vec4 vW;
  vec3 at(float a0, float s) {
    float F = reach(a0), n = textureLod(uVol, vec3(cos(a0), sin(a0), 0.) * .42 + vec3(uSeed, 0., uAge * .22), 0.).g, n3 = textureLod(uVol, vec3(cos(a0), sin(a0), 0.) * 1.15 + vec3(0., uSeed, uAge * .35), 0.).g, H = uHigh * (.16 + 1.10 * smoothstep(.24, .78, n) + .75 * smoothstep(.40, .80, n3) * smoothstep(.20, .60, n)), L = 1.5 + uFar * .34, u, v;
    if (s < .60) { float q = s / .60; u = mix(-L, -.20 * H, q); v = H * pow(q, 2.6); } else { float q = (s - .60) / .40, w = q * 3.5; /* the crest curls over */ float r = H * mix(.46, .52, q); u = -.20 * H + r * 1.05 * sin(w) * (1. - .25 * q); v = H - r + r * cos(w); v = mix(v, 0., smoothstep(.86, 1., q)); }
    float a = a0 + uSwirl + .055 * u; /* the back lags */ float R = max(.3, F + u); return vec3(cos(a) * R, v, sin(a) * R * squash(a)); }
  void main() {
    float a = aW.x, s = aW.y; vec3 p = at(a, s), px = at(a + .02, s) - p, ps = at(a, min(1., s + .02)) - at(a, max(0., s - .02)), n = normalize(cross(px, ps) + 1e-5); if (s < .60 && n.y < 0.) n = -n; if (s >= .60 && dot(n, vec3(p.x, .6, p.z)) < 0.) n = -n;
    vec4 b = textureLod(uVol, p * .115 + vec3(0., -uAge * .55, 0.), 0.), c = textureLod(uVol, p * .30 + vec3(0., -uAge * .9, uSeed), 0.); float amp = uHigh * smoothstep(.12, .55, s) * smoothstep(1., .9, s); p += n * amp * (.85 * (b.g - .45) + .40 * (c.g - .45)); p.y = max(0., p.y) + .05;
    vec3 w = p + vec3(uFoot.x, 0., uFoot.z); vN = n; vV = cameraPosition - w; vQ = p; vW = vec4(a, s, length(p.xz), b.g); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
const FRAG = /* glsl */ `
  ${SHAPE} uniform float uGain, uTear; varying vec3 vN, vV, vQ; varying vec4 vW;
  void main() {
    float s = vW.y; vec3 V = normalize(vV), N = normalize(vN); vec4 b = texture(uVol, vQ * .20 + vec3(0., -uAge * .8, 0.)), c = texture(uVol, vQ * .62 + b.rgb * .35 + vec3(0., -uAge * 1.5, 0.)); vec3 n = normalize(N + 1.1 * (b.rgb - .5) + .8 * (c.gbr - .5)); if (dot(n, V) < 0.) n = normalize(n - 1.6 * dot(n, V) * V);
    /* streaks drawn out behind the crest, along the way it runs */
    float st = textureLod(uNoise, vec2(vW.x * 2.546479, s * .34 - uAge * .42), 1.).r * .58 + textureLod(uNoise, vec2(vW.x * 7.161972 + .3, s * .60 - uAge * .85), .5).g * .42, streak = smoothstep(.40, .68, st) * smoothstep(.66, .40, s), crest = exp(-pow((s - .66) / .115, 2.)), face = smoothstep(.66, .86, s), f = pow(1. - clamp(dot(n, V), 0., 1.), 2.2), fold = smoothstep(.64, .32, c.g);
    float L = shine(n, V, 1., vQ) * .70 + .05 + .34 * streak * smoothstep(.10, .60, s) + .50 * crest * (.20 + 1.1 * b.g * b.g) + .26 * f + .20 * fold; L *= mix(1., .52, face * (1. - f)) * (.62 + .62 * b.g); L *= 1.05 - .25 * smoothstep(.35, 1.2, uAge);
    float back = smoothstep(0., .52, s), body = mix(back * back * (.18 + .95 * streak), 1., smoothstep(.40, .60, s)), ahead = smoothstep(.60, .96, s), torn = b.r * .5 + c.r * .3 + c.g * .2; vec4 big = texture(uVol, vQ * .070 + vec3(uSeed, -uAge * .30, uAge * .12)); float hole = smoothstep(.12, .55, uAge); /* it rolls and tears: whole rags are missing, others are dark dust */ body *= mix(1., smoothstep(.43, .60, big.g * .62 + b.g * .38 + .16 * streak), hole * (1. - .45 * crest)); L *= mix(1., .38 + 1.05 * smoothstep(.34, .66, big.r), hole); /* the front is eaten by the air, more the farther it has come; as it dies all of it thins, nothing is left in crumbs */ body *= mix(1., smoothstep(.44, .72, torn + .30 * (1. - ahead) - .22 * smoothstep(.1, .7, uAge)), smoothstep(.0, .4, ahead)) * mix(1., .30, ahead); body *= (1. - uTear * (.55 + .45 * smoothstep(.62, .38, torn))) * inside(vQ.xz + 2.2 * (b.rg - .5) + 4.2 * (big.rb - .5));
    float grain = smoothstep(.04, .72, abs(dot(N, V)) + .40 * (c.r - .5) + .25 * (b.g - .5)); /* its outline is torn air, not a cut */ float a = clamp(body * grain, 0., 1.) * uGain; vec3 col = gild(L) * 1.08 + vec3(1.5, .62, .09) * crest * .25 * streak; gl_FragColor = vec4(col * a, a * .90); }`;
/** What is torn off its front: sheets of spray, streaked along the way they fly, gold where they leave the crest, dust where they end. aW: bearing, 0 at the crest … 1. */
const SPRAY_V = /* glsl */ `
  attribute vec3 aW; ${SHAPE} varying vec3 vQ; varying float vHigh, vIn;
  void main() { float a = aW.x, s = aW.y, k = aW.z; vec3 q = vec3(cos(a), sin(a), 0.); float n = textureLod(uVol, q * (.55 + .30 * k) + vec3(uSeed + k * .37, uAge * .30, k * .21), 0.).g, n2 = textureLod(uVol, q * 1.7 + vec3(k * .5, uSeed, uAge * .6), 0.).r, F = reach(a), L = (1.0 + 6.5 * smoothstep(.30, .78, n)) * (.55 + .30 * k) * smoothstep(0., .22, uAge), H = uHigh * (.25 + .95 * smoothstep(.30, .75, n)); float R = F - .9 + (L + .9) * s, aw = a + uSwirl + .050 * L * s + .02 * k, h = H * (.30 + .42 * k) * (1. - .55 * s) + (.55 + .5 * k) * sin(3.14159 * min(1., s * 1.1)) * (n2 + .2) + .10; vQ = vec3(a, s, k); vHigh = n; vec3 w = vec3(cos(aw) * R, h, sin(aw) * R * squash(aw)); vIn = inside(w.xz); w += vec3(uFoot.x, 0., uFoot.z); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
const SPRAY_F = /* glsl */ `
  uniform float uAge, uGain, uTear, uSeed; varying vec3 vQ; varying float vHigh, vIn;
  void main() { float a = vQ.x, s = vQ.y, k = vQ.z, n1 = textureLod(uNoise, vec2(a * 3.819719 + k * .31 + uSeed, s * .42 - uAge * 1.5), 1.).r, n2 = textureLod(uNoise, vec2(a * 12.732395 + k * .7, s * .85 - uAge * 2.7), .5).g, n3 = textureLod(uNoise, vec2(a * 30.557749, s * 1.5 - uAge * 3.6 + k), 0.).r, st = smoothstep(.40 + .20 * s, .74, n1 * .40 + n2 * .36 + n3 * .24 + .10 * (vHigh - .5)); float al = st * smoothstep(0., .16, s) * pow(1. - s, 1.25) * (1. - uTear) * uGain * smoothstep(0., .5, vIn); vec3 c = mix(vec3(1.85, 1.10, .30), vec3(.62, .37, .15), smoothstep(.10, .85, s)); gl_FragColor = vec4(c * al * .95, al * .42 * smoothstep(.2, .8, s)); }`;
/** Its light on the stones. */
const FLOOR = /* glsl */ `
  ${SHAPE} uniform float uGain, uCool; varying vec2 vP;
  void main() { vec2 p = vP; float a = atan(p.y, p.x), q = squash(a), r = length(vec2(p.x, p.y / q)), F = reach(a - uSwirl), d = r - F, n = texture2D(uNoise, p * .10).r, lay = a - uSwirl - .055 * (r - uFar * .88), st = textureLod(uNoise, vec2(lay * 2.546479, r * .030), 1.).r * .55 + textureLod(uNoise, vec2(lay * 6.366198 + .4, r * .055 - uAge * .10), 0.).g * .45, stone = .45 + 1.1 * texture2D(uNoise, p * .31).r;
    float ahead = d > 0. ? exp(-d * d / 7.) : exp(d / 4.5), under = exp(-d * d / 5.), trail = step(d, 0.) * smoothstep(.46, .68, st) * exp(-uCool * 2.1) * smoothstep(.5, 3., r) * exp(d * .05); float edge_ = smoothstep(.0, .55, inside(p + 7. * (vec2(texture2D(uNoise, p * .030).r, texture2D(uNoise, p * .030 + .4).g) - .5)));
    vec3 c = vec3(1.30, .60, .095) * (ahead * .17 + under * .46) * (.35 + 1.2 * n) * uGain + mix(vec3(1.0, .22, .014), vec3(1.7, .85, .15), trail * exp(-uCool * 1.3)) * trail * .75; gl_FragColor = vec4(c * stone * edge_, 0.); }`;

export class BellWave {
  readonly group = new THREE.Group(); readonly u: Record<string, THREE.IUniform>; private readonly crest: THREE.Mesh; private readonly floor: THREE.Mesh; private readonly spray: THREE.Mesh; readonly triangles: number;
  constructor(parent: THREE.Object3D, kit: Kit) {
    this.u = { uRamp: { value: kit.tone.ramp }, uNoise: kit.tone.grain, uVol: kit.vol, uTime: kit.tone.time, uFar: { value: 1 }, uHigh: { value: 1 }, uAge: { value: 0 }, uSwirl: { value: 0 }, uSeed: { value: 0 }, uFoot: { value: new THREE.Vector3() }, uGain: { value: 1 }, uTear: { value: 0 }, uCool: { value: 0 } };
    const W: number[] = [], I: number[] = []; for (let j = 0; j <= ACROSS; j++) for (let i = 0; i <= ROUND; i++) W.push(i / ROUND * TAU, j / ACROSS); for (let j = 0; j < ACROSS; j++) for (let i = 0; i < ROUND; i++) { const a = j * (ROUND + 1) + i, c = a + ROUND + 1; I.push(a, c, a + 1, a + 1, c, c + 1); } const g = new THREE.BufferGeometry(); g.setAttribute("aW", new THREE.Float32BufferAttribute(W, 2)); g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(W.length / 2 * 3), 3)); g.setIndex(I); this.triangles = I.length / 3;
    const over = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false } as const;
    this.crest = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...over, vertexShader: "precision highp sampler3D; uniform sampler3D uVol;\n" + VERT, fragmentShader: LIB + GOLD.replaceAll("@LEAN", LEAN.toFixed(4)) + FRAG })); this.crest.renderOrder = 7; this.crest.name = "bell-wave";
    const SW: number[] = [], SI: number[] = [], M = 9; for (let k = 0; k < 3; k++) { const o = SW.length / 3; for (let j = 0; j <= M; j++) for (let i = 0; i <= ROUND; i++) SW.push(i / ROUND * TAU, j / M, k / 2); for (let j = 0; j < M; j++) for (let i = 0; i < ROUND; i++) { const a = o + j * (ROUND + 1) + i, c = a + ROUND + 1; SI.push(a, c, a + 1, a + 1, c, c + 1); } } const sg = new THREE.BufferGeometry(); sg.setAttribute("aW", new THREE.Float32BufferAttribute(SW, 3)); sg.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(SW.length), 3)); sg.setIndex(SI);
    this.spray = new THREE.Mesh(sg, new THREE.ShaderMaterial({ ...over, vertexShader: "precision highp sampler3D; uniform sampler3D uVol;\n" + SPRAY_V, fragmentShader: LIB + SPRAY_F })); this.spray.renderOrder = 7.2; this.spray.name = "bell-wave-spray";
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(44, 30).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...over, /* a little over the stones: slabs that have been heaved up are lit like the rest, trees and rocks stand before it */ vertexShader: "varying vec2 vP; uniform vec3 uFoot; void main() { vec3 w = position + vec3(uFoot.x, .60, uFoot.z - 8.); vP = w.xz - uFoot.xz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }", fragmentShader: LIB + FLOOR })); this.floor.renderOrder = 3; this.floor.name = "bell-wave-light";
    this.group.name = "bell-wave-group"; this.group.visible = false; for (const m of [this.floor, this.crest, this.spray]) { m.frustumCulled = false; this.group.add(m); } parent.add(this.group);
  }
  /** How far its front has come, `e` seconds after the burst (m, to the sides; up the court the same). */
  static front(e: number) { const q = clamp(e / 1.10); return 2.6 + 20.4 * (1 - (1 - q) ** 1.75); }
  static swirl(e: number) { return .95 * (1 - Math.exp(-e * 2.1)); }
  update(e: number, foot: THREE.Vector3, seed: number, gain: number) {
    const u = this.u; this.group.visible = e >= 0 && e < 2.2; if (!this.group.visible) return; u.uAge!.value = e; u.uSeed!.value = seed % 7 * .37; (u.uFoot!.value as THREE.Vector3).copy(foot); u.uFar!.value = BellWave.front(e); u.uSwirl!.value = BellWave.swirl(e); u.uHigh!.value = 2.7 * ease(e / .16) * (1 - .42 * clamp(e / 1.1)); u.uTear!.value = ease((e - .40) / .52); u.uCool!.value = Math.max(0, e - .25); u.uGain!.value = gain * ease(e / .05) * fade(e, .60, .34); this.crest.visible = this.spray.visible = e < .95;
  }
  hide() { this.group.visible = false; }
}
