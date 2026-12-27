// Source: captures/tu-tien/meteor-fall/r14-src/meteor-fall-sky.ts sha256 6aed3ce71da5 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** The two seconds in which nothing falls (Claude, 24/12/2026, round 4): the eye is drawn up. At the top edge of the picture the clouds tear open in a
 * slow turning ring round molten gold, brighter with every half second; shafts of its light sweep the court, grit and pebbles lift off the floor, and
 * where the rocks will land six shadows with burning edges appear one after another and draw together. */
import * as THREE from "three";
import { LIB, Volume, type Kit } from "./element-gather-kit";
import { clamp, ease, hash } from "../light-skill-kit";
import { soften } from "./meteor-fall-fire";
import { chipped } from "./meteor-fall-stone";

type U = Record<string, THREE.IUniform>;
const base = (k: Kit): U => ({ uRamp: { value: k.tone.ramp }, uNoise: k.tone.grain, uVol: k.vol, uTime: k.tone.time });
const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

/** A sheet of storm cloud with a hole torn in it. uA, uB the two directions of the sheet, uR the hole, uGrow how far it is open, uTall cloud beyond it, uH half thickness. */
const CLOUD = /* glsl */ `
float gR, gO;
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC, w = cross(uA, uB); float X = dot(o, uA), Y = dot(o, uB), Z = dot(o, w), r = length(vec2(X, Y)), a = uTime * .26 + 2.4 / (1. + .17 * r), ca = cos(a), sa = sin(a); vec2 s = mat2(ca, sa, -sa, ca) * vec2(X, Y), d2 = s / max(r, .1);
  float tear = texture2D(uNoise, d2 * .17 + uSeed).r * .62 + texture2D(uNoise, d2 * .47 + uSeed * 2.).r * .38, n = texture2D(uNoise, s * .030 + uSeed * 1.3).r, hole = uR * uGrow * (.50 + 1.0 * tear); gR = r - hole; gO = r;
  float th = uH * (.40 + 1.2 * n) * smoothstep(-.4, 4., gR); q = vec3(s, Z); return max(hole - r, abs(Z) - th) * .62 + .55 * max(0., r - uR - uTall);
}`;
const CLOUD_SHADE = /* glsl */ `
  float g1 = exp(-max(0., gR) * .34), fold = smoothstep(.72, .36, bump), T = uHot * g1 * (.26 + .66 * fold * (.35 + .65 * g1)); e = heat(T) * smoothstep(.14, .50, T) * (.30 + 1.05 * T);
  float puff = smoothstep(.36, .64, bump); s = mix(vec3(.0046, .0050, .0072), mix(vec3(.040, .052, .090), vec3(.235, .078, .044), smoothstep(.12, .62, g1)) * (.25 + .95 * uHot), puff * (.25 + .75 * sun) * (.20 + .80 * g1)); k = 1.15 * smoothstep(uR + uTall + 3.5, uR + uTall - 2., gO);`;

export class Gate {
  readonly cloud: Volume; private readonly gold: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private readonly u: U;
  readonly at = new THREE.Vector3(); private readonly x = new THREE.Vector3(); private readonly y = new THREE.Vector3(); private readonly z = new THREE.Vector3(); private readonly p = new THREE.Vector3();
  constructor(parent: THREE.Object3D, kit: Kit) {
    this.cloud = soften(new Volume(parent, kit, CLOUD, CLOUD_SHADE, 9.6, 36)); this.u = { ...base(kit), uL: { value: 0 }, uFade: { value: 0 }, uStone: { value: 0 } };
    this.gold = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...OVER, depthTest: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: LIB + /* glsl */ `uniform float uL, uFade, uStone; varying vec2 vP; void main() { float r = length(vP); if (r > 1.) discard; float a = uTime * .42 + 1.9 * r, ca = cos(a), sa = sin(a); vec2 s = mat2(ca, sa, -sa, ca) * vP; vec4 n = texture(uVol, vec3(s * .52, uTime * .06)), m = texture(uVol, vec3(s * 1.35 + (n.rg - .5) * .3, uTime * .11 + .4)); float flow = n.r * .55 + m.g * .45, T = (.26 + .30 * uL) + 1.25 * (flow - .52) + .24 * smoothstep(.45, .8, m.a) - .10 * r;
        // The stones that are on their way: dark bodies in the gold, small and blurred first, then large.
        float body = 0.; for (int i = 0; i < 4; i++) { float f = float(i), late = .22 * f, grown = clamp((uStone - late) / (1. - late), 0., 1.); vec2 o = (vP - vec2(-.50 + .37 * f, -.60 + .10 * sin(f * 2.4))) * vec2(1., .52) + .010 * vec2(sin(uTime * 7. + f), cos(uTime * 6. + f * 2.)) * grown; float an = atan(o.y, o.x), rr = mix(.016, .125 + .030 * sin(f * 3.1), grown * grown) * (1. + 1.1 * (textureLod(uNoise, vec2(cos(an), sin(an)) * .075 + f * .31 + uTime * .01, 0.).r - .5) + .5 * (textureLod(uNoise, vec2(cos(an), sin(an)) * .16 + f * .7, 0.).r - .5)); body = max(body, smoothstep(rr * mix(1.9, 1.12, grown), rr * mix(.4, .86, grown), length(o)) * smoothstep(0., .12, grown)); }
        T = mix(T, .02 + .10 * m.g, body * .97); gl_FragColor = vec4(heat(T) * (.50 + .55 * uL), 1.) * smoothstep(1., .62, r) * uFade; }` }));
    this.gold.renderOrder = 9.5; this.gold.frustumCulled = false; this.gold.matrixAutoUpdate = false; this.gold.name = "meteor-gold";
    this.gold.visible = false; parent.add(this.gold);
  }
  /** Hangs the hole at the top edge of the picture as this camera sees it. */
  private away = 0;
  /** Hangs the mouth where this camera sees all of it, over the far half of the court; `away` 0…1 lifts it out over the top edge of the picture, wide again. */
  hang(camera: THREE.PerspectiveCamera, away = 0) {
    this.away = away; const e = camera.matrixWorld.elements, m = (a: number, b: number) => a + (b - a) * away, tilt = m(.56, .33), up = this.y, back = this.z; this.x.set(e[0]!, e[1]!, e[2]!).normalize(); up.set(e[4]!, e[5]!, e[6]!).normalize(); back.set(e[8]!, e[9]!, e[10]!).normalize(); this.at.set(m(-.05, -.16), m(.60, 1.13), .5).unproject(camera).sub(this.p.setFromMatrixPosition(camera.matrixWorld)).normalize().multiplyScalar(m(44, 37)).add(this.p);
    const v = this.p.copy(up).multiplyScalar(tilt).addScaledVector(back, Math.sqrt(1 - tilt * tilt)).normalize(); this.y.copy(v); this.z.crossVectors(this.x, this.y);
  }
  /** A place in the mouth, `a` across and `b` up its sheet, m. */
  seat(a: number, b: number, out: THREE.Vector3) { return out.copy(this.at).addScaledVector(this.x, a).addScaledVector(this.y, b); }
  /** `open` 0…1 the hole, `light` its glow, `fade` the whole, `t` seconds of the wait, `mid` the middle of the court. */
  show(open: number, light: number, fade: number, grain: number, stones: number) {
    const on = fade > .004 && open > .004, c = this.cloud, m = (a: number, b: number) => a + (b - a) * this.away, R = m(5.5, 8.6), out = m(1.9, 4.2), H = m(1.0, 1.7); this.gold.visible = on; if (!on) { c.hide(); return; }
    (c.u.uC!.value as THREE.Vector3).copy(this.at); (c.u.uA!.value as THREE.Vector3).copy(this.x); (c.u.uB!.value as THREE.Vector3).copy(this.y); (c.u.uHero!.value as THREE.Vector3).set(0, 0, 999); const S = R + out + 3, h = H * 1.9 + 1, X = Math.abs(this.x.x) * S + Math.abs(this.y.x) * S + Math.abs(this.z.x) * h, Y = Math.abs(this.x.y) * S + Math.abs(this.y.y) * S + Math.abs(this.z.y) * h, Z = Math.abs(this.x.z) * S + Math.abs(this.y.z) * S + Math.abs(this.z.z) * h; c.box([this.at.x - X, this.at.y - Y, this.at.z - Z], [this.at.x + X, this.at.y + Y, this.at.z + Z]);
    c.set({ uR: R, uH: H, uGrow: .10 + .90 * open, uHot: light, uGain: fade * ease(open * 3), uDense: 2.0, uAmp: m(1.05, 1.75), uFreq: m(.19, .115), uStep: grain * m(.62, 1), uSeed: 3.1 }); c.u.uTall!.value = out;
    const r = R * (.10 + .90 * open) * 1.18, g = this.gold.matrix.elements; g[0] = this.x.x * r; g[1] = this.x.y * r; g[2] = this.x.z * r; g[4] = this.y.x * r; g[5] = this.y.y * r; g[6] = this.y.z * r; g[8] = this.z.x; g[9] = this.z.y; g[10] = this.z.z; g[12] = this.at.x; g[13] = this.at.y; g[14] = this.at.z; g[15] = 1; this.gold.matrixWorldNeedsUpdate = true; this.u.uL!.value = light; this.u.uFade!.value = fade;
    this.u.uStone!.value = stones;
  }
  hide() { this.cloud.hide(); this.gold.visible = false; }
}

const MARKS = 7;
/** The shadow a falling rock throws in the light of the torn sky: wide and faint while it is high, small, dark and sharp when it lands. No outline, no glow of its own: it warns of nothing, it is only there. */
export class Marks {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(MARKS * 4), 4); private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(MARKS * 4), 4); private n = 0; readonly u: U;
  constructor(parent: THREE.Object3D, kit: Kit, order: number) {
    const q = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.setAttribute("iA", this.a); g.setAttribute("iB", this.b); g.instanceCount = 0; this.u = { ...base(kit), uFade: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, uniforms: this.u, vertexShader: "attribute vec4 iA, iB; uniform float uTime; varying vec2 vP; varying vec4 vK; varying vec3 vW; void main() { float t = uTime; if (t < iA.z || t > iA.w + .05) { gl_Position = vec4(2., 2., 2., 1.); return; } float u = clamp((t - iA.z) / (iA.w - iA.z), 0., 1.), pop = clamp((t - iA.z) / .14, 0., 1.); pop = pop * pop * (3. - 2. * pop); float R = iB.x * mix(iB.z, 1.5, u * (1.5 - .5 * u)); vP = position.xz * 1.6; vK = vec4(u, pop, iB.y, R); vec2 way = -4.4 * vec2(cos(iB.w), sin(iB.w)) * (1. - u); vW = vec3(iA.x + way.x + position.x * 1.6 * R, .062, iA.y + way.y + position.z * 1.6 * R); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }",
      fragmentShader: LIB + /* glsl */ `uniform mat4 projectionMatrix; uniform float uFade; varying vec2 vP; varying vec4 vK; varying vec3 vW; void main() { float r = length(vP); vec2 d = vP / max(r, .05); float u = vK.x, w = texture2D(uNoise, d * .15 + vK.z).r - .5, blur1 = mix(.85, .30, u * u), q = r * (1. + .34 * w), al = smoothstep(1. + .45 * blur1, 1. - blur1, q) * mix(.58, .95, u) * vK.y * uFade; gl_FragColor = vec4(vec3(.005, .0032, .0028) * al, al); vec3 rd = vW - cameraPosition, up1 = cameraPosition + rd * ((.62 - cameraPosition.y) / rd.y); vec4 z = projectionMatrix * viewMatrix * vec4(up1, 1.); gl_FragDepth = .5 + .5 * z.z / z.w; }` })); this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "meteor-marks"; parent.add(this.mesh);
  }
  clear() { this.n = 0; this.mesh.visible = false; }
  add(x: number, z: number, r: number, birth: number, land: number, wide: number, seed: number, from: number) { if (this.n >= MARKS) return; this.a.setXYZW(this.n, x, z, birth, land); this.b.setXYZW(this.n++, r, seed, wide, from); this.a.needsUpdate = this.b.needsUpdate = true; this.mesh.geometry.instanceCount = this.n; }
  show(on: boolean, fade: number) { this.mesh.visible = on && this.n > 0; this.u.uFade!.value = fade; }
}

const PEBBLES = 84;
/** What comes before the stones: splinters of burning rock that fall out of the cloud, first a few, then many, hop once and lie there glowing out. */
export class Pebbles {
  readonly mesh = new THREE.InstancedMesh(chipped(57, 3, 9, 0, .15), new THREE.MeshStandardMaterial({ color: 0x3a302b, roughness: 1, emissive: 0xff4a10, emissiveIntensity: .10 }), PEBBLES); private readonly o = new THREE.Object3D(); private seed = 1; private readonly mid = new THREE.Vector3();
  constructor(parent: THREE.Object3D) { this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 1; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.name = "meteor-pebbles"; parent.add(this.mesh); }
  plan(mid: THREE.Vector3, seed: number) { this.mid.copy(mid); this.seed = seed; this.mesh.visible = false; }
  /** Splinter `i`: when and where it lands, how large it is. */
  one(i: number) { const k = this.seed * 3.1 + i * 1.7, h = hash(k), x = 31 * (hash(k + 1) - .5), z = 1 + 19 * (hash(k + 2) - .5), pit = Math.hypot(x - 5.2, z - 4.8) < 5; return { land: 4.35 + 1.55 * h ** .62, x: this.mid.x + x - (pit ? 11 : 0), z: this.mid.z + z, size: .08 + .26 * hash(k + 3) ** 3 }; }
  static readonly count = PEBBLES; static readonly fly = .50; static readonly from = [-8, 19, -5.5] as const;
  update(t: number, gone: number) {
    if (t < 3.8 || gone >= 1) { this.mesh.visible = false; return; } this.mesh.visible = true; const { o, mesh } = this; if (t > 7.6) { mesh.visible = false; return; }
    for (let i = 0; i < PEBBLES; i++) { const q = this.one(i), a = t - q.land, u = Math.min(0, a / Pebbles.fly), hop = a > 0 && a < .34 ? 4 * (a / .34) * (1 - a / .34) * .55 : 0, roll = Math.min(.34, Math.max(0, a)); o.position.set(q.x - Pebbles.from[0] * u + 2.2 * roll, q.size * .4 - Pebbles.from[1] * u + hop, q.z - Pebbles.from[2] * u + 1.4 * roll); o.rotation.set((t + i) * (a > .34 ? 0 : 7) + i, i * 2.1, i); o.scale.setScalar(u < -1 ? .0001 : Math.max(.0001, q.size * (1 - ease((a - .25) / .45)))); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }
    mesh.instanceMatrix.needsUpdate = true;
  }
  hide() { this.mesh.visible = false; }
}

const BLINKS = 8;
/** The first instant of a hit: a blue-white rim round the blow, two or three frames long. */
export class Blinks {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(BLINKS * 4), 4).setUsage(THREE.DynamicDrawUsage); private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(BLINKS), 1).setUsage(THREE.DynamicDrawUsage); private n = 0;
  constructor(parent: THREE.Object3D, kit: Kit, order: number) {
    const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.setAttribute("iA", this.a); g.setAttribute("iB", this.b); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uNoise: kit.tone.grain }, vertexShader: "attribute vec4 iA; attribute float iB; varying vec3 vP; void main() { vec4 v = viewMatrix * vec4(iA.xyz, 1.); v.xy += position.xy * iA.w * vec2(1., .82); vP = vec3(position.xy, iB); gl_Position = projectionMatrix * v; }",
      fragmentShader: "uniform sampler2D uNoise; varying vec3 vP; void main() { float r = length(vP.xy), n = texture2D(uNoise, vP.xy / max(r, .05) * .23 + vP.z).r - .5, q = r * (1. + .34 * n), rim = exp(-pow((q - .68) / .10, 2.)) + .22 * exp(-pow((q - .60) / .30, 2.)); gl_FragColor = vec4((vec3(.80, 1.02, 1.55) * rim + vec3(1.5, 1.5, 1.6) * exp(-r * r * 9.)) * smoothstep(1., .82, r) * vP.z, 1.); }" })); this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "meteor-blinks"; parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(p: THREE.Vector3, size: number, k: number) { if (this.n >= BLINKS || k < .01) return; this.a.setXYZW(this.n, p.x, p.y, p.z, size); this.b.setX(this.n++, k); }
  end() { this.mesh.geometry.instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = true; this.mesh.visible = this.n > 0; }
}

/** What the mouth in the sky drinks: a wide, torn funnel of dust that turns as it climbs, blue-black over the court, lit gold under the fire. uC its foot, uA the mouth, uR and uH the radii below and above, uAge how far it has climbed, uTall how far it has turned. */
export const DRAFT = /* glsl */ `
float gH;
float form(vec3 p, inout vec3 q) {
  float h = clamp(p.y / uA.y, 0., 1.1), turn = uTall + h * 2.1; vec2 o = p.xz - mix(uC.xz, uA.xz, smoothstep(0., 1., h)); float r = length(o), R = mix(uR, uH, pow(h, .50)), an = (atan(o.y, o.x) + turn) * .15915494, n = texture2D(uNoise, vec2(an, h * .50 - uAge * .55) + uSeed).r, m = texture2D(uNoise, vec2(an * 2. + .3, h * 1.2 - uAge * 1.05) + uSeed * 2.).g, patch1 = smoothstep(.45, .66, n * .60 + m * .40); gH = h;
  float ca = cos(turn), sa = sin(turn); q = vec3(ca * o.x - sa * o.y, p.y - uAge * 10., sa * o.x + ca * o.y); return (abs(r - R * (.78 + .44 * n)) - (.10 + 2.0 * patch1) * (.55 + .5 * h)) * .55 + 1.5 * (1. - patch1);
}`;
export const DRAFT_SHADE = /* glsl */ `
  float fog = smoothstep(0., 1.2, depth), up = smoothstep(.05, .85, gH), T = uHot * (.06 + .70 * up * up * smoothstep(.62, .34, bump)); e = heat(T) * smoothstep(.12, .50, T) * (.25 + .9 * T); s = mix(vec3(.0050, .0056, .0085), mix(vec3(.064, .070, .098), vec3(.50, .215, .070), up * up) * (.80 + .9 * up), sun * (.15 + .85 * sun)); k = .62 * fog * (.55 + .45 * up) * (1. - .90 * smoothstep(.56, .86, gH));`;

const RENTS = 8;
/** The first instant of a small blow: a torn, uneven flash, long towards where the stone came from and splashed ahead of it. No disc, no rim, no two alike. */
export class Rents {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly rows = [4, 4].map(n => new THREE.InstancedBufferAttribute(new Float32Array(RENTS * n), n).setUsage(THREE.DynamicDrawUsage)); private n = 0;
  constructor(parent: THREE.Object3D, kit: Kit, order: number) {
    const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.setAttribute("iA", this.rows[0]!); g.setAttribute("iB", this.rows[1]!); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uNoise: kit.tone.grain }, vertexShader: "attribute vec4 iA, iB; varying vec2 vP; varying vec2 vK; void main() { vec4 v = viewMatrix * vec4(iA.xyz, 1.); vec2 d = normalize((viewMatrix * vec4(iB.xyz, 0.)).xy + vec2(1e-4, 0.)); v.xy += (d * position.x + vec2(-d.y, d.x) * position.y) * iA.w; vP = position.xy; vK = vec2(iB.w, iA.x * .37 + iA.z * .21); gl_Position = projectionMatrix * v; }",
      fragmentShader: `uniform sampler2D uNoise; varying vec2 vP; varying vec2 vK; void main() { float r = length(vP), age = vK.x; vec2 d = vP / max(r, .03); float n1 = textureLod(uNoise, d * .13 + vK.y, 0.).r, n2 = textureLod(uNoise, d * .42 + vK.y * 2., 0.).r, n3 = textureLod(uNoise, vP * .55 + vK.y * 3., 0.).g, ahead = max(0., d.x), behind = max(0., -d.x);
        float reach = (.08 + .62 * n1 * n1 + .16 * max(0., n2 - .35)) * (1. + .45 * ahead * ahead + 1.15 * behind * behind * behind * behind) * (.72 + .5 * smoothstep(0., .35, age)), q = max(0., r / max(reach, .02) + .9 * (n3 - .5) * (.35 + age) + .8 * age * age), inside = smoothstep(.98, .62, r), body = exp(-q * q * 1.5) * inside, core = exp(-q * q * 7.) * inside;
        gl_FragColor = vec4((vec3(1.70, .50, .075) * body + vec3(2.4, 1.65, .74) * core) * (1. - age * age), 1.); }` })); this.mesh.renderOrder = order; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "meteor-rents"; parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  /** `way` the way of the stone, `age` 0…1 of its short life. */
  add(p: THREE.Vector3, size: number, way: THREE.Vector3, age: number) { if (this.n >= RENTS || age >= 1) return; this.rows[0]!.setXYZW(this.n, p.x, p.y, p.z, size); this.rows[1]!.setXYZW(this.n++, way.x, way.y, way.z, age); }
  end() { this.mesh.geometry.instanceCount = this.n; for (const r of this.rows) r.needsUpdate = true; this.mesh.visible = this.n > 0; }
}

export const TEARS = 8;
/** A front of fire and black smoke that rolls in over the top edge of the picture: ragged below, never a ring, never turning. uR how far down it reaches, uH half its depth.
 * uTears: across, up the sheet, how wide torn, the light behind it; uBodies: the stone that is on its way there. */
const BANK = /* glsl */ `
uniform vec4 uTears[${TEARS}]; uniform float uBodies[${TEARS}]; float gLow, gBack, gBody, gRim;
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC, w = cross(uA, uB); float X = dot(o, uA), Y = dot(o, uB), Z = dot(o, w), n = texture2D(uNoise, vec2(X * .019 + uTime * .010, .31 + uSeed)).r, m = texture2D(uNoise, vec2(X * .060 - uTime * .022, .72 + uSeed)).g, b = texture2D(uNoise, vec2(X, Y) * .026 + vec2(uTime * .02, uTime * .05)).r;
  gLow = Y + uR * (.16 + 1.45 * smoothstep(.28, .72, n) + .62 * (m - .3)); float d = max(-gLow * .7, abs(Z) - uH * (.30 + 1.4 * b) * smoothstep(-.6, 5.5, gLow)); gBack = 0.; gBody = 0.; gRim = 0.; vec2 c = vec2(X, Y * .36);
  for (int i = 0; i < ${TEARS}; i++) { vec4 t = uTears[i]; if (t.w < .004 && t.z < .02) continue; vec2 k = c - vec2(t.x, t.y * .36); float r = length(k); if (r > 13.) continue; r *= 1. + .95 * (texture2D(uNoise, k / max(r, .05) * .13 + float(i) * .37).r - .5); d = max(d, t.z - r); gBack += t.w * exp(-r * r * .085); gRim = max(gRim, smoothstep(.05, .6, t.z) * exp(-pow(max(0., r - t.z) / 1.4, 2.))); if (uBodies[i] > .05) gBody = max(gBody, smoothstep(uBodies[i] * 1.30, uBodies[i] * .72, r)); }
  q = vec3(X * .8 - uTime * .55, Y * .8 + uTime * 1.5, Z + .7 * sin(X * .2 + uTime * .5)); return d * .62;
}`;
const BANK_SHADE = /* glsl */ `
  float fold = smoothstep(.70, .34, bump), rim1 = smoothstep(7., .3, gLow), T = min(.74, uHot * (.02 + fold * (.16 + .52 * rim1) + .08 * rim1) + min(gBack, .85) * (.10 + .60 * fold) + gRim * (.18 + .42 * fold)) * (1. - .95 * gBody); e = heat(T) * smoothstep(.14, .50, T) * (.30 + 1.05 * T);
  s = (mix(vec3(.0048, .0052, .0078), vec3(.078, .070, .088), sun * (.2 + .8 * sun)) + vec3(.24, .074, .022) * (rim1 * .42 * uHot + .6 * min(gBack, 1.) * (1. - gBody)) * (1. - .7 * sun)) * (1. - smoothstep(.22, .60, T)); k = 1.25;`;
export class Bank {
  readonly cloud: Volume; readonly at = new THREE.Vector3(); private readonly x = new THREE.Vector3(); private readonly y = new THREE.Vector3(); private readonly z = new THREE.Vector3(); private readonly p = new THREE.Vector3(); private readonly eye = new THREE.Vector3(); readonly tears = Array.from({ length: TEARS }, () => new THREE.Vector4()); readonly bodies = Array.from({ length: TEARS }, () => 0);
  constructor(parent: THREE.Object3D, kit: Kit) { this.cloud = new Volume(parent, kit, BANK, BANK_SHADE, 9, 72); this.cloud.u.uTears = { value: this.tears }; this.cloud.u.uBodies = { value: this.bodies }; }
  /** Lies along the top edge of the picture as this camera sees it, like a ceiling that reaches out over the court. */
  hang(camera: THREE.PerspectiveCamera) {
    const e = camera.matrixWorld.elements, up = this.y, back = this.z; this.eye.setFromMatrixPosition(camera.matrixWorld); this.x.set(e[0]!, e[1]!, e[2]!).normalize(); up.set(e[4]!, e[5]!, e[6]!).normalize(); back.set(e[8]!, e[9]!, e[10]!).normalize(); this.at.set(0, 1.12, .5).unproject(camera).sub(this.eye).normalize().multiplyScalar(37).add(this.eye);
    this.p.copy(up).multiplyScalar(.33).addScaledVector(back, .944).normalize(); this.y.copy(this.p); this.z.crossVectors(this.x, this.y);
  }
  /** Where on the sheet the eye sees the world point `w`: across, up, m. */
  see(w: THREE.Vector3): [number, number] { const d = this.p.copy(w).sub(this.eye), k = (this.at.clone().sub(this.eye).dot(this.z)) / d.dot(this.z), h = d.multiplyScalar(k).add(this.eye).sub(this.at); return [h.dot(this.x), h.dot(this.y)]; }
  /** `down` how far it has come over the edge, m; `light` the fire in it; `fade` the whole. */
  show(down: number, light: number, fade: number) {
    const c = this.cloud; if (fade < .004) { c.hide(); return; } (c.u.uC!.value as THREE.Vector3).copy(this.at); (c.u.uA!.value as THREE.Vector3).copy(this.x); (c.u.uB!.value as THREE.Vector3).copy(this.y); (c.u.uHero!.value as THREE.Vector3).set(0, 0, 999);
    const W = 21, lo = down * 2.05 + 1.5, hi = 1.5, T = 5.2, mid = (hi - lo) / 2, half = (hi + lo) / 2, X = Math.abs(this.x.x) * W + Math.abs(this.y.x) * half + Math.abs(this.z.x) * T, Y = Math.abs(this.x.y) * W + Math.abs(this.y.y) * half + Math.abs(this.z.y) * T, Z = Math.abs(this.x.z) * W + Math.abs(this.y.z) * half + Math.abs(this.z.z) * T, m = this.p.copy(this.at).addScaledVector(this.y, mid); c.box([m.x - X, m.y - Y, m.z - Z], [m.x + X, m.y + Y, m.z + Z]);
    c.set({ uR: down, uH: 2.1, uHot: light, uGain: fade, uDense: 2.0, uAmp: 1.85, uFreq: .112, uStep: .22, uSeed: 3.1, uErode: 0 });
  }
  hide() { this.cloud.hide(); }
}
