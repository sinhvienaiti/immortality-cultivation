import { forMatch } from "../../../match-resources";
// Source: captures/tu-tien/meteor-fall/r14-src/meteor-fall-stone.ts sha256 deda4d101bde @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Stone for the burning meteor fall (Claude, 23/12/2026; owner: "thiên thạch nhìn hơi kiểu ảo ảo, thiếu độ màu sắc chân thật… đá văng ra cũng hơi ảo ảo").
 * Everything here is solid: chipped boulders with thumb-pressed hollows, the pieces they throw (they bounce, roll, lie still and cool), broken
 * paving stood on edge round a hole, and the hole itself, a bowl with depth and a raised lip. The surface is the scanned Rock030. */
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { LIB, type Kit } from "./element-gather-kit";
import { hash, TAU } from "../light-skill-kit";

type U = Record<string, THREE.IUniform>;
const base = (k: Kit): U => ({ uRamp: { value: k.tone.ramp }, uNoise: k.tone.grain, uVol: k.vol, uTime: k.tone.time });
export interface Mineral { value: THREE.Texture | null }

/** Value noise, −.5 … .5. */
export const grain = (x: number, y: number, z: number, seed = 0) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = (t: number) => t * t * (3 - 2 * t), a = s(x - X), b = s(y - Y), c = s(z - Z); let o = 0; for (let i = 0; i < 8; i++) { const q = i & 1, r = i >> 1 & 1, t = i >> 2; o += hash((X + q) * 1.31 + (Y + r) * 57.7 + (Z + t) * 113.3 + seed) * (q ? a : 1 - a) * (r ? b : 1 - b) * (t ? c : 1 - c); } return o - .5; };
/** Flat broken faces, rounded a little, with the hollows a fall through air melts into a meteorite. Radius about one. */
export function chipped(seed: number, detail: number, cuts: number, dents: number, rough: number): THREE.BufferGeometry {
  const raw = new THREE.IcosahedronGeometry(1, detail); raw.deleteAttribute("uv"); raw.deleteAttribute("normal");
  const g = mergeVertices(raw, 1e-4), p = g.getAttribute("position") as THREE.BufferAttribute, d = new THREE.Vector3(), on = (k: number, out = new THREE.Vector3()) => { const y = 2 * hash(k) - 1, w = TAU * hash(k + .37), r = Math.sqrt(1 - y * y); return out.set(r * Math.cos(w), y, r * Math.sin(w)); };
  const planes = Array.from({ length: cuts }, (_, i) => ({ n: on(seed * 13 + i * 1.7), h: .70 + .34 * hash(seed * 7 + i * 2.3) })), pits = Array.from({ length: dents }, (_, i) => ({ n: on(seed * 31 + i * 3.1), a: .16 + .22 * hash(seed + i * 5.3), k: .05 + .08 * hash(seed + i * 7.9) }));
  const noise = (x: number, y: number, z: number) => grain(x, y, z, seed);
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize(); let sum = 0;
    for (const { n, h } of planes) { const c = n.dot(d); if (c > .05) sum += (c / h) ** 46; }
    let r = Math.min(1.3, sum ** (-1 / 46));
    for (const { n, a, k } of pits) { const w = Math.acos(Math.min(1, n.dot(d))) / a; if (w < 1.35) r += w < 1 ? -k * (1 - w * w) : k * .22 * Math.sin((w - 1) / .35 * Math.PI); }
    r += rough * (noise(d.x * 3.1 + 9, d.y * 3.1 + 5, d.z * 3.1 + 7) + .5 * noise(d.x * 7.3 + 19, d.y * 7.3 + 15, d.z * 7.3 + 27) + .26 * noise(d.x * 16 + 39, d.y * 16 + 35, d.z * 16 + 47));
    p.setXYZ(i, d.x * r, d.y * r, d.z * r);
  }
  g.computeVertexNormals(); return g;
}

/** Rock030 on three sides, its own relief as bump, a dim cool key from high on the left and the skill's fire from wherever it burns. */
export const STONE = /* glsl */ `
  uniform sampler2D uRock; uniform float uDay;
  vec3 tri(vec3 p, vec3 n) { vec3 w = pow(abs(n), vec3(5.)); w /= dot(w, vec3(1.)); return min(vec3(1.5), (texture2D(uRock, p.zy).rgb * w.x + texture2D(uRock, p.xz).rgb * w.y + texture2D(uRock, p.xy).rgb * w.z) * 3.8); }
  vec3 relief(vec3 P, vec3 N, float h) { vec3 sx = dFdx(P), sy = dFdy(P), r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1); return normalize(abs(det) * N - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }
  const vec3 KEY = vec3(-.449, .778, .439);
  vec3 stone(vec3 tex, vec3 n, vec3 v, vec3 lo, vec3 hi, vec3 fire, vec3 way) {
    float g = dot(tex, vec3(.3, .5, .2)); vec3 col = mix(lo, hi, smoothstep(.10, .85, g)) * (.50 + .50 * tex / max(g, .05)); float key = max(0., dot(n, KEY)), sky = .5 + .5 * n.y, spec = pow(max(0., dot(n, normalize(KEY + v))), 26.);
    return col * (vec3(.86, .92, 1.) * (key * 1.9 + .16 * sky) * uDay + fire * (max(0., dot(n, way)) + .10)) + vec3(.8, .9, 1.) * spec * g * .22 * uDay + fire * pow(1. - max(0., dot(n, v)), 3.) * .10 * max(0., dot(n, way) + .4);
  }`;

/** Skin of a burning boulder. */
export const CRUST = LIB + STONE + /* glsl */ `
      uniform float uNet, uPlates;
      /** Distances to the nearest and the next of scattered points: their difference is 0 on the joints between plates of rock. */
      float joints(vec3 p) { vec3 c = floor(p), f = p - c; float a = 9., b = 9.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = vec3(float(x), float(y), float(z)), h = c + g, o = fract(sin(vec3(dot(h, vec3(127.1, 311.7, 74.7)), dot(h, vec3(269.5, 183.3, 246.1)), dot(h, vec3(113.5, 271.9, 124.6)))) * 43758.5453), r = g + .08 + o * .84 - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
      uniform vec3 uWay; uniform float uHeat, uNose, uSeam, uSeed, uR, uFloor; varying vec3 vO, vN, vNo, vW;
      void main() {
        if (vW.y < uFloor) discard; vec3 v = normalize(cameraPosition - vW), N = normalize(vN), tex = tri(vO * .42 + uSeed, normalize(vNo)), fine = tri(vO * 1.15 + uSeed * 2., normalize(vNo)); float g = dot(tex, vec3(.33)), f = dot(fine, vec3(.33));
        vec3 n = relief(vW, N, (g * .085 + f * .030) * uR / (.6 + .4 * uR));
        // Seams between the plates: dark lips, a red floor, molten only where they run deep. The stone itself stays stone.
        vec4 a = texture(uVol, vO * .26 + uSeed), b = texture(uVol, vO * .62 + a.rgb * .06 + uSeed * 3.); float net = a.g * .62 + b.b * .46 + .07 * (g - .4), wide = .018 * max(0., uSeam - 1.), cells = texture(uVol, vO * (.33 + .11 * uR) + uSeed * 1.7 + .5 + (a.rgb - .5) * .16).g + .16 * (b.r - .5), vein = smoothstep(.415 + .5 * wide, .31, cells), cell2 = texture(uVol, vO * (.62 + .17 * uR) + uSeed * 2.3 + (b.rgb - .5) * .10).g, thin = smoothstep(.44, .33, cell2), red = max(smoothstep(.55 + wide, .38, cells), .75 * thin), lip = max(smoothstep(.60, .42, net) * .5, red);
        if (uNet > .5) { float j = joints(vO * uPlates + (a.rgb - .5) * .60 + uSeed * 5.), th = .018 + .10 * smoothstep(.42, .74, b.r), alive = smoothstep(.40, .58, a.g * .7 + b.g * .3); vein = .62 * alive * smoothstep(th, th * .2, j); red = (.22 + .60 * alive) * smoothstep(th * 2.4, th * .4, j); lip = max(smoothstep(.36, .06, j), red); cells = mix(.5, .27, vein); }
        float blaze = max(0., uNet - 1.);
        float nose = smoothstep(.05, 1., dot(n, uWay) * .8 + .25 * dot(N, uWay) + .22 * (a.r - .5) - .12 * (g - .4)), back = smoothstep(.1, -.8, dot(N, uWay)), pulse = .85 + .15 * sin(uTime * 7. + vO.y * 5. + a.r * 20.);
        vec3 c = stone(tex * (.45 + .75 * f), n, v, vec3(.016, .012, .011), vec3(.40, .29, .215), heat(.50) * uHeat * .80, uWay) * (1. - .70 * lip * uSeam) * (1. - .40 * back);
        float T = min(.40 + .20 * smoothstep(.36, .25, cells) + .55 * blaze * vein * smoothstep(.30, .62, a.r), (1. + 1.5 * blaze) * uSeam * (vein * (.20 + .20 * uHeat) * (.55 + .8 * b.b) * pulse + red * (.15 + .06 * uHeat))) + uNose * uHeat * nose * (.16 + .50 * nose) * (.75 + .55 * smoothstep(.6, .2, g)) + .10 * uHeat * lip * uSeam;
        if (uNet > 1.0001) T *= mix(.42, 1.10, smoothstep(.34, .64, b.g * .6 + a.r * .4)); // some cracks burn, some only glow
        c += heat(T) * smoothstep(.15, .62, T) * (.35 + .95 * T);
        gl_FragColor = vec4(c, 1.);
      }`;

export const SHAPES = 3;
let shapes: THREE.BufferGeometry[] | null = null;
export const shape = (i: number) => forMatch((shapes ??= [chipped(3, 34, 26, 15, .10), chipped(11, 34, 20, 19, .12), chipped(23, 34, 30, 12, .13)])[i % SHAPES]!);

/** One burning boulder and the fire that wraps its nose and streams off its back. */
export class Boulder {
  readonly group = new THREE.Group(); readonly rock: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly shell: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, kit: Kit, rock: Mineral, which: number, order: number) {
    this.u = { ...base(kit), uRock: rock, uDay: { value: 1 }, uWay: { value: new THREE.Vector3(0, -1, 0) }, uHeat: { value: 1 }, uNose: { value: 1 }, uSeam: { value: 1 }, uSeed: { value: which * .37 }, uLick: { value: 1 }, uLong: { value: 1.2 }, uFade: { value: 1 }, uR: { value: 1 }, uFloor: { value: 0 }, uNet: { value: 0 }, uPlates: { value: 2.1 } };
    const g = shape(which); this.rock = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: true, uniforms: this.u,
      vertexShader: "varying vec3 vO, vN, vNo, vW; void main() { vO = position; vNo = normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: CRUST }));
    this.shell = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: LIB + /* glsl */ `
      uniform vec3 uWay; uniform float uLong, uR, uSeed; varying vec3 vN, vW, vL; varying float vB;
      void main() {
        vec3 n = normalize(mat3(modelMatrix) * normal), o = mat3(modelMatrix) * position; float s = dot(normalize(o), uWay), k = smoothstep(.45, -.9, s); vec3 q = o / uR; float t = texture(uVol, q * .22 + uWay * uTime * .75 + uSeed).r, t2 = texture(uVol, q * .55 + uWay * uTime * 1.5 + uSeed).g;
        vec3 w = (modelMatrix * vec4(0., 0., 0., 1.)).xyz + o * (1.10 + .10 * smoothstep(-.2, 1., s)) - uWay * uR * uLong * k * k * (.35 + 2.1 * t * t2 * 2.); w += n * uR * .16 * (t - .4); vB = k; vN = n; vW = w; vL = q; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`, fragmentShader: LIB + /* glsl */ `
      uniform vec3 uWay; uniform float uLick, uSeed, uR, uFloor; varying vec3 vN, vW, vL; varying float vB;
      void main() {
        if (vW.y < uFloor) discard; vec3 v = normalize(cameraPosition - vW); float nv = abs(dot(normalize(vN), v)), rim = 1. - nv, s = dot(normalize(vL), uWay);
        vec4 a = texture(uVol, vL * vec3(.30) + uWay * uTime * 1.15 + uSeed), b = texture(uVol, vL * .85 + uWay * uTime * 2.2 + a.rgb * .2); float f = a.r * .5 + b.g * .5, tongue = smoothstep(.46 + .16 * vB, .78 + .10 * vB, f + .20 * rim + .06 * s);
        float bow = smoothstep(.25, .95, s) * pow(rim, 1.6) * 1.15, al = clamp(tongue * (.08 + .62 * rim + .22 * vB) + bow * .55 * smoothstep(.38, .62, f), 0., 1.) * uLick * (1. - .92 * smoothstep(.22, .85, vB)), T = .26 + .46 * f * (1. - .60 * vB) + .34 * bow;
        gl_FragColor = vec4(heat(T) * al * (.7 + .7 * T), al * .55);
      }` }));
    this.group.add(this.rock, this.shell); this.rock.renderOrder = order; this.shell.renderOrder = order + 1; for (const m of [this.rock, this.shell]) m.frustumCulled = false; this.group.visible = false; this.rock.name = "meteor-rock"; this.shell.name = "meteor-shell"; parent.add(this.group);
  }
  /** `lick`: strength of the fire round it; `nose`: how white the leading side burns; `seam`: the molten net; `floor`: hidden below this height. */
  set(p: THREE.Vector3, r: number, way: THREE.Vector3, o: { heat: number; nose: number; seam: number; lick: number; long: number; day: number; floor?: number }) {
    this.group.visible = r > .01; for (const m of [this.rock, this.shell]) { m.position.copy(p); m.scale.setScalar(r); } const u = this.u; (u.uWay!.value as THREE.Vector3).copy(way); u.uR!.value = r; u.uHeat!.value = o.heat; u.uNose!.value = o.nose; u.uSeam!.value = o.seam; u.uLick!.value = o.lick; u.uLong!.value = o.long; u.uDay!.value = o.day; u.uFloor!.value = o.floor ?? 0; this.shell.visible = o.lick > .01;
  }
  turn(axis: THREE.Vector3, angle: number) { this.rock.quaternion.setFromAxisAngle(axis, angle); this.shell.quaternion.copy(this.rock.quaternion); }
  hide() { this.group.visible = false; }
}

const CAP = 800;
export const FLIGHT = /* glsl */ `
  attribute vec4 iP, iV, iS; uniform vec3 uHero; uniform float uGone; // place + birth · speed + size · seed, flatness, heat, trail
  vec3 fall(float t, out float still, out float spin) { // three bounces and a roll, in one closed form
    float vy = iV.y, left = t, run = 0., sp = 1., y = 0.; still = 0.;
    for (int b = 0; b < 3; b++) { float dur = 2. * vy / 19., dt = min(left, dur); run += sp * dt; y = dt * (vy - 9.5 * dt); left -= dt; if (left <= 0.) break; vy *= .30; sp *= .52; }
    if (left > 0.) { float k = min(1., left / .5); run += sp * .5 * k * (1. - .5 * k); still = k; y = 0.; } spin = run;
    vec3 p = iP.xyz + vec3(iV.x * run, y + max(0., iP.y) * (exp(-t * 4.) - 1.), iV.z * run); vec2 h = p.xz - uHero.xz; float d = length(h); p.xz += h / max(d, .01) * max(0., 2.4 - d); return p;
  }
  vec3 turned(vec3 p, vec3 a, float t) { return p * cos(t) + cross(a, p) * sin(t) + a * dot(a, p) * (1. - cos(t)); }`;
/** Thrown stone, the burning smoke the larger pieces drag, and the shade each one lays on the floor: three draws for every impact of a cast. */
export class Debris {
  private readonly rows = [0, 1, 2].map(() => new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4)); private n = 0; private dirty = false; readonly u: U; readonly meshes: THREE.Mesh[] = [];
  constructor(parent: THREE.Object3D, kit: Kit, rock: Mineral, form: THREE.BufferGeometry = chipped(41, 5, 11, 0, .16)) {
    this.u = { ...base(kit), uRock: rock, uDay: { value: 1 }, uHero: { value: new THREE.Vector3(0, 0, 99) }, uGone: { value: 0 }, uPall: { value: new THREE.Vector4(0, 0, 0, 0) }, uPallK: { value: 0 }, uChar: { value: 0 }, uGlare: { value: 1 } };
    const wear = (src: THREE.BufferGeometry) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", src.getAttribute("position")); if (src.getAttribute("normal")) g.setAttribute("normal", src.getAttribute("normal")); g.setIndex(src.index); ["iP", "iV", "iS"].forEach((k, i) => g.setAttribute(k, this.rows[i]!)); g.instanceCount = 0; return g; };
    const put = (src: THREE.BufferGeometry, order: number, name: string, m: THREE.ShaderMaterialParameters) => { const mesh = new THREE.Mesh(wear(src), new THREE.ShaderMaterial({ transparent: true, uniforms: this.u, ...m })); mesh.renderOrder = order; mesh.frustumCulled = false; mesh.visible = false; mesh.name = name; parent.add(mesh); this.meshes.push(mesh); };
    put(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), 5, "meteor-shade", { depthWrite: false, vertexShader: LIB + FLIGHT + /* glsl */ `varying vec2 vP; varying float vA;
      void main() { float t = uTime - iP.w, st, sp; if (t <= 0. || iV.w <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; } vec3 p = fall(t, st, sp); float h = max(0., p.y); vP = position.xz; vA = .62 / (1. + h * .9) * smoothstep(0., .05, t) * (1. - uGone); gl_Position = projectionMatrix * viewMatrix * vec4(p.x + .25 * h + position.x * iV.w * (1.7 + .25 * h), .055, p.z - .15 * h + position.z * iV.w * (1.3 + .25 * h), 1.); }`,
      fragmentShader: "varying vec2 vP; varying float vA; void main() { float r = length(vP); gl_FragColor = vec4(vec3(.004, .003, .003), vA * smoothstep(1., .15, r)); }" });
    const strip = new THREE.BufferGeometry(), v: number[] = [], ix: number[] = []; for (let j = 0; j <= 12; j++) { v.push(j / 12, -1, 0, j / 12, 1, 0); if (j) ix.push(2 * j - 2, 2 * j - 1, 2 * j, 2 * j, 2 * j - 1, 2 * j + 1); } strip.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); strip.setIndex(ix);
    put(strip, 17, "meteor-debris-trail", { depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: LIB + FLIGHT + /* glsl */ `varying vec4 vK; varying float vH;
      void main() { float t = uTime - iP.w, u = position.x; if (iS.w <= 0. || t <= 0. || t > 2.4) { gl_Position = vec4(2., 2., 2., 1.); return; } float st, sp, back = .62 * iS.w, ta = max(0., t - u * back), tb = max(0., t - (u + .06) * back); vec3 p = fall(ta, st, sp), q = fall(tb, st, sp); p.y += u * u * .5; vec3 dir = normalize(p - q + vec3(1e-4, 2e-4, 0.)), side = normalize(cross(dir, cameraPosition - p));
        vK = vec4(u, position.y, iS.x, iS.z * exp(-t * 1.1)); vH = smoothstep(0., .06, t) * smoothstep(2.3, 1.2, t) * step(.001, t - u * back); gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * iV.w * (.85 + 3.4 * u), 1.); }`,
      fragmentShader: LIB + /* glsl */ `varying vec4 vK; varying float vH; void main() { float u = vK.x, s = vK.y; vec2 q = vec2(u * .55 - uTime * .25 + vK.z * 7., s * .22 + vK.z * 3.); float f = texture2D(uNoise, q).g * .6 + texture2D(uNoise, q * 2.3 + .3).r * .4, body = smoothstep(1., .25, abs(s) + .55 * (.5 - f)) * smoothstep(u * .9 - .1, u * .9 + .25, f + .25), T = vK.w * (1. - u * 4.5) * (.40 + .6 * f) * body, al = .62 * body * vH * (1. - u) * smoothstep(.0, .10, u);
        gl_FragColor = vec4((heat(T) * smoothstep(.12, .5, T) * 1.2 + vec3(.030, .037, .056) * (.4 + f)) * al, al * .72); }` });
    put(form, 18, "meteor-debris", { depthWrite: true, vertexShader: LIB + FLIGHT + /* glsl */ `varying vec3 vO, vN, vNo, vW, vS, vFrom; varying float vT;
      void main() { float t = uTime - iP.w, st, sp; if (t <= 0. || iV.w <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; } vec3 p = fall(t, st, sp), ax = normalize(vec3(iV.z, .35 * (iS.x - .5), -iV.x) + 1e-3); float size = iV.w * smoothstep(0., .04, t), a = iS.x * 40. + sp * (2.2 + 3. * fract(iS.x * 7.3)); vec3 sc = vec3(1., iS.y, .72 + .5 * fract(iS.x * 13.1)), l = turned(position * sc, vec3(0., 1., 0.), iS.x * 17.);
        l = turned(l, ax, a); vN = turned(turned(normalize(normal / sc), vec3(0., 1., 0.), iS.x * 17.), ax, a); p += l * size; p.y += size * .45 - uGone * size * 2.2; vO = position * sc * size; vNo = normal; vW = p; vFrom = iP.xyz; vS = vec3(iS.x, size, st); vT = t; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: LIB + STONE + /* glsl */ `uniform vec4 uPall; uniform float uPallK, uChar, uGlare; varying vec3 vO, vN, vNo, vW, vS, vFrom; varying float vT; flat varying vec4 vHeat;
      void main() { if (vW.y < .01) discard; vec3 v = normalize(cameraPosition - vW), no = normalize(vNo), tex = tri(vO * .9 + vS.x * 9., no); float g = dot(tex, vec3(.33)); vec3 face = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(face, v) < 0.) face = -face; vec3 n = relief(vW, normalize(mix(normalize(vN), face, .72)), g * .05);
        float hot = vHeat.x * exp(-vT * vHeat.y), under = clamp(.5 - .5 * n.y, 0., 1.); vec3 c = stone(tex, n, v, vec3(.020, .016, .014), mix(vec3(.30, .23, .18), vec3(.23, .22, .21), step(.5, fract(vS.x * 5.7))), uRamp[2] * (.8 * exp(-vT * 1.1)), normalize(vec3(uPall.x, .5, uPall.z) - vW + 1e-3));
        // The side that looks at the blast burns with its light, the far side falls to cold dark, and the fire behind draws every edge.
        vec3 to = normalize(vec3(vFrom.x, 1.2, vFrom.z) - vW + 1e-3); float glare = exp(-vT * .75) * (1. - .86 * uChar) * uGlare, facing = smoothstep(-.25, .95, dot(n, to)), rimmed = pow(1. - max(0., dot(n, v)), 2.6); c *= mix(vec3(.55, .66, .95), vec3(1.), facing) * (1. - .80 * uChar); c += (.35 + 1.1 * g) * (heat(.50) * facing * facing * .80 + heat(.62) * rimmed * (.30 + .70 * facing) * .95) * glare;
        vec4 vn = texture(uVol, vO * .5 + vS.x * 7.); float crackd = smoothstep(.48, .32, vn.g * .6 + vn.b * .5); float T = max(hot * mix(.35, 1., uGlare), .95 * uChar * exp(-vT * .55)) * (.10 * (1. - uChar) + .62 * crackd + .16 * under * (1. - uChar) + .34 * rimmed * (1. + .7 * uChar)); c += heat(T) * smoothstep(.12, .55, T) * (.4 + T);
        // Smoke that stands between the eye and the stone.
        if (uPallK > 0.) { vec3 o = cameraPosition - uPall.xyz, rd = -v; float b = dot(o, rd), h = b * b - dot(o, o) + uPall.w * uPall.w; if (h > 0.) { h = sqrt(h); float far = min(-b + h, distance(cameraPosition, vW)), len = max(0., far - max(0., -b - h)); c = mix(c, vec3(.012, .014, .020), 1. - exp(-len * uPallK)); } }
        gl_FragColor = vec4(c, 1.); }`.replace("flat varying vec4 vHeat;", "flat in vec4 vHeat;") });
    const m = this.meshes[2]!.material as THREE.ShaderMaterial; m.vertexShader = m.vertexShader.replace("varying float vT;", "varying float vT; flat out vec4 vHeat;").replace("float size = iV.w", "vHeat = vec4(iS.z, .55 + .9 * fract(iS.x * 3.7), 0., 0.); float size = iV.w");
  }
  clear() { this.n = 0; for (const r of this.rows) (r.array as Float32Array).fill(0); this.dirty = true; for (const m of this.meshes) m.visible = false; }
  /** `n` stones out of a hole at (x, z); `lean`: the way the blow went, so more of it flies on ahead. */
  throw(x: number, z: number, birth: number, n: number, o: { r: number; v: readonly [number, number]; up: readonly [number, number]; size: readonly [number, number]; lean: readonly [number, number]; hot: number; seed: number; big?: number; bare?: boolean; cone?: number }) {
    for (let j = 0; j < n && this.n < CAP; j++) {
      const k = o.seed * 47 + j * 1.913, h = (i: number) => hash(k + i * .71), w = o.cone ? Math.atan2(o.lean[1], o.lean[0]) + o.cone * (2 * (j * .618034 % 1) - 1) : TAU * (j * .618034 % 1) + .5 * h(0), big = j < (o.big ?? 0), size = big ? o.size[1] * (.75 + .5 * h(1)) : o.size[0] + (o.size[1] * .62 - o.size[0]) * h(1) ** 2.6, ahead = Math.cos(w) * o.lean[0] + Math.sin(w) * o.lean[1], v = (o.v[0] + (o.v[1] - o.v[0]) * h(2) ** 1.4) * (1 + .75 * ahead) * (big ? .7 : 1), hot = h(5) < .40 || big ? o.hot * (.55 + .5 * h(6)) : .12;
      this.rows[0]!.setXYZW(this.n, x + Math.cos(w) * o.r * h(3), .1, z + Math.sin(w) * o.r * h(3), birth + .05 * h(4)); this.rows[1]!.setXYZW(this.n, Math.cos(w) * v, o.up[0] + (o.up[1] - o.up[0]) * h(7), Math.sin(w) * v, size); this.rows[2]!.setXYZW(this.n++, h(8), .45 + .45 * h(9), hot, !o.bare && (big || (size > o.size[1] * .3 && j % 2 === 0)) ? .55 + .45 * h(10) : 0);
    }
    this.dirty = true;
  }
  /** One large flat slab; the same three rows feed the smoke behind it. */
  slab(x: number, z: number, birth: number, v: readonly [number, number, number], size: number, flat: number, hot: number, seed: number, /** 0…1: how much fire it drags (Fire Sea). */ trail = 0): [number, number, number, number][] {
    const row: [number, number, number, number][] = [[x, .2, z, birth], [v[0], v[1], v[2], size], [seed, flat, hot, trail]]; if (this.n < CAP) { row.forEach((r, i) => this.rows[i]!.setXYZW(this.n, r[0], r[1], r[2], r[3])); this.n++; this.dirty = true; } return row;
  }
  show(hero: THREE.Vector3, day: number, gone: number, pall: THREE.Vector3, r: number, thick: number) {
    if (this.dirty) { for (const a of this.rows) a.needsUpdate = true; for (const m of this.meshes) (m.geometry as THREE.InstancedBufferGeometry).instanceCount = this.n; this.dirty = false; }
    (this.u.uHero!.value as THREE.Vector3).copy(hero); this.u.uDay!.value = day; this.u.uGone!.value = gone; (this.u.uPall!.value as THREE.Vector4).set(pall.x, pall.y, pall.z, r); this.u.uPallK!.value = thick; for (const m of this.meshes) m.visible = this.n > 0 && gone < 1;
  }
}

const HOLES = 8, PLATES = 200;
/** The holes: a bowl sunk under the paving (drawn at the paving's own depth, so nothing hides it), earth heaved into a lip, melt at the bottom. */
export class Holes {
  readonly u: U; readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly plates: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private n = 0; private m = 0;
  private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(HOLES * 4), 4); private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(HOLES * 4), 4); private readonly pa = new THREE.InstancedBufferAttribute(new Float32Array(PLATES * 4), 4); private readonly pb = new THREE.InstancedBufferAttribute(new Float32Array(PLATES * 4), 4); private readonly pc = new THREE.InstancedBufferAttribute(new Float32Array(PLATES * 4), 4);
  constructor(parent: THREE.Object3D, kit: Kit, rock: Mineral) {
    this.u = { ...base(kit), uRock: rock, uDay: { value: 1 }, uGone: { value: 0 }, uBeat: { value: 0 } }; const g = new THREE.InstancedBufferGeometry(), v: number[] = [], ix: number[] = [], A = 96, B = 34;
    for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { v.push(i / A, j / B, 0); if (i < A && j < B) { const q = j * (A + 1) + i; ix.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1); } } g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.setAttribute("iA", this.a); g.setAttribute("iB", this.b); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: LIB + /* glsl */ `
      attribute vec4 iA, iB; varying vec3 vW, vN, vL; varying vec4 vK; uniform float uGone; // x, z, radius, birth · seed, depth, heat life, lip
      vec3 at(float a, float s) { float w = a * 6.2831853; vec2 d = vec2(cos(w), sin(w)); float n = textureLod(uNoise, d * .19 + iB.x, 1.).r - .5, m = textureLod(uNoise, d * .62 + iB.x * 2.1, 1.).g - .5, R = iA.z * (1. + .30 * n + .16 * m), r = s * 1.95 * R, k = s * 1.95, f = textureLod(uNoise, d * r * .11 + iB.x, 1.).r - .5, f2 = textureLod(uNoise, d * r * .33 + iB.x, 1.).g - .5;
        float bowl = -iB.y * pow(max(0., 1. - k * k * .92), .72), lip = iB.w * exp(-pow((k - 1.10) / (k < 1.1 ? .16 : .30), 2.)) * (1. + 1.1 * n + 1.3 * m); float edges = textureLod(uNoise, d * .41 + floor(k * 3.6 + 1.6 * m) * .27 + iB.x * 3., 1.).r - .5; bowl += iB.y * .55 * edges * smoothstep(1.12, .80, k) * smoothstep(.18, .5, k); if (iA.z < 4.) bowl = max(bowl, -iB.y * .50); return vec3(d.x * r, bowl + lip + (f * .5 + f2 * .28) * iA.z * .30 * smoothstep(1.95, 1.2, k), d.y * r); }
      void main() { float t = uTime - iA.w, g = clamp(t / .10, 0., 1.); if (t <= 0. || iA.z <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; } g = 1. - pow(1. - g, 2.); float s = position.y; vec3 p = at(position.x, s), e1 = at(position.x + .008, s) - at(position.x - .008, s), e2 = at(position.x, s + .02) - at(position.x, max(0., s - .02)); vN = normalize(cross(e2, e1) + vec3(0., 1e-5, 0.)); if (vN.y < 0.) vN = -vN; p.xz *= .4 + .6 * g; p.y *= g; p.y -= uGone * .2; vL = p; vW = p + vec3(iA.x, .03, iA.y); vK = vec4(s * 1.95, iB.x, t / iB.z, iA.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
      fragmentShader: LIB + STONE + /* glsl */ `uniform mat4 projectionMatrix; uniform float uGone, uBeat; varying vec3 vW, vN, vL; varying vec4 vK;
      void main() {
        vec3 v = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, v) < 0. && vW.y < .0) discard; float k = vK.x, cool = clamp(vK.z, 0., 1.), R = vK.w; vec3 tex = tri(vL * .30 + vK.y, N), fine = tri(vL * .85 + vK.y * 3., N); float g = dot(tex, vec3(.33)), f = dot(fine, vec3(.33)); vec3 n = relief(vW, N, g * .34 + f * .12);
        // Earth: umber, damp in the hollows, baked black near the heat, streaked down the walls.
        float in1 = smoothstep(1.05, .2, k), burnt = smoothstep(1.55, .4, k + .5 * (g - .35)); float bt = uBeat * step(4., R); vec3 glow = heat(.50) * ((1. - .8 * cool) * in1 * .8 + bt * smoothstep(1.9, .5, k) * .9); vec3 c = stone(tex * (.5 + 1.1 * f), n, v, vec3(.022, .014, .009), mix(vec3(.31, .190, .125), vec3(.085, .052, .042), burnt * .8), glow, normalize(vec3(-vL.x, .5 * R, -vL.z)));
        c *= .45 + .55 * smoothstep(-.9 * R, .1, vL.y);
        vec3 h = texture2D(uNoise, vL.xz * .10 + vK.y).rgb, h2 = texture2D(uNoise, vL.xz * .27 + h.xy * .2 + vec2(0., uTime * .02)).rgb; float line = texture2D(uNoise, vL.xz * .075 + (h.xy - .5) * .12 + vK.y).a, vein = smoothstep(.34, .05, line) * (.35 + .9 * h2.g);
        float lake = step(4., R), T; if (lake > .5) { float pool = smoothstep(1.06, .74, k + .34 * (h.r - .5)); T = vein * smoothstep(1.5, .4, k) * (.42 * exp(-cool * 9.) + .30 * bt) + .34 * exp(-cool * 14.) * in1; c = mix(c, c * .25, pool * .7); }
        else {
          // A broken bowl: melt runs down its walls into a pool that breathes; a dark crust closes over it from the rim as it cools.
          float warm = 1. - cool, breath1 = .5 + .5 * sin(uTime * 2.4 + vK.y * 9.), edge1 = .74 + .05 * breath1 * warm, sc = 1. / max(.8, R * .34); vec3 w1 = texture2D(uNoise, vL.xz * .30 * sc + (h.xy - .5) * .34 + uTime * vec2(.016, -.021) + vK.y).rgb, w2 = texture2D(uNoise, vL.xz * .85 * sc + (w1.xy - .5) * .3 - uTime * .02).rgb;
          float pool = smoothstep(edge1 + .07, edge1 - .07, k + .16 * (h.r - .5)), rim1 = k / max(edge1, .1), skin = smoothstep(.40, .52, w1.r * .62 + w2.r * .38 + .30 * (rim1 - .55) - .10 * warm + .05); skin = max(skin, smoothstep(.45, .03, warm)); float joint = smoothstep(.16, .02, abs(w2.r - .5)) * skin; vec2 dw = normalize(vL.xz + 1e-3); float run1 = smoothstep(.50, .64, texture2D(uNoise, dw * .46 + vK.y * 1.7 + (h2.xy - .5) * .06 + vec2(0., k * .10 - uTime * .012)).r), wall = smoothstep(1.16, .72, k) * (1. - pool);
          T = pool * mix(.36 + .20 * warm + .10 * breath1 * warm + .30 * (w2.r - .5), .05 + .08 * warm + .36 * joint * (.55 + .45 * warm) * mix(.12 + .95 * smoothstep(.50, .68, h.b), 1., warm), skin) + wall * warm * (.17 * smoothstep(1.05, .66, k) + .22 * run1 * smoothstep(1.05, .70, k)) + .26 * exp(-cool * 14.) * in1; c = mix(c, c * .30, pool * .8);
        }
        c += heat(T) * smoothstep(.12, .56, T) * (.42 + 1.0 * T);
        float edge = mix(1.36, 1.62, lake) + .5 * (h.r - .5) + .35 * (g - .35), al = smoothstep(edge, edge - .28, k) * (1. - uGone); if (al < .02) discard; gl_FragColor = vec4(c, al);
        // Below the paving the depth is that of the paving, so the floor does not cover it but foes and rocks do.
        vec3 p = vW; float top1 = vK.w > 4. ? .21 : .05; if (p.y < top1) { vec3 rd = p - cameraPosition; p = cameraPosition + rd * ((top1 - cameraPosition.y) / rd.y); } vec4 q = projectionMatrix * viewMatrix * vec4(p, 1.); gl_FragDepth = .5 + .5 * q.z / q.w + (vW.y < .05 ? .0000004 * (.05 - vW.y) : 0.);
      }` })); this.mesh.renderOrder = 3; this.mesh.name = "meteor-holes";
    const box = new THREE.BoxGeometry(1, 1, 1, 5, 2, 5).toNonIndexed(); box.deleteAttribute("uv"); const bp = box.getAttribute("position") as THREE.BufferAttribute; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), q = Math.round(x * 10) * 13 + Math.round(z * 10) * 7, e = Math.max(Math.abs(x), Math.abs(z)) > .45 ? 1 : 0; bp.setXYZ(i, x * (1 - .34 * e * hash(q)), y + .10 * (hash(q + Math.round(y * 4)) - .5), z * (1 - .30 * e * hash(q + 3))); } box.computeVertexNormals();
    const pg = new THREE.InstancedBufferGeometry(); pg.setAttribute("position", bp); pg.setAttribute("normal", box.getAttribute("normal")); pg.setAttribute("iA", this.pa); pg.setAttribute("iB", this.pb); pg.setAttribute("iC", this.pc); pg.instanceCount = 0;
    this.plates = new THREE.Mesh(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: true, uniforms: this.u, vertexShader: LIB + /* glsl */ `
      attribute vec4 iA, iB, iC; varying vec3 vO, vN, vNo, vW; varying vec4 vK; varying vec2 vOut; // x, z, birth, seed · way out x z, tilt, drop back · size, heat
      vec3 turned(vec3 p, vec3 a, float t) { return p * cos(t) + cross(a, p) * sin(t) + a * dot(a, p) * (1. - cos(t)); } uniform float uGone;
      void main() { float t = uTime - iA.z, k = clamp(t / .13, 0., 1.); if (t <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; } k = (1. - pow(1. - k, 3.)) * (1. + .22 * exp(-t * 7.) * sin(t * 24.)); vOut = iB.xy; vec3 out1 = vec3(iB.x, 0., iB.y), ax = vec3(-iB.y, 0., iB.x), l = turned(position * iC.xyz, vec3(0., 1., 0.), iA.w * 40.); float tilt = -iB.z * k; vec3 q = turned(l, ax, tilt); vN = turned(turned(normal, vec3(0., 1., 0.), iA.w * 40.), ax, tilt); vNo = normal; vO = position * iC.xyz; vec3 p = vec3(iA.x, 0., iA.y) + q + vec3(0., iB.w * k - iC.y * .5 - uGone * (iB.w + 1.6), 0.) + out1 * .25 * k; vW = p; vK = vec4(iA.w, t, iC.w, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: LIB + STONE + /* glsl */ `varying vec3 vO, vN, vNo, vW; varying vec4 vK; varying vec2 vOut; uniform float uGone, uBeat;
      void main() { if (vW.y < .02) discard; vec3 v = normalize(cameraPosition - vW), tex = tri(vO * .45 + vK.x * 7., normalize(vNo)); float g = dot(tex, vec3(.33)), top = step(.8, normalize(vNo).y); vec3 n = relief(vW, normalize(vN), g * .14); float hot = vK.z * exp(-vK.y * .8);
        vec3 c = stone(tex, n, v, mix(vec3(.024, .018, .014), vec3(.030, .030, .031), top), mix(vec3(.27, .20, .145), vec3(.30, .295, .29), top), uRamp[2] * (.55 * exp(-vK.y * mix(3.4, .7, step(.4, vK.z))) + .62 * uBeat * step(.8, vK.z)), normalize(vec3(-vOut.x, .55, -vOut.y))); float edge = (1. - top) * smoothstep(.5, .2, g); c += heat(hot * (.3 + .6 * edge)) * smoothstep(.1, .5, hot * edge); gl_FragColor = vec4(c, 1.); }` })); this.plates.renderOrder = 4; this.plates.name = "meteor-plates";
    for (const m of [this.mesh, this.plates]) { m.frustumCulled = false; m.visible = false; parent.add(m); }
  }
  clear() { this.n = this.m = 0; this.mesh.visible = this.plates.visible = false; }
  add(x: number, z: number, r: number, birth: number, o: { depth: number; lip: number; hot: number; plates: number; seed: number; lean: readonly [number, number]; heat: number; clear?: THREE.Vector3; late?: number }) {
    if (this.n >= HOLES) return; this.a.setXYZW(this.n, x, z, r, birth); this.b.setXYZW(this.n++, o.seed * .173 % 5, o.depth, o.hot, o.lip); this.mesh.geometry.instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = true;
    for (let j = 0; j < o.plates && this.m < PLATES; j++) { const k = o.seed * 19 + j * 2.71, w = TAU * (j + .7 * hash(k)) / o.plates, far = j % 3 === 2, q = r * (far ? 1.42 + .28 * hash(k + 1) : 1.08 + .20 * hash(k + 1)), ahead = Math.cos(w) * o.lean[0] + Math.sin(w) * o.lean[1], s = r * (far ? .26 : .40) * (.7 + .6 * hash(k + 2)) * (1 + .25 * ahead); if (o.clear && Math.hypot(x + q * Math.cos(w) - o.clear.x, z + q * Math.sin(w) - o.clear.z) < 1.5 + s) continue; this.pa.setXYZW(this.m, x + q * Math.cos(w), z + q * Math.sin(w), birth + (o.late ?? 0) + .015 + .05 * hash(k + 3), hash(k + 4)); this.pb.setXYZW(this.m, Math.cos(w), Math.sin(w), (far ? .18 : .55) + .45 * hash(k + 5) + .2 * ahead, r * (far ? .05 : .16) * (.7 + .7 * hash(k + 6))); this.pc.setXYZW(this.m++, s * (.8 + .6 * hash(k + 7)), .16 + .10 * r * hash(k + 8), s * 1.15, o.heat); }
    this.plates.geometry.instanceCount = this.m; this.pa.needsUpdate = this.pb.needsUpdate = this.pc.needsUpdate = true;
  }
  show(day: number, gone: number, beat = 0) { this.u.uBeat!.value = beat; this.u.uDay!.value = day; this.u.uGone!.value = gone; this.mesh.visible = this.n > 0 && gone < 1; this.plates.visible = this.m > 0 && gone < 1; }
}
