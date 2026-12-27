// Source: captures/tu-tien/meteor-fall/r14-src/meteor-fall-lava.ts sha256 e3329999ea81 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Lava that runs (Claude, 24/12/2026, r6; five judges: "flat orange patches with sharp rims, almost still"). It rises in the hole of the great stone,
 * brims over the lip and feels its way out over the court in fingers with round heads. Every point knows how long it has been wet: it cools from the edge
 * inwards to a dark crust in ropes and plates, which the next spout breaks open again. At the end the lake drops and leaves a black, steaming hole. */
import * as THREE from "three";
import { LIB, type Kit } from "./element-gather-kit";
import { STONE, type Mineral } from "./meteor-fall-stone";

type U = Record<string, THREE.IUniform>;
/** The ground of the hole, the same curve `Holes` heaves up, so the lava lies on it. */
const GROUND = /* glsl */ `
  uniform vec3 uC, uMan; uniform float uR, uSd, uDeep, uLip, uAge, uT, uLevel, uFill, uCold, uGone; uniform vec2 uWave;
  float edgeOf(vec2 d) { return uR * (1. + .30 * (textureLod(uNoise, d * .19 + uSd, 1.).r - .5) + .16 * (textureLod(uNoise, d * .62 + uSd * 2.1, 1.).g - .5)); }
  float groundOf(vec2 d, float r, float R) {
    float n = textureLod(uNoise, d * .19 + uSd, 1.).r - .5, m = textureLod(uNoise, d * .62 + uSd * 2.1, 1.).g - .5, k = r / R, f = textureLod(uNoise, d * r * .11 + uSd, 1.).r - .5, f2 = textureLod(uNoise, d * r * .33 + uSd, 1.).g - .5;
    float bowl = -uDeep * pow(max(0., 1. - k * k * .92), .72) + uDeep * .55 * (textureLod(uNoise, d * .41 + floor(k * 3.6 + 1.6 * m) * .27 + uSd * 3., 1.).r - .5) * smoothstep(1.12, .80, k) * smoothstep(.18, .5, k), lip = uLip * exp(-pow((k - 1.10) / (k < 1.1 ? .16 : .30), 2.)) * (1. + 1.1 * n + 1.3 * m);
    return bowl + lip + (f * .5 + f2 * .28) * uR * .30 * smoothstep(1.95, 1.2, k);
  }
  const float N = 11.; const float RUN = 1.45;
  float lS, lV, lW, lT; // metres from the lip along the finger, side -1..1, half width, seconds wet
  /** Metres to the edge of the lava, < 0 inside it. */
  float lava(vec2 p, float R) {
    float r = length(p), rim = 1.04 * R, turn = atan(p.y, p.x) * .15915494 * N, b0 = floor(turn), best = 99., D = 99.; vec4 wob = textureLod(uNoise, p * .085 + uSd, 0.); lS = 0.; lV = 0.; lW = 1.; lT = 0.;
    for (int i = -1; i <= 1; i++) {
      float id = mod(b0 + float(i) + N, N), h = h11(id * 3.7 + uSd), h2 = h11(id * 7.3 + uSd + 2.), h3 = h11(id * 11.9 + uSd + 5.), T0 = .75 * h3, L = 3.2 + 6.8 * h2, x = r - rim, wet = max(0., uT - T0);
      float bend = (textureLod(uNoise, vec2(r * .046 + id * .37, id * .213 + uSd), 0.).r - .5) * 4.6 * smoothstep(0., 3.5, x) + (wob.r - .5) * 1.5 * smoothstep(0., 2., x), side = (turn - b0 - float(i) - .5 - .55 * (h - .5)) * 6.2831853 / N * min(r, rim + 6.) - bend;
      float go = L * (1. - exp(-wet * RUN)), w = mix(1.25, .58, clamp(x / L, 0., 1.)) * (.70 + .60 * h) * (.72 + .60 * textureLod(uNoise, vec2(x * .12 + id * .7, .3 + uSd), 0.).g) * smoothstep(0., .4, wet) + .01;
      float e = length(vec2(side, max(0., x - max(0., go - w)))) - w, k = max(.9 - abs(D - e), 0.) / .9; if (e < best) { best = e; lS = x; lV = clamp(side / w, -1.5, 1.5); lW = w; lT = wet + log(max(.03, 1. - clamp(x / L, 0., .97))) / RUN; } D = min(D, e) - k * k * .9 * .25;
    }
    float pool = r - R * mix(.35, 1.07 + .20 * (wob.g - .5), uFill), k = max(.9 - abs(D - pool), 0.) / .9; if (pool < best) { lS = 0.; lV = 0.; lW = 2.2; lT = max(0., uT) * .30; } D = min(D, pool) - k * k * .9 * .25;
    D += .34 * (wob.b - .5) + .20 * (textureLod(uNoise, p * .31 + uSd * 2., 0.).r - .5); return max(D, 1.75 - distance(p + uC.xz, uMan.xz) + 1.2 * (wob.r - .5));
  }`;

export class Flow {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, kit: Kit, rock: Mineral, order: number) {
    this.u = { uRamp: { value: kit.tone.ramp }, uNoise: kit.tone.grain, uVol: kit.vol, uTime: kit.tone.time, uRock: rock, uDay: { value: 1 }, uC: { value: new THREE.Vector3() }, uMan: { value: new THREE.Vector3() }, uR: { value: 6 }, uSd: { value: 0 }, uDeep: { value: 3 }, uLip: { value: 1 }, uAge: { value: 0 }, uT: { value: 0 }, uLevel: { value: 0 }, uFill: { value: 0 }, uCold: { value: 0 }, uGone: { value: 0 }, uWave: { value: new THREE.Vector2(-9, 0) } };
    const g = new THREE.BufferGeometry(), v: number[] = [], ix: number[] = [], A = 200, B = 84; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { v.push(i / A, j / B, 0); if (i < A && j < B) { const q = j * (A + 1) + i; ix.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1); } } g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: LIB + GROUND + /* glsl */ `varying vec3 vW; varying vec2 vP; varying float vE; void main() { float a = position.x * 6.2831853, r = position.y * 15.8 + .02; vec2 d = vec2(cos(a), sin(a)); float R = edgeOf(d), y = groundOf(d, r, R), D = lava(d * r, R), thick = .44 * sqrt(clamp(-D / 1.1, 0., 1.));
        float lake = smoothstep(1.08 * R, .98 * R, r), waves = .09 * sin(r * 1.7 - uTime * 3.1) + .16 * (textureLod(uNoise, d * r * .07 + uTime * .05, 0.).r - .5); y = max(y + .045 + thick * (1. - lake), mix(-9., uLevel + waves, lake)); vP = d * r; vE = R; vW = vec3(uC.x + vP.x, y + .03 - uGone * .3, uC.z + vP.y); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
      fragmentShader: LIB + STONE + GROUND + /* glsl */ `uniform mat4 projectionMatrix; varying vec3 vW; varying vec2 vP; varying float vE;
      void main() {
        float r = length(vP), D = lava(vP, vE); if (D > 1.5) discard; float inside = max(0., -D), lake = smoothstep(1.06 * vE, .92 * vE, r);
        // The matter travels with the flow: fast at first, then slower and slower, never the same picture twice.
        float gone1 = 3.4 * (1. - exp(-max(0., uT) * .75)) + .42 * max(0., uT), ca = cos(uAge * .32), sa = sin(uAge * .32); vec2 qf = vec2(lS - gone1, lV * lW), ql = mat2(ca, -sa, sa, ca) * vP * (1. - .035 * uAge) + vec2(.55 * uAge, -.3 * uAge), q = mix(qf, ql, step(.5, lake));
        vec4 a = textureLod(uVol, vec3(q * vec2(.13, .19), uTime * .045 + uSd), 0.), b = textureLod(uVol, vec3(q * vec2(.34, .46) + (a.rb - .5) * .34, uTime * .06), 0.); float rope = textureLod(uNoise, vec2((q.x + .9 * lV * lV * lW) * .62 + a.r * .3, lV * .16 + uSd), 0.).g, cells = b.g * .62 + a.g * .38, seam = smoothstep(.56, .40, cells), deep = clamp(inside / (lW * .92), 0., 1.), deepL = clamp(inside / 2.4, 0., 1.);
        // Crust closes from the edge inwards, and the ring of every spout tears it open again.
        float wet = clamp(max(0., lT) / 2.1, 0., 1.), wave = uWave.y * exp(-pow((r - uWave.x) / 1.7, 2.)), skinF = smoothstep(-.30, .20, wet * 1.12 + .55 * (a.r - .5) + 1.25 * uCold - deep * .92), raft = smoothstep(.49, .60, a.g * .7 + b.r * .3 + .10 * sin(uAge * .9 + a.a * 6.)), skinL = max(raft * .92, smoothstep(-.12, .15, uCold * 1.7 + .6 * (a.r - .5) - .22 - .62 * deepL)), skin = mix(skinF, skinL, lake) * (1. - .85 * min(1., wave) * smoothstep(.34, .58, b.r));
        float fresh = mix(exp(-max(0., lT) * 2.4), .55 * exp(-max(0., uAge - .9) * .9), lake), hot = (.42 + .30 * fresh + .62 * (b.r - .45) + .10 * mix(deep, deepL, lake) - .15 * smoothstep(.46, .64, rope) + .10 * wave) * (1. - .46 * wet * wet * (1. - lake)) * (1. - .38 * uCold), under = seam * (.54 - .12 * wet * (1. - lake) - .06 * uCold + .16 * wave) * (.45 + .55 * mix(deep, deepL, lake)), T = min(.86, mix(hot, under, skin));
        vec3 v = normalize(cameraPosition - vW), tex = tri(vec3(q.x, vW.y, q.y) * .42, vec3(0., 1., 0.)); float g = dot(tex, vec3(.33)), h = .40 * sqrt(deep) * (1. - lake) + skin * (.16 * cells + .10 * rope * (1. - lake) + .05 * g); vec3 n = relief(vW, vec3(0., 1., 0.), h);
        float pit = mix(1., mix(.10, 1., smoothstep(-2.9, .3, vW.y)), lake * uCold); vec3 crust = stone(tex * (.55 + .8 * cells), n, v, vec3(.0080, .0076, .0082), vec3(.105, .098, .102), heat(.46) * (.25 + .9 * (1. - skin)) * (1. - .7 * uCold), normalize(vec3(-vP.x, 1.2, -vP.y))), c = crust * mix(.25, 1., skin) * pit + heat(T) * smoothstep(.09, .42, T) * (.30 + .72 * T);
        float al = smoothstep(.0, .11, -D), near1 = exp(-max(0., D) * 2.8) * (1. - al), shade1 = .55 * near1; vec3 glow = heat(.36) * near1 * .55 * (.35 + 1.1 * b.r) * (1. - .75 * wet) * (1. - .8 * uCold);
        gl_FragColor = vec4(c * al + glow, max(al, shade1)) * (1. - uGone);
        // Below the paving the depth is that of the paving, a hair in front of the hole it lies in.
        float over = mix(.62, .22, lake); vec3 rd = vW - cameraPosition, p = cameraPosition + rd * ((max(vW.y + .5 * (1. - lake), over) - cameraPosition.y) / rd.y); vec4 z = projectionMatrix * viewMatrix * vec4(p, 1.); gl_FragDepth = .5 + .5 * z.z / z.w - .0000040;
      }` })); this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "meteor-lava"; parent.add(this.mesh);
  }
  place(at: THREE.Vector3, man: THREE.Vector3, r: number, o: { depth: number; lip: number; seed: number }) { const u = this.u; (u.uC!.value as THREE.Vector3).copy(at); (u.uMan!.value as THREE.Vector3).copy(man); u.uR!.value = r; u.uDeep!.value = o.depth; u.uLip!.value = o.lip; u.uSd!.value = o.seed * .173 % 5; }
  /** `t` seconds since it brimmed over (< 0 before), `level` of the lake, `fill` 0…1, `cold` 0…1 the last crust, `wave` radius and strength of the newest shock. */
  set(o: { age: number; t: number; level: number; fill: number; cold: number; wave: number; push: number; day: number; gone: number }) { const u = this.u; u.uAge!.value = o.age; u.uT!.value = o.t; u.uLevel!.value = o.level; u.uFill!.value = o.fill; u.uCold!.value = o.cold; (u.uWave!.value as THREE.Vector2).set(o.wave, o.push); u.uDay!.value = o.day; u.uGone!.value = o.gone; this.mesh.visible = o.fill > .01 && o.gone < 1; }
  hide() { this.mesh.visible = false; }
}
