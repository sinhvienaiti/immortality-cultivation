// Source: captures/tu-tien/one-thought/r5-src/one-thought-ground.ts sha256 eb8315492da9 (25/12/2026, adapted to the game stage).
/** Nhat Niem r4 (owner 25/12, 16:45: "mặt đất gần như k bị gì mặc dù 1 đống gạch bay lên tung toé"): what flies up leaves a hole. While time stands the court is one floor of heavy stone slabs; the flying pieces of the
 * world are cut out of it, so every great piece leaves a hole of its own outline: walls of slab, sand and layered rock, light of the blade in the depth. Round the blade a stepped crater; outside it plates lifted, sunk and
 * tilted against each other; the eight cuts are clefts between them. Rubble lies where it falls. r5: it stays; then the rock rises, every plate settles back into its place, from the edges in, the crater last, and the joints fade. World metres; seconds since the burst. */
import * as THREE from "three";
import type { Tone } from "../light-skill-kit";
import { clamp, ease, hash, TAU } from "../light-skill-kit";
import { BURST, CUTS, DRAW, fromPicture, MARK, MEND, type P2, pieces, type Shard, slow, WAY } from "./one-thought-plan";
import { READ_BACK } from "../low-ink";
import type { Print } from "../earth/earth-ground";
import { rim } from "./one-thought-wreck";

type V = THREE.Vector2; const V2 = (x = 0, y = 0) => new THREE.Vector2(x, y), MX = MARK.x, MZ = MARK.z;
/** A piece of the floor; `g` tells of each side what it broke along: 0 a crack, 1 the edge of a flying piece, 2 one of the cuts, 3 the lip of a hole. */
interface Poly { p: V[]; g: number[] }
/** The broken ground at rest as a picture from above: R how open to the sky, G how far the blade's light reaches it. */
const MAP = { x: -31, z: -29, w: 62, d: 46, nx: 512, nz: 384 } as const;
interface Plate { p: V[]; c: V; dy: number; q: THREE.Quaternion; x0: number; x1: number; z0: number; z1: number }
const area = (p: V[]) => { let a = 0; p.forEach((v, i) => { const q = p[(i + 1) % p.length]!; a += v.x * q.y - q.x * v.y; }); return a / 2; };
const mid = (p: V[]) => { const a = area(p) * 6; if (Math.abs(a) < 1e-6) return p[0]!.clone(); let x = 0, y = 0; p.forEach((o, i) => { const q = p[(i + 1) % p.length]!, c = o.x * q.y - q.x * o.y; x += (o.x + q.x) * c; y += (o.y + q.y) * c; }); return V2(x / a, y / a); };
const far = (v: V) => Math.hypot(v.x - MX, v.y - MZ);
function split(c: Poly, o: V, d: V, open: number): [Poly, Poly] | null {
  const s = c.p.map((q) => (q.x - o.x) * d.y - (q.y - o.y) * d.x), out: [Poly, Poly] = [{ p: [], g: [] }, { p: [], g: [] }];
  c.p.forEach((a, i) => { const j = (i + 1) % c.p.length, sa = s[i]!, sb = s[j]!, l = out[sa >= 0 ? 0 : 1], r = out[sa >= 0 ? 1 : 0]; l.p.push(a); l.g.push(c.g[i]!); if (sa >= 0 !== sb >= 0) { const m = a.clone().lerp(c.p[j]!, sa / (sa - sb)); l.p.push(m); l.g.push(open); r.p.push(m.clone()); r.g.push(c.g[i]!); } });
  return out[0].p.length > 2 && out[1].p.length > 2 ? out : null;
}
/** Smooth noise -1…1 of a place; cracks wander by it, both sides of a crack alike. */
const wave = (x: number, y: number, s: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (m: number, n: number) => hash((i + m) * 12.9 + (j + n) * 78.2 + s * 3.3); return ((h(0, 0) * (1 - a) + h(1, 0) * a) * (1 - b) + (h(0, 1) * (1 - a) + h(1, 1) * a) * b) * 2 - 1; };
const wander = (q: V) => V2(q.x + 0.24 * wave(q.x * 0.8, q.y * 0.8, 1) + 0.10 * wave(q.x * 2.9, q.y * 2.9, 2), q.y + 0.24 * wave(q.x * 0.8, q.y * 0.8, 3) + 0.10 * wave(q.x * 2.9, q.y * 2.9, 4));
/** Radius of the crater in a direction (m). */
const CRATER = 4.4, craterAt = (x: number, z: number) => CRATER * rim(Math.atan2(z - MZ, x - MX));
const HERO = V2(0, 3), STONE = 1.75;
/** Where the court gives way round his standing stone: x, z, radius. */
const SUNK = [[-4.5, 1.9, 1.5], [3.9, 0.6, 1.35], [-1.2, 8.1, 1.7], [3.7, 7.2, 1.3], [-0.9, -2.2, 1.0], [-3.9, 6.2, 0.9]] as const;
/** Where the raw rock lies under the paving. */
function bedAt(x: number, z: number) { const r = Math.hypot(x - MX, z - MZ), R = craterAt(x, z), k = clamp(1 - r / (R * 1.05)); return -(1.12 + 0.34 * wave(x * 0.45, z * 0.45, 5) + 0.24 * wave(x * 1.7, z * 1.7, 6)) - 1.75 * k ** 0.7; }
const LID = 0.045;

const HEAD = /* glsl */ `
  attribute vec4 aP, aQ; attribute vec3 aK; uniform float uT, uMend; uniform vec2 uMark, uFeet; uniform vec3 uLocalEye; varying vec3 vL, vWp; varying vec3 vK; varying float vM;
  /* 1: as it was broken … 0: back in its place. The edges first, the crater last; each stone in its own time. */
  float broke(vec2 off, float own) { float a = (uMend - 1.15 * (1. - clamp(length(off) / 20., 0., 1.)) - .55 * own) / 1.05; a = clamp(a, 0., 1.); return 1. - a * a * (3. - 2. * a); }
  vec3 rot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  // Preserve depth between sunken layers while keeping the deepest one
  // just above the unmodified infinite field behind this local patch.
  vec4 lid(vec3 w) {
    w.y = mix(min(w.y, .012), w.y, smoothstep(.45, 1.75, length(w.xz-uFeet)));
    vec4 c = projectionMatrix * modelViewMatrix * vec4(w, 1.);
    if (w.y < ${LID}) {
      float z = -projectionMatrix[2][2] * c.w + projectionMatrix[3][2] * (uLocalEye.y - w.y) / (uLocalEye.y - ${LID});
      // Give the bed and every plate separate depth even at the end of MEND.
      // The eye is further from the field than it was on the lab stage.
      c.z = mix(z, c.z, .038 / (1. + max(0., -w.y)));
    }
    return c;
  }`;
/** A plate: struck, it jumps, falls back and comes to rest askew. When the court mends it settles back, and the rock rises under it. */
const PLATE = /* glsl */ `
  float t = uT - aP.w, k = 1. - exp(-max(0., t) * 13.), jolt = t > 0. ? exp(-t * 6.5) * sin(t * 27.) : 0.; vec2 off = (aK.y > .5 ? position.xz : aP.xy) - uMark; float calm = broke(off, aK.y > .5 ? .2 : aK.z);
  vec4 qq = normalize(mix(vec4(0., 0., 0., 1.), aQ, k * calm * (1. + .55 * jolt))); vec3 mid = vec3(aP.x, 0., aP.y); vec3 transformed = aK.y > .5 ? vec3(position.x, mix(-.012, position.y, calm), position.z) : mid + rot(qq, position - mid) + vec3(0., aP.z * k * calm + .34 * max(0., jolt) * (.4 + aK.z), 0.); vL = position; vK = aK; vWp = transformed; vM = 1. - calm;`;
/** Rubble: thrown, it falls, and lies till the court closes. */
const CHUNK = /* glsl */ `
  float s = aQ.w, size = aQ.z, F = .30 + .55 * fract(s * 7.3), a = aP.w - uT, up = max(a, 0.), sit = broke(aP.xz - uMark, s * .6), live = a < F && aP.w > 0. ? 1. : 0.; vec3 shape = position; { float w = atan(position.z, position.x); shape.xz *= .78 + .34 * sin(w * 2. + s * 40.) + .2 * sin(w * 3. + s * 90.); shape.x *= .7 + .8 * fract(s * 17.); shape.y *= .55 + .7 * fract(s * 5.1); }
  vec3 ax = normalize(vec3(fract(s * 13.) - .5, .25 * (fract(s * 31.) - .5), fract(s * 23.) - .5) + 1e-3); float th = (fract(s * 41.) < .25 ? 2.6 : .15 + .75 * fract(s * 3.7)) + up * (5. + 9. * s); vec3 l = shape * size + vec3(0., .45 * size, 0.), rr = l * cos(th) + cross(ax, l) * sin(th) + ax * dot(ax, l) * (1. - cos(th));
  vec3 transformed = vec3(aP.x - aQ.x * up, aP.y * sit + .34 * size - 1.5 * size * (1. - sit) + 12. * F * up - 12. * up * up, aP.z - aQ.y * up) + rr * live * smoothstep(0., .5, sit); vM = 0.; vL = vec3(aP.x + shape.x * size, shape.y * size, aP.z + shape.z * size); vK = vec3(.0, 0., s); vWp = transformed;`;
/** The paving of the court while time stands: heavy slabs in rows, each its own tone, worn at the edges. `wob`: noise; e: how far from the joint (m), the slab's own lean. */
export const SLAB = /* glsl */ `
  float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  vec3 slabStone(vec2 p, float grain, float wob, out vec2 o) { float H = 1.86, row = floor(p.y / H), fy = p.y - row * H, W = 2.5 + 1.5 * h11(row * 3.1 + 1.), x = p.x + h11(row * 7.7 + 2.) * W, col = floor(x / W), fx = x - col * W, e = min(min(fx, W - fx), min(fy, H - fy)) + (wob - .5) * .05, id = h11(col * 17.3 + row * 5.9), joint = smoothstep(.058, .018, e), worn = smoothstep(.20, .06, e) * (1. - joint);
    vec3 c = mix(vec3(.128, .131, .140), vec3(.196, .188, .174), id) * (.72 + .46 * fract(id * 9.)) * (.34 + .66 * grain); c *= 1. + .30 * worn; o = vec2(e, (id - .5) * fx); return mix(c, vec3(.026, .025, .026), joint * .80); }`;
const LOOK = /* glsl */ `
  uniform sampler2D uRock, uNoise, uBaked, uPrint; uniform mat4 uVP; uniform float uLow; uniform vec3 uLocalEye; uniform float uT, uMend, uFade, uHeat, uBlade, uReveal, uTime; uniform vec2 uMark; uniform vec3 uFrom; varying vec3 vL, vWp, vK; varying float vM; float gBump = 0., gSide = 0.;
${SLAB}
  vec3 bumped(vec3 n, vec3 p, float h) { vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - g); }`;
/** The stone: dressed slabs on top, their thickness, the sand they were laid in, then rock in layers. */
const STONE_LOOK = /* glsl */ `
  float away = length(vWp.xz - uMark), nA = texture2D(uNoise, vWp.xz * .11).r, nB = texture2D(uNoise, vWp.xz * .37 + .3).g, over = uFade > 0. ? uFade * 1.7 - .35 - (nA * .62 + nB * .38) : -1.;
  if (uFade > 0.) { /* the joints fade in broad soft patches: a cross-fade by grain */ float w = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (smoothstep(-.32, .32, over) > w * .998 + .001) discard; } if (uReveal < 90. && length(vWp.xz - vec2(${HERO.x.toFixed(1)}, ${HERO.y.toFixed(1)})) > uReveal) discard;
  float dep = -vL.y; vec3 an = abs(normalize(cross(dFdx(vL), dFdy(vL)))); vec2 q = an.y > .62 ? vL.xz : an.x > an.z ? vL.zy : vL.xy; bool bed = vK.y > .5; vec3 r1 = texture2D(uRock, q * .17).rgb, r2 = texture2D(uRock, q * .52 + .37).rgb; float grain = clamp((dot(r1, vec3(.18, .19, .18)) + dot(r2, vec3(.15))) / .062, .15, 2.4); vec2 e;
  vec3 stone = slabStone(vL.xz, grain, texture2D(uNoise, vL.xz * .6).r, e);
  vec4 projected = uVP * vec4(vL.x, 0., vL.z, 1.);
  vec2 st = projected.xy / projected.w;
  vec3 pic = max(vec3(0.), texture2D(uPrint, st * .5 + .5).rgb);
  ${READ_BACK}
  // The unbroken field continues beyond the crumbling lip, at any aspect.
  float edge = length((vWp.xz - vec2(0., -5.)) * vec2(.74, 1.)) + 2.2 * (nA - .5) + nB;
  float margin = smoothstep(14., 19., edge);
  if (margin > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
  float printed = (.34 + .66 * margin) * (1. - smoothstep(.94, 1., max(abs(st.x), abs(st.y))));
  // The game's neutral grade gives the stone less light than the lab.
  // Raise just the dressed face, never the rock or light inside a crack.
  float moonlight = 1. - smoothstep(.0, .45, uT);
  stone = mix(stone * (1.24 + .52 * moonlight), pic * (1. + .58 * moonlight), printed);
  gBump = .05 * smoothstep(.025, .095, e.x) + .020 * grain + .03 * e.y;
  vec3 body = vec3(.200, .190, .176) * (.40 + .60 * grain), lay = vec3(.085, .080, .080) * grain; { float y = dep + .55 * (texture2D(uNoise, q * .16).r - .5) + .20 * (nB - .5), band = texture2D(uNoise, vec2(.13, y * .55)).r; lay = mix(vec3(.058, .058, .062), vec3(.106, .103, .100), smoothstep(.34, .68, band)) * (.30 + .75 * grain); }
  float sand = smoothstep(.36, .40, dep) * smoothstep(.52, .47, dep), below = smoothstep(.45, .50, dep), side = smoothstep(.035, .06, dep); if (bed) { /* as it rises it is dressed stone again, in patches */ float whole = smoothstep(.62, .92, vM + (nB - .5) * .5 + (nA - .5) * .3) * step(.001, vM); stone = mix(lay * (.55 + .9 * nB), stone, whole); gBump = mix(.10 * grain, gBump, whole); side *= 1. - whole; } else { stone = mix(stone, mix(mix(body, vec3(.150, .140, .126), sand), lay, below), side); gBump = mix(gBump, .06 * grain, side); } gSide = bed ? 1. : side;
  float soot = uT > 0. ? .42 * smoothstep(9., 2.5, away) * smoothstep(.35, .65, nB + .15) + .30 * smoothstep(.55, .75, nA) * smoothstep(20., 9., away) : 0.; stone *= 1. - soot * (1. - side); vec3 wn = normalize(cross(dFdx(vWp), dFdy(vWp))); if (dot(wn, uLocalEye - vWp) < 0.) wn = -wn; float rest = smoothstep(.12, .5, uT) * (1. - smoothstep(1.2, 2.6, uMend)); vec2 bk = texture2D(uBaked, (vWp.xz + wn.xz * .24 - vec2(-31.0, -29.0)) / vec2(62.0, 46.0)).rg; bk = mix(vec2(1.), bk, rest); stone *= (.10 + .90 * bk.r) * mix(1., .36, smoothstep(.25, 1.7, bed ? -vWp.y : max(dep * side, -vWp.y)));
  diffuseColor.rgb = stone;`;
/** The light in the depth, and that of the blade on every face turned to it. */
const STONE_GLOW = /* glsl */ `
  { vec3 to = uFrom - vWp; float d2 = dot(to, to), l = max(0., dot(wn, to) / sqrt(d2)); totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .80, .50) * uBlade * l * bk.g * 95. / (95. + d2) * smoothstep(0., 34., d2);
    float under = (bed ? smoothstep(.80, 2.15, -vWp.y) : smoothstep(.70, 1.65, -vWp.y)) * step(.001, uT), v1 = texture2D(uNoise, vWp.xz * .043 + vec2(0., -uTime * .012)).r, hot = uHeat * vK.x * under * (.62 + .5 * smoothstep(.36, .64, v1)); hot *= smoothstep(.0, .45, hot); totalEmissiveRadiance += mix(vec3(.62, .47, .27), vec3(2.35, 2.0, 1.32), clamp(hot * 1.05, 0., 1.)) * hot * (.18 + .72 * clamp(grain, 0., 1.6)); }`;

const inside = (e: Plate, x: number, z: number) => { let s = false; for (let i = 0, j = e.p.length - 1; i < e.p.length; j = i++) { const a = e.p[i]!, b = e.p[j]!; if (a.y > z !== b.y > z && x < ((b.x - a.x) * (z - a.y)) / (b.y - a.y) + a.x) s = !s; } return s; };
export interface Fracture {
  geometry: THREE.BufferGeometry;
  plates: Plate[];
  holes: { x: number; z: number; r: number }[];
}
export class Ground {
  readonly baked: Promise<void>;
  private readonly u; private readonly whole: THREE.Mesh; private readonly broken: THREE.Mesh; readonly rubble: THREE.Mesh<THREE.InstancedBufferGeometry>; private readonly plates: Plate[]; readonly feet = new THREE.Vector2(0, 3); private readonly iA: THREE.InstancedBufferAttribute; private readonly iB: THREE.InstancedBufferAttribute; private next = THROWN; private readonly look: THREE.MeshStandardMaterial[] = [];
  /** Holes: their middle and half width (m). */ readonly holes: Fracture["holes"];
  constructor(parent: THREE.Object3D, t: Tone, rock: THREE.IUniform, fracture: Fracture, print: Print, eye: THREE.Vector3, low: THREE.IUniform) {
    this.plates = fracture.plates; this.holes = fracture.holes;
    const from = MARK.clone().addScaledVector(WAY, -5.2); from.y += 1.1; this.u = { uPrint: print.map, uVP: print.vp, uLocalEye: { value: eye }, uFeet: { value: this.feet }, uLow: low, uBaked: { value: null as THREE.Texture | null }, uT: { value: -1 }, uMend: { value: -1 }, uFade: { value: 0 }, uHeat: { value: 0 }, uBlade: { value: 0 }, uReveal: { value: 0 }, uRock: rock, uNoise: t.grain, uTime: t.time, uMark: { value: V2(MX, MZ) }, uFrom: { value: from } };
    const add = (g: THREE.BufferGeometry, body: string, name: string) => { const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, flatShading: true, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.u); s.vertexShader = HEAD + "\n" + s.vertexShader.replace("#include <begin_vertex>", body).replace("#include <project_vertex>", "vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.); gl_Position = lid(transformed);");
      s.fragmentShader = LOOK + "\n" + s.fragmentShader.replace("#include <map_fragment>", STONE_LOOK).replace("#include <normal_fragment_maps>", "normal = bumped(normal, -vViewPosition, gBump * mix(1., .8, gSide));").replace("#include <emissivemap_fragment>", STONE_GLOW); }; m.customProgramCacheKey = () => "one-thought-ground-" + name; const o = new THREE.Mesh(g, m); o.name = "one-thought-" + name; o.frustumCulled = o.visible = false; o.receiveShadow = true; o.renderOrder = -5; parent.add(o); this.look.push(m); return o; };
    { const g = new THREE.BufferGeometry(), x = [-36, 36], z = [-36, 17]; g.setAttribute("position", new THREE.Float32BufferAttribute([x[0]!, 0, z[0]!, x[0]!, 0, z[1]!, x[1]!, 0, z[0]!, x[1]!, 0, z[1]!], 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setAttribute("aP", new THREE.Float32BufferAttribute(new Array(16).fill(0), 4)); g.setAttribute("aQ", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], 4)); g.setAttribute("aK", new THREE.Float32BufferAttribute(new Array(12).fill(0), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); this.whole = add(g, PLATE, "floor"); }
    this.broken = add(fracture.geometry, PLATE, "broken");
    { const g = new THREE.InstancedBufferGeometry(), p: number[] = [0, 0, 0], ix: number[] = [], N = 7; for (const [r, y] of [[0.86, 0], [1, -0.07], [0.94, -0.5], [0.62, -0.92]] as const) for (let i = 0; i < N; i++) { const w = (i / N) * TAU; p.push(Math.cos(w) * r, y, Math.sin(w) * r); } for (let i = 0; i < N; i++) { const j = (i + 1) % N; ix.push(0, 1 + j, 1 + i); for (let k = 0; k < 3; k++) { const a = 1 + k * N + i, b = 1 + k * N + j; ix.push(a, b, a + N, b, b + N, a + N); } if (i > 0 && i < N - 1) ix.push(1 + 3 * N, 1 + 3 * N + i, 1 + 3 * N + i + 1); }
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("aK", new THREE.Float32BufferAttribute(new Array(p.length).fill(0), 3)); g.setIndex(ix); this.iA = new THREE.InstancedBufferAttribute(new Float32Array(RUBBLE * 4), 4).setUsage(THREE.DynamicDrawUsage); this.iB = new THREE.InstancedBufferAttribute(new Float32Array(RUBBLE * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute("aP", this.iA); g.setAttribute("aQ", this.iB); g.instanceCount = RUBBLE; this.rubble = add(g, CHUNK, "rubble") as unknown as THREE.Mesh<THREE.InstancedBufferGeometry>; this.throwOut(); this.baked = this.bake(from).then(map => { this.u.uBaked.value = map; }); }
  }
  /** Breaks the floor along the very pieces that fly up. */
  static *shatter(hero: P2): Generator<void, Fracture> {
    const holes: Fracture["holes"] = [], plates: Plate[] = [];
    let seed = 1; const R = () => hash(seed++ * 1.618 + 11), { cells, shards } = pieces(hero), put: { c: Poly; hero: boolean; cell: number; hole: number }[] = [], q = new THREE.Vector3(), ground = (s: Shard): Poly => { const p = s.p.map((v) => { fromPicture(v[0], v[1], 0, q); return V2(q.x, q.z); }), g = s.open.map((o) => (o ? 2 : 1)); if (area(p) < 0) { p.reverse(); const h = g.slice(0, -1).reverse(); h.push(g[g.length - 1]!); return { p, g: h }; } return { p, g }; };
    const breakUp = (c: Poly, want: (r: number) => number): Poly[] => { const out: Poly[] = [], todo = [c]; while (todo.length) { const e = todo.pop()!, m = mid(e.p), r = far(m); if (Math.abs(area(e.p)) < want(r) * (0.35 + 2.3 * R() ** 2) || out.length > 120) { out.push(e); continue; } let L = 0; const d = V2(1, 0), t = V2(); for (let i = 0; i < e.p.length; i++) for (let j = i + 1; j < e.p.length; j++) { const l = e.p[i]!.distanceTo(e.p[j]!); if (l > L) { L = l; d.subVectors(e.p[j]!, e.p[i]!).divideScalar(l); } }
      if (r < 9) { const ray = V2(m.x - MX, m.y - MZ).normalize(), ring = V2(-ray.y, ray.x), wide = (a: V) => { let lo = 1e9, hi = -1e9; for (const v of e.p) { const k = v.dot(a); lo = Math.min(lo, k); hi = Math.max(hi, k); } return hi - lo; }; t.copy(wide(ray) > wide(ring) * 0.85 ? ring : ray).rotateAround(V2(), 0.5 * (R() - 0.5)); } else t.set(-d.y, d.x).rotateAround(V2(), 0.9 * (R() - 0.5)); const two = split(e, m.addScaledVector(d, L * 0.24 * (R() - 0.5)), t, 0); if (two) todo.push(...two); else out.push(e); } return out; };
    const want = (r: number) => (r < 5 ? 0.45 + 0.24 * r : r < 14 ? 1.7 + 0.24 * (r - 5) : 3.9 + 0.9 * (r - 14)), held = new Set(shards.filter((s) => s.size > 0).sort((a, b) => b.size - a.size).slice(0, 40));
    for (const s of shards) { const c = ground(s), m = mid(c.p), r = far(m), own = cells[s.cell]!.hero; if (!own && (s.c[0] < -170 || s.c[0] > 2090 || s.c[1] < -130 || s.c[1] > 1210)) { put.push({ c, hero: false, cell: s.cell, hole: 0 }); continue; }
      if (own) { let rest: Poly = c; for (let i = 0; i < 6; i++) { const w = (i / 6) * TAU + 0.35, o = V2(HERO.x + Math.cos(w) * STONE, HERO.y + Math.sin(w) * STONE), two = split(rest, o, V2(-Math.sin(w), Math.cos(w)), 0); if (!two) continue; const inside = area(two[0].p) && two[0].p.every((v) => (v.x - o.x) * Math.cos(w) + (v.y - o.y) * Math.sin(w) < 1e-3) ? 0 : 1; rest = two[inside]; for (const e of breakUp(two[1 - inside as 0 | 1], (d) => want(d) * 0.9)) put.push({ c: e, hero: true, cell: s.cell, hole: 0 }); } put.push({ c: rest, hero: true, cell: -1, hole: 0 }); continue; }
      const roll = hash(s.c[0] * 0.37 + s.c[1] * 0.11), hole = r > 5.6 && (held.has(s) ? r < 19 || roll < 0.7 : s.size > 118 && r < 13 && roll < 0.42);
      if (!hole) { for (const e of breakUp(c, want)) put.push({ c: e, hero: false, cell: s.cell, hole: 0 }); continue; }
      const inner = c.p.map((v, i) => v.clone().lerp(m, 0.17 + 0.13 * hash(i * 3.1 + s.c[0]))); holes.push({ x: m.x, z: m.y, r: Math.sqrt(Math.abs(area(inner)) / Math.PI) });
      c.p.forEach((a, i) => { const j = (i + 1) % c.p.length; for (const e of breakUp({ p: [a, c.p[j]!, inner[j]!, inner[i]!], g: [c.g[i]!, 0, 3, 0] }, (d) => Math.min(2.6, 1.0 + 0.09 * d))) { if (R() < 0.10) continue; put.push({ c: e, hero: false, cell: s.cell, hole: 1 }); } });
    }
    const P: number[] = [], A: number[] = [], Q: number[] = [], K: number[] = [], ix: number[] = [], quat = new THREE.Quaternion(), ax = new THREE.Vector3();
    for (let i = 0; i < put.length; i++) {
      if (i % 32 === 0) yield;
      Ground.plate(plates, put[i]!, R, P, A, Q, K, ix, quat, ax);
    }
    { // the raw rock below, in facets; the light lies along the cuts, round the blade and in the holes
      const x0 = -30, z0 = -28, S = 0.62, nx = 98, nz = 68, first = P.length / 3, cuts = CUTS.map((c) => [fromPicture(...c.a, 0).clone(), fromPicture(...c.b, 0).clone(), c.force] as const); for (let j = 0; j <= nz; j++) {
        if (j % 8 === 0) yield;
        for (let i = 0; i <= nx; i++) { const x = x0 + (i + 0.7 * (hash(i * 3.7 + j * 9.1) - 0.5)) * S, z = z0 + (j + 0.7 * (hash(i * 5.3 + j * 2.9 + 7) - 0.5)) * S, r = Math.hypot(x - MX, z - MZ); let glow = 0.95 * Math.exp(-((r / 3.5) ** 2)), low = 0; for (const [a, b, f] of cuts) { const dx = b.x - a.x, dz = b.z - a.z, k = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - a.x - dx * k, z - a.z - dz * k); low = Math.max(low, Math.exp(-((d / 0.75) ** 2))); glow = Math.max(glow, (0.86 + 0.34 * f) * Math.exp(-((d / 0.75) ** 2))); } for (const [hx, hz, w] of SUNK) glow = Math.max(glow, 0.45 * Math.exp(-(((x - hx) ** 2 + (z - hz) ** 2) / (w * w)))); for (const h of holes) glow = Math.max(glow, 0.40 * Math.exp(-(((x - h.x) ** 2 + (z - h.z) ** 2) / (0.30 * h.r * h.r)))); P.push(x, bedAt(x, z) - 0.6 * low * clamp(r / 6) + 0.22 * (hash(i * 7.7 + j * 1.3) - 0.5), z); A.push(x, z, 0, 0); Q.push(0, 0, 0, 1); K.push(glow, 1, 0.5); if (i < nx && j < nz) { const k = first + j * (nx + 1) + i; ix.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); } }
      }
    }
    yield;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aP", new THREE.Float32BufferAttribute(A, 4)); g.setAttribute("aQ", new THREE.Float32BufferAttribute(Q, 4)); g.setAttribute("aK", new THREE.Float32BufferAttribute(K, 3)); g.setIndex(ix); return { geometry: g, plates, holes };
  }
  /** One plate: how it comes to lie, and its body: slab, sand, rock. */
  private static plate(plates: Plate[], e: { c: Poly; hero: boolean; cell: number; hole: number }, R: () => number, P: number[], A: number[], Q: number[], K: number[], ix: number[], quat: THREE.Quaternion, ax: THREE.Vector3) {
    const c = mid(e.c.p), r = far(c), Rc = craterAt(c.x, c.y), out = V2(c.x - MX, c.y - MZ).divideScalar(r || 1), hd = c.distanceTo(HERO), a = e.cell < 0 ? 0 : e.hero ? 0.30 + 0.70 * clamp((hd - 1.8) / 3) : 1, near = e.hero ? clamp(1.5 - hd / 9) : 0, fade = Math.max(0.12, clamp(1.62 - r / 21)), seed = R(), size = Math.sqrt(Math.abs(area(e.c.p))); let dy = 0, tilt = 0; const lean = V2(); // lean: the way its top looks over
    if (r < Rc) { const k = 1 - r / Rc; if (r < 1.25 || R() < 0.13) return; /* three steps down to the blade */ dy = -(k < 0.24 ? 0.42 : k < 0.52 ? 1.08 : 1.78) - 0.34 * (seed - 0.5); tilt = 0.10 + 0.36 * R(); lean.copy(out).multiplyScalar(-1); }
    else if (r < Rc + 2.4) { dy = 0.34 + 0.52 * seed; tilt = 0.16 + 0.26 * R(); lean.copy(out); }
    else { if (e.hero && SUNK.some(([x, z, w]) => Math.hypot(c.x - x, c.y - z) < w)) return; if (r > Rc + 3 && r < 15 && !e.hole && a > 0.6 && R() < 0.10) return; const step = 0.86 * (hash(e.cell * 4.3 + 2) - 0.48); let cx = 0, cz = 0, n = 0; e.c.p.forEach((v, i) => { if (e.c.g[i] !== 2) return; const w = e.c.p[(i + 1) % e.c.p.length]!; cx += (v.x + w.x) / 2 - c.x; cz += (v.y + w.y) / 2 - c.y; n++; });
      if (e.hole) { dy = step - 0.30 * R(); tilt = 0.06 + 0.34 * R() * R(); const i = e.c.g.indexOf(3); if (i >= 0) { const v = e.c.p[i]!, w = e.c.p[(i + 1) % e.c.p.length]!; lean.set((v.x + w.x) / 2 - c.x, (v.y + w.y) / 2 - c.y).normalize(); } else lean.set(R() - 0.5, R() - 0.5).normalize(); }
      else if (n && R() < 0.62) { dy = step + 0.10 + 0.42 * R(); tilt = 0.07 + 0.20 * R(); lean.set(-cx, -cz).normalize(); } else { dy = step + 0.72 * (R() - 0.6); tilt = 0.04 + 0.26 * R() ** 1.6; lean.set(R() - 0.5, R() - 0.5).normalize(); } }
    if (near && e.cell >= 0 && r > Rc + 2.4) { dy += 0.42 * near * (R() - 0.5); tilt += 0.16 * near * R(); } dy *= fade * a; tilt *= Math.min(1, 2.6 / size) * a * (0.25 + 0.75 * fade); quat.setFromAxisAngle(ax.set(lean.y, 0, -lean.x).normalize(), lean.lengthSq() ? tilt : 0); if (a > 0.5) quat.multiply(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, 0.07 * (R() - 0.5) * a * fade));
    // The outline, wandering, drawn in along each side by its gap.
    const n = e.c.p.length, pts: { q: V; o: V; g: number }[] = [], step = r < 15 ? 0.55 : 1.05, inn = e.c.p.map((v, i) => { const w = e.c.p[(i + 1) % n]!; const d = V2(-(w.y - v.y), w.x - v.x).normalize(); return d.dot(V2(c.x - v.x, c.y - v.y)) < 0 ? d.negate() : d; });
    const gap = (g: number, q: V) => { const u = wave(q.x * 0.33 + 9, q.y * 0.33, 8); return (g === 2 ? (0.40 + 0.22 * u) * (0.40 + 0.80 * fade) : g === 1 ? 0.10 + 0.09 * u : g === 3 ? 0.02 : 0.012 + 0.20 * fade * Math.max(0, wave(q.x * 0.42 + 30, q.y * 0.42, 12)) ** 1.3) * (e.cell < 0 ? 0.6 : 1); };
    e.c.p.forEach((v, i) => { const w = e.c.p[(i + 1) % n]!, l = v.distanceTo(w), m = Math.max(1, Math.round(l / step)), h = (i + n - 1) % n; for (let j = 0; j < m; j++) { const s = v.clone().lerp(w, j / m), q = wander(s), o = inn[i]!.clone().multiplyScalar(gap(e.c.g[i]!, s)); if (j === 0) o.addScaledVector(inn[h]!, gap(e.c.g[h]!, s)); pts.push({ q, o, g: j === 0 ? Math.max(e.c.g[i]!, e.c.g[h]!) : e.c.g[i]! }); } });
    const N = pts.length, first = P.length / 3, delay = r / 100 + 0.02 * seed, thick = 0.36 + 0.06 * seed, deep = r < Rc ? 0.75 + 0.3 * seed : 1.55, put = (x: number, y: number, z: number, glow: number) => { P.push(x, y, z); A.push(c.x, c.y, dy, delay); Q.push(quat.x, quat.y, quat.z, quat.w); K.push(glow, 0, seed); };
    put(c.x, 0, c.y, 0); const ring: V[] = pts.map(({ q, o }) => q.clone().add(o)); if (Math.sign(area(ring)) !== Math.sign(area(e.c.p)) || Math.abs(area(ring)) < 0.03) { P.length -= 3; A.length -= 4; Q.length -= 4; K.length -= 3; return; }
    const B = Math.min(0.07, 0.1 * size); for (const [y, k, rough] of [[0, B, 0], [-0.055, 0, 0], [-thick, 0.03, 0.03], [-0.5, 0.09, 0.05], [-0.98, -0.02, 0.16], [-deep, -0.16, 0.22]] as const) ring.forEach((v, i) => { const back = V2(c.x - v.x, c.y - v.y), l = back.length() || 1, g = pts[i]!.g, s = hash(v.x * 5.1 + v.y * 8.3 + y * 7), m = Math.min(l * 0.6, k + rough * (s - 0.5) * 2 * (g === 2 ? 0.7 : 1)); back.multiplyScalar(m / l); put(v.x + back.x, y - (y < -0.6 ? 0.12 * (s - 0.5) : 0), v.y + back.y, g === 2 ? 1.15 : g === 3 ? 0.42 : r < Rc + 1.5 ? 0.9 : 0.35); });
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; ix.push(first, first + 1 + j, first + 1 + i); for (let k = 0; k < 5; k++) { const p = first + 1 + k * N; ix.push(p + i, p + j, p + N + i, p + j, p + N + j, p + N + i); } }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const v of ring) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.y); z1 = Math.max(z1, v.y); } plates.push({ p: ring, c, dy, q: quat.clone(), x0, x1, z0, z1 });
  }
  /** How high the broken ground lies at a place. */
  private readonly n = new THREE.Vector3();
  high(x: number, z: number) { for (const e of this.plates) { if (x >= e.x0 && x <= e.x1 && z >= e.z0 && z <= e.z1 && inside(e, x, z)) return this.top(e, x, z); } return bedAt(x, z); }
  private async bake(from: THREE.Vector3) {
    // Leave the constructor's frame before rasterising the 512 × 384 height field.
    // A timer also runs when rAF is suspended. The film waits for the last row.
    const resume = () => new Promise<void>(resolve => setTimeout(resolve, 0));
    await resume();
    const { nx, nz } = MAP, sx = MAP.w / nx, sz = MAP.d / nz, H = new Float32Array(nx * nz), data = new Uint8Array(nx * nz * 4), at = (x: number, z: number) => H[Math.max(0, Math.min(nz - 1, Math.floor((z - MAP.z) / sz))) * nx + Math.max(0, Math.min(nx - 1, Math.floor((x - MAP.x) / sx)))]!;
    for (let j = 0; j < nz; j++) {
      if (j && j % 32 === 0) await resume();
      for (let i = 0; i < nx; i++) H[j * nx + i] = bedAt(MAP.x + (i + 0.5) * sx, MAP.z + (j + 0.5) * sz);
    }
    await resume();
    for (const e of this.plates) for (let j = Math.max(0, Math.floor((e.z0 - MAP.z) / sz)); j < nz; j++) { const z = MAP.z + (j + 0.5) * sz; if (z > e.z1) break; for (let i = Math.max(0, Math.floor((e.x0 - MAP.x) / sx)); i < nx; i++) { const x = MAP.x + (i + 0.5) * sx; if (x > e.x1) break; if (inside(e, x, z)) H[j * nx + i] = this.top(e, x, z); } }
    const lie = H.slice(); for (let n = 0; n < THROWN; n++) { const x = this.iA.getX(n), z = this.iA.getZ(n), r = this.iB.getZ(n) * 0.85, y = this.iA.getY(n); if (r < 0.2) continue; for (let j = Math.floor((z - r - MAP.z) / sz); j <= (z + r - MAP.z) / sz; j++) for (let i = Math.floor((x - r - MAP.x) / sx); i <= (x + r - MAP.x) / sx; i++) if (i >= 0 && j >= 0 && i < nx && j < nz && Math.hypot(MAP.x + (i + 0.5) * sx - x, MAP.z + (j + 0.5) * sz - z) < r) H[j * nx + i] = Math.max(H[j * nx + i]!, y + r * 0.8); }
    const offsets = Array.from({ length: 24 }, (_, k) => {
      const w = k * 2.39996, l = 0.22 + 0.085 * k;
      return { dx: Math.cos(w) * l, dz: Math.sin(w) * l, l };
    });
    for (let j = 0; j < nz; j++) {
      if (j % 16 === 0) await resume();
      for (let i = 0; i < nx; i++) {
        const x = MAP.x + (i + 0.5) * sx, z = MAP.z + (j + 0.5) * sz;
        const h = lie[j * nx + i]! + 0.03, dx = from.x - x, dz = from.z - z, d = Math.hypot(dx, dz) || 1;
        let dark = 0;
        for (let t = 0.2; t < Math.min(d, 9); t *= 1.14) {
          const y = h + ((from.y - h) * t) / d, over = at(x + (dx / d) * t, z + (dz / d) * t) - y;
          if (over > 0) dark = Math.max(dark, clamp(over / (0.05 + 0.07 * t)));
          if (dark >= 1) break;
        }
        let shut = 0;
        for (const o of offsets) {
          const over = at(x + o.dx, z + o.dz) - h;
          shut += clamp((over / o.l) * 0.85);
        }
        const n = (j * nx + i) * 4;
        data[n] = 255 * clamp(1 - shut / 15) ** 1.25;
        data[n + 1] = 255 * (1 - dark);
        data[n + 3] = 255;
      }
    }
    const t = new THREE.DataTexture(data, nx, nz, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }
  private top(e: Plate, x: number, z: number) { const n = this.n.set(0, 1, 0).applyQuaternion(e.q); return e.dy - (n.x * (x - e.c.x) + n.z * (z - e.c.y)) / Math.max(0.5, n.y); }
  /** The rubble of the burst: out of the crater and out of the holes; it thins out towards the edges. */
  private throwOut() {
    for (let i = 0; i < RUBBLE; i++) this.iA.setXYZW(i, 0, 0, 0, -1); for (let i = 0; i < THROWN; i++) { const h = (k: number) => hash(i * 5.7 + k * 1.93 + 500), w = h(0) * TAU, hole = i % 5 < 2 ? this.holes[Math.floor(h(1) * this.holes.length)] : undefined; let r = CRATER * 0.5 + 19 * h(2) ** 1.5, x = MX + Math.cos(w) * r, z = MZ + Math.sin(w) * r; if (hole) { const l = hole.r * (0.2 + 1.3 * h(3)); x = hole.x + Math.cos(w) * l; z = hole.z + Math.sin(w) * l; } if (Math.hypot(x - HERO.x, z - HERO.y) < 2.4) { x += 4; z += 1; } r = Math.hypot(x - MX, z - MZ) || 1; const F = 0.3 + 0.55 * ((h(9) * 7.3) % 1), v = Math.min(13, (r * 0.7) / F); this.set(i, x, z, r / 100 + F, ((x - MX) / r) * v, ((z - MZ) / r) * v, (0.13 + 0.66 * h(5) ** 2.3) * (r < 15 ? 1 : 0.7), h(9)); }
  }
  private set(i: number, x: number, z: number, at: number, vx: number, vz: number, size: number, seed: number) { this.iA.setXYZW(i, x, this.high(x, z), z, at); this.iB.setXYZW(i, vx, vz, size, seed); }
  /** A flying slab has come down here at tick `f`: it goes to pieces, and the pieces stay. */
  fell(f: number, x: number, z: number, r: number, seed: number) { const n = Math.round(6 + 4 * Math.min(2, r)), t = (f - BURST) / 60; for (let j = 0; j < n; j++) { const h = (k: number) => hash(seed * 91 + j * 6.1 + k * 2.3), w = h(0) * TAU, l = r * (0.25 + 0.95 * h(1)), s = h(9), F = 0.3 + 0.55 * ((s * 7.3) % 1), px = x + Math.cos(w) * l, pz = z + Math.sin(w) * l; if (Math.hypot(px - HERO.x, pz - HERO.y) < 2.2) continue; this.set(this.next, px, pz, t + F * 0.55, (Math.cos(w) * l) / F, (Math.sin(w) * l) / F, 0.24 + 0.85 * h(5) ** 1.8, s); this.next = this.next + 1 < RUBBLE ? this.next + 1 : THROWN; } this.iA.needsUpdate = this.iB.needsUpdate = true; }
  start() {
    this.next = THROWN; for (let i = THROWN; i < RUBBLE; i++) this.iA.setXYZW(i, 0, 0, 0, -1); this.iA.needsUpdate = true;
  }
  update(f: number, blade: number) {
    const o = f - BURST, u = this.u, shut = (f - FADE) / 96; u.uT.value = o / 60; u.uMend.value = (f - MEND) / 60; u.uFade.value = clamp(shut); u.uReveal.value = o > 0 ? 99 : f < DRAW ? 0 : 5 + (f - DRAW) * 6.5; u.uHeat.value = o < 0 ? 0 : (0.98 + 0.3 * Math.exp(-o / 12)) * Math.exp(-Math.max(0, slow(o, 26) - 20) / 52) * (1 - 0.8 * ease((f - MEND) / 60)); u.uBlade.value = blade;
    this.whole.visible = f >= DRAW && o <= 0; this.broken.visible = this.rubble.visible = o > 0;
  }
  hide() { this.whole.visible = this.broken.visible = this.rubble.visible = false; }
}
/** Pieces of rubble; those of the burst. */
const RUBBLE = 900, THROWN = 330;
/** The tick on which the joints of the mended court begin to fade. */
const FADE = MEND + 156;

/** Stone dust, rolling low: over every slab that comes down, and in a bank along the closing front. */
const BANK = 96, PUFFS = 56;
export class Rolling {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly u; private readonly iA: THREE.InstancedBufferAttribute; private next = 0;
  constructor(parent: THREE.Object3D, t: Tone) {
    const g = new THREE.InstancedBufferGeometry(), a = new Float32Array((BANK + PUFFS) * 4); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
    for (let i = 0; i < BANK; i++) { const h = (k: number) => hash(i * 3.3 + k * 1.71 + 900), w = ((i * 0.618034) % 1) * TAU; a.set([Math.cos(w), Math.sin(w), -1.2 + 5.2 * h(1), h(2)], i * 4); } this.iA = new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute("iA", this.iA); g.setAttribute("iK", new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: BANK + PUFFS }, (_, i) => (i < BANK ? 0 : 1))), 1)); g.instanceCount = BANK + PUFFS;
    this.u = { uNoise: t.grain, uT: { value: 0 }, uClose: { value: -1 }, uDay: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: /* glsl */ `attribute vec4 iA; attribute float iK; uniform float uT, uClose; varying vec2 vP; varying float vS, vA, vT, vW;
      void main() { float s = iA.w, a, size; vec3 c; vP = position.xy; vS = s; vW = 1. - iK; if (iK < .5) { a = uClose > 0. ? smoothstep(0., 4., uClose) * smoothstep(42., 30., uClose) : 0.; float r = max(.5, uClose + iA.z); size = (1.5 + 2.5 * s) * (.55 + .45 * smoothstep(0., 9., uClose)); c = vec3(${MX.toFixed(3)} + iA.x * r, size * .34, ${MZ.toFixed(3)} + iA.y * r); vT = uClose * .10; vA = 1. - a; }
        else { float t = uT - iA.z, life = 1.0 + .6 * s; a = t > 0. && iA.z > 0. && t < life ? 1. : 0.; vA = t / life; size = (1.3 + 2.1 * s) * (.45 + 1.0 * (1. - exp(-t * 5.))); c = vec3(iA.x, size * .35 + .5 * t, iA.y); vT = t; }
        if (a <= .001) { gl_Position = vec4(2., 2., 2., 1.); return; } vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); gl_Position = projectionMatrix * viewMatrix * vec4(c + (R * vP.x * 1.35 + U * vP.y * .95) * size, 1.); }`, fragmentShader: /* glsl */ `uniform sampler2D uNoise; uniform float uDay; varying vec2 vP; varying float vS, vA, vT, vW;
      float den(vec2 p) { vec2 w = texture2D(uNoise, p * .11 + vS * 5. - vec2(0., vT * .06)).rg - .5; vec2 q = p + w * .55; return (1. - dot(p, p)) * 1.15 + (texture2D(uNoise, q * .14 + vS * 7. - vec2(0., vT * .10)).r - .5) * 1.7 + (texture2D(uNoise, q * .32 + vS * 3. - vec2(0., vT * .17)).g - .5) * .6 - .36; }
      void main() { float gone = smoothstep(.12, 1., vA), d = den(vP) - .95 * gone; if (d < .01) discard; vec2 g = vec2(den(vP + vec2(.10, 0.)) - d - .95 * gone, den(vP + vec2(0., .10)) - d - .95 * gone) / .10; vec3 n = normalize(vec3(-g * .7, 1.)); float key = pow(max(0., .42 + .58 * dot(n, normalize(vec3(-.56, .70, .45)))), 1.6), low = smoothstep(.35, -.75, vP.y) * vW;
        gl_FragColor = vec4(mix(vec3(.050, .048, .050), vec3(.62, .57, .50), key) * uDay + vec3(1.0, .84, .56) * low * .40, smoothstep(0., .42, d) * mix(.78, .66, vW)); }` }));
    this.mesh.name = "one-thought-rolling"; this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = 4; parent.add(this.mesh);
  }
  start() { this.next = 0; for (let i = BANK; i < BANK + PUFFS; i++) this.iA.setXYZW(i, 0, 0, -1, 0); this.iA.needsUpdate = true; }
  puff(f: number, x: number, z: number, seed: number) { this.iA.setXYZW(BANK + this.next, x, z, (f - BURST) / 60, seed); this.next = (this.next + 1) % PUFFS; this.iA.needsUpdate = true; }
  update(f: number, day: number, close: number) { this.u.uT.value = (f - BURST) / 60; this.u.uClose.value = close; this.u.uDay.value = day; this.mesh.visible = f > BURST; }
  hide() { this.mesh.visible = false; }
}
