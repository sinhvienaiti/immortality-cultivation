// Source: captures/tu-tien/heaven-bell/r14-final-src/heaven-bell-hand.ts sha256 91647e82ce84 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise; in the game: hooked to the page's own camera; `warm`, `dispose`).
/** The hand of smoke that grips the great bell, is thrown off, clenches and comes down on it as a fist (Claude, 24/12/2026, rounds 11 to 14; lab only). The violet smoke of the broken lance rolls back along the way it came, thickens
 * and is a forearm, a palm, five long fingers with knuckles; it is dense torn smoke all through, marched in a half-size picture of its own, with sinews of dark
 * light under its skin and frayed edges that stream away behind it; the bell it holds throws gold on it. Its nails are not smoke: they are cut black crystal, real
 * bodies with facets; when it clenches, knuckles of the same crystal come out of its joints and lightning runs in them. When the fist has struck, the smoke of its arm runs
 * on into it and bursts over the bell to all sides, torn into rays, and is swallowed by the pearl. World metres. Comments inside the shaders: between stars only. */
import { hookScene } from "../../../scene-hooks";
import * as THREE from "three";
import { LIB } from "../meteor/element-gather-kit";
import { LEAN, TALL } from "./heaven-bell-forms-shape";

export const FINGERS = 5;
/** Joints: per finger knuckle, middle, last, nail root; then wrist, elbow. */
export const WRIST = FINGERS * 4, ELBOW = WRIST + 1;
const V = () => new THREE.Vector3(), S = 1.16;

const MARCH = /* glsl */ `
  uniform vec4 uJ[${ELBOW + 1}]; uniform vec3 uMin, uMax, uFoot; uniform vec3 uWay, uMid; uniform float uTorn, uHeat, uFade, uAt, uFist, uFast, uFeel[${FINGERS}]; varying vec3 vW;
  vec4 hA, hB; float hT, hS, hC; vec4 n1, n2;
  float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
  /* a bone with thick ends: that is what makes a knuckle */
  float bone(vec3 p, vec4 a, vec4 b, float waist, out float t) { vec3 d = b.xyz - a.xyz; t = clamp(dot(p - a.xyz, d) / max(dot(d, d), 1e-4), 0., 1.); return length(p - a.xyz - d * t) - mix(a.w, b.w, t) * (1. - waist * sin(3.14159 * t)); }
  float field(vec3 p) {
    /* at speed what lies behind the middle of the fist is drawn out along its way */ float behind = max(0., dot(uMid - p, uWay)); p += uWay * behind * uFast / (1. + uFast) * smoothstep(0., 1.2, behind);
    n1 = textureLod(uVol, p * .105 + vec3(-uAt * .16, -uAt * .13, uAt * .06), 0.); n2 = textureLod(uVol, p * .29 + n1.rgb * .25 + vec3(-uAt * .34, -uAt * .26, 0.), 0.); { vec3 ar = uJ[${ELBOW}].xyz - uJ[${WRIST}].xyz; hC = uFist * (1. - smoothstep(.6, 3.4, dot(p - uJ[${WRIST}].xyz, ar) / max(length(ar), .1))); } p += (n1.rgb - .5) * vec3(.62, .55, .55) * (1. - .74 * hC); float d = 1e3, palm = 1e3, near = 1e3, t;
    vec3 w = p - uJ[${WRIST}].xyz;
    for (int f = 0; f < ${FINGERS}; f++) { int o = f * 4; float q = bone(p, uJ[${WRIST}], uJ[o], .10, t); if (q < near) { near = q; hA = uJ[${WRIST}]; hB = uJ[o]; hT = t; hS = 0.; } palm = smin(palm, q, mix(1.0, .55, uFist)); float g = 1e3; for (int s = 0; s < 3; s++) { q = bone(p, uJ[o + s], uJ[o + s + 1], mix(.20, .12, uFist), t); if (q < near) { near = q; hA = uJ[o + s]; hB = uJ[o + s + 1]; hT = t; hS = 1. + float(s); } g = smin(g, q, mix(.26, .12, uFist)); } d = min(d, g + uFeel[f] * (.10 + 2.3 * n2.r)); }
    { float q = bone(p, uJ[${WRIST}], uJ[${ELBOW}], .16, t); q += smoothstep(.45, 1., t) * (.4 + 2.2 * n2.g); if (q < near) { near = q; hA = uJ[${WRIST}]; hB = uJ[${ELBOW}]; hT = t; hS = 0.; } palm = smin(palm, q, .9); }
    return smin(d, palm, mix(.34, .10, uFist)) + (.62 * (.54 - n1.g) + .46 * (.50 - n2.g)) * (1. - .62 * hC) + uTorn * (.2 + 2.4 * n2.r); }
  void main() {
    vec3 ro = cameraPosition, rd = normalize(vW - ro), inv = 1. / rd, t0 = (uMin - ro) * inv, t1 = (uMax - ro) * inv, lo = min(t0, t1), hi = max(t0, t1); float t = max(max(lo.x, lo.y), max(lo.z, 0.)), end = min(hi.x, min(hi.y, hi.z)); vec4 acc = vec4(0.); float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * floor(mod(uAt * 60. + .5, 64.)), vec2(.06711056, .00583715)))), see = 1.; t += .3 * jit; const vec3 SUN = vec3(-.45, .80, .42);
    for (int i = 0; i < 60; i++) { if (t > end || acc.a > .975) break; vec3 p = ro + rd * t; float d = field(p);
      /* the bell stands before what is behind it */ float h = (p.y - uFoot.y) / ${S}, up = clamp(h, 0., 6.3), wall = (2.60 + 1.32 * exp(-up * 1.15)) * sqrt(max(0., 1. - pow(max(0., h - 6.2) / .95, 2.))) * ${S}, out_ = length(vec2(p.x - uFoot.x, (p.z - uFoot.z + ${LEAN.toFixed(2)} * h * ${S}) / (1. - (.08 + .18 * clamp(h / ${TALL.toFixed(2)}, 0., 1.))))) - wall; if (out_ < -.12 && h > .0 && h < 7.1) see = .20;
      if (d > .56) { t += max(.20, (d - .46) * .80); continue; }
      vec4 a1 = n1, a2 = n2, A = hA, B = hB; float T = hT, part = hS, calm = hC, fin = calm * step(.5, part), body = smoothstep(mix(.10, .04, calm), mix(-.28, -.10, calm), d), fray = smoothstep(.56, .02, d) * smoothstep(.44, .68, a2.g * .6 + a1.r * .4 + .08), dens = max(body, mix(.42, .36, calm) * fray), near_ = mix(.46, .20, calm), lit = clamp(.02 + .95 * (field(p + normalize(mix(SUN, vec3(-.80, .58, -.16), calm)) * near_) - d) / near_, 0., 1.), nv = calm > .05 ? mix(1., clamp((field(p - rd * near_) - d) / near_, 0., 1.), calm) : 1., fold = smoothstep(.34, .70, a2.g * .55 + a1.g * .45);
      vec3 ax = normalize(B.xyz - A.xyz + 1e-4), q = p - mix(A.xyz, B.xyz, T), s = normalize(cross(ax, vec3(.31, .87, .22))), u = cross(ax, s); float w = atan(dot(q, u), dot(q, s)), run = part + T;
      /* sinews: strands that lie along the bones and twist a little, light that runs in them towards the nails */
      float strand = pow(.5 + .5 * sin(w * 4. + T * 2.2 + a1.r * 6. + part), 16.) + .7 * pow(.5 + .5 * sin(w * 7. - T * 3. + a2.r * 5.), 24.), beat_ = .30 + 1.1 * pow(.5 + .5 * sin(run * 2.4 - uAt * 9. + a1.b * 3.), 3.), skin = exp(-pow((d + .02) / .15, 2.)), knot = exp(-pow(min(T, 1. - T) * mix(7., 8.5, uFist), 2.)) * step(.5, part) * pow(1. - abs(2. * a2.r - 1.), mix(5., 9., uFist)) * (1. + 1.1 * uFist * (.3 + .7 * step(.45, fract(sin(floor(uAt * 19.) * 91.7 + part * 3.) * 43758.5))));
      vec3 e = vec3(.0050, .0030, .0125) + vec3(.150, .105, .270) * lit * lit * mix(fold * fold * .80, (.10 + 1.35 * lit * lit) * (.22 + 1.05 * fold * fold), calm) + vec3(.012, .006, .032) * (1. - body);
      e += (heat(.44 + .20 * strand) * strand * beat_ * mix(1.35, .95, calm) + heat(.54 + .20 * uFist) * knot * mix(1.5, .30, calm)) * skin * (.50 + .85 * uHeat) * smoothstep(.10, -.05, d);
      /* the clenched hand: round fingers, black between them, and light that jumps in the grooves */ e *= mix(1., mix(.16, .06, step(.5, part)) + 1.15 * nv * nv, calm); { float cell = floor(uAt * 21.), on = fract(sin(cell * 91.7 + floor(run + .5) * 13.7) * 43758.5), arc = abs(textureLod(uVol, p * .20 + vec3(on * 3., cell * .37, 0.), 0.).r + .25 * (a2.g - .5) - .5); e += (heat(.90) * smoothstep(.040, .0, arc) * 1.1 + heat(.56) * exp(-arc * 16.) * .34) * smoothstep(.42, .12, min(T, 1. - T)) * smoothstep(.35, .75, on) * fin * body * (.4 + .6 * nv); } e += heat(.70) * pow(1. - nv, 5.) * fin * body * smoothstep(.40, .62, a2.r) * (.15 + 1.2 * step(.55, fract(sin(floor(uAt * 19.) * 91.7 + floor(run) * 3.) * 43758.5))) * .60;
      e += vec3(1.05, .46, .060) * exp(-max(0., out_ - .1) * .85) * (.05 + .95 * (1. - lit) * (1. - lit)) * (.25 + 1.1 * fold) * mix(.95, .42, calm); /* gold of the bell on the side it holds */
      float al = 1. - exp(-dens * mix(5.6, 13., calm) * .17); al *= see; acc.rgb += (1. - acc.a) * e * al; acc.a += (1. - acc.a) * al; t += .17 * (.75 + .5 * jit); }
    gl_FragColor = acc * uFade; }`;
/** The smoke of the arm after the blow: it runs on past the fist and breaks up into a few torn tongues, sideways and up, of the same matter as the arm, and leaves the fist (uMid)
 * and the crown of the bell (under uPearl) in sight as long as uKeep holds. uT: three points and widths of each tongue; uEat 0…1 drawn into the pearl. */
export const TONGUES = 5;
const SPLASH = /* glsl */ `
  uniform vec4 uT[${TONGUES * 3}], uPearl; uniform vec3 uMin, uMax, uMid; uniform float uAt, uHeat, uFade, uEat, uFlash, uKeep, uGo; varying vec3 vW; vec4 n1, n2; float gNear, gRun;
  float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
  float bone(vec3 p, vec4 a, vec4 b, out float t) { vec3 d = b.xyz - a.xyz; t = clamp(dot(p - a.xyz, d) / max(dot(d, d), 1e-4), 0., 1.); return length(p - a.xyz - d * t) - mix(a.w, b.w, t); }
  float field(vec3 p) {
    float left = max(.06, 1. - uEat); vec3 q = p - uPearl.xyz; float r0 = length(q), w0 = uEat * uEat * 3.4 / (1. + .35 * r0); q.xz = mat2(cos(w0), sin(w0), -sin(w0), cos(w0)) * q.xz; p = uPearl.xyz + q / left; gNear = r0;
    vec3 flow = normalize(p - uMid + 1e-3) * uGo * 6.; n1 = textureLod(uVol, p * .105 - flow * .55, 0.); n2 = textureLod(uVol, p * .29 + n1.rgb * .3 - flow * 1.3, 0.); p += (n1.rgb - .5) * 1.7 + (n2.gbr - .5) * .55;
    float d = 1e3, t; gRun = 0.; for (int i = 0; i < ${TONGUES}; i++) { int o = i * 3; float a = bone(p, uT[o], uT[o + 1], t), run = t; float b = bone(p, uT[o + 1], uT[o + 2], t); if (b < a) run = 1. + t; a = smin(a, b, .5); if (a < d) gRun = run; d = smin(d, a, .55); }
    return (d + .85 * (.54 - n1.g) + .70 * (.50 - n2.g) + gRun * gRun * .30 * n2.r) * left; }
  void main() {
    vec3 ro = cameraPosition, rd = normalize(vW - ro), inv = 1. / rd, t0 = (uMin - ro) * inv, t1 = (uMax - ro) * inv, lo = min(t0, t1), hi = max(t0, t1); float t = max(max(lo.x, lo.y), max(lo.z, 0.)), end = min(hi.x, min(hi.y, hi.z)); vec4 acc = vec4(0.); float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * floor(mod(uAt * 60. + .5, 64.)), vec2(.06711056, .00583715)))); t += .3 * jit; const vec3 SUN = vec3(-.45, .80, .42); float aside = length(cross(rd, uPearl.xyz - ro)), cell = floor(uAt * 17.), strike = fract(sin(cell * 91.7) * 43758.5);
    for (int i = 0; i < 58; i++) { if (t > end || acc.a > .98) break; vec3 p = ro + rd * t; float d = field(p); if (d > .60) { t += max(.24, (d - .50) * .82); continue; }
      vec4 a1 = n1, a2 = n2; float near = gNear, thin = smoothstep(.7, 2.0, gRun), body = smoothstep(.12, -.40, d), fray = smoothstep(.60, .02, d) * smoothstep(.42, .66, a2.g * .55 + a1.r * .45 + .06), dens = max(body, .40 * fray) * mix(1., .42, thin) * smoothstep(.12, .46, a2.g * .6 + a1.g * .4 + .30 * body - .18 * thin), lit = clamp(.02 + .95 * (field(p + SUN * .55) - d) / .55, 0., 1.), fold = smoothstep(.32, .68, a2.g * .5 + a1.g * .5);
      dens *= mix(1., smoothstep(uPearl.w * .7, uPearl.w * 1.8, near), .85) * mix(1., smoothstep(uPearl.w * .55, uPearl.w * (1.7 + 1.5 * uEat), aside + 1.3 * (a1.g - .5) + .7 * (a2.g - .5)), smoothstep(0., .22, uEat)); /* as it drinks, the pearl burns a hole through the smoke before it */ { vec3 dome = uPearl.xyz - vec3(0., 2.7, -.4); float a2_ = .9 * (a1.g - .5) + .5 * (a2.r - .5), sight = smoothstep(1.2, 2.5, aside + a2_) * smoothstep(2.7, 4.2, length(cross(rd, dome - ro)) + a2_) * smoothstep(1.9, 3.2, length(cross(rd, uMid - ro)) + a2_); dens *= mix(1., sight, uKeep); } vec3 l = (p - uMid) * .085 + vec3(strike * 3., cell * .37, 0.); float arc = abs(textureLod(uVol, l, 0.).r + .11 * (a2.r - .5) - .5), bolt = smoothstep(.024, .0, arc), glow = exp(-arc * 22.), deep_ = smoothstep(.25, -.30, d);
      vec3 e = vec3(.0048, .0028, .0125) + vec3(.140, .088, .270) * lit * lit * fold * fold * .85 + vec3(.030, .010, .080) * fold * (1. - lit) * .55; e += (heat(.86) * bolt * bolt * .62 + heat(.50) * glow * glow * (.11 + .20 * (1. - fold))) * smoothstep(.25, .75, strike) * exp(-fract(uAt * 17.) * 1.8) * uHeat * deep_ + heat(.42) * (1. - fold) * (1. - fold) * (.06 + .75 * uFlash) * uHeat; e += vec3(1.25, .60, .11) * exp(-max(0., near - uPearl.w * .8) * 2.3) * 1.1 * (.10 + 1.2 * fold * fold);
      float al = 1. - exp(-dens * 7.0 * .18); acc.rgb += (1. - acc.a) * e * al; acc.a += (1. - acc.a) * al; t += .18 * (.75 + .5 * jit); }
    gl_FragColor = acc * uFade; }`;
const UP = /* glsl */ `
  uniform sampler2D tSmoke; uniform vec2 uPx, uGhost; varying vec2 vUv;
  vec4 see(vec2 uv) { return texture2D(tSmoke, uv) * .28 + (texture2D(tSmoke, uv + uPx * vec2(-.8, -.35)) + texture2D(tSmoke, uv + uPx * vec2(.35, -.8)) + texture2D(tSmoke, uv + uPx * vec2(.8, .35)) + texture2D(tSmoke, uv + uPx * vec2(-.35, .8))) * .18; }
  void main() { vec4 c = see(vUv); if (dot(uGhost, uGhost) > 1e-7) { /* where it was a moment ago, twice, each fainter */ c += (1. - c.a) * .42 * see(vUv + uGhost); c += (1. - c.a) * .22 * see(vUv + uGhost * 2.); } if (c.a + c.b < .002) discard; gl_FragColor = c; }`;

/** A talon as crystal grows: five long facets that bend to a point, a ridge on its back. One unit long, along +z, bending towards -y. */
function talon(): THREE.BufferGeometry {
  const RINGS = [0, .10, .30, .52, .74, 1] as const, WIDE = [.12, .165, .150, .112, .064, 0] as const, SIDE = 5, P: number[] = [], N: number[] = [], E: number[] = [], at = (r: number, k: number) => { const a = (k % SIDE) / SIDE * Math.PI * 2 + Math.PI / 2, z = RINGS[r]!, w = WIDE[r]!; return new THREE.Vector3(Math.cos(a) * w * .80, Math.sin(a) * w * (Math.sin(a) > .9 ? 1.35 : 1.05) - .42 * z * z, z); }, n = V(), u = V(), v = V();
  for (let r = 0; r + 1 < RINGS.length; r++) for (let k = 0; k < SIDE; k++) { const a = at(r, k), b = at(r, k + 1), c = at(r + 1, k), d = at(r + 1, k + 1); n.crossVectors(u.subVectors(b, a), v.subVectors(c, a)).normalize(); if (WIDE[r + 1] === 0) n.crossVectors(u.subVectors(b, a), v.subVectors(c, a)).normalize(); for (const [p, x] of [[a, -1], [b, 1], [c, -1], [b, 1], [d, 1], [c, -1]] as const) { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); E.push(x, p.z, k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("aE", new THREE.Float32BufferAttribute(E, 3)); return g;
}

/** A knuckle of crystal: six facets, a blunt crooked point. About one unit high, along +z. */
function boss(): THREE.BufferGeometry {
  const RINGS = [-.20, .10, .34, .46] as const, WIDE = [.56, .60, .34, 0] as const, SIDE = 6, P: number[] = [], N: number[] = [], E: number[] = [], at = (r: number, k: number) => { const a = (k % SIDE) / SIDE * Math.PI * 2 + .3 * (r % 2), w = WIDE[r]! * (.88 + .24 * ((k * 7 + r * 3) % 5) / 4); return new THREE.Vector3(Math.cos(a) * w + .10 * Math.max(0, r - 1), Math.sin(a) * w * .92, RINGS[r]!); }, n = V(), u = V(), v = V();
  for (let r = 0; r + 1 < RINGS.length; r++) for (let k = 0; k < SIDE; k++) { const a = at(r, k), b = at(r, k + 1), c = at(r + 1, k), d = at(r + 1, k + 1), k1 = (k % SIDE) + .5; for (const tri of [[a, b, c, -1, 1, -1], [b, d, c, 1, 1, -1]] as const) { const [p0, p1, p2, x0, x1, x2] = tri; n.crossVectors(u.subVectors(p1, p0), v.subVectors(p2, p0)); if (n.lengthSq() < 1e-9) continue; n.normalize(); for (const [p, x] of [[p0, x0], [p1, x1], [p2, x2]] as const) { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); E.push(x, Math.max(0, p.z), k1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("aE", new THREE.Float32BufferAttribute(E, 3)); return g;
}
/** Four knuckles, and each twice more as an after-image. */
export const BOSSES = 12;

export class SmokeHand {
  readonly tongues = Array.from({ length: TONGUES * 3 }, () => new THREE.Vector4()); readonly lump: Record<string, THREE.IUniform>; private readonly heap: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  readonly joints = Array.from({ length: ELBOW + 1 }, () => new THREE.Vector4()); readonly u: Record<string, THREE.IUniform>; readonly nails: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly bosses: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly box: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>; readonly scene = new THREE.Scene(); private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private readonly target = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: false }); private due = false; private hooked: THREE.Scene | null = null; private readonly px = new THREE.Vector2(); private readonly was = new THREE.Color(); private readonly m = new THREE.Matrix4(); private readonly x = V(); private readonly y = V(); private readonly z = V(); private readonly there = new THREE.InstancedBufferAttribute(new Float32Array(FINGERS * 2), 2); private readonly stand = new THREE.InstancedBufferAttribute(new Float32Array(BOSSES * 2), 2);
  constructor(parent: THREE.Object3D, uniforms: { uRamp: THREE.IUniform; uNoise: THREE.IUniform; uVol: THREE.IUniform; uTime: THREE.IUniform }, private readonly camera: THREE.Camera, /** The camera that draws the page. */ private readonly page: THREE.Camera) {
    this.u = { ...uniforms, uAt: uniforms.uTime, uJ: { value: this.joints }, uMin: { value: V() }, uMax: { value: V() }, uFoot: { value: V() }, uTorn: { value: 0 }, uHeat: { value: 0 }, uFade: { value: 1 }, uFist: { value: 0 }, uFast: { value: 0 }, uWay: { value: V() }, uMid: { value: V() }, uFeel: { value: [0, 0, 0, 0, 0] } }; const pre = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
    this.box = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({ ...pre, side: THREE.BackSide, depthTest: false, uniforms: this.u, vertexShader: "uniform vec3 uMin, uMax; varying vec3 vW; void main() { vW = mix(uMin, uMax, position + .5); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }", fragmentShader: LIB + MARCH })); this.box.frustumCulled = false; this.box.visible = false;
    this.lump = { ...uniforms, uAt: uniforms.uTime, uT: { value: this.tongues }, uPearl: { value: new THREE.Vector4() }, uMin: { value: V() }, uMax: { value: V() }, uHeat: { value: 0 }, uFade: { value: 0 }, uMid: { value: V() }, uKeep: { value: 0 }, uGo: { value: 0 }, uEat: { value: 0 }, uFlash: { value: 0 } };
    this.heap = new THREE.Mesh(this.box.geometry, new THREE.ShaderMaterial({ ...pre, side: THREE.BackSide, depthTest: false, uniforms: this.lump, vertexShader: this.box.material.vertexShader, fragmentShader: LIB + SPLASH })); this.heap.frustumCulled = this.heap.visible = false; this.heap.renderOrder = 1; this.scene.add(this.box, this.heap);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...pre, depthTest: false, uniforms: { tSmoke: { value: this.target.texture }, uPx: { value: new THREE.Vector2(1, 1) }, uGhost: { value: new THREE.Vector2() } }, vertexShader: "varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: UP })); this.quad.renderOrder = 12.5; this.quad.name = "siege-hand"; this.quad.frustumCulled = this.quad.visible = false; parent.add(this.quad);
    const crystal = (knuckles: 0 | 1) => new THREE.ShaderMaterial({ ...pre, depthWrite: true, side: THREE.DoubleSide, uniforms: { ...uniforms, uFoot: this.u.uFoot!, uHeat: this.u.uHeat!, uBoss: { value: knuckles } }, vertexShader: /* glsl */ `attribute vec3 aE; attribute vec2 aThere; varying vec3 vN, vV, vE, vP; varying vec2 vThere; void main() { mat4 m = instanceMatrix; vec4 w = m * vec4(position, 1.); vN = normalize(mat3(m) * normal); vV = cameraPosition - w.xyz; vE = aE; vP = w.xyz; vThere = aThere; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: LIB + /* glsl */ `
      uniform vec3 uFoot; uniform float uHeat, uBoss; varying vec3 vN, vV, vE, vP; varying vec2 vThere;
      void main() { vec3 v = normalize(vV), n = normalize(vN); if (dot(n, v) < 0.) n = -n; float z = vE.y, face = clamp(dot(n, v), 0., 1.), line = smoothstep(1. - 1.8 * fwidth(vE.x), 1., abs(vE.x)); vec4 a = texture(uVol, vP * .42 + v * .10), b = texture(uVol, vP * .9 - v * .28 + a.rgb * .2); vec3 r = reflect(-v, normalize(n + .16 * (a.rgb - .5)));
        /* black glass: hardly any colour of its own, sharp windows of light on its facets, something violet deep inside */
        vec3 c = vec3(.010, .006, .020) + env(r) * vec3(.34, .29, .52) * (.18 + .82 * pow(1. - face, 2.)) + heat(.50) * pow(1. - abs(2. * b.a - 1.), mix(7., 26., uBoss)) * (.22 + .5 * uHeat) * face; c += uBoss * (vec3(.030, .020, .062) + vec3(.34, .27, .58) * pow(max(0., dot(n, normalize(vec3(-.55, .80, -.10)))), 3.) * .62); c += (heat(.62) * .55 + vec3(.10)) * line * (.30 + .9 * z) * (1. - .55 * uBoss) + heat(.86) * smoothstep(.80, 1., z) * (.25 + 1.1 * uHeat);
        vec3 to = normalize(vec3(uFoot.x, vP.y, uFoot.z - ${LEAN.toFixed(2)} * (vP.y - uFoot.y)) - vP); float far = exp(-max(0., distance(vP, vec3(uFoot.x, vP.y, uFoot.z)) - 3.6) * .45) * exp(-max(0., vP.y - uFoot.y - 8.5) * .35); c += (vec3(1.25, .60, .10) * pow(max(0., dot(n, to)), 2.) * .85 + vec3(1.3, .70, .16) * pow(max(0., dot(r, to)), 9.) * .9) * far; float al = smoothstep(.03, .30, z + .10 * (a.g - .5)) * vThere.x; gl_FragColor = vec4(c * al * vThere.y, al * mix(.35, 1., vThere.y)); }` });
    this.nails = new THREE.InstancedMesh(talon(), crystal(0), FINGERS); this.nails.geometry.setAttribute("aThere", this.there); this.nails.renderOrder = 12.6; this.nails.name = "siege-nails"; this.nails.frustumCulled = this.nails.visible = false; parent.add(this.nails);
    this.bosses = new THREE.InstancedMesh(boss(), crystal(1), BOSSES); this.bosses.geometry.setAttribute("aThere", this.stand); this.bosses.renderOrder = 12.7; this.bosses.name = "siege-knuckles"; this.bosses.frustumCulled = this.bosses.visible = false; parent.add(this.bosses);
  }
  /** For the warm-up: both smokes are marched in the next frame. */
  ready() { this.quad.visible = this.box.visible = this.heap.visible = this.due = true; }
  hide() { this.quad.visible = this.nails.visible = this.bosses.visible = this.due = this.box.visible = this.heap.visible = false; }
  /** A joint: where, how thick. */
  set(i: number, p: THREE.Vector3, r: number) { this.joints[i]!.set(p.x, p.y, p.z, r); }
  /** Nail `f` grows out of the end of its finger along `dir`, bends towards `into`, is `long`; `there` 0…1; `clear` 0 behind the bell … 1 before it. */
  nail(f: number, at: THREE.Vector3, dir: THREE.Vector3, into: THREE.Vector3, long: number, there: number, clear: number) { const z = this.z.copy(dir).normalize(), y = this.y.copy(into).negate().addScaledVector(z, into.dot(z)).normalize(), x = this.x.crossVectors(y, z); this.m.makeBasis(x, y, z).scale(SC.setScalar(Math.max(.001, long))).setPosition(at); this.nails.setMatrixAt(f, this.m); this.there.setXY(f, there, clear); }
  /** Knuckle `i` stands at a joint along `dir`, `high` metres; `there` 0…1. */
  knuckle(i: number, at: THREE.Vector3, dir: THREE.Vector3, side: THREE.Vector3, high: number, there: number) { const z = this.z.copy(dir).normalize(), x = this.x.copy(side).addScaledVector(z, -side.dot(z)).normalize(), y = this.y.crossVectors(z, x); this.m.makeBasis(x, y, z).scale(SC.setScalar(Math.max(.001, high))).setPosition(at); this.bosses.setMatrixAt(i, this.m); this.stand.setXY(i, there, 1); }
  /** After all joints, nails and knuckles are set. `fist` 0 open … 1 clenched; `over`: before the pearl; `aim`: where it is driving to, while it drives. */
  draw(foot: THREE.Vector3, heat: number, torn: number, fade: number, fist: number, over: boolean, aim: THREE.Vector3 | null) {
    { const g = this.quad.material.uniforms.uGhost!.value as THREE.Vector2; g.set(0, 0); if (aim) { const w = this.u.uWay!.value as THREE.Vector3; this.x.copy(aim).project(this.camera); this.y.copy(aim).addScaledVector(w, 1.55).project(this.camera); g.set((this.y.x - this.x.x) * .5, (this.y.y - this.x.y) * .5); } }
    const lo = this.u.uMin!.value as THREE.Vector3, hi = this.u.uMax!.value as THREE.Vector3; lo.set(1e9, 1e9, 1e9); hi.set(-1e9, -1e9, -1e9); for (const j of this.joints) { const r = j.w * 1.2 + 1.35 + 2.2 * (this.u.uFast!.value as number); lo.x = Math.min(lo.x, j.x - r); lo.y = Math.min(lo.y, j.y - r); lo.z = Math.min(lo.z, j.z - r); hi.x = Math.max(hi.x, j.x + r); hi.y = Math.max(hi.y, j.y + r); hi.z = Math.max(hi.z, j.z + r); } lo.y = Math.max(.05, lo.y);
    (this.u.uFoot!.value as THREE.Vector3).copy(foot); this.u.uHeat!.value = heat; this.u.uTorn!.value = torn; this.u.uFade!.value = fade; this.box.visible = fade > .004; if (this.box.visible) this.quad.visible = this.due = true; this.quad.renderOrder = over ? 16.4 : 12.5; this.u.uFist!.value = fist; this.bosses.renderOrder = over ? 16.5 : 12.7; this.bosses.visible = fist > .05 && fade > .02; this.bosses.instanceMatrix.needsUpdate = this.stand.needsUpdate = true; this.nails.visible = true; this.nails.instanceMatrix.needsUpdate = this.there.needsUpdate = true;
  }
  /** The burst of the arm's smoke, after its uniforms are set. */
  gather() { const L = this.lump, lo = (L.uMin!.value as THREE.Vector3).set(1e9, 1e9, 1e9), hi = (L.uMax!.value as THREE.Vector3).set(-1e9, -1e9, -1e9), g = L.uPearl!.value as THREE.Vector4; for (const p of [...this.tongues, g]) { const r = p.w + 1.7; lo.set(Math.min(lo.x, p.x - r), Math.min(lo.y, p.y - r), Math.min(lo.z, p.z - r)); hi.set(Math.max(hi.x, p.x + r), Math.max(hi.y, p.y + r), Math.max(hi.z, p.z + r)); } lo.y = Math.max(.05, lo.y); this.heap.visible = (L.uFade!.value as number) > .004; if (!this.heap.visible) return; this.quad.visible = this.due = true; this.quad.renderOrder = 16.4; }
  /** The smoke is drawn into its own picture just before `scene`. */
  hook(scene: THREE.Scene) {
    if (this.hooked === scene) return;
    this.unhook?.();
    this.hooked = scene;
    this.unhook = hookScene(scene, "onBeforeRender", (renderer, _scene, camera) => this.march(renderer, camera));
  }
  private unhook?: () => void;
  /** Links the smoke and draws it once. */
  warm(r: THREE.WebGLRenderer) { this.ready(); this.march(r, this.page); this.quad.visible = this.box.visible = this.heap.visible = this.due = false; }
  dispose() { this.due = false; this.unhook?.(); this.unhook = undefined; this.hooked = null; this.target.dispose(); }
  private march(r: THREE.WebGLRenderer, camera: THREE.Camera) {
    if (!this.due || camera !== this.page) return; this.due = false; r.getDrawingBufferSize(this.px); const w = Math.max(1, Math.ceil(this.px.x / 2)), h = Math.max(1, Math.ceil(this.px.y / 2)), t = this.target, back = r.getRenderTarget(), alpha = r.getClearAlpha(), auto = r.autoClear; r.getClearColor(this.was); r.setClearColor(0, 0); r.autoClear = true;
    if (t.width !== w || t.height !== h) t.setSize(w, h); (this.quad.material.uniforms.uPx!.value as THREE.Vector2).set(1 / w, 1 / h); r.setRenderTarget(t); r.render(this.scene, camera); r.setRenderTarget(back); r.setClearColor(this.was, alpha); r.autoClear = auto;
  }
}
const SC = new THREE.Vector3();
