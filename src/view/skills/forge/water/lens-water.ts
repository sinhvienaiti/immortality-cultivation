// Source: captures/tu-tien/element-gather/water-r19-src/lens-water.ts sha256 48321b53d970 @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** Water on the glass the viewer looks through (Claude, 24/12/2026; owner on the water sword r15: "đang yếu ở việc bắn nước vào màn hình… bóng nước, bọt nước, hơi nước"). For any water skill: one call per event, each caused by something in the scene.
 *   const glass = new LensWater(pass, noise, { reduced });   // pass: the skill's own RefractPass, after ElementAir if there is one
 *   glass.handful(second, n) · glass.splash(second, { big, small, from }) · glass.sheet(second, strength) · glass.mist(second, strength, seconds) · glass.suds(second, n)
 *   glass.guard([{ x, y, r }]) · glass.light(x, y, k) · glass.update(second) · glass.clear()
 * Every drop is simulated, on the clock of the caller with fixed seeds, and drawn into a field that holds how thick the water is, its slope and the size of the drop; the refraction pass bends the whole picture by it, so each bead is a
 * small lens. No pictures. Lengths: the height of the picture is 1, x runs from 0 to its aspect, y upwards. */
import * as THREE from "three";

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x: number) => { const q = clamp(x); return q * q * (3 - 2 * q); }, frac = (x: number) => x - Math.floor(x), rnd = (n: number) => frac(Math.sin(n * 127.1 + 11.7) * 43758.5453);
/** Where the water has its edge in the field; the edge of a lone drop against the reach of its kernel. */
const EDGE = .30, RIM = Math.sqrt(1 - Math.sqrt(EDGE)), STEP = 1 / 60, TAU = Math.PI * 2, FOG_W = 256, FOG_H = 144;
interface Drop { x: number; y: number; r: number; vx: number; vy: number; rot: number; st: number; level: number; seed: number; born: number; kind: 0 | 1 | 2; /** Part of a splash: from where it is thrown, how far, how long until it draws together, what is left of it. */ part?: { x: number; y: number; dx: number; dy: number; wait: number; take: number; to: number; level: number }; /** Runs once it is heavier than this. */ hold: number; grow: number; laid: number; gone: boolean; from: number }
interface Suds { x: number; y: number; r: number; vy: number; /** How fast it slides in the end. */ pull: number; film: boolean; seed: number; born: number; life: number }
interface Flight { from: number; to: number; x0: number; y0: number; x1: number; y1: number; r: number; seed: number }
interface Event { at: number; go: () => void }
interface PassLike { material: THREE.ShaderMaterial; render: (renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget, ...rest: never[]) => void }
const FIELD_VERT = /* glsl */ `
attribute vec4 iA, iB; uniform float uAspect; varying vec2 vP; varying vec4 vA, vB; // x, y, reach, kind · turn, stretch, level, seed
void main() { vA = iA; vB = iB; float far = iA.z * max(iB.y, 1. / iB.y) * 1.45; vP = position.xy * far; vec2 c = iA.xy + vP; gl_Position = vec4(c.x / uAspect * 2. - 1., c.y * 2. - 1., 0., 1.); }`;
/** (1 − q²)², stretched, uneven, a tail above when it runs; where drops touch they flow into one. Out: thickness, its slope, thickness × size. */
const FIELD_FRAG = /* glsl */ `
uniform sampler2D uNoise; varying vec2 vP; varying vec4 vA, vB;
void main() {
  float R = vA.z, ca = cos(vB.x), sa = sin(vB.x), z = vB.w; vec2 p = vec2(ca * vP.x + sa * vP.y, -sa * vP.x + ca * vP.y); // p.y: along the stretch
  vec2 s = vec2(1. / sqrt(vB.y), vB.y) * R; if (vA.w > .5 && p.y > 0.) s.y *= 1.42; vec2 q = p / s; float a = atan(q.y, q.x), big = smoothstep(.004, .020, R), m = 1. + mix(.030, .085, big) * sin(a * 2. + z * 31.) + mix(.012, .055, big) * sin(a * 3. + z * 57.) + .030 * big * sin(a * 5. + z * 83.); if (vA.w > .5 && p.y > 0.) q.x *= 1. + .55 * q.y; q /= m; float l = dot(q, q); if (l >= 1.) discard;
  float e = 1. - l, k = vB.z * e * e; vec2 g = -4. * vB.z * e * q / (s * m); g = vec2(ca * g.x - sa * g.y, sa * g.x + ca * g.y); gl_FragColor = vec4(k, g, k * R);
}`;
/** Bubbles, and water that flies at the glass and is not in focus yet: colour, cover. */
const SUDS_FRAG = /* glsl */ `
uniform sampler2D uNoise; uniform vec3 uGlow; varying vec2 vP; varying vec4 vA, vB;
void main() {
  if (vA.w > .5) { // in flight: soft, drawn out along its way, thin wisps behind, a glint before
    float ca = cos(vB.x), sa = sin(vB.x); vec2 p = vec2(ca * vP.x + sa * vP.y, -sa * vP.x + ca * vP.y) / (vA.z * vec2(1. / sqrt(vB.y), vB.y)); float n = texture2D(uNoise, vec2(p.x * .26 + vB.w * 7., p.y * .12 + vB.w)).r, n2 = texture2D(uNoise, vec2(p.x * .62 + vB.w * 3., p.y * .22)).r, w = p.y < 0. ? 1. + .5 * p.y : 1., d = length(vec2(p.x / max(.12, w), p.y)); float body = smoothstep(1., .10, d + .7 * (n - .5)), hot = smoothstep(.60, .0, length(p - vec2(-.20, .40))), core = smoothstep(.75, .05, d + .4 * (n2 - .5)), al = body * body * (.26 + .34 * core + .30 * hot) * vB.z;
    vec3 c = mix(vec3(.035, .24, .31), vec3(.62, .93, 1.0), clamp(.18 + .55 * hot + .75 * (n2 - .42) + .25 * core, 0., 1.)) + uGlow * hot * .35; gl_FragColor = vec4(c * al, al * .85); return; }
  if (vA.w > 1.5) { vec2 q = vP / vA.z; float n = texture2D(uNoise, vP * 2.1 + vB.w * 5.).r, w = texture2D(uNoise, vP * 8.5 + vB.w * 9. + .25 * (n - .5)).g, d = length(q * vec2(.8, 1.)) + 1.5 * (n - .5), c = smoothstep(.95, .25, d), al = c * (.025 + .20 * smoothstep(.42, .84, w)) * vB.z; gl_FragColor = vec4(mix(vec3(.12, .36, .43), vec3(.70, .92, .97), smoothstep(.40, .85, w)) * al, al); return; } // the film between bubbles
  // An air bubble: a clear skin, its wall seen only toward the rim, light above left and once more, weaker, below right.
  vec2 q = vP / vA.z; float a = atan(q.y, q.x), d = length(q) * (1. + .035 * sin(a * 2. + vB.w * 40.) + .020 * sin(a * 3. + vB.w * 90.)); if (d >= 1.) discard; float px = fwidth(d), wall = smoothstep(.62, .97, d) * smoothstep(1., 1. - 2. * px, d), line = smoothstep(1., 1. - 1.6 * px, d) * smoothstep(1. - 4.2 * px, 1. - 1.6 * px, d); vec2 l = normalize(vec2(-.55, .83));
  float up = dot(q, l), lit = pow(max(0., up), 5.) * smoothstep(.60, .86, d) * smoothstep(1., .91, d), back = pow(max(0., -up), 6.) * smoothstep(.66, .88, d) * smoothstep(1., .93, d), dot1 = smoothstep(.15, .04, length((q - l * .58) * vec2(1., 1.25))), side = .45 + .55 * smoothstep(-.9, .9, up), al = clamp(.035 + .16 * wall * side + .20 * line * side + .85 * lit + .42 * back + 1. * dot1, 0., 1.) * vB.z;
  vec3 sheen = .5 + .5 * cos(6.2832 * (d * 1.4 + vB.w + vec3(0., .33, .67))); gl_FragColor = vec4((mix(mix(vec3(.10, .34, .42), vec3(.30, .50, .56) * (.75 + .5 * sheen), wall), vec3(1.0, 1.14, 1.18), clamp(lit * 1.5 + dot1 + .55 * back + .22 * line, 0., 1.)) + uGlow * (lit * .5 + dot1 * .9)) * al, al);
}`;
const LENS_ATTRIBUTES = ["iA", "iB"] as const;
export class LensWater {
  private readonly field: THREE.WebGLRenderTarget; private readonly foam: THREE.WebGLRenderTarget; private readonly scene = new THREE.Scene(); private readonly sudsScene = new THREE.Scene(); private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly bubbles: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly fog = new Float32Array(FOG_W * FOG_H); private readonly fogMap: THREE.DataTexture; private readonly fogBytes = new Uint8Array(FOG_W * FOG_H); private readonly u: Record<string, THREE.IUniform>; private readonly cleared = new THREE.Color(); private readonly aspect = { value: 16 / 9 };
  private drops: Drop[] = []; private bubblesOn: Suds[] = []; private flights: Flight[] = []; private events: Event[] = []; private keep: { x: number; y: number; r: number }[] = []; private clock = 0; private count = 0; private sheetAt = 99; private sheetK = 0; private fogAt = 99; private fogK = 0; private fogFor = 1; private readonly cap: number; private readonly reduced: boolean; private readonly low: boolean; /** Draw everything once, so that nothing compiles in the middle of a cast. */ warm = false; private seed = 1; private n = 0;
  private readonly dropsOnly: boolean;
  constructor(pass: PassLike, noise: { value: THREE.Texture | null }, o: { reduced?: boolean; low?: boolean; dropsOnly?: boolean } = {}) {
    // Storm only calls handful(). Keep the lens itself, including its mirrored
    // edges, but never allocate a full-size foam surface or sample empty foam.
    this.dropsOnly = !!o.dropsOnly;
    if (this.dropsOnly) pass.material.defines.LENS_DROPS_ONLY = 1;
    this.reduced = !!o.reduced; this.low = !!o.low || this.reduced; this.cap = this.low ? 420 : 1900;
    const target = (type: THREE.TextureDataType) => new THREE.WebGLRenderTarget(8, 8, { type, depthBuffer: false, generateMipmaps: false }); this.field = target(THREE.HalfFloatType); this.foam = target(THREE.UnsignedByteType);
    const quad = (cap: number, frag: string, blending: Partial<THREE.ShaderMaterialParameters>, uniforms: Record<string, THREE.IUniform>) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); for (const k of ["iA", "iB"]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, vertexShader: FIELD_VERT, fragmentShader: frag, uniforms: { uAspect: this.aspect, uNoise: noise, ...uniforms }, ...blending })); m.frustumCulled = false; return m; };
    this.mesh = quad(this.cap, FIELD_FRAG, { blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, {}); this.scene.add(this.mesh); const glow = { value: new THREE.Vector3() };
    this.bubbles = quad(700, SUDS_FRAG, { blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, { uGlow: glow }); this.sudsScene.add(this.bubbles);
    this.fogMap = new THREE.DataTexture(this.fogBytes, FOG_W, FOG_H, THREE.RedFormat); this.fogMap.magFilter = this.fogMap.minFilter = THREE.LinearFilter; this.fogMap.unpackAlignment = 1; this.fogMap.needsUpdate = true;
    this.u = { uLens: { value: this.field.texture }, uSuds: { value: this.foam.texture }, uFog: { value: this.fogMap }, uLensNoise: noise, uLensHow: { value: new THREE.Vector4() }, uLensLamp: { value: new THREE.Vector4(.5, .6, 0, 0) }, uLensFrom: { value: new THREE.Vector4(.9, .45, 0, 0) }, uLensSword: { value: new THREE.Vector4(-9, -9, -9, -8) }, uLensHero: { value: new THREE.Vector4(-9, -9, .1, .1) }, uLensGlow: glow };
    const m = pass.material, src = m.fragmentShader, i = src.lastIndexOf("void main() {"), mid = "vec4 f = uInv * vec4((", end = "if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.);"; if (i < 0 || !src.includes(mid) || !src.includes(end)) throw new Error("lens-water: the refraction shader moved"); Object.assign(m.uniforms, this.u);
    // Whatever the pass does, it does at the place that the eye sees through the water.
    const body = src.slice(i + 13).replace(/\bvUv\b/g, "eyeUv").replace(mid, HAZE + mid).replace(end, SHINE + end); m.fragmentShader = src.slice(0, i) + HEAD + "void main() {" + BEND + body; m.needsUpdate = true;
    const was = pass.render.bind(pass); pass.render = (renderer, write, read, ...rest) => { this.draw(renderer, read.width, read.height); was(renderer, write, read, ...rest); };
  }
  /** Room for its two pictures and both of its shaders, before the match. */
  prepare(renderer: THREE.WebGLRenderer) { const size = renderer.getDrawingBufferSize(new THREE.Vector2()); this.warm = true; this.draw(renderer, size.x, size.y); this.warm = false; this.clear(); this.lay(0); }
  dispose() { this.field.dispose(); this.foam.dispose(); this.fogMap.dispose(); for (const m of [this.mesh, this.bubbles]) { m.geometry.dispose(); m.material.dispose(); } }
  // ── Events ──
  private when(at: number, go: () => void) { const e = this.events; let i = e.length; while (i > 0 && e[i - 1]!.at > at) i--; e.splice(i, 0, { at, go }); }
  /** Places that stay free: circles on the picture (0…aspect, 0…1), e.g. the hero and the words. */
  guard(places: readonly { x: number; y: number; r: number }[]) { this.keep = [...places]; }
  /** What the sheet never bends: a strip from a to b, `r` wide to each side (a standing sword), and a circle (the hero). */
  spare(a: { x: number; y: number }, b: { x: number; y: number }, r: number, hero: { x: number; y: number; r: number }) { (this.u.uLensSword!.value as THREE.Vector4).set(a.x, a.y, b.x, b.y); (this.u.uLensHero!.value as THREE.Vector4).set(hero.x, hero.y, hero.r, r); }
  /** The strongest light behind the glass: where on the picture (0…1, 0…1), how strong. */
  light(x: number, y: number, k: number) { (this.u.uLensLamp!.value as THREE.Vector4).set(x, y, k, 0); }
  /** A few fine drops that fly up and sit. */
  handful(at: number, n: number, spread = .22) { for (let i = 0; i < (this.low ? n >> 1 : n); i++) { const z = this.serial(); this.when(at + spread * rnd(z), () => { const p = this.place(z, .28, .03); this.bead(p.x, p.y, .0016 + .0044 * rnd(z + 3) ** 2.4, z); }); } }
  /** Water thrown at the glass from ONE place, `from` (0…1, 0…1): `large` masses that strike toward the rims and run off over them, `big` lesser ones, torn films between them, `small` drops. All of it is drawn out away from there. */
  splash(at: number, o: { large: number; big: number; small: number; from: { x: number; y: number } }) {
    if (this.reduced) { this.handful(at, o.small >> 2); return; } const A = this.aspect.value, fx = o.from.x * A, fy = o.from.y, first = this.serial(), turn = rnd(first);
    const mass = (x: number, y: number, r: number, z: number, late: number) => { const fly = .10 + .06 * rnd(z + 5), wait = fly + late, dir = Math.atan2(y - fy, x - fx);
      this.when(at + wait - fly, () => { for (let k = 0; k < 4; k++) this.flights.push({ from: this.clock + .010 * k, to: this.clock + fly + .010 * k, x0: fx, y0: fy, x1: x + (k ? 1.6 * r * (rnd(z + 9 + k) - .5) : 0), y1: y + (k ? 1.6 * r * (rnd(z + 19 + k) - .5) : 0), r: (k ? .30 : 1) * r * .80, seed: rnd(z + 7 + k) }); });
      this.when(at + wait, () => this.strike(x, y, r, dir, z)); };
    // The large ones: at the rims, never in the middle third, none opposite another.
    const large = this.low ? 1 : o.large; for (let i = 0; i < large; i++) { const z = this.serial(), left = (i + (turn > .5 ? 1 : 0)) % 2 ? 1 : -1, r = .165 + .055 * rnd(z + 2), near = A / 6 + .55 * r + .04, x = A * .5 + left * (near + (A * .5 - near - .03) * (.45 + .50 * rnd(z + 1))), y = clamp((i === 0 ? .22 : i === 1 ? .70 : .46) + .24 * (rnd(z) - .5), .10, .90); mass(x, y, r, z, .015 + .035 * i + .02 * rnd(z + 4)); }
    const n = this.low ? Math.ceil(o.big / 2) : o.big; for (let i = 0; i < n; i++) { const z = this.serial(), p = this.place(z, .20, .07); mass(p.x, p.y, .022 + .046 * rnd(z + 2) ** 1.8, z, .03 + .15 * rnd(z + 4)); }
    // Between them thin films, torn before they have come to rest.
    for (let i = 0; i < (this.low ? 2 : 7); i++) { const z = this.serial(), w = TAU * (i + .8 * rnd(z)) / 7, from = .30 + .20 * rnd(z + 1), long = .10 + .20 * rnd(z + 2); this.when(at + .05 + .10 * rnd(z + 3), () => { for (let j = 0; j < 11; j++) { const u = j / 10, d = from + long * u, side = .035 * (rnd(z + j * 2.3) - .5) + .05 * u * (rnd(z + 40) - .5), x = fx + d * 1.35 * Math.cos(w) - side * Math.sin(w), y = fy + d * Math.sin(w) + side * Math.cos(w); this.part(x, y, .02 * Math.cos(w), .02 * Math.sin(w), (.010 + .017 * rnd(z + j * 3.1)) * (1 - .45 * u), .03 + .10 * rnd(z + j * 4.7), .10 + .10 * rnd(z + j), rnd(z + j * 5.9) < .34 ? .0016 + .0034 * rnd(z + j * 6.7) : 0, z + j * 1.93, .50, w); } }); }
    for (let i = 0; i < (this.low ? o.small >> 1 : o.small); i++) { const z = this.serial(); this.when(at + .05 + .24 * rnd(z + 1), () => { const p = this.place(z, .20, .05), q = .0017 + .0125 * rnd(z + 3) ** 2.9; this.bead(p.x, p.y, q, z, Math.atan2(p.y - fy, p.x - fx) - Math.PI / 2, 1.25 + 1.0 * rnd(z + 6)); }); }
  }
  /** A thin sheet of water over the whole picture for a few frames. */
  sheet(at: number, strength = 1) { if (!this.reduced) this.when(at, () => { this.sheetAt = this.clock; this.sheetK = strength; }); }
  /** Breath of mist from the corners; it clears from the middle outwards. */
  mist(at: number, strength = 1, seconds = 1.6) { this.when(at, () => { this.fogAt = this.clock; this.fogK = strength * (this.reduced ? .5 : 1); this.fogFor = seconds; this.fog.fill(0); }); }
  /** Air bubbles and a line of foam on the lower rims, that slide off. */
  suds(at: number, n: number) {
    if (this.reduced) return; const N = this.low ? n >> 1 : n, here: Suds[] = []; { // packed now, at the cast, so that no frame of the play has to pay for it
      const A = this.aspect.value, first = this.serial(), flip = rnd(first) < .5 ? -1 : 1;
      for (const [share, place, high, wide] of [[.50, .45, .085, 1.9], [.31, -.36, .050, 2.6], [.19, .275, .030, 1.5]] as const) { const h = this.serial(), cx = A * (.5 + flip * (place + .03 * (rnd(h) - .5))), many = Math.round(N * share), all: Suds[] = [], slide = .010 + .030 * rnd(h + 1), start = at + .28 * rnd(h + 2);
        for (let i = 0; i < 4; i++) here.push({ x: cx + high * wide * .75 * (rnd(h + 3 + i) - .5) * 2, y: high * (.12 + .40 * rnd(h + 9 + i)), r: high * (.55 + .45 * rnd(h + 14 + i)), vy: 0, pull: slide, seed: rnd(h + 19 + i), born: start, life: 1.9 + .7 * rnd(h + 24 + i), film: true });
        for (let i = 0; i < many; i++) { const z = this.serial(), u = i / many, q = u < .035 ? high * (.17 + .13 * rnd(z + 5)) : u < .16 ? .0050 + .0070 * rnd(z + 5) : .0011 + .0034 * rnd(z + 5) ** 1.7; let x = cx, y = high * .14, best = all.length ? 9 : 0;
          if (all.length) for (let k = 0; k < 18; k++) { const o = all[Math.floor(rnd(z + 11 + k) ** 1.2 * all.length)]!, w = TAU * rnd(z + 41 + k), px = o.x + (o.r + q) * .95 * Math.cos(w), py = o.y + (o.r + q) * .95 * Math.sin(w), cost = Math.hypot((px - cx) / wide, Math.max(0, py) * 1.15) + high * .55 * rnd(z + 71 + k); if (cost < best && py > -q * .5 && !all.some(b => Math.hypot(b.x - px, b.y - py) < (b.r + q) * .86)) { best = cost; x = px; y = py; } }
          if (best === 9) continue; const b: Suds = { x, y, r: q, vy: 0, pull: slide, seed: rnd(z + 6), born: start + .16 * rnd(z + 7), life: (.55 + 2.3 * rnd(z + 9) ** .8) * (q > .008 ? 1.15 : 1), film: false }; all.push(b); here.push(b); } }
      for (let i = 0; i < 9; i++) { const z = this.serial(), p = this.place(z, .34, .03); here.push({ x: p.x, y: .04 + .30 * rnd(z + 4) ** 1.6, r: .0030 + .0095 * rnd(z + 5) ** 1.8, vy: 0, pull: .03 + .05 * rnd(z + 8), seed: rnd(z + 6), born: at + .4 * rnd(z + 7), life: .7 + 1.4 * rnd(z + 9), film: false }); } }
    this.when(at, () => { this.bubblesOn.push(...here); });
  }
  clear() { this.drops = []; this.bubblesOn = []; this.flights = []; this.events = []; this.clock = 0; this.n = 0; this.sheetAt = this.fogAt = 99; this.sheetK = this.fogK = 0; (this.u.uLensHow!.value as THREE.Vector4).set(0, 0, 0, 0); (this.u.uLensLamp!.value as THREE.Vector4).z = 0; }
  /** Begin again with this seed. */
  start(seed: number, aspect: number) { this.clear(); this.seed = seed; this.aspect.value = aspect; }

  // ── What sits on the glass ──
  private serial() { return this.seed * 13.7 + this.n++ * 1.618; }
  /** Somewhere on the glass, more at the rims and corners; never on a guarded place. `free`: half width of the empty middle against the width. */
  private place(z: number, free: number, edge: number) { const A = this.aspect.value; for (let k = 0; k < 12; k++) { const u = rnd(z + k * 3.3 + .1) * 2 - 1, v = rnd(z + k * 5.1 + .2), x = A * .5 + Math.sign(u) * A * (free * (.35 + .65 * rnd(z + k)) + (.5 - free) * Math.abs(u) ** .75), y = .02 + .96 * (.5 + Math.sign(v - .5) * .5 * Math.abs(v * 2 - 1) ** .8); if (!this.guarded(x, y, edge)) return { x, y }; } return { x: A * .04, y: rnd(z) }; }
  private guarded(x: number, y: number, edge: number) { return this.keep.some(q => Math.hypot(q.x - x, q.y - y) < q.r + edge); }
  private bead(x: number, y: number, r: number, z: number, rot = 0, st = 1, kind: 0 | 1 | 2 = 0) { if (this.drops.length >= this.cap - 40) return; this.drops.push({ x, y, r, vx: 0, vy: 0, rot, st, level: 1, seed: rnd(z + 17), born: this.clock, kind, hold: .0085 + .0070 * rnd(z + 21), grow: 0, laid: y, gone: false, from: r }); }
  private part(x: number, y: number, dx: number, dy: number, q: number, wait: number, take: number, to: number, z: number, level = .80, along?: number) { if (this.drops.length < this.cap - 60 && !this.guarded(x + dx, y + dy, q)) this.drops.push({ x, y, r: q, vx: 0, vy: 0, rot: (along ?? Math.atan2(dy, dx)) - Math.PI / 2, st: 1, level, seed: rnd(z), born: this.clock, kind: 2, part: { x, y, dx, dy, wait, take, to, level }, hold: 9, grow: 0, laid: y, gone: false, from: q }); }
  /** A mass strikes, coming from the side `dir` points away from: it slides on that way in a ragged body, long tongues ahead of it, short ones behind; their necks tear, tips and body draw together into beads. */
  private strike(x: number, y: number, r: number, dir: number, z: number) {
    const cx = Math.cos(dir), cy = Math.sin(dir), low = this.low; let k = 0; const put = (u: number, v: number, q: number, wait: number, take: number, to: number) => this.part(x, y, r * (u * cx - v * cy), r * (u * cy + v * cx), q, wait, take, to, z + ++k * 1.93);
    // The body: a tongue in itself, broad where it struck, torn and thin at its far end.
    const body = low ? 8 : Math.round(12 + 90 * r); for (let i = 0; i < body; i++) { const u = (i + rnd(z + i * 1.7)) / body, v = .62 * (rnd(z + 60 + i * 2.9) - .5) * (1 - .55 * u) * (1 + .5 * Math.sin(u * 7 + z)); put(-.28 + 1.25 * u, v, r * (.105 + .095 * rnd(z + 70 + i)) * (1 - .38 * u), .10 + .16 * rnd(z + 80 + i), .24, i % 5 === 1 ? Math.min(.023, .009 + .10 * r * rnd(z + 90 + i)) : rnd(z + 95 + i) < .5 ? .0025 + .0060 * rnd(z + 97 + i) ** 1.6 : 0); }
    // Tongues: most of them ahead, no two alike.
    const arms = low ? 5 : Math.round(7 + 5 * rnd(z + 31) + 26 * r); for (let i = 0; i < arms; i++) { const s1 = rnd(z + i * 2.3) - .5, w = Math.sign(s1) * (Math.abs(s1) * 2) ** 1.7 * 2.7, ahead = (.5 + .5 * Math.cos(w)) ** 1.8, long = (.16 + 1.55 * ahead * rnd(z + i * 3.1) ** 1.25 + .22 * rnd(z + i * 3.7)), root = .55 * ahead * rnd(z + i * 1.3), fat = .45 + .95 * rnd(z + i * 5.3) ** 1.5, bend = .55 * (rnd(z + i * 4.7) - .5), n = Math.max(2, Math.round((low ? 3 : 4) + 5 * long * Math.min(1, r / .08)));
      for (let j = 1; j <= n; j++) { const u = j / n, a = w + bend * u, tip = j === n, q = r * fat * (tip ? .042 + .036 * rnd(z + i * 6.7) : .092 * (1 - .74 * u)); put(root + long * u ** .92 * Math.cos(a), long * u ** .92 * Math.sin(a) * .9, q, tip ? .20 + .06 * rnd(z + i) : .055 + .13 * (1 - u) * rnd(z + i + j), tip ? .25 : .09 + .10 * rnd(z + i * 1.9 + j), tip ? Math.min(.0110, q * (.45 + .5 * rnd(z + i * 7.9))) : rnd(z + i * 8.3 + j) < .30 ? .0016 + .0026 * rnd(z + i * 9.1 + j) : 0); } }
    // Drops thrown on ahead, drawn out along their way.
    const out = low ? 8 : Math.round(14 + 120 * r); for (let i = 0; i < out; i++) { const s1 = rnd(z + i * 2.1) - .5, w = dir + Math.sign(s1) * (Math.abs(s1) * 2) ** 1.5 * 1.7, far = r * (.7 + 2.6 * rnd(z + i * 3.7) ** 1.5) * (.35 + .65 * Math.cos((w - dir) * .8)), q = .0015 + .0070 * rnd(z + i * 4.3) ** 2.6, px = x + far * Math.cos(w), py = y + far * Math.sin(w); if (this.guarded(px, py, .02)) continue; this.when(this.clock + .02 + .07 * rnd(z + i), () => this.bead(px, py, q, z + i * 1.31, w - Math.PI / 2, 1.5 + 1.1 * rnd(z + i * 5.9))); }
  }
  /** Bring the glass to this second. The steps are those of the film, whatever the frame rate. */
  update(t: number) {
    let left = Math.min(240, Math.round((t - this.clock) / STEP)); if (left < 0) left = 0; for (; left > 0; left--) this.step(); this.lay(t);
  }
  private step() {
    const t = this.clock += STEP; while (this.events.length && this.events[0]!.at <= t) this.events.shift()!.go();
    const all = this.drops, dry = ease((t - this.last - 2.4) / 1.6);
    for (const d of all) { const age = t - d.born;
      if (d.part) { const p = d.part, go = 1 - (1 - clamp((age + STEP) / (5.5 * STEP))) ** 2.3, k = ease((age - p.wait) / p.take), back = p.to > .002 ? .16 * k : 0; d.x = p.x + p.dx * (go - back); d.y = p.y + p.dy * (go - back) - .10 * age * age * (p.to > .008 ? 1 : .2); d.r = d.from * (.55 + .45 * go) * (1 - k) + p.to * k; d.level = p.level + (1 - p.level) * k; d.st = 1.18 + .5 * (1 - go) - .18 * k; if (k >= 1) { if (p.to < .0009) d.gone = true; else { d.part = undefined; d.kind = 0; d.r = d.from = p.to; d.level = 1; d.born = t; d.laid = d.y; d.hold = .0085 + .0060 * rnd(d.seed * 91); } } continue; }
      d.st += (1 - d.st) * (d.kind === 1 ? 0 : .24);
      if (d.kind === 1) { d.r = d.from * (1 - ease(age / d.hold)); if (d.grow > 0 && d.r < d.grow) { d.kind = 0; d.r = d.from = d.grow; d.level = 1; d.st = 1; d.hold = 9; d.born = t; } else if (d.r < .0006) d.gone = true; continue; }
      // It hangs until it is heavy enough; then it runs, sticks, runs on.
      const heavy = d.r - d.hold, grip = Math.sin(t * (2.1 + 2.6 * d.seed) + d.seed * 40) + .6 * Math.sin(t * (5.3 + 3 * d.seed) + d.seed * 90), want = heavy > 0 && age > .12 && !this.reduced ? (.10 + 34 * heavy) * ease((grip + .75) / 1.1) : 0; d.vy += (want - d.vy) * (want > d.vy ? .10 : .22);
      if (d.vy > .004) { const side = .42 * Math.sin(d.y * 31 + d.seed * 60) + .30 * Math.sin(d.y * 73 + d.seed * 20) + .22 * Math.sin(d.y * 11 + d.seed * 80); d.vx += (side * d.vy - d.vx) * .3; let nx = d.x + d.vx * STEP; const ny = d.y - d.vy * STEP; for (const q of this.keep) { const dx = nx - q.x, l = Math.hypot(dx, ny - q.y), R = q.r + d.r + .01; if (l < R) nx += (dx < 0 ? -1 : 1) * (R - l) * .5; } d.x = nx; d.y = ny; d.rot = Math.atan2(d.vx, d.vy) * .8; d.st = 1 + Math.min(.34, d.vy * .8);
        for (const q of all) {
          if (q === d || q.gone || q.kind === 2 || q.r > d.r * 1.02) continue;
          // Reject distant beads before the exact circular test. A merge changes the next radius.
          const reach = d.r + q.r * .45, dx = q.x - d.x;
          if (Math.abs(dx) >= reach || Math.hypot(dx, q.y - d.y) >= reach) continue;
          if (q.kind === 0 || q.y < d.y - d.r) {
            q.gone = true;
            if (q.kind === 0) d.r = Math.min(.027, Math.cbrt(d.r ** 3 + q.r ** 3));
          }
        }
        // The wet track behind it: it draws thin and breaks; here and there a bead stays.
        if (d.laid - d.y > d.r * .27 && all.length < this.cap) { const z = this.serial(), w = d.r * (.50 + .20 * rnd(z)); all.push({ x: d.x - d.vx * STEP * 2, y: d.y + d.r * 1.25, r: w, vx: 0, vy: 0, rot: d.rot, st: 1.5, level: .74, seed: rnd(z + 1), born: t, kind: 1, hold: .30 + .55 * rnd(z + 2), grow: rnd(z + 3) < .20 ? .0014 + .0026 * rnd(z + 4) ** 1.6 : 0, laid: 0, gone: false, from: w }); d.laid = d.y; d.r -= d.r * .0042; }
        this.wipe(d.x, d.y, d.r * 1.25); if (d.y < -.05) d.gone = true; }
      else { d.vx *= .6; if (d.r > .002) this.wipe(d.x, d.y, d.r * 1.05); }
      if (dry > 0) { d.r -= (.00004 + .00016 * dry) * (.5 + d.seed); if (d.r < .0009) d.gone = true; } }
    // Preserve insertion order, including beads just appended by the simulation.
    let n = 0;
    for (const d of all) if (!d.gone) all[n++] = d;
    all.length = n;
    n = 0;
    for (const b of this.bubblesOn) {
      b.vy += (b.pull * ease((t - b.born - .35) / .9) - b.vy) * .06;
      b.y -= b.vy * STEP;
      if (t < b.born + b.life && b.y > -.02) this.bubblesOn[n++] = b;
    }
    this.bubblesOn.length = n;
    n = 0;
    for (const f of this.flights) if (t < f.to) this.flights[n++] = f;
    this.flights.length = n;
    if (t > this.fogAt && t < this.fogAt + this.fogFor + 1) for (let i = 0; i < this.fog.length; i++) this.fog[i] = this.fog[i]! * .994;
  }
  /** Second of the last thing that struck: from then on it dries. */
  private get last() { return this.dryFrom; } private dryFrom = 1e9;
  /** From this second on the glass dries. */
  dry(at: number) { this.dryFrom = at - 2.4; }
  private wipe(x: number, y: number, r: number) { const A = this.aspect.value, gx = x / A * FOG_W, gy = y * FOG_H, gr = Math.max(.75, r * FOG_H); for (let j = Math.max(0, Math.floor(gy - gr)); j <= Math.min(FOG_H - 1, gy + gr); j++) for (let i = Math.max(0, Math.floor(gx - gr)); i <= Math.min(FOG_W - 1, gx + gr); i++) { const k = 1 - Math.hypot(i + .5 - gx, j + .5 - gy) / gr; if (k > 0) { const o = j * FOG_W + i; this.fog[o] = Math.max(this.fog[o]!, Math.min(1, k * 2.2)); } } }
  /** Hand the drops to the picture. */
  private upload(g: THREE.InstancedBufferGeometry, count: number) {
    g.instanceCount = count;
    for (const key of LENS_ATTRIBUTES) {
      const q = g.getAttribute(key) as THREE.InstancedBufferAttribute;
      q.clearUpdateRanges(); q.addUpdateRange(0, count * 4); q.needsUpdate = true;
    }
  }
  private lay(t: number) {
    let n = 0; { const g = this.mesh.geometry, a = g.getAttribute("iA"), b = g.getAttribute("iB"); for (const d of this.drops) { if (n >= this.cap || d.r <= 0) continue; const run = d.kind === 0 && d.vy > .03; a.setXYZW(n, d.x, d.y, d.r / RIM, run ? 1 : 0); b.setXYZW(n++, d.rot, d.st, d.level, d.seed); } } this.upload(this.mesh.geometry, n);
    let s = 0; { const g = this.bubbles.geometry, a = g.getAttribute("iA"), b = g.getAttribute("iB"); for (const q of this.bubblesOn) { if (s >= 660) break; const end = (t - q.born - q.life + .05) / .05, pop = q.film ? 0 : clamp(end), k = ease((t - q.born) / .10) * (q.film ? 1 - ease((t - q.born - q.life + .6) / .6) : 1 - pop); if (k <= 0) continue; a.setXYZW(s, q.x, q.y, q.r * (1 + .22 * pop), q.film ? 2 : 0); b.setXYZW(s++, 0, 1, k, q.seed); }
      for (const f of this.flights) { const u = (t - f.from) / (f.to - f.from); if (u <= 0 || u > 1 || s >= 699) continue; const go = u ** 1.9, dx = f.x1 - f.x0, dy = f.y1 - f.y0; a.setXYZW(s, f.x0 + dx * go, f.y0 + dy * go, f.r * (.16 + 1.15 * u ** 1.9), 1); b.setXYZW(s++, Math.atan2(dy, dx) - Math.PI / 2, 1.8 - .6 * u, .66 * ease(u / .2), f.seed); } } this.upload(this.bubbles.geometry, s);
    const age = (t - this.sheetAt) / STEP, sheet = age < 0 ? 0 : this.sheetK * ease((age + .8) / 1.2) * (1 - ease((age - 2.4) / 2.2)), tail = age < 0 ? 0 : this.sheetK * ease(age / 3) * (1 - ease((age - 10) / 26)), g = t - this.fogAt, fog = g < 0 ? 0 : this.fogK * ease(g / .45) * (1 - ease((g - .35 * this.fogFor) / (.65 * this.fogFor)));
    if (fog > .002) { for (let i = 0; i < this.fog.length; i++) this.fogBytes[i] = this.fog[i]! * 255; this.fogMap.needsUpdate = true; } this.count = n + s; (this.u.uLensHow!.value as THREE.Vector4).set(n + s > 0 || sheet + tail + fog > .002 ? 1 : 0, sheet, fog, tail); (this.u.uLensFrom!.value as THREE.Vector4).set(this.aspect.value * .5, .42, Math.max(0, age), clamp((g - .3 * this.fogFor) / (.7 * this.fogFor)));
  }
  private draw(renderer: THREE.WebGLRenderer, w: number, h: number) {
    if (!this.warm && !this.count) return; const k = this.low ? .5 : 1, W = Math.max(8, Math.round(w * k)), H = Math.max(8, Math.round(h * k)); if (this.field.width !== W || this.field.height !== H) { this.field.setSize(W, H); if (!this.dropsOnly) this.foam.setSize(W, H); } if (h > 8) this.aspect.value = w / h; if (this.warm) { this.mesh.geometry.instanceCount = this.bubbles.geometry.instanceCount = 1; }
    const target = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), auto = renderer.autoClear; renderer.getClearColor(this.cleared); renderer.setClearColor(0, 0); renderer.autoClear = true; renderer.setRenderTarget(this.field); renderer.render(this.scene, this.camera);
    if (!this.dropsOnly) {
      renderer.setRenderTarget(this.foam);
      if (this.bubbles.geometry.instanceCount) renderer.render(this.sudsScene, this.camera);
      else renderer.clear();
    }
    renderer.setRenderTarget(target); renderer.setClearColor(this.cleared, alpha); renderer.autoClear = auto;
  }
}
/** uLensHow: on, sheet, mist, what runs off after the sheet · uLensLamp: x, y (0…1), strength · uLensFrom: where the sheet struck (x, y), its age in frames, how far the mist has cleared. */
const HEAD = /* glsl */ `
uniform sampler2D uLens, uSuds, uFog, uLensNoise; uniform vec4 uLensHow, uLensLamp, uLensFrom, uLensSword, uLensHero; uniform vec3 uLensGlow; const float LENS_EDGE = ${EDGE.toFixed(3)}, LENS_RIM = ${RIM.toFixed(5)};
/** The sheet: waves that run outwards from where it struck, none a circle, strong here, almost nothing there. Out: along the way out how much it bends (−1…1), how strong it is there. */
vec2 lensSheet(vec2 o, float s) { float d = length(o), a = atan(o.y, o.x), q = d * (1. + .16 * sin(a * 2. + 1.3) + .11 * sin(a * 3. - .7) + .06 * sin(a * 5. + 2.)) + .10 * (textureLod(uLensNoise, o * .55 + .2, 2.5).r - .5); return vec2(sin(q * 24. - s * 2.1) * .7 + sin(q * 41. - s * 3.3 + 1.) * .3, smoothstep(.30, .62, .5 + .30 * sin(a * 2. - .5) + .22 * sin(a * 3. + 2.1) + .7 * (textureLod(uLensNoise, o * .8 + .6, 2.5).r - .5)) * smoothstep(0., .20, .26 * (s + 1.2) - q)); }
`;
/** Where the eye looks through each point of the glass. */
const BEND = /* glsl */ `
          vec2 eyeUv = vUv; float lensOn = 0., lensRho = 0., lensSize = 0., lensFilm = 0., lensShine = 0., lensBand = 0., lensFog = 0.; vec2 lensDir = vec2(0.);
          if (uLensHow.x > .5) {
            vec2 g9 = vUv * vec2(uAspect, 1.); vec4 L9 = texture2D(uLens, vUv); vec2 bend = vec2(0.);
            if (L9.r > .02) {
              lensOn = clamp((L9.r - LENS_EDGE) / max(fwidth(L9.r), 1e-4) + .5, 0., 1.); float R9 = L9.a / L9.r, l9 = length(L9.gb), t9 = l9 / L9.r * R9 * .25, q9 = t9 < .001 ? t9 : (sqrt(1. + 4. * t9 * t9) - 1.) / (2. * t9), e9 = 1. - q9 * q9, many9 = L9.r / max(e9 * e9, .02), rimq = sqrt(max(.04, 1. - sqrt(min(.92, LENS_EDGE / many9)))), rim9 = max(R9 * rimq, 1e-4); // slope against thickness: the same for one drop as for ten that have run together
              lensSize = rim9; lensRho = min(q9 / rimq, 1.); lensDir = -L9.gb / max(l9, 1e-5);
              // A bead is a strong small lens: behind its middle lies its own middle, toward its rim the eye is thrown far over to the other side: the picture stands on its head in it.
              float turn9 = clamp(.040 / rim9, 1.9, 3.4); bend -= lensDir * rim9 * lensRho * (turn9 + 1.1 * pow(lensRho, 4.)) * lensOn;
            }
            #ifndef LENS_DROPS_ONLY
            float film9 = uLensHow.y; if (film9 > .002) { vec2 o9 = g9 - uLensFrom.xy, sw = lensSheet(o9, uLensFrom.z), ab = uLensSword.zw - uLensSword.xy; float k9 = clamp(dot(g9 - uLensSword.xy, ab) / max(dot(ab, ab), 1e-4), 0., 1.), clear9 = smoothstep(uLensHero.w, uLensHero.w + .16, length(g9 - uLensSword.xy - ab * k9)) * smoothstep(uLensHero.z, uLensHero.z + .14, length(g9 - uLensHero.xy)); vec2 e9 = min(vUv, 1. - vUv); float rim8 = smoothstep(.0, .11, min(e9.x * uAspect, e9.y));
              lensFilm = film9 * sw.y * clear9; bend += normalize(o9 + 1e-5) * .025 * sw.x * lensFilm * rim8 * (1. - .75 * lensOn); lensBand = sw.x * lensFilm * .55; }
            if (uLensHow.z > .002) { vec2 m9 = (vUv - .5) * vec2(1.02, 1.08); float c9 = smoothstep(.30 + .34 * uLensFrom.w, .74, length(m9) + .16 * (texture2D(uLensNoise, g9 * .55 + .2).r - .5)); lensFog = uLensHow.z * c9 * (1. - .92 * texture2D(uFog, vUv).r) * (1. - lensOn); }
            #endif
            eyeUv = abs(vUv + bend / vec2(uAspect, 1.)); eyeUv = .999 - abs(.999 - eyeUv); // beyond its edge the picture is mirrored, never drawn out
          }`;
/** Behind mist the picture is soft; inside a bead many of its points fall on one. */
const HAZE = /* glsl */ `
          if (lensOn > .01 && lensSize > .0022) { vec2 k9 = 2.4 / vec2(uAspect * 1080., 1080.); vec3 s9 = texture2D(tDiffuse, eyeUv + k9 * vec2(.9, .35)).rgb + texture2D(tDiffuse, eyeUv + k9 * vec2(-.35, .9)).rgb + texture2D(tDiffuse, eyeUv + k9 * vec2(-.9, -.35)).rgb + texture2D(tDiffuse, eyeUv + k9 * vec2(.35, -.9)).rgb; c = mix(c, s9 * .25, .75 * lensOn); }
          if (lensFog > .01) { vec2 k9 = 7. / vec2(uAspect * 1080., 1080.); vec3 s9 = vec3(0.); for (int i = 0; i < 8; i++) { float a9 = float(i) * 2.399 + .4, r9 = sqrt((float(i) + .6) / 8.); s9 += min(texture2D(tDiffuse, eyeUv + k9 * r9 * vec2(cos(a9), sin(a9))).rgb, vec3(1.6)); } c = mix(c, s9 / 8., min(1., lensFog * 1.6)); }
          `;
/** The water itself: thin dark line at its rim, a bright crescent on the side of the light, the light gathered on the other, a sharp glint. */
const SHINE = /* glsl */ `
          if (uLensHow.x > .5) {
            vec2 g9 = vUv * vec2(uAspect, 1.);
            if (lensOn > .003) { vec2 to9 = uLensLamp.xy * vec2(uAspect, 1.) - g9, l9 = normalize(mix(vec2(-.42, .90), to9 / max(length(to9), .02), clamp(uLensLamp.z * .55, 0., .75))); float q9 = dot(lensDir, l9), rho = lensRho, big = smoothstep(.0014, .0050, lensSize), base = dot(c, vec3(.25, .55, .20));
              // The picture stands on its head in it: what is above lies below, so its foot is bright and its brow dark; then rim, crescent, glint.
              c *= mix(1.15, 1.30 - .62 * smoothstep(-.75, .85, rho * lensDir.y), .4 + .6 * big) * (1. - .70 * smoothstep(.72, 1., rho) * (.60 - .40 * q9));
              float cres = smoothstep(.50, .84, rho) * smoothstep(1., .90, rho) * pow(clamp(q9 * .5 + .5, 0., 1.), 5.), caus = smoothstep(.10, .72, rho) * smoothstep(1., .74, rho) * pow(clamp(-q9 * .5 + .5, 0., 1.), 4.), spot = smoothstep(.25, .07, length(lensDir * rho - l9 * .55) * (1. + .5 * abs(dot(lensDir, vec2(-l9.y, l9.x)))));
              float power = .45 + .60 * uLensLamp.z; c += lensOn * ((vec3(.50, .74, .82) * cres * 1.15 + vec3(.13, .42, .50) * caus * 1.05) * power * (.60 + 1.5 * min(base, .6)) + (vec3(.95, 1.10, 1.15) + uLensGlow) * spot * (.70 + .80 * uLensLamp.z) * mix(.55, 1., big)); }
            #ifndef LENS_DROPS_ONLY
            c = mix(c, c * .88 + vec3(.016, .075, .092), .75 * lensFilm); c *= 1. + .55 * lensBand; c += vec3(.10, .26, .30) * max(0., lensBand) * .55 + vec3(.50, .74, .80) * lensShine * .62; // where it swells it gathers the light, where it is hollow it is dark
            if (lensFog > .003) c = mix(c, c * .82 + vec3(.17, .25, .28) * (.45 + .55 * uDim + .5 * uLensLamp.z), min(.25, lensFog * .25) / .25 * .62);
            vec4 s9 = texture2D(uSuds, vUv); c = c * (1. - s9.a) + s9.rgb * (.50 + .50 * uDim + .30 * uLensLamp.z);
            #endif
          }
          `;
