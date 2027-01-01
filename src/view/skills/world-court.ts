import { ownedElsewhere } from "../match-resources";
/**
 * One court for every skill in which the world takes part (24/12/2026, docs/games/tu-tien/skills/WORLD_COURT.md). The ground is the game's own:
 * uneven slabs cut from it, wearing its maps in their right places, so a lifted slab leaves the very hole it came from. Plants and foes move in
 * the picture only (world-touch.ts). World metres.
 *
 *   burst(at, radius, strength)   a ring runs out: slabs hop and tilt, plants and foes are blown back (1 a first beat, 1.7, 2.4 the next)
 *   draw(at, radius, k)           what is loose is drawn to `at` (its height too: up into a sun, down into a hole); k 0…1, up to 2 swallows all
 *   crack(at, radius, material)   what shows between the slabs, in a bowl that sinks with the second and third burst
 *   light(at, colour, height)     the lamp that lights stone, foes and plants and throws their long shadows
 *   blast(at, radius, bend, speed) what stands is bent away from it, swings back and stands; foes are the rules' to throw
 *   char(at, radius, k)           foes there are drawn black, 0…1; who falls there goes slowly to ash (`ashes`: where they lie)
 *   swallow(at, radius, k)        what stands there is gone, 0…1
 *   raise(at, height, fall, man)  the ground stands in a dome, height · exp(-fall r²), low where the hero stands: foes stand on it
 *   clear(seconds)                0: gone at once; else the slabs go home, the seams shut and a stain fades
 *
 * The owner of the skill calls `frame(seconds)` once a drawn frame with its own clock. Nothing is allocated after `ready`.
 */
import * as THREE from "three";
import type { BeastState } from "../../content/types";
import { TINT, type CrowdInstance } from "../crowd";
import { openFloorMaterial, type OpenProp } from "../open-ground";
import type { SkillStage } from "../skill-stage";
import { BLOWS, dropTouch, passes, takeTouch, TOUCH, type Toucher } from "../world-touch";
import { volumeNoise } from "./volume-noise";

export interface CourtHost {
  readonly layer: THREE.Object3D;
  readonly scene: THREE.Scene;
  readonly stage: Pick<SkillStage, "lamps" | "keepGeometry">;
  reduced(): boolean;
  /** The Low picture: plain edges, no shadows of plants. */
  low?(): boolean;
  warm(object: THREE.Object3D): Promise<void>;
}
/** Seven colours from cold to white hot, linear, HDR. The steps between them are the Sea of Fire's. */
export const MELTS = {
  lava: [[.0035, .0025, .0025], [.13, .004, .001], [.74, .020, .001], [1.42, .145, .003], [1.84, .50, .010], [2.25, 1.16, .075], [3.5, 2.55, 1.25]],
  gold: [[.004, .003, .002], [.10, .045, .006], [.46, .20, .018], [1.0, .50, .05], [1.55, .95, .16], [2.0, 1.5, .55], [3.2, 2.8, 1.7]],
  ice: [[.002, .004, .007], [.008, .035, .075], [.03, .16, .34], [.10, .45, .85], [.35, .95, 1.45], [.9, 1.55, 1.95], [2.2, 2.8, 3.2]],
  void: [[.0015, .001, .004], [.020, .008, .075], [.10, .035, .40], [.30, .13, 1.0], [.70, .42, 1.7], [1.4, 1.1, 2.4], [2.8, 2.5, 3.6]],
  light: [[.004, .003, .005], [.09, .025, .06], [.42, .13, .26], [.95, .42, .60], [1.5, .95, 1.05], [2.0, 1.6, 1.55], [3.2, 2.9, 2.7]],
  water: [[.001, .004, .006], [.004, .030, .045], [.012, .10, .14], [.05, .28, .34], [.20, .62, .68], [.62, 1.15, 1.15], [1.8, 2.3, 2.3]],
  blood: [[.003, .0008, .001], [.060, .003, .005], [.26, .008, .014], [.60, .025, .030], [1.0, .10, .070], [1.5, .40, .22], [2.4, 1.4, .95]],
  /** Bare earth: nothing burns below. */
  earth: [[.004, .0035, .003], [.012, .010, .008], [.022, .018, .014], [.034, .027, .020], [.046, .037, .027], [.058, .047, .034], [.070, .057, .042]],
} as const satisfies Record<string, readonly (readonly [number, number, number])[]>;
export type CourtMaterial = keyof typeof MELTS;

/** Something that stands on the field, in the court's reach. */
export interface Thing { kind: "tree" | "plant" | "post"; x: number; z: number; tall: number; wide: number; id: number; /** From the middle (m). */ d: number }

export const EDGE = 15;
const SHADES = 180, THINGS = 96, LAMP = 430, LAMP_REACH = 46;
/** Metres a foe's picture may leave its place, and how near the middle it may come. */
export const SLIDE = .8, KEEP_OUT = 1.6;
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); }, fade = (t: number, at: number, span: number) => 1 - ease((t - at) / span);

/** Uneven plates that fill the disc without a gap, small in the middle, broad outside; `rough`: broken edges, else straight ones. */
export function cutSlabs(rough: boolean): THREE.BufferGeometry {
  const at: [number, number][] = [];
  for (let i = 0; i < 11000 && at.length < 400; i++) {
    const r = (EDGE + 2.6) * Math.sqrt(hash(i * 1.31 + 5)), a = Math.PI * 2 * hash(i * 2.17 + 9), x = r * Math.cos(a), y = r * Math.sin(a), gap = (.95 + .075 * r) * (.55 + 1.25 * hash(i + 77) ** 1.6);
    if (at.every(([u, v]) => Math.hypot(u - x, v - y) > gap)) at.push([x, y]);
  }
  const wave = (x: number, y: number, k: number) => Math.sin(x * 1.9 + k) * Math.cos(y * 1.6 - k * 2) + .5 * Math.sin(x * 4.3 - y * 3.7 + k * 3);
  const P: number[] = [], N: number[] = [], C: number[] = [], K: number[] = [];
  at.forEach(([cx, cy], id) => {
    if (Math.hypot(cx, cy) > EDGE + 1.6) return;
    let poly: [number, number][] = [[cx - 6, cy - 6], [cx + 6, cy - 6], [cx + 6, cy + 6], [cx - 6, cy + 6]];
    for (const [ox, oy] of at) {
      if (ox === cx && oy === cy || Math.abs(ox - cx) > 12 || Math.abs(oy - cy) > 12) continue;
      const nx = ox - cx, ny = oy - cy, m = (ox * ox + oy * oy - cx * cx - cy * cy) / 2, side = (p: [number, number]) => p[0] * nx + p[1] * ny - m, next: [number, number][] = [];
      for (let i = 0; i < poly.length; i++) { const a = poly[i]!, b = poly[(i + 1) % poly.length]!, u = side(a), v = side(b); if (u <= 0) next.push(a); if (u * v < 0) next.push([a[0] + (b[0] - a[0]) * u / (u - v), a[1] + (b[1] - a[1]) * u / (u - v)]); }
      poly = next; if (poly.length < 3) return;
    }
    // Rough edges, the same for both neighbours.
    let rim: [number, number][] = poly;
    if (rough) { rim = []; for (let i = 0; i < poly.length; i++) { const a = poly[i]!, b = poly[(i + 1) % poly.length]!, n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / .3)); for (let j = 0; j < n; j++) { const x = a[0] + (b[0] - a[0]) * j / n, y = a[1] + (b[1] - a[1]) * j / n; rim.push([x + .13 * wave(x, y, 1) + .05 * wave(x * 3.1, y * 3.1, 2), y + .13 * wave(x, y, 4) + .05 * wave(x * 3.1, y * 3.1, 5)]); } } }
    const deep = .34 + .3 * hash(id * 3.3), s1 = hash(id * 5.1), s2 = hash(id * 7.9 + 2), push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => { P.push(x, y, z); N.push(nx, ny, nz); C.push(cx, cy, s1, s2); K.push(y / -deep); };
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i]!, b = rim[(i + 1) % rim.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, s = .8 + .12 * wave(a[0] * 2, a[1] * 2, 7), q = .8 + .12 * wave(b[0] * 2, b[1] * 2, 7);
      const ax = cx + (a[0] - cx) * s, az = cy + (a[1] - cy) * s, bx = cx + (b[0] - cx) * q, bz = cy + (b[1] - cy) * q;
      push(cx, 0, cy, 0, 1, 0); push(b[0], 0, b[1], 0, 1, 0); push(a[0], 0, a[1], 0, 1, 0);
      push(a[0], 0, a[1], nx, .2, nz); push(b[0], 0, b[1], nx, .2, nz); push(bx, -deep, bz, nx, -.3, nz);
      push(a[0], 0, a[1], nx, .2, nz); push(bx, -deep, bz, nx, -.3, nz); push(ax, -deep, az, nx, -.3, nz);
      if (rough) { push(cx, -deep, cy, 0, -1, 0); push(ax, -deep, az, 0, -1, 0); push(bx, -deep, bz, 0, -1, 0); }
    }
  });
  const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute("position", f(P, 3)); g.setAttribute("normal", f(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setAttribute("aC", f(C, 4)); g.setAttribute("aK", f(K, 1));
  return g;
}
/** One cut of the court for all skills of a match; the last court to go frees it. */
const cuts = new WeakMap<object, { shape: THREE.BufferGeometry; users: number }>();

const MELT = /* glsl */ `
uniform vec3 uRamp[7];
vec3 melt(float h) { vec3 c = mix(uRamp[0], uRamp[1], smoothstep(.06, .30, h)); c = mix(c, uRamp[2], smoothstep(.26, .48, h)); c = mix(c, uRamp[3], smoothstep(.45, .67, h)); c = mix(c, uRamp[4], smoothstep(.64, .86, h)); c = mix(c, uRamp[5], smoothstep(.85, 1.06, h)); return mix(c, uRamp[6], smoothstep(1.05, 1.34, h)); }`;
/** Where a slab is now: every burst makes it hop and tilts it for good, then it may be drawn to the hub. x, y of a burst: seconds, metres; z: strength. */
const MOVE = /* glsl */ `
attribute vec4 aC; attribute float aK;
uniform vec3 uFoot, uHub, uHero, uBlow[${BLOWS}]; uniform float uT, uDrawn, uSwallow, uHeal, uSize;
varying float vHot, vDeep, vBroke; varying vec3 vWorld;
mat3 turnBy(vec3 k, float a) { float c = cos(a), s = sin(a), o = 1. - c; return mat3(o*k.x*k.x+c, o*k.x*k.y+k.z*s, o*k.x*k.z-k.y*s, o*k.x*k.y-k.z*s, o*k.y*k.y+c, o*k.y*k.z+k.x*s, o*k.x*k.z+k.y*s, o*k.y*k.z-k.x*s, o*k.z*k.z+c); }
float sEdge; // > 0: this slab lies in or beside the opening
float mild(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
void slab(out vec3 shift, out mat3 turn, out float size, out float broke, out float hot) {
  float r = length(vec2(aC.x, aC.y * (aC.y > 0. ? 1.35 : 1.))); // shorter towards the eye
  vec3 out_ = vec3(aC.x, 0., aC.y) / max(r, .1); float hop = 0., lean = 0.; broke = 0.; sEdge = 0.;
  for (int k = 0; k < ${BLOWS}; k++) {
    float reach = uBlow[k].y, w = uBlow[k].z; if (reach > 0. && uT >= uBlow[k].x) sEdge = max(sEdge, reach + 3. - r); if (r > reach || reach <= 0.) continue;
    float e = uT - (uBlow[k].x + .3 * (1. - pow(1. - r / reach, 1. / 2.4)) - .03); if (e < 0.) continue;
    float a = .8 * w * (1.2 - r / reach) * (.5 + aC.z), s = clamp(e / (.34 * pow(w, .55)), 0., 1.);
    hop += a * 4. * s * (1. - s); broke = max(broke, mild(e / .12));
    lean += .17 * pow(w, .9) * (aC.w - .4) * mild(e / .2) * (1.25 - r / reach) * 2. + a * .40 * exp(-e * 4.2) * sin(e * 12.) * (aC.z > .5 ? 1. : -1.);
  }
  // Where the hero stands the court holds: it cracks, it does not rise in front of him.
  float calm = smoothstep(2.4, 4.4, length(aC.xy - (uHero.xz - uFoot.xz) / uSize)); hop *= calm; lean *= .15 + .85 * calm;
  shift = vec3(0., hop + .07 * broke + calm * broke * (-.04 + .46 * aC.z * aC.z * (1.2 - r / 14.)), 0.);
  vec3 axis = normalize(vec3(-out_.z, .12 * (aC.w - .5), out_.x) + .7 * vec3(aC.z - .5, 0., aC.w - .5)); size = 1.; hot = 0.;
  lean *= 1. - uHeal; shift *= 1. - uHeal; turn = turnBy(axis, lean);
  // Taken: the middle first, two in three of those within eleven metres.
  float leave = uDrawn + .10 + max(0., r - 1.2) / 8.5 * 1.05 + .38 * aC.w;
  if (r < 11. && aC.z + .035 * r < 1.02 && broke > .5 && calm > .5) {
    float s = clamp((uT - leave) / (1.10 + .45 * aC.z) + uSwallow * 1.1, 0., 1.);
    if (s > 0.) {
      float rise = s * s * (.45 + .55 * s), a = 1.7 * rise + .5 * s, rad = length(aC.xy) * (1. - .20 * s - .74 * s * s * s), th = atan(aC.y, aC.x) + a;
      vec3 to = vec3(cos(th) * rad, (uHub.y + .6) * pow(s, .85) * (.75 + .5 * aC.w * (1. - s)), sin(th) * rad);
      shift = mix(shift, to - vec3(aC.x, 0., aC.y), mild(s / .12) * (1. - uHeal)); turn = turnBy(normalize(vec3(aC.z - .5, .35, aC.w - .4)), (6.5 * s * s + lean) * (1. - uHeal));
      size = mix((1. - .62 * rise) * (1. - smoothstep(.93, 1., s)), 1., mild(uHeal * 1.3)); hot = s * s * (1. - uHeal);
    }
  }
  broke *= 1. - uHeal;
}`;
const BED = /* glsl */ `
precision highp sampler3D;
uniform sampler3D grain; uniform vec3 uFoot, uBlow[${BLOWS}]; uniform float uT, uGlow, uBowl, uOut, uSwallow, uStain, uLow, uSize; varying vec3 vW;
${MELT}
void main() {
  vec2 p = (vW.xz - uFoot.xz) / uSize; float r = length(vec2(p.x, p.y * (p.y > 0. ? 1.35 : 1.))), far = 0.;
  for (int k = 0; k < ${BLOWS}; k++) { float e = clamp((uT - uBlow[k].x) / .3, 0., 1.); far = max(far, uBlow[k].y * (1. - pow(1. - e, 2.4)) * step(.001, e)); }
  if (uStain > 0.) { // the court is whole again: a mark that cools and wears off
    vec4 a = textureLod(grain, vec3(p * .05, .3), 0.), b = textureLod(grain, vec3(p * .17, .7), 0.); float m = smoothstep(far * .95, far * .35, r + 5. * (a.r - .5)) * smoothstep(.30, .62, .6 * a.g + .4 * b.g), vein = smoothstep(.80, .97, b.a) * uStain * uStain;
    gl_FragColor = vec4(uRamp[0] * m * uStain * .8 + melt(.78 * vein) * vein * m, m * uStain * .55); return;
  }
  if (r > min(far, ${(EDGE - .6).toFixed(1)}) - .3) discard;
  // The melt lies deeper towards the middle: look along the ray to where it really is.
  vec3 v = normalize(vW - cameraPosition); float deep = .35 + uBowl * 2.3 * (1. - smoothstep(0., 7.5, r)); vec2 q = p + v.xz / max(.2, -v.y) * deep; float rq = length(q);
  float th = .32 * log(rq + .6) - uT * .10, c = cos(th), s = sin(th); vec2 f = mat2(c, s, -s, c) * q, in_ = f / max(rq, .1);
  vec4 a = textureLod(grain, vec3(f * .060 + in_ * uT * .045, uT * .035), 0.), b = textureLod(grain, vec3(f * .15 + in_ * uT * .09, uT * .06) + .24 * (a.rgb - .5), 0.), d = uLow > .5 ? b : textureLod(grain, vec3(f * .42 + in_ * uT * .13, uT * .09) + .2 * (b.rgb - .5), 0.);
  float thread = smoothstep(.42, .9, b.a), skin = smoothstep(.53, .70, .6 * a.g + .4 * b.g + .10 * (d.r - .5));
  float h = .46 + .85 * (a.r - .5) + .42 * (d.r - .5) + .36 * thread + .46 * uGlow * exp(-rq * rq * .030) - .16 * smoothstep(5., 14., rq) - .70 * skin * (1. - .6 * exp(-rq * .35)) - .20 * uSwallow;
  h -= .20 * smoothstep(7.8, 6.4, r) * (1. - smoothstep(6.4, 4.6, r)) * uBowl; // the wall of the bowl, in the shade of its own lip
  gl_FragColor = vec4(melt(h) * (.62 + .5 * uGlow) * (1. - .62 * uSwallow) * uOut, uOut);
}`;

export class WorldCourt implements Toucher {
  readonly group = new THREE.Group();
  readonly ready: Promise<void>;
  /** Seconds on the owner's clock; set by `frame`, or by the owner before a call that falls between two frames. */
  now = 0;
  private readonly u = {
    uFoot: { value: new THREE.Vector3() }, uSize: { value: 1 }, uHub: { value: new THREE.Vector3() }, uHero: { value: new THREE.Vector3(1e3, 0, 1e3) }, uBlow: { value: Array.from({ length: BLOWS }, () => new THREE.Vector3(0, 0, 0)) }, uRamp: { value: Array.from({ length: 7 }, () => new THREE.Vector3()) },
    uT: { value: 0 }, uDrawn: { value: 1e6 }, uSwallow: { value: 0 }, uHeal: { value: 0 }, uGlow: { value: 0 }, uBowl: { value: 0 }, uOut: { value: 1 }, uStain: { value: 0 }, uLow: { value: 0 }, grain: { value: volumeNoise() }, openSeed: { value: 0 },
  };
  private slabs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null;
  private readonly bed: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly shade: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly sA = new THREE.InstancedBufferAttribute(new Float32Array(SHADES * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private readonly sB = new THREE.InstancedBufferAttribute(new Float32Array(SHADES * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private shades = 0;
  /** Foes seen since the last frame: x, z, size. */
  private readonly seen = new Float32Array(120 * 3);
  private count = 0;
  private readonly stock: Thing[] = Array.from({ length: THINGS }, () => ({ kind: "plant", x: 0, z: 0, tall: 1, wide: 1, id: 0, d: 0 }));
  private near = 0;
  private on = false;
  private touch = -1;
  private blows = 0;
  private pull = 0;
  private reach = EDGE;
  private healAt = -1;
  private healFor = 1;
  private readonly lamp = new THREE.Vector3();
  private readonly hue = new THREE.Color();
  private power = 0;
  private gone = false;
  private bare = false;
  /** Speed (m/s) of each burst that is a blast; 0 for the others. */
  private readonly rush = new Float32Array(BLOWS);
  private readonly burnt = { x: 0, z: 0, r: 0, k: 0 };
  private readonly gap = new THREE.Vector4();
  private readonly mound = new THREE.Vector4();
  private readonly keep = new THREE.Vector3();
  /** Those who fell on the burning court and still lie there, as they were drawn last. */
  private readonly lying: { x: number; z: number; gone: number; id: number }[] = [];
  private lay = 0;

  constructor(private readonly host: CourtHost) {
    const { u } = this, low = host.low?.() === true; u.uLow.value = low ? 1 : 0;
    this.group.name = "world-court"; this.group.visible = false; host.layer.add(this.group);
    this.bed = new THREE.Mesh(new THREE.PlaneGeometry(EDGE * 2 + 2, EDGE * 2 + 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, premultipliedAlpha: true, vertexShader: "uniform vec3 uFoot; uniform float uSize; varying vec3 vW; void main() { vW = position * uSize + vec3(uFoot.x, .014, uFoot.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }", fragmentShader: BED }));
    const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, .5, 0, 1, .5, 0, -1, 1, 0, 1, 1, 0], 3)); quad.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5]); quad.setAttribute("iA", this.sA); quad.setAttribute("iB", this.sB); quad.instanceCount = 0;
    this.shade = new THREE.Mesh(quad, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, vertexShader: "attribute vec4 iA; attribute vec3 iB; varying vec2 vQ; varying float vA; void main() { vQ = position.xy; vA = iB.z; vec2 d = iA.zw, p = iA.xy + d * (position.y * iB.x - iB.y * .3) + vec2(-d.y, d.x) * position.x * .625 * iB.y * (.75 + .6 * position.y); gl_Position = projectionMatrix * viewMatrix * vec4(p.x, .052, p.y, 1.); }",
      fragmentShader: "varying vec2 vQ; varying float vA; void main() { float a = smoothstep(1., .35 - .3 * vQ.y, abs(vQ.x)) * smoothstep(0., .06, vQ.y) * pow(max(0., 1. - vQ.y), 1.2); gl_FragColor = vec4(.010, .005, .004, a * vA); }" }));
    this.bed.name = "court-bed"; this.shade.name = "court-shadows"; this.bed.renderOrder = -1; this.shade.renderOrder = 3; this.group.add(this.bed, this.shade); this.bed.frustumCulled = this.shade.frustumCulled = false;
    this.cut(low); this.paint("earth"); this.ready = this.load();
  }
  private async load(): Promise<void> { this.group.children.forEach(o => { o.visible = true; }); await this.host.warm(this.group); if (!this.on) this.group.children.forEach(o => { o.visible = false; }); }
  /** The slabs wear the field's own maps, tone and seed. A stage without that field has no slabs; all the rest works. */
  private cut(low: boolean): void {
    const floor = this.host.scene.getObjectByName("ground-field") as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined, { map, normalMap, roughnessMap } = floor?.material ?? {}; if (!map || !normalMap || !roughnessMap) return;
    ownedElsewhere(map); ownedElsewhere(normalMap); ownedElsewhere(roughnessMap);
    let own = cuts.get(this.host.stage);
    if (!own) {
      own = { shape: ownedElsewhere(cutSlabs(!low)), users: 0 };
      cuts.set(this.host.stage, own);
      this.host.stage.keepGeometry?.(own.shape);
    }
    own.users++;
    const mat = openFloorMaterial({ floor: map, normal: normalMap, roughness: roughnessMap, disc: map, emissive: map }, 0), base = mat.onBeforeCompile, { u } = this; mat.side = THREE.DoubleSide;
    mat.onBeforeCompile = (shader, renderer) => {
      base.call(mat, shader, renderer); Object.assign(shader.uniforms, u);
      shader.vertexShader = MOVE + shader.vertexShader.replaceAll("position.xz", "(position.xz * uSize + uFoot.xz)")
        .replace("#include <beginnormal_vertex>", "vec3 sShift; mat3 sTurn; float sSize, sBroke, sHot; slab(sShift, sTurn, sSize, sBroke, sHot); vec3 objectNormal = normalize(sTurn * normal);\n#ifdef USE_TANGENT\n vec3 objectTangent = vec3(1., 0., 0.);\n#endif")
        .replace("#include <begin_vertex>", "vec3 sP = position - vec3(aC.x, 0., aC.y); sP.xz *= 1. - .075 * sBroke; sP.y -= .05 * sBroke * step(.001, length(sP.xz)) * (1. - step(.001, aK)); vec3 transformed = uFoot + vec3(aC.x, 0., aC.y) * uSize + vec3(0., .021, 0.) + (sShift + sTurn * (sP * sSize)) * uSize; vHot = sHot; vDeep = aK; vBroke = sBroke; vWorld = transformed;")
        // A slab far from the opening is the floor itself; those beside it lie still and give the hole its broken edge.
        .replace("#include <project_vertex>", "#include <project_vertex>\n if (sEdge <= 0. || sSize < .002) gl_Position = vec4(2., 2., 2., 1.);");
      shader.fragmentShader = "precision highp sampler3D; uniform sampler3D grain; uniform vec3 uFoot; uniform float uGlow, uSize; varying float vHot, vDeep, vBroke; varying vec3 vWorld;\n" + MELT + shader.fragmentShader
        .replace("#include <color_fragment>", "#include <color_fragment>\n vec4 sG = textureLod(grain, vWorld * .13, 0.), sF = textureLod(grain, vWorld * .41, 0.); diffuseColor.rgb *= mix(1., .55 + .5 * sF.r, step(.01, vDeep)) * (1. - .55 * vHot);")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          // Lit from below through the gaps, then molten as it nears the hub.
          float sR = length(vWorld.xz - uFoot.xz) / uSize, sSide = smoothstep(.02, 1., vDeep) * vBroke, sVein = smoothstep(.30 + .5 * vHot, .16 + .42 * vHot, sG.g + .25 * (sF.g - .5));
          float sH = sSide * (.42 + .34 * uGlow - .018 * sR) + vHot * (.34 + .62 * vHot + .55 * (sG.r - .5)) + sVein * vHot * .75; totalEmissiveRadiance += melt(sH) * smoothstep(.10, .42, sH) * (1. - .35 * sF.b);`);
    };
    mat.customProgramCacheKey = () => "world-court-slabs";
    this.slabs = new THREE.Mesh(own.shape, mat); this.slabs.name = "court-slabs"; this.slabs.frustumCulled = false; this.slabs.receiveShadow = floor!.receiveShadow; this.group.add(this.slabs);
  }
  private paint(material: CourtMaterial): void { MELTS[material].forEach((c, i) => this.u.uRamp.value[i]!.set(c[0]!, c[1]!, c[2]!)); }

  get live(): boolean { return this.on; }
  /** What stands within 19 m of the middle; the first `standing` of `things`. */
  get things(): readonly Thing[] { return this.stock; }
  get standing(): number { return this.on ? this.near : 0; }
  /** Takes the field round `at`: every other call does it by itself when the court is shut. `hero`: the court does not rise under him. `size`: everything
   * larger than life by that much. `bare`: no slabs, bed or shadows of its own, only foes, plants and the lamp (for a skill that cuts the ground itself). */
  open(at: THREE.Vector3, hero?: THREE.Vector3, size = 1, bare = false): void {
    if (this.on) return;
    const { u } = this; this.on = true; this.bare = bare; u.uSize.value = size; this.blows = 0; this.pull = this.power = 0; this.healAt = -1; this.count = this.shades = 0; this.reach = EDGE; this.rush.fill(0); this.burnt.k = 0; this.gap.set(0, 0, 0, 0); this.mound.set(0, 0, 0, 0); this.lying.length = this.lay = 0;
    u.uFoot.value.set(at.x, 0, at.z); u.uHub.value.set(0, 0, 0); if (hero) u.uHero.value.copy(hero); else u.uHero.value.set(1e3, 0, 1e3);
    u.uDrawn.value = 1e6; u.uSwallow.value = u.uHeal.value = u.uGlow.value = u.uBowl.value = u.uStain.value = 0; u.uOut.value = 1; for (const b of u.uBlow.value) b.set(0, 0, 0); this.paint("earth");
    this.touch = takeTouch(this); this.group.visible = true;
    const scatter = this.host.scene.getObjectByName("open-scatter"), layout = scatter?.userData.layout as readonly OpenProp[] | undefined; u.openSeed.value = Number(scatter?.userData.seed ?? 0) % 65536;
    this.near = 0; layout?.forEach((o, id) => { const d = Math.hypot(o.x - at.x, o.z - at.z); if (d > 19 || this.near >= THINGS) return; const row = this.stock[this.near++]!; row.kind = o.asset === "pine" ? "tree" : o.asset === "lantern" || o.asset === "pillar" ? "post" : "plant"; row.x = o.x; row.z = o.z; row.tall = o.height; row.wide = o.width; row.id = id; row.d = d; });
  }
  /** `late`: seconds since it was due. A fifth burst takes the place of the first. */
  burst(at: THREE.Vector3, radius: number, strength: number, late = 0): void {
    this.open(at); const k = this.blows++ % BLOWS; this.rush[k] = 0; this.u.uBlow.value[k]!.set(this.now - late, Math.min(radius / this.u.uSize.value, EDGE - .6), strength * (this.host.reduced() ? .5 : 1));
  }
  /** `bend` radians at the middle, `speed` metres a second. Only plants answer: the throw is the rules'. For a skill that cuts the ground itself. */
  blast(at: THREE.Vector3, radius: number, bend: number, speed: number): void {
    this.open(at); const k = this.blows++ % BLOWS; this.rush[k] = speed; this.u.uBlow.value[k]!.set(this.now, radius / this.u.uSize.value, bend * (this.host.reduced() ? .5 : 1));
  }
  char(at: THREE.Vector3, radius: number, k: number): void { Object.assign(this.burnt, { x: at.x, z: at.z, r: radius, k: this.on ? k : 0 }); }
  swallow(at: THREE.Vector3, radius: number, k: number): void { this.gap.set(at.x, at.z, radius, k); }
  raise(at: THREE.Vector3, height: number, fall: number, man: THREE.Vector3): void { this.mound.set(at.x, at.z, height, fall); this.keep.copy(man); }
  get ashes(): readonly { readonly x: number; readonly z: number; readonly gone: number; readonly id: number }[] { return this.lying; }
  draw(at: THREE.Vector3, radius: number, k: number): void {
    this.open(at); const { u } = this; this.pull = k; this.reach = radius; u.uHub.value.set(0, at.y / u.uSize.value, 0); u.uSwallow.value = clamp(k - 1); if (k > .001 && u.uDrawn.value > 1e5) u.uDrawn.value = this.now;
  }
  crack(at: THREE.Vector3, _radius: number, material: CourtMaterial): void { this.open(at); this.paint(material); }
  /** `power` 1: a sun over the court; 0 turns it off. `glow` 0…1: how much of it stands in the cracks and in the shadows (default: the power). */
  light(at: THREE.Vector3, colour: THREE.Color, height: number, power = 1, glow = clamp(power)): void {
    if (!this.on) return; this.lamp.set(at.x, height, at.z); this.hue.copy(colour); this.power = power; this.u.uGlow.value = glow;
  }
  /** Shuts the court. In `seconds` the slabs go home; the stain is gone after twice that. The lamp goes out with it. */
  clear(seconds = 0): void {
    if (!this.on) return;
    if (seconds > 0) { if (this.healAt < 0) { this.healAt = this.now; this.healFor = seconds; } return; }
    this.on = false; this.group.visible = false; for (const o of this.group.children) o.visible = false; dropTouch(this.touch); this.touch = -1; this.host.stage.lamps.drop(this); this.near = this.count = 0;
  }

  /** How a beast is drawn while the court is open. Its place, its hits and its pushes stay the rules'. */
  pose(beast: BeastState, drawn: CrowdInstance): void {
    const { u, now } = this, foot = u.uFoot.value, size = u.uSize.value, dx = foot.x - drawn.x, dz = foot.z - drawn.z, d = Math.hypot(dx, dz) || 1, own = d / size, heavy = beast.boss ? .15 : 1, shut = 1 - u.uHeal.value; let slide = 0, lift = 0, lean = 0;
    for (let i = 0; i < BLOWS; i++) {
      const b = u.uBlow.value[i]!; if (this.rush[i]! > 0 || b.y <= 0 || own > b.y + 1.5) continue; const e = now - b.x - passes(b.y, Math.min(own, b.y)); if (e < 0) continue; const w = Math.sqrt(b.z), up = clamp(e / (.34 * w));
      slide -= .55 * w * ease(e / .10) * fade(e, .16, .5); lift += .22 * w * 4 * up * (1 - up); lean -= .34 * w * ease(e / .08) * fade(e, .12, .4);
    }
    const near = fade(d, this.reach * .55, this.reach * .6), k = Math.min(1.3, this.pull) * near, still = this.host.reduced() ? 0 : 1;
    slide = clamp((slide + SLIDE * k) * heavy * shut, -SLIDE, Math.max(0, Math.min(SLIDE, d - KEEP_OUT))); lean = (lean + .38 * k) * heavy * shut;
    const x = dx / d, z = dz / d, shake = still * .035 * k * shut * heavy * Math.sin(now * 43 + beast.serial * 1.7);
    drawn.knockX = (drawn.knockX ?? 0) + x * slide - z * shake; drawn.knockZ = (drawn.knockZ ?? 0) + z * slide + x * shake; drawn.lift = (drawn.lift ?? 0) + lift * heavy * shut * (still ? 1 : .4);
    // Its body pitches about its own heading: towards the middle is forward only for one that faces it.
    drawn.lean = (drawn.lean ?? 0) - lean * (Math.sin(drawn.heading) * x + Math.cos(drawn.heading) * z);
    if (this.mound.z > 0) { const m = this.mound; drawn.lift = (drawn.lift ?? 0) + m.z * Math.exp(-m.w * ((drawn.x - m.x) ** 2 + (drawn.z - m.y) ** 2)) * (.08 + .92 * ease((Math.hypot(drawn.x - this.keep.x, drawn.z - this.keep.z) / u.uSize.value - 2.4) / 2)); }
    if (this.burnt.k > 0) { const f = this.burnt, black = f.k * fade(Math.hypot(drawn.x - f.x, drawn.z - f.z), f.r * .88, f.r * .12); if (black > .02) { drawn.tint = TINT.soot; drawn.tintMix = black; drawn.flash *= 1 - .75 * black; } }
    if (this.count < 120) { const o = this.count++ * 3; this.seen[o] = drawn.x + x * slide; this.seen[o + 1] = drawn.z + z * slide; this.seen[o + 2] = drawn.size; }
  }
  /** Thrown low along the ground if a blast struck it down (within a third of a second), black, and slowly eaten by a hot edge. */
  fallen(serial: number, age: number, gone: number, drawn: CrowdInstance): boolean {
    const f = this.burnt, dx = drawn.x - f.x, dz = drawn.z - f.z, d = Math.hypot(dx, dz) || 1; if (f.k <= 0 || d > f.r) return false;
    const h = hash(serial * .37), died = this.now - age; for (let i = 0; i < BLOWS; i++) { const since = died - this.u.uBlow.value[i]!.x; if (this.rush[i]! <= 0 || since < -.1 || since > .35) continue; const far = (this.host.reduced() ? .5 : 1.7 + 1.5 * h) * this.u.uSize.value * (1 - Math.exp(-4.5 * age)); drawn.knockX = (drawn.knockX ?? 0) + dx / d * far; drawn.knockZ = (drawn.knockZ ?? 0) + dz / d * far; break; }
    drawn.tint = TINT.soot; drawn.tintMix = 1; const row = this.lying[this.lay++] ??= { x: 0, z: 0, gone: 0, id: 0 }; row.x = drawn.x + (drawn.knockX ?? 0); row.z = drawn.z + (drawn.knockZ ?? 0); row.gone = gone; row.id = serial; return true;
  }
  private cast(x: number, z: number, wide: number, tall: number, k: number): void {
    if (this.shades >= SHADES || k < .02) return; const dx = x - this.lamp.x, dz = z - this.lamp.z, d = Math.hypot(dx, dz); if (d < 1.2 || d > 19) return; const i = this.shades++;
    this.sA.setXYZW(i, x, z, dx / d, dz / d); this.sB.setXYZ(i, Math.min(9, tall * d / Math.max(1.2, this.lamp.y - tall * .6)) + wide * .6, wide, k * fade(d, 11, 8));
  }
  /** Once a drawn frame, after the calls of the skill. */
  frame(seconds: number): void {
    this.now = seconds; if (!this.on) return; this.lying.length = Math.min(this.lying.length, this.lay); this.lay = 0;
    const { u, touch } = this, heal = this.healAt < 0 ? 0 : ease((seconds - this.healAt) / this.healFor), worn = this.healAt < 0 ? 0 : clamp((seconds - this.healAt - this.healFor) / this.healFor);
    if (worn >= 1) { this.clear(); return; }
    u.uT.value = seconds; u.uHeal.value = heal; let bowl = 0; for (let k = 0; k < BLOWS; k++) { const b = u.uBlow.value[k]!; if (b.y <= 0) continue; const nth = this.blows <= BLOWS ? k : 3; bowl += (nth === 1 ? .6 * ease((seconds - b.x) / .5) : nth === 2 ? .4 * ease((seconds - b.x) / .4) : 0); } u.uBowl.value = Math.min(1, bowl) * (1 - heal);
    // Shut and whole again: only the stain is left, over the floor.
    u.uStain.value = heal >= 1 ? 1 - worn : 0; const broken = this.blows > 0 && !this.bare; this.bed.visible = broken; if (this.slabs) this.slabs.visible = broken && heal < 1;
    const lit = this.power * (1 - heal);
    this.host.stage.lamps.set(this, 0, this.lamp, this.hue, LAMP * lit * u.uSize.value ** 2, LAMP_REACH * u.uSize.value);
    this.shades = 0; const dark = this.bare ? 0 : u.uGlow.value * (1 - heal);
    for (let i = 0; i < this.count; i++) { const o = i * 3, s = this.seen[o + 2]!; this.cast(this.seen[o]!, this.seen[o + 1]!, 1.35 * s, 1.35 * s, dark * .7); }
    if (u.uLow.value < .5) for (let i = 0; i < this.near; i++) { const t = this.stock[i]!; this.cast(t.x, t.z, t.wide * .5, t.tall, dark * .62); }
    this.count = 0; const quads = this.shade.geometry; quads.instanceCount = this.shades; this.shade.visible = this.shades > 0; this.sA.needsUpdate = this.sB.needsUpdate = this.shades > 0;
    if (touch < 0) return;
    const f = u.uFoot.value; TOUCH.uTouchTime.value = seconds; TOUCH.uTouchAt.value[touch]!.set(f.x, f.z, this.reach + 4, this.pull * (1 - heal)); TOUCH.uTouchLamp.value[touch]!.set(this.lamp.x, this.lamp.y, this.lamp.z, lit); TOUCH.uTouchHue.value[touch]!.set(this.hue.r, this.hue.g, this.hue.b); TOUCH.uTouchGone.value[touch]!.copy(this.gap);
    for (let k = 0; k < BLOWS; k++) { const b = u.uBlow.value[k]!; TOUCH.uTouchBlow.value[touch * BLOWS + k]!.set(seconds - b.x, b.y * u.uSize.value, b.z * (1 - heal) ** 2 + 1e-4, this.rush[k]!); }
  }
  dispose(): void {
    if (this.gone) return; this.gone = true; this.clear(); this.group.removeFromParent(); this.bed.geometry.dispose(); this.bed.material.dispose(); this.shade.geometry.dispose(); this.shade.material.dispose();
    if (this.slabs) {
      this.slabs.material.dispose();
      const own = cuts.get(this.host.stage);
      // Standalone lab hosts without a stage still release on last use.
      if (own && --own.users === 0 && !this.host.stage.keepGeometry) {
        own.shape.dispose();
        cuts.delete(this.host.stage);
      }
    }
  }
}
