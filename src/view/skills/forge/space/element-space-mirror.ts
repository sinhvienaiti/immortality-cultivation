// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-space-mirror.ts sha256 e3b7939f5fa9 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Space, the mirrors (Claude, 24/12/2026, rounds 5 and 6; blind judges: "mảnh vỡ thành thanh hộp xám", then "như miếng dán": now cut crystal, thick, with bending edges and depth inside). What the hole throws back is no rubble: large panes, each a
 * window on one other sky (storm clouds and a galaxy of gold and violet, both painted for our skills). While they turn every pane shows its own part of it; when all face the
 * eye the parts join and for a moment the whole sky is seen, broken. Then they fold shut on their creases like books, faster and faster, and each gives its part of the court back.
 * The gathering uses the same panes: the blade is the spine they open and shut on. World metres. */
import * as THREE from "three";
import { gameImages } from "../../../game-assets";
import { hash, TAU } from "../light-skill-kit";
import { ADD } from "./element-gather-kit";
import { v3, type HoleFrame, type U } from "./element-space-hole";
import { DEEP_SKY } from "./element-space-deep";

/** Seconds after the blast: the first pane is shut, the last but one; the great one folds; after a beat of nothing the court is whole. */
export const FIRST = 1.10, LASTS = 1.70, GREAT = [1.68, 1.90] as const, CLAP = 2.02, FOLD = .17;
export interface Pane { readonly x: number; readonly y: number; readonly z: number; readonly w: number; readonly h: number; readonly roll: number; readonly shut: number; readonly seed: number }
/** Where they stand round the middle of the break: the great one, six near it, ten round the rim, no two of one size. They shut round the rim first, then inwards. */
export const PANES: readonly Pane[] = (() => {
  const out: Pane[] = [{ x: 0, y: 4.3, z: .2, w: 2.9, h: 3.9, roll: .10, shut: CLAP, seed: .37 }], h = (i: number, k: number) => hash(i * 7.31 + k * 1.93 + 3.1), SIZE = [1.50, .72, 1.02, .62, 1.38, .80, 1.12, .66, 1.44, .90, 1.30, .74, 1.02, .66, 1.34, .84], turn = SIZE.map((_, i) => i);
  for (const j of turn) { const rim = j < 10, a = rim ? (j + .4 * (h(j, 0) - .5)) / 10 * TAU + 2.2 : (j - 10 + .4 * (h(j, 0) - .5)) / 6 * TAU + .5, s = Math.sin(a), u = j / 15, k = SIZE[j]!;
    out.push({ x: Math.cos(a) * (rim ? 10.8 : 5.6), z: s * (rim ? s > 0 ? 5.4 : 9.4 : s > 0 ? 3.7 : 5.0) - .4, y: rim ? 1.7 + 2.6 * h(j, 1) : 2.7 + 2.5 * h(j, 1), w: ((rim ? 1.55 : 1.45) + .70 * h(j, 2)) * k, h: ((rim ? 2.10 : 2.05) + 1.0 * h(j, 3)) * k, roll: (h(j, 4) - .5) * 1.8, shut: FIRST + (LASTS - FIRST) * (1 - (1 - u) ** 1.4), seed: h(j, 5) }); }
  return out;
})();
/** When the court at x, z (from the middle of the break) is whole again: with the pane that stood over it. */
export function shutAt(x: number, z: number): number { let best = 0, d = 1e9; PANES.forEach((p, i) => { const q = Math.hypot(x - p.x, z - p.z) / (i ? 1 : 1.15); if (q < d) { d = q; best = i; } }); return PANES[best]!.shut; }

const FACE_GLSL = DEEP_SKY + /* glsl */ `
uniform sampler2D uClouds, uGalaxy, uNoise, uPrint; uniform vec2 uMid; uniform float uAspect, uTurn, uTime, uGal, uGain, uCourt, uRose; varying vec3 vW, vT; varying vec4 vC, vS, vE; varying vec2 vL;
float h12(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 stars(vec2 p, float some, float sharp) { vec2 g = floor(p), f = fract(p) - .5; float h = h12(g), k = h12(g + 9.); f -= (vec2(h12(g + 3.), h12(g + 5.)) - .5) * .6; return step(1. - some, h) * mix(vec3(.75, .74, 1.4), vec3(1.6, 1.05, 1.0), step(.7, k)) * exp(-dot(f, f) * sharp) * (.4 + 2.4 * k * k) * (.7 + .3 * sin(uTime * (2. + 5. * k) + h * 40.)); }
/** The other sky, q from the middle of the picture, one unit = half the height of the screen: clouds far away, the galaxy before them. */
vec3 far(vec2 q) { vec3 c = textureLod(uClouds, q * vec2(.30, .56) + vec2(.5 + uTime * .026, .46 - uTime * .011), 1.).rgb; return c * c * 9. + c * 1.15; }
vec3 vortex(vec2 q) { vec2 g = q * vec2(1., 1.34) / uGal; float r = length(g); vec3 a = bands(uGalaxy, vec2(g.x * 1.9 + g.y * .7 + .4, g.y * .95 - g.x * .35 + uTurn * .16), .5);
  return a * a * .80 + a * .78 + vec3(2.0, 1.6, 1.9) * exp(-r * r * 520.) + vec3(.9, .40, .95) * exp(-r * r * 26.) * .16; } // the painted nebula rolled out flat, straight bands that drift; its gold leans to rose: the second colour of the whole skill
void main() {
  // Every cut of the crystal is flat and has its own light: nothing is drawn along its edge.
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(cameraPosition - vW); if (dot(n, v) < 0.) n = -n; vec2 ne = (viewMatrix * vec4(n, 0.)).xy, par = vT.xy / (abs(vT.z) + .30) * sign(vT.z); float kind = vE.z, seed = vS.x, thick = vE.w, t = texture2D(uNoise, vL * .16 + seed * 7.).g;
  vec2 at = vC.xy / vC.w, q = (at - uMid) * vec2(uAspect, 1.) + (vec2(fract(seed * 7.13), fract(seed * 13.7)) - .5) * 2.2 * (1. - vE.x); vec3 c;
  // Lights of the place: a blue-white one high at the left, rose from the right, violet from behind.
  vec3 R = reflect(-v, n); float k1 = max(dot(R, normalize(vec3(-.80, .34, .50))), 0.), k2 = max(dot(R, normalize(vec3(.62, .58, -.52))), 0.), k3 = max(dot(R, normalize(vec3(.10, .52, -.85))), 0.), fr = pow(1. - max(dot(n, v), 0.), 3.);
  if (kind < .5 || kind > 2.5) {
    // The window: four depths, each sliding by its own measure as the pane swings. A flaw runs through it and breaks the picture in two.
    vec2 fd = vec2(cos(seed * 40.), sin(seed * 40.)), l1 = vL - par * thick * .9, l2 = vL - par * thick * 2.4; float cut = dot(l1, fd) - (fract(seed * 23.) - .5) * thick * 2.2 + (t - .5) * .10, half1 = smoothstep(-.02, .02, cut), cut2 = dot(l1, vec2(-fd.y, fd.x) * .8 + fd * .6) + thick * .9, half2 = smoothstep(-.02, .02, cut2);
    vec2 b = fd * (.17 * half1 - .06) + vec2(-fd.y, fd.x) * .11 * half2; vec3 w = texture2D(uNoise, l2 * .13 + seed * 3.).rgb, w1 = texture2D(uNoise, l1 * .30 + seed * 11.).rgb;
    c = far(q * .92 + ne * .8 + b * .5) * mix(.38, 1., smoothstep(.2, 1.5, length(q) / uGal * .6)) + vortex(q + ne * 2.2 + b) + stars((q + ne * 1.3 + b) * 11. + uTime * vec2(.55, -.34), .20, 90.);
    c *= 1. - .62 * smoothstep(.46, .78, w.r * .7 + w.b * .45); c += vec3(.20, .09, .80) * smoothstep(.50, .88, w.g) * .55 + vec3(.90, .26, .50) * smoothstep(.62, .92, w1.r) * .22 + stars(l1 * 1.9 + seed * 20., .20, 46.) * .75;
    c += mix(vec3(.55, .45, 1.5), vec3(1.6, .75, .80), half2) * (exp(-abs(cut) * 26.) * .55 * w1.g + exp(-max(0., cut) * 4.) * half1 * .10) * (.25 + 1.3 * pow(.5 + .5 * sin(par.x * 5. + seed * 31.), 4.));
    c += mix(vec3(.50, .46, 1.3), vec3(1.5, .80, .85), smoothstep(.35, .7, t)) * (pow(k1, 18.) * .55 + pow(k2, 14.) * .30) * (.35 + t) + vec3(.40, .28, 1.1) * fr * .30; c *= kind > 2.5 ? .55 : 1.;
  } else {
    // Cut edges bend what lies behind: the court and the sky come apart into their colours. The thickness is dark glass with the sky's light caught in it.
    vec2 e = ne * (kind < 1.5 ? .75 : 1.35), s0 = at * .5 + .5, s = ne * vec2(.060, .10); vec3 a = vortex(q + e * .86), b = vortex(q + e), d = vortex(q + e * 1.16);
    vec3 sky = vec3(a.r, b.g, d.b) + far(q + e) * .55, court = vec3(texture2D(uPrint, s0 + s * .80).r, texture2D(uPrint, s0 + s).g, texture2D(uPrint, s0 + s * 1.22).b); court = max(court, vec3(0.)) * uCourt; float deep = kind < 1.5 ? 0. : clamp(vE.y, 0., 1.);
    c = kind < 1.5 ? sky * .85 + court * vec3(.55, .50, 1.05) : (sky * .42 + court * .8) * mix(.95, .22, deep) + vec3(.030, .012, .11) * (.4 + 1.2 * t);
    float hot = kind < 1.5 ? 1. : .45 * (1. - deep); c += (vec3(1.7, 1.75, 2.9) * pow(k1, 22.) * 1.5 + vec3(2.6, .85, 1.05) * pow(k2, 16.) * 1.1 * uRose + vec3(.75, .42, 2.3) * pow(k3, 9.) * .55 * uRose) * hot * (.35 + 1.0 * t) + vec3(.42, .26, 1.2) * fr * .35; c *= mix(.50, 1., uRose);
  }
  c += vec3(1.6, .95, .95) * exp(-abs(vL.x) * 8. / max(thick, .3)) * vS.z * smoothstep(1.02, .2, vE.y * step(kind, .5)); gl_FragColor = vec4(c * vS.y * uGain, 1.);
}`;
const TURN = "vec3 spin(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }\n";

export class Mirrors {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly light: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly u: U; readonly loaded: Promise<void>;
  private readonly at: THREE.InstancedBufferAttribute; private readonly q: THREE.InstancedBufferAttribute; private readonly s: THREE.InstancedBufferAttribute; private readonly how: THREE.InstancedBufferAttribute; private readonly la: THREE.InstancedBufferAttribute; private readonly lb: THREE.InstancedBufferAttribute; private n = 0; private m = 0; private readonly p = v3();
  constructor(parent: THREE.Object3D, f: HoleFrame, base: string, upload: ((t: THREE.Texture) => void) | undefined, private readonly max = 52) {
    // Two halves on one crease, each a cut slab of crystal: face, chamfer, side, back. aP: angle from the top of the crease, side, 0 at the crease's middle or 1 on the rim, number of the corner. position: how far drawn in (1 = the chamfer), front 1 … back -1, which cut it is.
    const v: number[] = [], pos: number[] = [], K = 5, put = (k: number, s: number, rim: number, inset: number, z: number, cut: number) => { v.push(rim ? k / K : 0, s, rim, rim ? k : 9); pos.push(inset, z, cut); };
    for (const s of [1, -1]) for (let k = 0; k < K; k++) { put(0, s, 0, 0, 1, 0); put(k, s, 1, 1, 1, 0); put(k + 1, s, 1, 1, 1, 0); put(0, s, 0, 0, -1, 3); put(k, s, 1, .45, -1, 3); put(k + 1, s, 1, .45, -1, 3);
      for (const [i0, z0, i1, z1, c] of [[1, 1, 0, .30, 1], [0, .30, .45, -1, 2]] as const) { put(k, s, 1, i0, z0, c); put(k + 1, s, 1, i0, z0, c); put(k + 1, s, 1, i1, z1, c); put(k, s, 1, i0, z0, c); put(k + 1, s, 1, i1, z1, c); put(k, s, 1, i1, z1, c); } }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aP", new THREE.Float32BufferAttribute(v, 4)); const inst = (k: number) => new THREE.InstancedBufferAttribute(new Float32Array(max * k), k).setUsage(THREE.DynamicDrawUsage);
    this.at = inst(4); this.q = inst(4); this.s = inst(4); this.how = inst(2); g.setAttribute("iAt", this.at); g.setAttribute("iQ", this.q); g.setAttribute("iS", this.s); g.setAttribute("iHow", this.how); g.instanceCount = 0;
    this.u = { uClouds: { value: null }, uGalaxy: { value: null }, uNoise: f.noise, uTime: f.time, uMid: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uPrint: { value: null }, uCourt: { value: 1 }, uRose: { value: 1 }, uTurn: { value: 0 }, uGal: { value: 1 }, uGain: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: "attribute vec4 aP, iAt, iQ, iS; attribute vec2 iHow; varying vec3 vW, vT; varying vec4 vC, vS, vE; varying vec2 vL;\nfloat h11(float x) { return fract(sin(x * 127.1 + 11.7) * 43758.5453); }\n" + TURN + /* glsl */ `
      void main() {
        // Every pane its own shard: the corners off the crease are drawn in or out; both halves share the two that lie on it. No two chamfers are of one width.
        float slim = step(iS.x, 0.), wide = abs(iS.x), mid = step(.5, aP.z), own = step(.5, aP.w) * step(aP.w, 4.5), key = iS.z * 91. + aP.w * 3.7 + own * aP.y * 1.9, cut = 1. - position.x * mix(.05, .30, h11(key + 9.)), r = mix(1., mix(.62, 1.16, h11(key)), own) * cut, a = (aP.x + own * (h11(key + 5.) - .5) * .11) * 3.14159265, x = sin(a) * r * wide * mid, y = cos(a) * r * iS.y * mid, t = iAt.w * 1.5707963, thick = mix(.10 + .080 * wide, .016 + .075 * wide, slim);
        vec3 n = vec3(aP.y * sin(t), 0., cos(t)), l = vec3(aP.y * x * cos(t), y, -x * sin(t)) + n * thick * position.y * (1. - .55 * iAt.w); vW = iAt.xyz + spin(iQ, l); vec3 E = normalize(cameraPosition - vW); vT = vec3(dot(E, spin(iQ, vec3(cos(t), 0., -aP.y * sin(t)))), dot(E, spin(iQ, vec3(0., 1., 0.))), dot(E, spin(iQ, n)));
        vS = vec4(iS.z, iHow.x, iHow.y, iAt.w); vL = vec2(aP.y * x, y); vE = vec4(iS.w, position.z > 1.5 ? .5 - .5 * position.y : aP.z, position.z, mix(wide, .10 + wide * .5, slim)); vC = projectionMatrix * viewMatrix * vec4(vW, 1.); gl_Position = vC;
      }`, fragmentShader: FACE_GLSL }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 8; this.mesh.name = "space-mirrors"; parent.add(this.mesh);
    // The light a crease gives as it shuts: one broad line, white in gold in violet, that draws in to its middle.
    const lg = new THREE.InstancedBufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); lg.setIndex([0, 1, 2, 0, 2, 3]); this.la = inst(4); this.lb = inst(4); lg.setAttribute("iA", this.la); lg.setAttribute("iB", this.lb); lg.instanceCount = 0;
    this.light = new THREE.Mesh(lg, new THREE.ShaderMaterial({ ...ADD, depthTest: false, vertexShader: "attribute vec4 iA, iB; varying vec2 vP; varying float vG; void main() { vec3 d = iB.xyz, c = iA.xyz, s = normalize(cross(d, cameraPosition - c)); float w = iA.w; vP = position.xy; vG = iB.w; gl_Position = projectionMatrix * viewMatrix * vec4(c + d * position.y * 1.25 + s * position.x * w, 1.); }",
      fragmentShader: "varying vec2 vP; varying float vG; void main() { float x = abs(vP.x), y = abs(vP.y), e = pow(max(0., 1. - y * y), 1.5), core = exp(-x * x * 260. / (e * e + .02)), mid = exp(-x * x * 34. / (e + .05)), far = exp(-x * x * 5.) * (1. - x) * (1. - y); gl_FragColor = vec4((vec3(3.4, 3.0, 3.2) * core + vec3(1.9, .80, .85) * mid * .8 + vec3(.40, .20, 1.25) * far * .55) * e * vG, 1.); }" }));
    this.light.frustumCulled = false; this.light.visible = false; this.light.renderOrder = 22; this.light.name = "space-creases"; parent.add(this.light);
    const load = (file: string, wrap: THREE.Wrapping) => gameImages.loadAsync(base + file).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = wrap; t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 8; upload?.(t); return t; });
    this.loaded = Promise.all([load("world/night-sky/night-sky-storm.v1-try1.png", THREE.MirroredRepeatWrapping), load("star-ult/stills/star-galaxy-vortex.v1-try1.png", THREE.ClampToEdgeWrapping)]).then(([a, b]) => { this.u.uClouds!.value = a; this.u.uGalaxy!.value = b; });
  }
  begin() { this.n = this.m = 0; }
  /** `q` turns x across, y along the crease, z to whoever looks; `fold` 0 flat … 1 shut; `hot` light in the crease; `align` 1: its part of the picture lies where the others expect it. */
  pane(at: THREE.Vector3, q: THREE.Quaternion, w: number, h: number, seed: number, fold: number, lit: number, hot: number, align = .82) { if (this.n >= this.max || w < .02) return; const i = this.n++; this.at.setXYZW(i, at.x, at.y, at.z, fold); this.q.setXYZW(i, q.x, q.y, q.z, q.w); this.s.setXYZW(i, w, h, seed, align); this.how.setXY(i, lit, hot); }
  /** A slender leaf of the same matter, thin as a blade of grass: half as wide as `w`, as long as twice `h`. */
  leaf(at: THREE.Vector3, q: THREE.Quaternion, w: number, h: number, seed: number, fold: number, lit: number, hot: number) { if (this.n >= this.max || h < .04 || w < .006) return; const i = this.n++; this.at.setXYZW(i, at.x, at.y, at.z, fold); this.q.setXYZW(i, q.x, q.y, q.z, q.w); this.s.setXYZW(i, -w, h, seed, .2); this.how.setXY(i, lit, hot); }
  /** Light along `half` (half the length) round `at`. */
  crease(at: THREE.Vector3, half: THREE.Vector3, wide: number, gain: number) { if (this.m >= this.max || gain < .01) return; const i = this.m++; this.la.setXYZW(i, at.x, at.y, at.z, wide); this.lb.setXYZW(i, half.x, half.y, half.z, gain); }
  /** `mid`: the world point the picture is centred on; `court`: how bright the court is that shows through the cut edges. */
  sky(mid: THREE.Vector3, camera: THREE.PerspectiveCamera, court: number, turn: number, size: number, gain: number, rose = 1) { this.u.uRose!.value = rose; this.p.copy(mid).project(camera); (this.u.uMid!.value as THREE.Vector2).set(this.p.x, this.p.y); this.u.uAspect!.value = camera.aspect; this.u.uCourt!.value = court; this.u.uTurn!.value = turn; this.u.uGal!.value = size; this.u.uGain!.value = gain; }
  end() { for (const a of [this.at, this.q, this.s, this.how]) a.needsUpdate = true; for (const a of [this.la, this.lb]) a.needsUpdate = true; this.mesh.geometry.instanceCount = this.n; this.light.geometry.instanceCount = this.m; this.mesh.visible = this.n > 0; this.light.visible = this.m > 0; }
  hide() { this.mesh.visible = this.light.visible = false; }
}
