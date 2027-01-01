/**
 * Draws every damage number in one instanced call: painted digits, ink, glow, shards and sparks.
 * The texture is baked by scripts/art/damage-digits-atlas.mjs; its boxes live in damage-glyphs.ts.
 */
import * as THREE from "three";
import { watchWarmResource } from "./renderer-loans";
import { ATLAS_H, ATLAS_W, BURSTS, CUT, GOLD, MIDDLE, ROW, STAR, STROKE, SWORD, UNIT } from "./damage-glyphs";
import type { DamageRow, Pack } from "./damage-numbers";

const FILE = "/assets/immortality-cultivation/ui/damage-digits/atlas.v1.webp";
const MAX = 1800,
  STRIDE = 24;
/** What an instance paints. Gold digits add 8. */
const enum Paint {
  Whole,
  Edge,
  Face,
  Halo,
  Mask,
  Glow,
  Spark,
}
const NONE = 99;
export const SPARKS = 34,
  FALL_S = 0.3,
  SPARK_S = 0.62;

/** Two stops of a painted face, dark facet and middle; the lit facet is always near white. */
export interface Tint {
  readonly deep: readonly [number, number, number];
  readonly mid: readonly [number, number, number];
  /** Brown-black ink for warm faces, blue-black for the rest. */
  readonly warm: boolean;
}
const rgb = (c: number): [number, number, number] => [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
const make = (deep: number, mid: number, warm = false): Tint => ({ deep: rgb(deep), mid: rgb(mid), warm });
export const MOLTEN = make(0xc8400c, 0xffc040, true);
/** Keyed by the element colour the callers already send. Values measured on the approved sheet of 27/12/2026. */
const TINTS = new Map<number, Tint>([
  [0xffdb8f, make(0x0f589b, 0x4fa9e6)], // kim: sword steel
  [0x82deff, make(0x0a6796, 0x4fc0e4)], // thuy: ice
  [0x91efbf, make(0x0c8560, 0x53c79c)], // moc: jade
  [0xf0b073, make(0x6f6a1c, 0xbdb455, true)], // tho: earth
  [0xff9053, make(0xb44c08, 0xfc9a40, true)], // hoa: fire
  [0xb49cff, make(0x4c0fa2, 0x9d72f2)], // loi: thunder and the void
  [0xfdf6e3, make(0x0f589b, 0x4fa9e6)],
  [0xffa3b4, make(0xa80f34, 0xff6c88, true)], // the hero is hurt
  [0x85ffcf, make(0x0a8a5c, 0x63e6b0)], // the hero heals
  [0xaee7ff, make(0x3b76ac, 0x9fdcfa)], // a blocked blow
]);
/** Any other colour (the skill lab sends its own) gets a ramp once and keeps it. */
export function tintOf(color: number): Tint {
  let tint = TINTS.get(color);
  if (!tint) {
    const [r, g, b] = rgb(color), top = Math.max(r, g, b, 0.01), low = Math.min(r, g, b);
    const pure = (v: number) => ((v - low * 0.6) / (top - low * 0.6)) * 0.95;
    const mid: [number, number, number] = [pure(r), pure(g), pure(b)];
    tint = { mid, deep: [mid[0] * 0.5, mid[1] * 0.42, mid[2] * 0.62], warm: r > b };
    TINTS.set(color, tint);
  }
  return tint;
}

const vertexShader = `
attribute vec4 place, local, cell, state, deep, mid;
uniform vec2 viewport;
varying vec2 tex, quad, spot;
varying vec4 vState, vDeep, vMid;
void main(){
  vec2 q = vec2(uv.x,1.-uv.y);
  vec2 l = local.xy + (q-.5)*local.zw;
  float c = cos(place.z), s = sin(place.z);
  vec2 p = place.xy + vec2(l.x*c-l.y*s, l.x*s+l.y*c)*place.w;
  gl_Position = vec4(p/viewport*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
  tex = cell.xy + q*cell.zw; quad = q; spot = l;
  vState = state; vDeep = deep; vMid = mid;
}`;
const fragmentShader = `
uniform sampler2D atlas;
varying vec2 tex, quad, spot;
varying vec4 vState, vDeep, vMid;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y); }
void main(){
  float kind=vState.x, alpha=vState.y, heat=vState.z, front=vState.w;
  if (kind>3.5 && kind<7.5) {
    vec2 d=quad*2.-1.;
    if (kind<4.5) {
      // A painted stroke: channel in heat, eaten outwards from the middle, additive share in mid.a.
      vec3 t=texture2D(atlas,tex).rgb;
      float m = heat<.5 ? t.r : heat<1.5 ? t.g : t.b;
      float w = max(fwidth(m)*.75,.06);
      float a = smoothstep(.5-w,.5+w,m);
      if (front>0.) a *= smoothstep(front-.14,front+.06,length(d)+.34*noise(spot*9.)-.12);
      a *= alpha;
      gl_FragColor=vec4(vDeep.rgb*a,a*(1.-vMid.a));
    } else if (kind<5.5) {
      float r=length(d);
      float g=(exp(-r*r*4.2)-.015)*(1.-smoothstep(.75,1.,r))*alpha;
      gl_FragColor=vec4(vDeep.rgb*g,g*vMid.a);
    } else {
      float a=texture2D(atlas,tex).r*alpha;
      gl_FragColor=vec4(mix(vDeep.rgb,vec3(1.),heat*a)*a,0.);
    }
    return;
  }
  bool gold = kind>7.5;
  if (gold) kind-=8.;
  // The cut: this half keeps one side of a line through the middle.
  float slope=vMid.a, rim=0.;
  if (slope!=0.) {
    float side=(spot.y+abs(slope)*spot.x)*sign(slope);
    if (side<0.) discard;
    rim=smoothstep(.07,0.,side);
  }
  float keep=1.;
  if (front<90.) {
    // Torn along the brush hairs of the ink edge, up and to the right.
    vec2 hair=vec2(spot.x*.83-spot.y*.56,spot.x*.56+spot.y*.83);
    float n=.7*noise(hair*vec2(3.2,19.))+.3*noise(hair*vec2(9.,44.));
    float k=spot.x+.3*spot.y+(n-.5)*.85-front;
    keep=smoothstep(0.,.045,k);
    rim=max(rim,smoothstep(.2,.02,k));
    if (keep<=0.) discard;
  }
  if (kind>2.5) {
    // Halo: the digit's own silhouette from a small mip, so the light hugs its shape.
    float a=texture2D(atlas,tex,2.6).a;
    vec2 b=smoothstep(vec2(0.),vec2(.1,.08),quad)*smoothstep(vec2(0.),vec2(.1,.08),1.-quad);
    a*=b.x*b.y*alpha*keep;
    gl_FragColor=vec4(vDeep.rgb*a*heat,a*.62);
    return;
  }
  vec4 t=texture2D(atlas,tex,-.55);
  if (t.a<.004) discard;
  vec3 body; float face;
  if (gold) {
    body=t.rgb/t.a;
    face=smoothstep(.36,.56,body.r);
  } else {
    float tone=t.r/t.a;
    face=clamp(t.g/t.a,0.,1.);
    body=mix(vDeep.rgb,vMid.rgb,clamp((tone-.26)/.36,0.,1.));
    body=mix(body,mix(vec3(.985,1.,1.),vMid.rgb,.04),smoothstep(.52,.97,tone));
  }
  vec3 glow=gold ? vec3(1.,.86,.42) : vMid.rgb;
  float band=spot.x+.5*spot.y-vDeep.a;
  float sheen=smoothstep(.2,0.,abs(band))+.55*smoothstep(.07,0.,abs(band+.3));
  body=mix(body,vec3(1.),clamp(max(heat*.93,sheen*.92),0.,1.));
  body=mix(body,mix(glow,vec3(1.),.7),rim);
  vec3 ink=gold ? min(t.rgb/t.a,vec3(.34,.05,.03)) : vMid.r>vMid.b ? vec3(.13,.06,.02) : vec3(.085,.06,.235);
  ink=mix(ink,glow,rim*.85);
  float a=t.a*alpha*keep;
  if (kind>1.5) { gl_FragColor=vec4(body*face,face)*a; return; }
  if (kind>.5) { gl_FragColor=vec4(ink*a,a); return; }
  gl_FragColor=vec4(mix(ink,body,face)*a,a);
}`;

const fract = (x: number) => x - Math.floor(x);
/** Cheap repeatable scatter: spark `i` of number `seed` always flies the same way. */
const rand = (seed: number, i: number) => fract(Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453);
const out3 = (t: number) => 1 - (1 - t) ** 3;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const STEEL: readonly [number, number, number] = [0.05, 0.085, 0.12];
const EMBER: readonly [number, number, number] = [0.27, 0.035, 0.02];
const OCHRE: readonly [number, number, number] = [0.68, 0.53, 0.22];
const HOT: readonly [number, number, number] = [1, 0.985, 0.94];

// Only the immutable pixels and sampler are shared. Each overlay can stop
// waiting independently, including while decode() is still outstanding.
type Receive = (texture?: THREE.Texture) => void;
class DigitSheet {
  private static readonly full = new WeakMap<THREE.WebGLRenderer, DigitSheet>();
  private static readonly halfSize = new WeakMap<THREE.WebGLRenderer, DigitSheet>();
  private readonly users = new Set<Receive>();
  private texture?: THREE.Texture;
  private retry?: ReturnType<typeof setTimeout>;

  private constructor(private readonly half: boolean, private readonly renderer?: WeakRef<THREE.WebGLRenderer>) {}

  static acquire(half: boolean, gl: THREE.WebGLRenderer | undefined, receive: Receive) {
    const pool = half ? this.halfSize : this.full;
    let sheet = gl && pool.get(gl);
    if (!sheet) {
      sheet = new DigitSheet(half, gl && new WeakRef(gl));
      if (gl) pool.set(gl, sheet);
      sheet.users.add(receive);
      void sheet.load(0);
    } else {
      sheet.users.add(receive);
      if (sheet.texture) receive(sheet.texture);
    }
    return sheet;
  }

  private detach() {
    const gl = this.renderer?.deref();
    const pool = this.half ? DigitSheet.halfSize : DigitSheet.full;
    // A later HUD may already have retried after our last failure.
    if (gl && pool.get(gl) === this) pool.delete(gl);
  }

  release(receive: Receive) {
    this.users.delete(receive);
    if (this.users.size) return;
    this.detach();
    clearTimeout(this.retry);
    this.texture?.dispose();
    this.texture = undefined;
  }

  private async load(attempt: number) {
    try {
      await this.loadImage();
    } catch {
      if (!this.users.size) return;
      if (attempt < 2) {
        this.retry = setTimeout(() => void this.load(attempt + 1), attempt === 0 ? 1000 : 3000);
        return;
      }
      this.detach();
      console.warn("Damage numbers: failed to load " + FILE + " after 3 attempts.");
    }
    for (const receive of this.users) receive(this.texture);
  }
  private async loadImage() {
    const image = new Image();
    image.src = FILE;
    await image.decode();
    if (!this.users.size) return;
    let source: TexImageSource = image;
    if (this.half) {
      const canvas = document.createElement("canvas");
      canvas.width = ATLAS_W / 2;
      canvas.height = ATLAS_H / 2;
      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      source = canvas;
    }
    const texture = new THREE.Texture(source as HTMLImageElement);
    texture.flipY = false;
    texture.premultiplyAlpha = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.needsUpdate = true;
    const gl = this.renderer?.deref();
    if (gl) watchWarmResource(gl, texture);
    this.texture = texture;
  }
}

export class DamageAtlas {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly viewport = new THREE.Vector2();
  private readonly material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { atlas: { value: null }, viewport: { value: this.viewport } },
  });
  private readonly data = new Float32Array(MAX * STRIDE);
  private readonly buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1);
  private readonly range = { start: 0, count: 0 };
  private texture?: THREE.Texture;
  private disposed = false;
  private sheet?: DigitSheet;
  private readonly receive = (texture?: THREE.Texture) => {
    this.texture = texture;
    this.material.uniforms.atlas!.value = texture ?? null;
    this.finish();
  };
  private finish!: () => void;
  private readonly ready = new Promise<void>((resolve) => { this.finish = resolve; });
  count = 0;
  constructor(private readonly half = false, gl?: THREE.WebGLRenderer) {
    const quad = new THREE.PlaneGeometry(1, 1);
    this.geometry.setIndex(quad.index);
    this.geometry.setAttribute("position", quad.attributes.position!);
    this.geometry.setAttribute("uv", quad.attributes.uv!);
    quad.dispose();
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    ["place", "local", "cell", "state", "deep", "mid"].forEach((name, i) =>
      this.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)),
    );
    const mesh = new THREE.Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    if (gl) watchWarmResource(gl, this.geometry);
    this.sheet = DigitSheet.acquire(half, gl, this.receive);
  }
  bytes() {
    return Math.ceil((ATLAS_W * ATLAS_H * 4 * 4) / 3 / (this.half ? 4 : 1));
  }
  async warm(gl: THREE.WebGLRenderer) {
    if (this.disposed) return;
    await this.ready;
    if (this.disposed || !this.texture) return;
    // Three replaces properties on context restore. A prior warm is valid
    // only for this generation and this uploaded texture version.
    const props = gl.properties?.get(this.texture) as { __version?: number; __webglTexture?: WebGLTexture } | undefined;
    if (!props?.__webglTexture || props.__version !== this.texture.version) gl.initTexture(this.texture);
    await gl.compileAsync(this.scene, this.camera);
  }
  /** One instance. Offsets and sizes are in units of `unit` px, turned by `turn` round (x, y). */
  private put(
    x: number, y: number, turn: number, unit: number, ox: number, oy: number, w: number, h: number,
    u: number, v: number, du: number, dv: number, paint: number, alpha: number, heat: number, front: number,
    deep: readonly [number, number, number], sheen: number, mid: readonly [number, number, number], last: number,
  ) {
    if (this.count >= MAX || alpha <= 0.004) return;
    const d = this.data;
    let i = this.count++ * STRIDE;
    d[i++] = x; d[i++] = y; d[i++] = turn; d[i++] = unit;
    d[i++] = ox; d[i++] = oy; d[i++] = w; d[i++] = h;
    d[i++] = u / ATLAS_W; d[i++] = v / ATLAS_H; d[i++] = du / ATLAS_W; d[i++] = dv / ATLAS_H;
    d[i++] = paint; d[i++] = alpha; d[i++] = heat; d[i++] = front;
    d[i++] = deep[0]; d[i++] = deep[1]; d[i++] = deep[2]; d[i++] = sheen;
    d[i++] = mid[0]; d[i++] = mid[1]; d[i++] = mid[2]; d[i] = last;
  }
  private stroke(m: readonly [number, number, number, number, number], x: number, y: number, turn: number, unit: number, w: number, h: number,
    color: readonly [number, number, number], alpha: number, eaten: number, add: number) {
    this.put(x, y, turn, unit, 0, 0, w, h, m[0], m[1], m[2], m[3], Paint.Mask, alpha, m[4], eaten, color, 0, color, add);
  }
  private glyphs(r: DamageRow, paint: number, x: number, y: number, turn: number, unit: number, alpha: number, heat: number, sheen: number, front: number, cut: number) {
    const set = r.gold ? GOLD : SWORD, tint = r.gold ? MOLTEN : r.tint, kind = paint + (r.gold && paint !== Paint.Halo ? 8 : 0);
    const deep = paint === Paint.Halo ? tint.mid : tint.deep;
    for (let i = 0; i < r.length; i++) {
      const g = set[r.codes[i]!];
      if (!g) continue;
      const small = i >= r.suffix ? 0.62 : 1, land = r.landing(i), scale = small * (1 + land * 0.35);
      this.put(x, y, turn, unit, r.offsets[i]! - r.units * 0.5, (ROW * 0.5 - MIDDLE) / UNIT + (i >= r.suffix ? 0.16 : 0) + r.bob(i) - land * 0.12,
        (g[2] / UNIT) * scale, (ROW / UNIT) * scale, g[0], g[1], g[2], ROW, kind, alpha, heat, front, deep, sheen, tint.mid, cut);
    }
  }
  /** A foe's own small number, a plain word near the hero, or anything in Simple. */
  small(r: DamageRow, cut = 0) {
    this.glyphs(r, Paint.Whole, r.x, r.y, r.turn, r.size, r.alpha, r.heat, NONE, NONE, cut);
  }
  /** Behind everything: the coloured light and the ink the number is struck on. */
  back(p: Pack) {
    if (p.quiet) return;
    const t = p.age, crit = p.gold, tint = crit ? MOLTEN : p.tint, unit = p.size / p.pop;
    const life = crit ? 0.62 : 0.42, eaten = clamp01((t - life * 0.6) / (life * 0.4)), gone = p.fall >= 0 ? clamp01(1 - p.fall / 0.12) : 1;
    // The light opens on the strike, then stays as a low ember under the number while it lives.
    const flash = clamp01(1 - t / 0.2), pulse = clamp01(1 - p.idle / 0.16);
    this.put(p.x, p.y, 0, unit, 0, 0, p.units + 2.6 + flash, 2.5 + flash, 0, 0, 1, 1, Paint.Glow, (0.2 + 0.42 * flash + 0.14 * pulse) * gone * p.alpha, 0, 0, tint.mid, 0, tint.mid, 0.12);
    if (eaten >= 1) return;
    const grow = 0.62 + 0.38 * out3(clamp01(t / 0.07)), a = p.seed % 6, b = (p.seed * 7 + 3) % 6, spin = rand(p.seed, 5) * 6.28;
    const wide = crit ? 3.5 : 2.75, reach = eaten * 1.25;
    this.stroke(BURSTS[b === a ? (b + 1) % 6 : b]!, p.x, p.y, spin + 1.9, unit, wide * grow, wide * 0.8 * grow, crit ? OCHRE : tint.mid, (crit ? 0.9 : 0.6) * gone, reach, crit ? 0.1 : 0.35);
    this.stroke(BURSTS[a]!, p.x, p.y, spin, unit, wide * 1.15 * grow, wide * 0.95 * grow, crit ? EMBER : STEEL, 0.94 * gone, reach, 0);
  }
  /** The big number itself. */
  pack(p: Pack) {
    const { x, y, turn, size } = p, cut = p.split;
    if (p.ghost > 0) {
      this.glyphs(p, Paint.Face, x, y, turn, p.ghostSize, p.ghost, 0.75, NONE, NONE, 0);
    }
    for (let half = 0; half < (cut > 0 ? 2 : 1); half++) {
      // Halves slide along the blade's line and drift apart from it.
      const sign = half ? 1 : -1, slope = cut > 0 ? sign * p.slope : 0;
      const dx = cut > 0 ? sign * cut * size * 0.2 : 0, dy = cut > 0 ? sign * cut * size * 0.17 : 0, lean = turn + sign * cut * 0.05;
      this.glyphs(p, Paint.Halo, x + dx, y + dy, lean, size, p.alpha * 0.9, 0.34 + 0.5 * p.heat, NONE, p.front, slope);
      this.glyphs(p, Paint.Edge, x + dx, y + dy, lean, size, p.alpha, p.heat, NONE, p.front, slope);
      this.glyphs(p, Paint.Face, x + dx, y + dy, lean, size, p.alpha, p.heat, p.sheen, p.front, slope);
    }
  }
  total(r: DamageRow) {
    const left = r.front > 90 ? 1 : clamp01(0.5 - r.front / (r.units + 0.9));
    this.stroke(STROKE, r.x + r.size * 0.12, r.y + r.size * 0.06, -0.045, r.size / r.pop, (r.units + 1.25) * clamp01(0.35 + r.age * 7), 1.5, STEEL, 0.6 * r.alpha * left, 0, 0);
    this.glyphs(r, Paint.Edge, r.x, r.y, r.turn, r.size, r.alpha, r.heat, NONE, r.front, 0);
    this.glyphs(r, Paint.Face, r.x, r.y, r.turn, r.size, r.alpha, r.heat, r.sheen, r.front, 0);
  }
  /** In front: the shards of a crit, the blade that cuts a finished pack, the sparks a number dies into. */
  front(p: Pack) {
    if (p.quiet) return;
    const unit = p.size / p.pop, tint = p.gold ? MOLTEN : p.tint, seed = p.seed;
    if (p.gold && p.age < 0.5) {
      // Splinters of molten gold, drawn out along their flight.
      for (let i = 0; i < 9; i++) {
        const life = 0.24 + 0.2 * rand(seed, i), t = p.age / life;
        if (t >= 1) continue;
        const a = (i + 0.8 * rand(seed, i + 9)) * 0.698, far = 0.3 + (1.1 + 0.9 * rand(seed, i + 20)) * out3(t);
        const dx = Math.cos(a) * far * (0.5 + p.units * 0.34), dy = Math.sin(a) * far + 0.45 * t * t;
        const long = (0.42 + 0.4 * rand(seed, i + 31)) * (1 - 0.6 * t), thin = (0.11 + 0.07 * rand(seed, i + 41)) * (1 - t);
        this.stroke(CUT, p.x + dx * unit, p.y + dy * unit, Math.atan2(dy, dx), unit, long, thin, t < 0.2 ? HOT : tint.mid, 1, 0, 0.5);
      }
    }
    if (p.cutAge >= 0 && p.cutAge < 0.22) {
      const t = p.cutAge, run = clamp01(t / 0.05), thin = 1 - clamp01((t - 0.05) / 0.17), long = p.units + 2.2, dir = p.turn - Math.atan(p.slope);
      const at = (run - 1) * 0.5 * long * unit, cx = p.x + Math.cos(dir) * at, cy = p.y + Math.sin(dir) * at;
      this.stroke(CUT, cx, cy, dir, unit, long * run, (0.62 * thin + 0.05) * run, tint.mid, 0.75 * thin, 0, 0.8);
      this.stroke(CUT, cx, cy, dir, unit, long * run, (0.24 * thin + 0.03) * run, HOT, 1, 0, 0.6);
    }
    this.embers(p, p.fall, tint, unit);
  }
  /** A number breaks left to right; each spark leaves as the edge passes it and rises. */
  embers(r: DamageRow, fall: number, tint: Tint, unit: number) {
    if (fall < 0) return;
    const c = Math.cos(r.turn), s = Math.sin(r.turn);
    for (let i = 0; i < SPARKS; i++) {
      const t = fall - ((i + 0.5) / SPARKS) * FALL_S * 0.95, life = SPARK_S * (0.5 + 0.5 * rand(r.seed, i));
      if (t <= 0 || t >= life) continue;
      const k = t / life, lx = ((i + rand(r.seed, i + 40)) / SPARKS - 0.5) * r.units + (0.15 + 0.75 * rand(r.seed, i + 80)) * t + 0.07 * Math.sin(t * 17 + i);
      const ly = (rand(r.seed, i + 120) - 0.5) * 0.72 - (0.5 + 1.5 * rand(r.seed, i + 160)) * t * (1 - 0.4 * k);
      const size = (0.2 + 0.46 * rand(r.seed, i + 200) ** 3) * (1 - k * k), twinkle = 0.72 + 0.28 * Math.sin(t * 60 + i * 2.1);
      this.put(r.x + (lx * c - ly * s) * unit, r.y + (lx * s + ly * c) * unit, 0.4 * rand(r.seed, i + 7), unit, 0, 0, size, size,
        STAR[0], STAR[1], STAR[2], STAR[3], Paint.Spark, (1 - k * 0.55) * twinkle, 1 - 0.55 * k, 0, tint.mid, 0, tint.mid, 0);
    }
  }
  draw(gl: THREE.WebGLRenderer, width: number, height: number) {
    if (this.disposed || !this.count || !this.texture) return;
    this.geometry.instanceCount = this.count;
    this.range.count = this.count * STRIDE;
    this.buffer.clearUpdateRanges();
    this.buffer.updateRanges.push(this.range);
    this.buffer.needsUpdate = true;
    this.viewport.set(width, height);
    const clear = gl.autoClear;
    gl.autoClear = false;
    try {
      gl.render(this.scene, this.camera);
    } finally {
      gl.autoClear = clear;
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.finish();
    this.geometry.dispose();
    this.material.dispose();
    this.sheet?.release(this.receive);
    this.sheet = undefined;
    this.texture = undefined;
    this.material.uniforms.atlas!.value = null;
  }
}
