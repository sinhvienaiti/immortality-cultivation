/** 28/12: the light that rises around a ground talisman. Approved silk and mist art; code only places, tints and times it. */
import * as THREE from "three";
import type { TalismanTier } from "../content/types";
import { TALISMAN_LIGHT_ART } from "./talisman-art";

/** Deep, body and pale tone of one hue per tier (linear). */
const TONES: Readonly<Record<TalismanTier, readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]]>> = {
  mortal: [[.02, .26, .2], [.12, .56, .38], [.36, .78, .56]],
  spirit: [[.04, .14, .46], [.1, .34, .8], [.3, .6, .88]],
  heaven: [[.42, .16, .03], [.7, .4, .1], [.86, .64, .28]],
};
const RANK: Readonly<Record<TalismanTier, number>> = { mortal: 0, spirit: 1, heaven: 2 };
const OPEN_S = .4;
const FADE_S = .5;

const COMMON = /* glsl */ `
uniform sampler2D silk; uniform sampler2D mist;
uniform vec3 deep; uniform vec3 body; uniform vec3 pale;
uniform float amount; uniform float time; uniform float seed;
varying vec2 vUv;
// The mist painting is clear only in its middle: fold that part so it drifts without an edge. A coarse mip
// keeps the bends long, like cloth; the fine grain would tear the silk into specks.
float mistAt(vec2 p) { return texture2D(mist, abs(fract(p) * 2.0 - 1.0) * .42 + .29, 3.0).r; }
vec3 grade(float l) { return mix(mix(deep, body, smoothstep(.0, .45, l)), pale, smoothstep(.45, 1.0, l)); }
// Brightest channel bends softly under a ceiling with the hue kept: these are halos, never the brightest thing on screen.
vec3 hold(vec3 c, float top) { return c / (1.0 + max(c.r, max(c.g, c.b)) / top); }
const vec4 SILK = vec4(.13, .30, .78, .42);
// One painted silk length inside its own margins; s runs along the strands, w across them.
float silkAt(vec2 sw) {
  vec2 inside = smoothstep(vec2(0.0), vec2(.06), sw) * smoothstep(vec2(0.0), vec2(.06), 1.0 - sw);
  vec4 ink = texture2D(silk, SILK.xy + clamp(sw, 0.0, 1.0) * SILK.zw, -1.0);
  return dot(ink.rgb, vec3(.2126, .7152, .0722)) * ink.a * inside.x * inside.y;
}`;

const CARD_VERT = "varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}";

/** Broad breath of lit mist: widest at the ring, wandering, torn open and gone before the card ends. */
const MIST_FRAG = /* glsl */ `${COMMON}
void main() {
  float x = vUv.x * 2.0 - 1.0, y = vUv.y;
  float sway = (.22 * sin(y * 2.7 - time * .7 + seed) + .1 * sin(y * 5.1 - time * 1.1 + seed * 2.0)) * y;
  float a = mistAt(vec2(x * .34 + seed * .37, y * .42 - time * .055));
  float b = mistAt(vec2(x * .52 - seed * .21 + a * .16, y * .7 - time * .1 + .4));
  float half_ = mix(.72, .36, smoothstep(0.0, .85, y)) * (.7 + .8 * a);
  float d = (x - sway) / half_;
  float shape = exp(-d * d * 1.7) * smoothstep(0.0, .34, y) * pow(1.0 - y, 1.05) * smoothstep(1.0, .8, abs(x));
  float torn = smoothstep(.05 + .3 * y, .5 + .3 * y, a * .7 + b * .6 + .2 * (1.0 - y));
  float l = shape * mix(.4, 1.0, torn);
  gl_FragColor = vec4(hold(mix(deep, body, smoothstep(.1, .75, l)) * l * amount, .5), 1.0);
}`;

/** One silk breath: it leaves the ring, uncurls from the inside and dissolves from its top. */
const WISP_FRAG = /* glsl */ `${COMMON}
uniform float life; uniform float side;
void main() {
  vec2 p = vUv;
  float n = mistAt(vec2(p.x * .45 + seed, p.y * .5 - time * .07));
  float m = mistAt(vec2(p.x * .8 - seed * .6, p.y * .9 - time * .12 + .3));
  // The bend grows with height, so the root stays calm while the head trails like cloth in water.
  p.x += side * (.2 * sin(p.y * 3.2 - time * .8 + seed) * p.y + .1 * (p.y - .4)) + (n - .4) * .3 * (.25 + p.y);
  p.y += (m - .4) * .18;
  vec2 sw = vec2(p.y * .86 + .1, side > 0.0 ? p.x : 1.0 - p.x);
  float crisp = silkAt(sw);
  float gone = smoothstep(-.15, .35, n * .8 + m * .6 + .35 - life * .7 - vUv.y * .4);
  float edge = smoothstep(0.0, .22, vUv.x) * smoothstep(1.0, .78, vUv.x) * smoothstep(0.0, .16, vUv.y) * (1.0 - smoothstep(.5, 1.0, vUv.y));
  float l = pow(crisp, 1.75) * 2.7 * gone * edge;
  gl_FragColor = vec4(hold(grade(l * 1.35) * l * amount, .55), 1.0);
}`;

/** Colour thrown on the stones inside the ring. */
const POOL_FRAG = /* glsl */ `${COMMON}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float n = mistAt(vUv * .7 + vec2(seed, time * .03));
  float l = exp(-dot(p, p) * 3.2) * smoothstep(1.0, .7, length(p)) * (.6 + .7 * n);
  gl_FragColor = vec4(hold(mix(deep, body, .55) * l * amount, .4), 1.0);
}`;

const smooth = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Held still, every strand would be lit at once, so reduced motion drops one. */
export function talismanStrands(rank: number, reduced: boolean): number { return 3 + rank - (reduced ? 1 : 0); }
type Layer = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

/** Art and shapes shared by the pooled lights. */
export class TalismanLightArt {
  readonly plane = new THREE.PlaneGeometry(1, 1);
  readonly maps: Record<"silk" | "mist", { value: THREE.Texture }>;
  constructor(upload: (texture: THREE.Texture) => void) {
    const loader = new THREE.TextureLoader();
    const load = (url: string) => { const texture = loader.load(url, upload); texture.colorSpace = THREE.SRGBColorSpace; return { value: texture }; };
    const silk = load(TALISMAN_LIGHT_ART.silk);
    // The silk is squeezed far more along its length than across: without this its strands melt into thick smoke.
    silk.value.anisotropy = 8;
    this.maps = { silk, mist: load(TALISMAN_LIGHT_ART.mist) };
  }
  dispose(): void {
    this.plane.dispose();
    for (const map of Object.values(this.maps)) map.value.dispose();
  }
}

export class TalismanLight {
  private readonly group = new THREE.Group();
  private readonly tones = { deep: { value: new THREE.Color() }, body: { value: new THREE.Color() }, pale: { value: new THREE.Color() } };
  private readonly clock = { value: 0 };
  private readonly pool: Layer;
  private readonly mist: Layer;
  private readonly silks: Layer[] = [];
  private readonly up = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly cameraTurn = new THREE.Quaternion();
  private tier: TalismanTier = "mortal";
  private seed = 0;
  private age = 0;
  private level = 0;
  private held = false;

  constructor(parent: THREE.Object3D, private readonly art: TalismanLightArt) {
    this.group.name = "ground-talisman-light"; this.group.visible = false;
    this.pool = this.layer(art.plane, CARD_VERT, POOL_FRAG, 2.9, {});
    this.pool.rotation.x = -Math.PI / 2; this.pool.position.y = .04;
    this.mist = this.layer(art.plane, CARD_VERT, MIST_FRAG, 3, {});
    for (let i = 0; i < 5; i += 1) this.silks.push(this.layer(art.plane, CARD_VERT, WISP_FRAG, 3.2 + i * .05,
      { life: { value: 0 }, side: { value: i % 2 ? -1 : 1 } }));
    parent.add(this.group);
  }

  private layer(geometry: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, order: number, extra: Record<string, THREE.IUniform>): Layer {
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ vertexShader, fragmentShader,
      uniforms: { ...this.art.maps, ...this.tones, time: this.clock, amount: { value: 0 }, seed: { value: 0 }, ...extra },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
    mesh.renderOrder = order; mesh.frustumCulled = false; this.group.add(mesh); return mesh;
  }

  /** True while the last item's light is still melting away. */
  get busy(): boolean { return this.held || this.level > 0; }

  show(uid: number, x: number, z: number, tier: TalismanTier): void {
    if (!this.held || this.seed !== uid) { this.age = 0; this.level = 0; }
    this.held = true; this.seed = uid; this.tier = tier; this.group.position.set(x, 0, z);
  }
  release(): void { this.held = false; }

  /** `blink` is the expiry warning shared with the item; only uniforms and transforms change. */
  update(dt: number, camera: THREE.Camera, blink: number, reduced: boolean): void {
    this.age += dt;
    this.level = this.held ? smooth(0, OPEN_S, this.age) : Math.max(0, this.level - dt / FADE_S);
    this.group.visible = this.level > 0;
    if (!this.group.visible) return;
    if (!reduced) this.clock.value += dt;
    const rank = RANK[this.tier], [deep, body, pale] = TONES[this.tier], time = this.clock.value;
    this.tones.deep.value.setRGB(...deep); this.tones.body.value.setRGB(...body); this.tones.pale.value.setRGB(...pale);
    const breath = reduced ? .9 : .92 + .08 * Math.sin(time * 1.5 + this.seed);
    const base = this.level * blink * breath * (reduced ? .7 : 1);
    // The ring's stones answer the arrival with one soft swell.
    const swell = reduced ? 0 : .8 * smooth(0, .25, this.age) * (1 - smooth(.25, 1.1, this.age));
    this.cameraTurn.copy(camera.quaternion);
    this.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    this.right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    this.pool.scale.set(5.4, 5.4, 1);
    this.pool.material.uniforms.amount!.value = base * (.35 + swell * .7);
    this.pool.material.uniforms.seed!.value = this.seed * .31;
    const open = this.held ? .55 + .45 * smooth(0, OPEN_S * 1.6, this.age) : 1;
    this.card(this.mist, 0, .02, 4, 4.2 * open, 0);
    this.mist.material.uniforms.seed!.value = this.seed * 1.7;
    this.mist.material.uniforms.amount!.value = base * .4;
    this.plume(rank, time, base, open, reduced);
  }

  /** Bottom-anchored camera-facing card, `side` metres to the right of the item. */
  private card(mesh: Layer, side: number, rise: number, width: number, height: number, roll: number): void {
    mesh.quaternion.copy(this.cameraTurn);
    mesh.rotateZ(roll);
    mesh.scale.set(width, height, 1);
    mesh.position.set(0, .06, 0).addScaledVector(this.right, side - Math.sin(roll) * height / 2).addScaledVector(this.up, rise + Math.cos(roll) * height / 2);
  }

  /** Silk breaths leave the ring one after another, lean in over the item and drift round it while they live. */
  private plume(rank: number, time: number, base: number, open: number, reduced: boolean): void {
    // Tiers add strands, not size: 3, 4, 5. Few, with their threads spread apart, so stone shows between and through them.
    const count = talismanStrands(rank, reduced);
    this.silks.forEach((mesh, i) => {
      mesh.visible = i < count;
      if (!mesh.visible) return;
      const turn = reduced ? i / count : time / (4.4 + i * .31) + i * .618 + this.seed * .13;
      const life = reduced ? .3 + .1 * (i % 3) : turn % 1, side = i % 2 ? -1 : 1;
      const orbit = i * 2.4 + Math.floor(turn) * 1.1 + life * .7 * side + this.seed;
      const x = Math.cos(orbit), z = Math.sin(orbit);
      const u = mesh.material.uniforms;
      this.card(mesh, x * 1.45, life * .45, 2.9 + life * .5, (3.9 + life * .7) * open, x * .34);
      mesh.position.z += z * 1.3;
      u.life!.value = life; u.seed!.value = i * 1.9 + Math.floor(turn) * .7 + this.seed * .3;
      // Strands on the near side stay fainter: the item is read through them.
      u.amount!.value = base * .72 * (z > 0 ? 1 - z * .55 : 1) * smooth(0, .28, life) * (1 - smooth(.62, 1, life));
    });
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const mesh of [this.pool, this.mist, ...this.silks]) mesh.material.dispose();
  }
}
