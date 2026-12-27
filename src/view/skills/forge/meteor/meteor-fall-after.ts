// Source: captures/tu-tien/meteor-fall/r14-src/meteor-fall-after.ts sha256 ed27ae00c529 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** What the last stone of the burning fall leaves behind (Claude, 23/12/2026, round 2; owner: "hình nổ nấm… nhìn lâu khá xấu"). Nothing stands on a
 * stem any more. The stone lies in its hole, splits, and its molten heart beats: every beat runs outwards along the broken joints of the court,
 * low fire curls round the hole and embers climb in one wide slow spiral, until the heart burns out and the stone itself goes up in embers. */
import * as THREE from "three";
import { LIB, WARP, type Kit } from "./element-gather-kit";
import { hash } from "../light-skill-kit";
import { CRUST, FLIGHT, grain, type Mineral } from "./meteor-fall-stone";

type U = Record<string, THREE.IUniform>;
const base = (k: Kit): U => ({ uRamp: { value: k.tone.ramp }, uNoise: k.tone.grain, uVol: k.vol, uTime: k.tone.time });
const GLOW = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

interface Cut { n: THREE.Vector3; keep: 1 | -1; h: number; salt: number }
/** One part of the boulder `src` as it lies (turned by `rest`): what is on the wrong side of a cut is folded onto a rough broken face, so the part stays closed and fits its neighbours. */
function part(src: THREE.BufferGeometry, rest: THREE.Quaternion, cuts: readonly Cut[]): THREE.BufferGeometry {
  const p = src.getAttribute("position") as THREE.BufferAttribute, n = p.count, pos = new Float32Array(n * 3), cut = new Float32Array(n), way = new Float32Array(n * 3), v = new THREE.Vector3(), t = new THREE.Vector3(), back = rest.clone().invert();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i).applyQuaternion(rest); let c = 0;
    for (let pass = 0; pass < 3; pass++) for (const k of cuts) { const s = v.dot(k.n); t.copy(v).addScaledVector(k.n, -s); const j = k.h + .20 * grain(t.x * 1.7 + k.salt, t.y * 1.7 + 5, t.z * 1.7 + 9) + .09 * grain(t.x * 4.6 + k.salt * 2, t.y * 4.6 + 15, t.z * 4.6 + 19) + .035 * grain(t.x * 12 + k.salt, t.y * 12 + 25, t.z * 12 + 29), over = (s - j) * k.keep; if (over > 0) { v.addScaledVector(k.n, -over * k.keep); way.set([k.n.x * k.keep, k.n.y * k.keep, k.n.z * k.keep], i * 3); c = Math.max(c, Math.min(1, over * 9)); } }
    pos.set([v.x, v.y, v.z], i * 3); cut[i] = c;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(src.index); g.computeVertexNormals();
  const nn = g.getAttribute("normal") as THREE.BufferAttribute, no = new Float32Array(n * 3); for (let i = 0; i < n; i++) { v.fromBufferAttribute(nn, i).applyQuaternion(back); no.set([v.x, v.y, v.z], i * 3); }
  g.setAttribute("aCn", new THREE.BufferAttribute(way, 3)); g.setAttribute("aO", p); g.setAttribute("aNo", new THREE.BufferAttribute(no, 3)); g.setAttribute("aCut", new THREE.BufferAttribute(cut, 1)); return g;
}

/** The great stone burst into four parts that lean away from one another: dark rock outside, melt in every gap. Same surface as the whole one, so the change does not show. */
export class Split {
  readonly group = new THREE.Group(); readonly u: U; private readonly parts: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private readonly ways = ([[-.66, .02, .26, .34, .11], [.26, .06, .64, .46, .15], [.70, .04, -.22, .30, .12], [-.16, .10, -.66, .16, .05]] as const).map(([x, y, z, tilt, slide]) => ({ seed: new THREE.Vector3(x, y, z), d: new THREE.Vector3(x, 0, z).normalize(), tilt, slide }));
  private readonly q = new THREE.Quaternion(); private readonly ax = new THREE.Vector3(); private readonly pv = new THREE.Vector3(); private readonly t = new THREE.Vector3();
  constructor(parent: THREE.Object3D, kit: Kit, rock: Mineral, src: THREE.BufferGeometry, seed: number, rest: THREE.Quaternion, order: number) {
    this.u = { ...base(kit), uRock: rock, uDay: { value: 1 }, uWay: { value: new THREE.Vector3(0, -1, 0) }, uHeat: { value: 1 }, uNose: { value: 0 }, uSeam: { value: 1 }, uSeed: { value: seed }, uR: { value: 1 }, uFloor: { value: -1.5 }, uHeart: { value: 1 }, uErode: { value: 0 } };
    this.parts = this.ways.map((w, i) => this.ways.flatMap((o, j): Cut[] => { if (i === j) return []; const a = i < j ? w.seed : o.seed, b = i < j ? o.seed : w.seed, n = b.clone().sub(a).normalize(); return [{ n, keep: i < j ? 1 : -1, h: n.dot(a.clone().add(b).multiplyScalar(.5)), salt: 3 + 7 * Math.min(i, j) + 2.3 * Math.max(i, j) }]; })).map(c => {
      const m = new THREE.Mesh(part(src, rest, c), new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u,
        vertexShader: "attribute vec3 aO, aNo, aCn; attribute float aCut; varying vec3 vO, vN, vNo, vW, vP, vCn; varying float vCut; void main() { vO = aO; vCn = mat3(modelMatrix) * aCn; vNo = aNo; vP = position; vCut = aCut; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }",
        fragmentShader: CRUST.replace("void main() {", "varying vec3 vP, vCn; varying float vCut; uniform float uHeart, uErode; void main() {").replace("gl_FragColor = vec4(c, 1.);", /* glsl */ `
          if (vCut > .02) {
            // The broken face: a heart of melt that crawls outwards under dark scabs, red joints between them, a rind of cold rock.
            vec3 fn = normalize(vCn + N * .25 + 1e-4); float rho = length(vP * vec3(1., 1.12, 1.)); vec3 way1 = normalize(vP + 1e-3);
            vec4 m0 = texture(uVol, vP * .34 + uSeed), m1 = texture(uVol, vP * .62 + (m0.rgb - .5) * .30 - vec3(0., uTime * .035, 0.) + .3), m2 = texture(uVol, vP * 1.55 + m1.rgb * .16 - vec3(0., uTime * .07, 0.)); float gr = dot(tri(vP * 1.1, abs(way1) + .2), vec3(.33));
            float near = smoothstep(1.10, .12, rho + .34 * (m0.r - .5)), scab = smoothstep(.54, .70, m1.g * .62 + m2.b * .42 + .46 * (rho - .50) + .16 * (gr - .4) - .20 * (uHeart - 1.)), rid1 = smoothstep(.42, .80, m1.a + .3 * (m2.a - .3)), rind = smoothstep(.86, .98, rho + .20 * (m2.g - .5));
            float T1 = uHeart * ((.30 + .44 * near) * mix(1., .04, scab) + .40 * rid1 * scab * (.30 + .70 * near) + .06 * near) * (1. - .92 * rind) * (.93 + .07 * sin(uTime * 5. + rho * 9. + m0.r * 14.));
            vec3 rock1 = stone(tri(vP * .9, abs(way1) + .2), relief(vW, fn, (gr * .05 + scab * .06) * uR), v, vec3(.014, .011, .010), vec3(.24, .18, .14), heat(.55) * uHeart * near * .9, normalize(-way1 + vec3(0., .4, .3))); c = mix(c, rock1 * (.35 + .65 * scab) + heat(T1) * smoothstep(.12, .52, T1) * (.26 + .92 * T1), smoothstep(.15, .55, vCut));
          }
          if (uErode > 0.) { float f1 = texture(uVol, vP * .62 + .2).r * .62 + texture(uVol, vP * 1.9).b * .20 + .30 * (.5 - .5 * vP.y) - uErode * 1.16 + .04; if (f1 < 0.) discard; float lip1 = smoothstep(.10, .0, f1); c = mix(c, heat(.92) * 1.5, lip1 * .85) + heat(.5) * .5 * smoothstep(.26, .06, f1); }
          gl_FragColor = vec4(c, 1.);`) }));
      m.frustumCulled = false; m.renderOrder = order; m.name = "meteor-part"; this.group.add(m); return m;
    });
    this.group.visible = false; this.group.name = "meteor-split"; parent.add(this.group);
  }
  /** `open` 0 whole … 1 fallen apart. */
  set(at: THREE.Vector3, r: number, open: number, o: { heat: number; seam: number; heart: number; erode: number; day: number }) {
    const u = this.u; u.uR!.value = r; u.uHeat!.value = o.heat; u.uSeam!.value = o.seam; u.uHeart!.value = o.heart; u.uErode!.value = o.erode; u.uDay!.value = o.day; this.group.visible = o.erode < 1;
    this.parts.forEach((m, i) => { const w = this.ways[i]!; this.ax.set(w.d.z, 0, -w.d.x).normalize(); this.q.setFromAxisAngle(this.ax, w.tilt * open); this.pv.copy(w.d).multiplyScalar(.42).setY(-.62); this.t.copy(this.pv).applyQuaternion(this.q); m.quaternion.copy(this.q); m.scale.setScalar(r); m.position.copy(at).addScaledVector(this.pv, r).addScaledVector(this.t, -r).addScaledVector(w.d, w.slide * r * open); });
  }
  hide() { this.group.visible = false; }
}

/** The court broken into plates round the hole, further ahead than behind; melt stands in the joints and each beat of the heart runs outwards through it. */
export class Veins {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, kit: Kit, order: number) {
    this.u = { ...base(kit), uC: { value: new THREE.Vector3() }, uLean: { value: new THREE.Vector2() }, uRun: { value: 0 }, uHot: { value: 1 }, uFade: { value: 1 }, uSeed: { value: 0 }, uWave: { value: new THREE.Vector4(-9, 0, -9, 0) } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(42, 42).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...GLOW, uniforms: this.u, vertexShader: "uniform vec3 uC; varying vec2 vP; varying vec3 vW; void main() { vP = position.xz; vW = vec3(position.x + uC.x, .07, position.z + uC.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }",
      fragmentShader: LIB + /* glsl */ `
      uniform mat4 projectionMatrix; varying vec3 vW; uniform vec2 uLean; uniform vec4 uWave; uniform float uRun, uHot, uFade, uSeed; varying vec2 vP;
      vec2 h22(vec2 p) { vec3 a = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
      void main() {
        float r = length(vP); if (r > 20.5) discard; vec2 dir = vP / max(r, .1); vec4 g = texture2D(uNoise, vP * .043 + uSeed), g2 = texture2D(uNoise, vP * .15 + uSeed * 2.); float lim = 15.5 * (.84 + .18 * dot(dir, uLean)) * (.70 + .62 * texture2D(uNoise, dir * .19 + uSeed).r), have = smoothstep(lim, lim - 3.2, r) * smoothstep(uRun, uRun - 1.6, r) * smoothstep(5.2, 6.4, r); if (have < .004) discard;
        vec2 p = vP * .34 + (texture2D(uNoise, vP * .030 + uSeed * .6).rb - .5) * 1.5, c0 = floor(p), f = p - c0, mr = vec2(0.), mg = vec2(0.); float md = 9., e = 9.;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = vec2(float(i), float(j)), q = o + .12 + .76 * h22(c0 + o) - f; float d = dot(q, q); if (d < md) { md = d; mr = q; mg = o; } }
        // Borders melt into one another where they meet, so the joints are round and widen like lava, never a zigzag.
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = mg + vec2(float(i), float(j)), q = o + .12 + .76 * h22(c0 + o) - f; if (dot(mr - q, mr - q) > 1e-4) { float d = dot(.5 * (mr + q), normalize(q - mr)), k1 = .20, h1 = max(k1 - abs(e - d), 0.) / k1; e = min(e, d) - h1 * h1 * k1 * .25; } }
        float wide = smoothstep(.34, .60, texture2D(uNoise, vP * .046 + uSeed * 1.3).r + .10 * dot(dir, uLean)), k = clamp((r - 5.5) / 10., 0., 1.), w = .165 * wide * mix(1.15, .60, k) * (.72 + .62 * g2.r) * smoothstep(0., .5, have); if (w < .012) w = .0005;
        vec2 fl = vP * .21 - dir * uTime * .055; float flow = texture2D(uNoise, fl + (g.rb - .5) * .12).r, skin = smoothstep(.47, .60, texture2D(uNoise, fl * 1.5 + .37).b * .62 + texture2D(uNoise, fl * 4.1 + .7).b * .38 + .22 * (e / max(w, .02) - .5)) * smoothstep(.15, .6, wide), mid = smoothstep(w, 0., e), body = smoothstep(w, w * .62, e) * step(.001, w), core = smoothstep(w * .80, w * .12, e) * step(.001, w), halo = exp(-max(0., e - w) * 13.) * wide, id = h22(c0 + mg + 3.7).x;
        float wave = uWave.y * exp(-pow((r - uWave.x) / 1.6, 2.)) + uWave.w * exp(-pow((r - uWave.z) / 1.6, 2.)), T = (uHot * (body * .20 + core * mid * (.10 + .74 * flow * flow + .14 * g2.g)) * (1.08 - .35 * k) + wave * (core * .20 + body * .06)) * (1. - .74 * skin) + halo * (.10 * uHot + .09 * wave);
        float dark = smoothstep(w * 1.7 + .02, w * .95, e) * step(.001, w), al = have * max(.92 * dark, (.20 + .30 * id) * (1. - .5 * k) * smoothstep(8.5, 11., r)); vec3 c = vec3(.012, .009, .008) * al * (.6 + g2.r) + heat(T) * smoothstep(.08, .42, T) * (.50 + .62 * T) * have;
        gl_FragColor = vec4(c, al) * uFade; vec3 rd = vW - cameraPosition, at = cameraPosition + rd * ((mix(1.0, .08, smoothstep(9.5, 11.5, r)) - cameraPosition.y) / rd.y); vec4 z = projectionMatrix * viewMatrix * vec4(at, 1.); gl_FragDepth = .5 + .5 * z.z / z.w;
      }` }));
    this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "meteor-veins"; parent.add(this.mesh);
  }
  hide() { this.mesh.visible = false; }
}

const EMBERS = 1150;
/** Embers that leave the heart and climb outwards on three broad turning arms: one spiral, wide and slow, seen from above and from the side at once. */
export class Spiral {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, kit: Kit, order: number, share: number) {
    const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(), n = Math.round(EMBERS * share), a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a.set([hash(i * 1.37 + 3), hash(i * 2.11 + 7), hash(i * 3.7 + 1), hash(i * 4.9 + 5)], i * 4); b.set([hash(i * 5.3 + 2), hash(i * 6.1 + 6), hash(i * 7.7 + 8), hash(i * 8.3 + 4)], i * 4); }
    g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.setAttribute("iA", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("iB", new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
    this.u = { ...base(kit), uC: { value: new THREE.Vector3() }, uAge: { value: 0 }, uStop: { value: 9 }, uGain: { value: 1 }, uSurge: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: this.u, vertexShader: LIB + /* glsl */ `
      attribute vec4 iA, iB; uniform vec3 uC; uniform float uAge, uStop, uSurge; varying vec2 vQ; varying float vH, vA;
      vec3 at(float ph, float age) { float r = mix(.5 + 1.6 * iA.y, 7.5 + 7.0 * iA.y, pow(ph, .85)), w = (iA.z < .45 ? 0. : iA.z < .76 ? 2.5 : 4.0) + (iA.w - .5) * abs(iA.w - .5) * 5.0 + 1.5 * log(1. + r) + age * .34; return uC + vec3(r * cos(w), .5 + (3.5 + 10. * iB.x) * pow(ph, 1.25) + .35 * sin(age * 1.7 + iB.y * 20.), r * .94 * sin(w)) + vec3(sin(age * 1.3 + iB.z * 30.), 0., cos(age * 1.1 + iB.w * 30.)) * .28; }
      void main() {
        float L = 2.9 + 2.3 * iB.y, tt = uAge + iA.x * L, gen = floor(tt / L), ph = tt / L - gen, born = gen * L - iA.x * L; if (born < 0. || born > uStop) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec4 p = viewMatrix * vec4(at(ph, uAge), 1.), p2 = viewMatrix * vec4(at(max(0., ph - .03 / L), uAge - .03), 1.); vec2 v = p.xy - p2.xy; float s = length(v); vec2 d = s > 1e-5 ? v / s : vec2(1., 0.); float big = pow(iB.z, 5.), size = mix(.019, .105, big) * (1. + .5 * uSurge) * smoothstep(0., .06, ph) * smoothstep(1., .72, ph);
        p.xy += d * position.x * (size + s * .5) + vec2(-d.y, d.x) * position.y * size; vQ = position.xy; float tw = .55 + .45 * sin(uTime * (5. + 9. * iB.w) + iA.x * 60.); vH = (.94 - .42 * ph) * (.70 + .30 * iB.w); vA = (.70 + .90 * tw) * (.7 + .8 * big) * (1. + uSurge); gl_Position = projectionMatrix * p;
      }`, fragmentShader: LIB + "uniform float uGain; varying vec2 vQ; varying float vH, vA; void main() { float r = length(vQ), a = 1. - smoothstep(.15, 1., r); gl_FragColor = vec4(heat(vH + .10 * (1. - r)) * a * a * vA * uGain, 1.); }" }));
    this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "meteor-spiral"; parent.add(this.mesh);
  }
  set(c: THREE.Vector3, age: number, stop: number, gain: number, surge: number) { const u = this.u; (u.uC!.value as THREE.Vector3).copy(c); u.uAge!.value = age; u.uStop!.value = stop; u.uGain!.value = gain; u.uSurge!.value = surge; this.mesh.visible = age > 0 && gain > .004; }
  hide() { this.mesh.visible = false; }
}

const SLABS = 16, PUFFS = 24;
/** Burning smoke that hangs where a thrown slab has passed: round puffs with a lit side, fire at the slab, soot at the end. One draw for every slab. */
export class Plumes {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly rows = [0, 1, 2].map(() => new THREE.InstancedBufferAttribute(new Float32Array(SLABS * PUFFS * 4), 4)); private n = 0; readonly u: U;
  constructor(parent: THREE.Object3D, kit: Kit, order: number) {
    const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(), k = new Float32Array(SLABS * PUFFS); for (let i = 0; i < k.length; i++) k[i] = 1 - (i % PUFFS) / (PUFFS - 1);
    g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); ["iP", "iV", "iS"].forEach((name, i) => g.setAttribute(name, this.rows[i]!)); g.setAttribute("iK", new THREE.InstancedBufferAttribute(k, 1)); g.instanceCount = 0;
    this.u = { ...base(kit), uHero: { value: new THREE.Vector3(0, 0, 99) }, uGone: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...GLOW, uniforms: this.u, vertexShader: LIB + FLIGHT + /* glsl */ `attribute float iK; varying vec2 vQ; varying vec3 vI, vWp;
      void main() { float u = iK, back = u * .85, t = uTime - iP.w - back, land = 2. * iV.y / 19.; if (t <= .015 || t > land || iV.w <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; } float st, sp; vec3 p = fall(t, st, sp); p.y += .5 * back + .7 * back * back; vec2 w = texture2D(uNoise, p.xz * .07 + iS.x).rb - .5; p.xz += w * 2.2 * back;
        float size = iV.w * (.72 + 1.45 * u) * (.70 + .6 * h11(iS.x * 31. + u * 17.)); vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vWp = p + (cr * position.x + cu * position.y) * size; vQ = position.xy; vI = vec3(u, smoothstep(0., .06, t), iS.x); gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.); }`,
      fragmentShader: LIB + /* glsl */ `uniform float uGone; varying vec2 vQ; varying vec3 vI, vWp; void main() { float r2 = dot(vQ, vQ); if (r2 > 1.) discard; float z = sqrt(1. - r2), u = vI.x; vec4 a = texture(uVol, vWp * .20 + vI.z * 3. - vec3(0., uTime * .10, 0.)), b = texture(uVol, vWp * .62 + a.rgb * .16); float bump = a.g * .55 + b.g * .30 + b.b * .15, body = smoothstep(.30, .95, z + 1.7 * (bump - .52)), fold = smoothstep(.70, .36, bump), sun = clamp(.5 + .75 * dot(vec3(vQ, z), vec3(-.45, .70, .30)) + .9 * (bump - .5), 0., 1.);
        float T = pow(1. - u, 1.9) * (.34 + .55 * fold), al = body * vI.y * (1. - smoothstep(.25, .85, u)) * .50 * (1. - uGone); vec3 c = heat(T) * smoothstep(.14, .5, T) * (.3 + 1.1 * T) + mix(vec3(.006, .0045, .004), vec3(.16, .115, .088), sun * sun) * (1. - smoothstep(.25, .6, T)); gl_FragColor = vec4(c * al, al); }` }));
    this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "meteor-plumes"; parent.add(this.mesh);
  }
  clear() { this.n = 0; for (const r of this.rows) (r.array as Float32Array).fill(0); this.mesh.visible = false; }
  add(row: readonly (readonly [number, number, number, number])[]) { if (this.n >= SLABS) return; for (let k = 0; k < PUFFS; k++) row.forEach((v, i) => this.rows[i]!.setXYZW(this.n * PUFFS + k, v[0], v[1], v[2], v[3])); this.n++; this.mesh.geometry.instanceCount = this.n * PUFFS; for (const r of this.rows) r.needsUpdate = true; }
  show(on: boolean, gone = 0) { this.u.uGone!.value = gone; this.mesh.visible = on && this.n > 0 && gone < 1; }
}

/** Hot air over the hole: it only bends what is behind it. */
export class Shimmer {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(warp: THREE.Object3D, kit: Kit) {
    this.u = { ...base(kit), uC: { value: new THREE.Vector3() }, uK: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...WARP, uniforms: this.u, vertexShader: "uniform vec3 uC; varying vec2 vP; void main() { vP = position.xy; vec4 v = viewMatrix * vec4(uC, 1.); v.xy += position.xy * vec2(9.5, 7.5); gl_Position = projectionMatrix * v; }",
      fragmentShader: "uniform sampler2D uNoise; uniform float uTime, uK; varying vec2 vP; void main() { vec2 a = texture2D(uNoise, vP * vec2(.62, .34) - vec2(0., uTime * .30)).rb - .5, b = texture2D(uNoise, vP * vec2(1.7, .85) - vec2(.2, uTime * .62) + a * .2).rb - .5; float m = smoothstep(1., .25, length(vP * vec2(1., .92))); gl_FragColor = vec4((a * vec2(1., .5) + b * vec2(.8, .4)) * m * uK, 0., 1.); }" }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; warp.add(this.mesh);
  }
  set(c: THREE.Vector3, k: number) { (this.u.uC!.value as THREE.Vector3).copy(c); this.u.uK!.value = k; this.mesh.visible = k > .0002; }
  hide() { this.mesh.visible = false; }
}

/** A broken paving slab: a rough polygon with square edges, radius about one; its thickness is the scale in y. */
export function slabShape(seed: number): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(2, 2, 2, 7, 2, 7).toNonIndexed(), p = box.getAttribute("position") as THREE.BufferAttribute, sides = Array.from({ length: 7 }, (_, i) => ({ a: (i + .95 * hash(seed + i * 1.7)) / 7 * Math.PI * 2, h: .52 + .62 * hash(seed + i * 2.9) }));
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), m = Math.max(Math.abs(x), Math.abs(z)), w = Math.atan2(z, x); let r = 1.25; for (const s of sides) { const c = Math.cos(w - s.a); if (c > .05) r = Math.min(r, s.h / c); } r *= m; const q = [r * Math.cos(w), r * Math.sin(w)] as const; p.setXYZ(i, q[0] * (1 + .10 * grain(q[0] * 3, y * 2, q[1] * 3)), y * (1 + .22 * grain(q[0] * 2.2 + 7, y * 5, q[1] * 2.2)), q[1] * (1 + .10 * grain(q[0] * 3 + 9, y * 2, q[1] * 3))); }
  box.deleteAttribute("uv"); box.computeVertexNormals(); return box;
}
