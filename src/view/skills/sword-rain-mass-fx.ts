/** Vạn kiếm v3 (dev-only lab), rebuilt from the owner's reference video (DECISIONS 04/12, frame analysis):
 * hundreds of small, fully gold-glowing real swords fall in near-vertical streams, stay stuck upright as a gold sword
 * forest on flat rune formations, big pillar swords slam in with a white-gold flash and a spiky flame burst, then
 * everything dissolves into sparkles and the field is empty. No cracks, no smoke, no rocks.
 * Every visible shape is approved art or the real sword GLB: D4 v1/v3 sheath (sword-rain-v2), C4 formations and C6
 * pillar (sword-rain-mass), v3 components (art-src/concept/sword-rain-v3, owner-approved 04/12): TP5 release-r1 at
 * the hero, TP3a tremor-v2 per small landing, TP1 burst-v2 and TP4 shock-w2 per big sword; library glint `star_07`.
 * Code only places, times and tints. Phase table: docs/games/tu-tien/skills/van-kiem-PHASES.md.
 * Small swords are one instanced sprite batch rendered from the real sword GLB (sword-rain-v3/sprites, owner 04/12);
 * the hero's launch swords and the big pillar swords stay 3D. Swap hooks: `FIELD_ART` (formation still, TP2 pending) and `drawDust` (TP3b pending).
 */
import * as THREE from "three";
import { SwordAtlases } from "./sword-atlases";
import { uploadLivePrefix } from "../buffer-upload";
import { BladeSet, loadSwordModels } from "./blades";
import { applyBladeLook, patchSwordMaterial } from "./sword-material";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { WEAPONS } from "./weapons";
import { Rand, smooth01 } from "./fxkit";

export const MASS_RAIN = { revision: "v18", radius: 11, duration: 8.3, centreX: 3, centreZ: -8 } as const;
const V2 = "/art-src/concept/sword-rain-v2/";
const MASS = "/art-src/concept/sword-rain-mass/";
const V3 = "/art-src/concept/sword-rain-v3/";
const K_ULT = "/art-src/lab/vfx/metal-ult/";
/** In-game builds serve the same approved files from public (scripts/copy-sword-fx-assets.mjs keeps the sub-paths). */
let artRoot = "/assets/immortality-cultivation/fx/sword/mass/";
export function setMassRainArtRoot(root: string): void { artRoot = root; }
/** An /art-src/ path as served (in game: under the copied mass/ folder). */
export const massArtPath = (path: string): string => path.replace(/^\/art-src\//, artRoot);
/** Formation still. Hook: swap to the TP2 continuous field once it is approved (same C4 grid → set RUNE cells to FULL). */
export const FIELD_ART = MASS + "C4-alpha.png";
export type Rect = readonly [number, number, number, number];
const box = (x: number, y: number, w: number, h: number): Rect => [x / 1920, 1 - (y + h) / 1080, w / 1920, h / 1080];
export const FULL: Rect = [0, 0, 1, 1];
const SHEATH: readonly Rect[] = [box(577, 229, 765, 621), box(502, 215, 916, 649)];
/** Screen angle of each sheath's tail → tip diagonal inside its card (v1 points down-right, v3 down-left). */
const SHEATH_AXIS = [Math.atan2(-621, 765), Math.atan2(-649, -916)];
const RUNE: readonly Rect[] = [box(169, 316, 528, 421), box(697, 316, 528, 421), box(1225, 316, 529, 421)];
/** C7 big swords (owner approved Q 05/12): C6 hilts, clear blade, side horns, no spiral. */
const PILLAR_C7: readonly Rect[] = [box(585, 56, 304, 934), box(1025, 56, 303, 934)];
/** Hook: big-sword art. */
export const BIG_ART = { path: "/art-src/concept/sword-rain-v3/big/C7-alpha.png", cells: PILLAR_C7, blade: .67 } as const;
/** Big swords drive in ~32 % of the blade, with a short slam-down overshoot. */
const BIG_SINK = .32, BIG_OVERSHOOT = .06, BIG_SETTLE = .14;
/** C7 blade at the ground line is ~.057 h wide vs C6 ~.099 h; crater and dust occluder keep C6's size ratio to the
 * blade, so they scale by .76 of the (narrower) C7 card width. */
const BIG_BASE_FIT = .76;
/** v18: rock chunks lifted to light grey (exposure 1.5) with a warm gold gain, each channel ≤ .9. */
const DEBRIS_TINT: readonly [number, number, number] = [.9, .84, .7];
/** Small contacts keep out of this radius around a big sword's base, so its own crack reads. */
const BIG_CLEAR = 2.4;
/** A square N×N flipbook (row 0 at the top), premultiplied RGBA, played at `fps`. */
interface Book { n: number; frames: number; fps: number }
const RELEASE: Book = { n: 6, frames: 36, fps: 60 }; // TP5 release-r1, camera 55°
const BURST: Book = { n: 6, frames: 36, fps: 48 };   // TP1 burst-v2, camera 55°, a little slower for weight
const TREMOR: Book = { n: 4, frames: 16, fps: 50 };  // TP3a tremor-v2, top-down
const SHOCK: Book = { n: 4, frames: 15, fps: 30 };   // TP4 shock-w2, top-down (cell 16 is empty)
/** energy/gold-G2d.png (owner-approved 04/12, "G2d đạt"): one 128×512 cell, tip at the bottom, sword spans 83 % of the height. */
const SPRITE = (_i: number): Rect => [0, 0, 1, 1];
/** Ground glow under each landed tip: VFX_LIBRARY `d2-cracks-radial-glow.png`, read as luminance and tinted gold (≤ 0.9 a channel). */
const TIP_GLOW = "/art-src/vfx/frost-lance-demo2d/d2-cracks-radial-glow.png";
const TIP_GOLD: readonly [number, number, number] = [.9, .62, .2];
const TIP_FADE = .55;
/** Sword sprite layout (share of the card height from the tip): guard centre, blade share; true aspect 1:4. */
const FILL = .83, GUARD_AT = .6, SINK = .37 * .57; // shares of the card height: sword, guard above tip, ~37 % of the 57 % blade sunk
/** Small sword length, m: ~110 px tall at 1280×720 on the 55° play camera (measured, see state()). */
const SMALL_LEN: readonly [number, number] = [4.0, 4.6];
const DUST: Book = { n: 4, frames: 16, fps: 24 };   // TP3b dust2-b/-c, owner-approved 04/12, faint low puff
const cellOf = (b: Book, f: number): Rect => {
  const i = Math.min(b.frames - 1, Math.max(0, Math.floor(f)));
  return [(i % b.n) / b.n, 1 - (Math.floor(i / b.n) + 1) / b.n, 1 / b.n, 1 / b.n];
};
const bookLen = (b: Book): number => b.frames / b.fps;
const GOLD: readonly [number, number, number] = [1, .86, .52];
/** r17 (owner: "để nó 1 màu vàng kim thôi"): the single gold hue of the planted gold swords and their glow. r19 (owner:
 * "hơi đậm quá, chuyển sang màu giống này", the core-burst art): soft champagne gold; r20 ("vàng vẫn đậm"): paler, sRGB (1, .9, .65) at full. */
const GOLD_HUE: readonly [number, number, number] = [1, .8, .37];
/** r20 (owner: "thiếu ánh phản xạ lấp lánh"): the pale-gold star glints that twinkle on the gold blades (≤ 1 a channel). */
const GOLD_STAR: readonly [number, number, number] = [1, .82, .45];
/** r21 (owner: "thiếu sự tương phản… như 1 cái kiếm chết"): a richer mid-gold body under bright champagne edges. */
const GOLD_BODY: readonly [number, number, number] = [1, .62, .17];
const GOLD_EDGE: readonly [number, number, number] = [1, .86, .52];
const GOLD_EDGE_HOT: readonly [number, number, number] = [1.7, 1.25, .5];
/** r18 (owner: "đã nói là làm hẳn màu vàng kim đi rồi"): every layer on a gold sword stays at or under .85 a channel (no
 * HDR, no bloom), so stacked glow never clips to white: the blade keeps sRGB min/max(RGB) about .5–.65, gold
 * not white (measured, meas-gold.mjs in the capture folder). */
const GOLD_MAX = .85;

type Facing = "ground" | "camera" | "vertical";
/** One instanced draw per source image; each instance reads one UV rect of it. */
export class Cards {
  readonly mesh: THREE.InstancedMesh;
  private readonly uv: THREE.InstancedBufferAttribute;
  private readonly tone: THREE.InstancedBufferAttribute;
  private readonly m = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly r = new THREE.Quaternion();
  private readonly z = new THREE.Vector3(0, 0, 1);
  private readonly flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  private n = 0;
  constructor(texture: THREE.Texture, capacity: number, name: string, additive: boolean, order: number, premul: boolean | "mono" | "cut" = false, clipGround = false, desat = 0) {
    const geometry = new THREE.PlaneGeometry(1, 1);
    this.uv = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.tone = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("iRect", this.uv); geometry.setAttribute("iTone", this.tone);
    const material = new THREE.ShaderMaterial({
      uniforms: { tArt: { value: texture } },
      vertexShader: `attribute vec4 iRect; attribute vec4 iTone; varying vec2 vUv; varying vec4 vTone; varying float vY;
        void main(){vUv=iRect.xy+uv*iRect.zw;vTone=iTone;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vY=w.y;
          gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform sampler2D tArt; varying vec2 vUv; varying vec4 vTone; varying float vY;
        void main(){${clipGround ? "if(vY<0.)discard;" : ""}vec4 art=texture2D(tArt,vUv);${desat > 0 ? `art.rgb=mix(art.rgb,min(vec3(1.6),vec3(dot(art.rgb,vec3(.3,.55,.15)))*vec3(1.5,1.46,1.34)),${desat.toFixed(2)});` : ""}${clipGround ? "art.a*=smoothstep(0.,.3,vY);" : ""}
          gl_FragColor=${premul === "cut" ? "vec4(art.rgb*vTone.rgb,smoothstep(.4,.92,art.a)*vTone.a*.8)" : premul === "mono" ? "vec4(vec3(max(art.r,max(art.g,art.b))*art.a)*vTone.rgb*vTone.a,1.)" : premul ? "vec4(art.rgb*vTone.rgb*vTone.a,1.)" : "vec4(art.rgb*vTone.rgb,art.a*vTone.a)"};
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false;
    this.mesh.count = 0; this.mesh.name = `mass-rain-${name}`; this.mesh.renderOrder = order;
  }
  /** Owner 05/12 (r10): formation cards are floor decals; each output channel stays ≤ `cap` (bloom-safe). */
  cap = 99;
  decal(): void {
    const m = this.mesh.material as THREE.ShaderMaterial;
    m.depthTest = true; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; this.cap = .9;
  }
  begin(): void { this.n = 0; }
  /** `angle`: around Y for ground cards, around the view axis for camera cards. `gain` × `tint` is the colour (HDR > 1). */
  put(cam: THREE.Camera, facing: Facing, x: number, y: number, z: number, w: number, h: number, angle: number,
    cell: Rect, alpha: number, gain = 1, tint: readonly [number, number, number] = [1, 1, 1]): boolean {
    // A negative width mirrors the card; only a zero width is empty (v5–v10 dropped every mirrored sword here).
    if (alpha < .003 || w === 0 || this.n >= this.mesh.instanceMatrix.count) return false;
    const i = this.n++;
    if (facing === "ground") this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, angle).multiply(this.flat);
    else if (facing === "vertical") {
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(cam.position.x - x, cam.position.z - z));
      if (angle) { this.r.setFromAxisAngle(this.z, angle); this.q.multiply(this.r); } // lean in the card plane
    }
    else { this.q.copy(cam.quaternion); this.r.setFromAxisAngle(this.z, angle); this.q.multiply(this.r); }
    this.m.compose(this.p.set(x, y, z), this.q, this.s.set(w, h, 1));
    this.mesh.setMatrixAt(i, this.m);
    this.uv.setXYZW(i, cell[0], cell[1], cell[2], cell[3]);
    const a = Math.min(1, alpha), k = this.cap < 99 && facing === "ground" ? Math.min(1, this.cap / Math.max(1e-3, gain * Math.max(tint[0], tint[1], tint[2]) * a)) : 1;
    this.tone.setXYZW(i, gain * tint[0] * k, gain * tint[1] * k, gain * tint[2] * k, a);
    return true;
  }
  end(): void {
    this.mesh.count = this.n;
    uploadLivePrefix(this.mesh.instanceMatrix, this.n);
    uploadLivePrefix(this.uv, this.n);
    uploadLivePrefix(this.tone, this.n);
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

interface Sword { x: number; z: number; land: number; length: number; spot: number; seed: number; dx: number; dz: number; sheath: number; glb?: number }
interface Big { spot: number; land: number; variant: number; height: number; ox?: number; oz?: number; mid?: boolean }
export interface MassRainOptions {
  /** In-game: leave the shared sword model and blade look untouched (the lab warms them gold). */
  readonly inGame?: boolean;
  /** In-game: the hero's shipped sword (the lab reads the weapon catalogue's art-src model). */
  readonly weapon?: Parameters<typeof loadSwordModels>[0];
  /** Swordfall (05/12 judges): platinum-white bodies, champagne only at the edges; 0 keeps the lab gold. */
  readonly desaturate?: number;
  /** Scales the hot bursts and flashes (Swordfall: white-out ≤ 6 %); 1 keeps the lab. */
  readonly hot?: number;
  /** Swordfall components (owner-approved 05/12, metal-components *.alpha.png): caster seal, falling streak, core burst. */
  readonly components?: { readonly seal: string; readonly streak: string; readonly core: string; readonly blade?: string; readonly bladeLod?: string };
}
export interface MassRainHost {
  readonly layer: THREE.Group;
  readonly camera: THREE.Camera;
  caster(out: THREE.Vector3): void;
  /** Optional: the casting hand (world). The charge seal, motes and release burst follow it when given. */
  hand?(out: THREE.Vector3): void;
  release(): void;
  /** `strength`: .3 small sword wave, 1 big sword. Drives camera shake, ground light and foe knock. */
  impact(wave: number, x: number, z: number, strength: number): void;
  /** Optional: the WebGL renderer, for the planted swords' own small room environment (the game scene has none). */
  readonly renderer?: THREE.WebGLRenderer;
  /** One small sword landed at (x, z): view-only foe reactions. */
  swordHit?(x: number, z: number): void;
}

/** v11: the charge builds 0.3 s longer; every later beat shifts by the same 0.3 s. */
const CHARGE_END = 1.3, SHIFT = .3;
/** Small-sword fall (v11, owner: from higher still): 23 m along the axis (v10 14 m, v9 7 m) in 0.66 s.
 * Spawn moves earlier; landing times and wave beats are unchanged. */
const FALL = .66, DROP = 23;
/** Components: platinum GLB blades among the small swords. */
const RAIN_GLB = 40;
const FLASH = .055; // ≤ 4 frames at 60 Hz: white-out is limited by time, never by dimming.
const FADE_AT = 5.9 + SHIFT; // fast, clean fade to an empty field
const FADE_LEN = 1.4;

export class SwordRainMassFx {
  readonly ready: Promise<void>;
  readonly group = new THREE.Group();
  readonly count: number;
  private readonly blades: BladeSet;
  private readonly rainBlades?: BladeSet;
  /** Owner 05/12 (r13 "kiếm vàng cắm đất nhìn rất 2d"): planted swords are the 3D platinum GLB, small and big sets. */
  private readonly planted?: BladeSet; private readonly plantedWhite?: BladeSet; private readonly plantedBig?: BladeSet; private plantEnv: THREE.WebGLRenderTarget | null = null;
  /** Hero charge before the cast (components): 0–1 typing progress, -1 none; `preAlpha` eases it in and out. */
  private pre = -1; private preAlpha = 0; private preTime = 0;
  private readonly heroSlots = 8;
  private readonly rain: Sword[] = [];
  private readonly bigs: Big[] = [];
  /** Formation spots: 0 centre (main lotus), 1–4 around it. */
  private readonly spots: { x: number; z: number; size: number; cell: number; lit: number }[] = [];
  private readonly origin = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly tail = new THREE.Vector3();
  private readonly tip = new THREE.Vector3();
  private readonly atlases = new SwordAtlases();
  private readonly batches: Cards[] = [];
  private sheaths: Cards[] = [];
  private readonly handAt = new THREE.Vector3(); private rune!: Cards; private runeGlow!: Cards; private pillar!: Cards; private crater!: Cards; private crack!: Cards; private debris!: Cards; private crackGlow!: Cards; private dustFront!: Cards[]; private pillarHot!: Cards;
  private burst!: Cards; private goldSheath?: Cards; private goldRays?: Cards; private goldFlare?: Cards; private goldShade?: Cards; private seal?: Cards; private streak?: Cards; private core?: Cards; private glint!: Cards; private release!: Cards; private tremor!: Cards; private shock!: Cards; private dust: Cards[] = []; private swords!: Cards; private landed!: Cards; private contact!: Cards; private tipGlow!: Cards;
  private clock = -1;
  private releaseSent = false;
  private sent = 0;
  private swordsSent = 0;
  /** Per-frame lab audit: small-sword impacts playing vs those whose landed sword is drawn (must match). */
  readonly audit = { impacts: 0, landedDrawn: 0, twinkles: 0 };
  private loaded = false;
  private disposed = false;
  private readonly plantedMaterials: THREE.Material[] = [];
  private readonly beats: { at: number; spot: number; strength: number; ox?: number; oz?: number }[] = [];
  constructor(private readonly host: MassRainHost, readonly quality: string, private readonly options: MassRainOptions = {}) {
    const medium = quality === "medium";
    const cx = MASS_RAIN.centreX, cz = MASS_RAIN.centreZ;
    // One clear centre lotus, six formations spread over the whole foe area.
    this.spots.push({ x: cx, z: cz, size: 8.5, cell: 0, lit: 0 });
    for (let k = 0; k < 6; k++) {
      const ang = k * Math.PI / 3 + Math.PI / 6;
      this.spots.push({ x: cx + Math.cos(ang) * 7.2, z: cz + Math.sin(ang) * 6.2, size: 5.6, cell: 1 + (k % 2), lit: 0 });
    }
    const rnd = new Rand(31204);
    const add = (spot: number, from: number, span: number, n: number): void => {
      const s = this.spots[spot]!;
      for (let i = 0; i < n; i++) {
        // Jittered scatter with a minimum spacing, so landed swords never pack into parallel bundles.
        let x = s.x, z = s.z;
        for (let tries = 0; tries < 12; tries++) {
          const ang = rnd.range(0, Math.PI * 2), r = Math.sqrt(rnd.next()) * s.size * .62;
          x = s.x + Math.cos(ang) * r; z = s.z + Math.sin(ang) * r * .85;
          if (this.rain.every(o => (o.x - x) ** 2 + (o.z - z) ** 2 > .95 * .95)) break;
        }
        this.rain.push({ x, z, land: from + rnd.range(0, span),
          length: rnd.range(SMALL_LEN[0], SMALL_LEN[1]), spot, seed: rnd.next(), dx: rnd.range(-.08, .08), dz: rnd.range(-.05, .05), sheath: i % 2 });
      }
    };
    // 1. A small cluster, then one big sword closes it.
    add(3, 1.15 + SHIFT, .7, medium ? 18 : 28);
    this.bigs.push({ spot: 3, land: 2.05 + SHIFT, variant: 0, height: 9 });
    // 2. The wide wave: hundreds of swords in streams over all five formations.
    const wave = medium ? 122 : 192; // v10: more, smaller swords (~80 px)
    for (let k = 0; k < 7; k++) add(k, 2.45 + SHIFT + k * .1, 1.7, Math.round(wave * (k === 0 ? .25 : .125)));
    // 3. The climax: four big swords, outer ones first, the centre last and largest.
    [1, 4, 2, 6, 0].forEach((spot, i) => this.bigs.push({ spot, land: 4.55 + SHIFT + i * .2, variant: i % 2, height: spot === 0 ? 14 : 11 }));
    // Owner 05/12 (r12): big swords keep coming between the opening one and the finish: three more, evenly spaced in
    // time, at separate points around the centre (lab metres from the centre lotus, scaled with the zone).
    if (options.components) [[-5, 3], [5, 2.5], [.5, -5]].forEach(([ox, oz], i) =>
      this.bigs.push({ spot: 0, ox, oz, land: 2.65 + SHIFT + i * .62, variant: (i + 1) % 2, height: 10, mid: true }));
    this.rain.sort((p, q) => p.land - q.land);
    this.count = this.rain.length;
    this.blades = new BladeSet(this.heroSlots, 1.1, this.heroSlots, { hero: false, mid: false });
    // Components (05/12 r8): every fourth sword (up to RAIN_GLB) is the platinum GLB blade, larger and readable.
    if (options.components?.blade) {
      let k = 0;
      for (let i = 0; i < this.rain.length && k < RAIN_GLB; i += 4) this.rain[i]!.glb = k++;
      this.rainBlades = new BladeSet(RAIN_GLB, 1.1, RAIN_GLB, { hero: false, mid: false });
      this.planted = new BladeSet(this.rain.length, 1.1, this.rain.length, { hero: false, mid: false });
      this.plantedWhite = new BladeSet(RAIN_GLB, 1.1, RAIN_GLB, { hero: false, mid: false });
      this.plantedBig = new BladeSet(this.bigs.length, 1.1, this.bigs.length, { hero: false, mid: false });
    }
    this.group.name = "sword-rain-mass-dev-only";
    host.layer.add(this.group); this.group.add(this.blades.mesh); if (this.rainBlades) this.group.add(this.rainBlades.mesh); if (this.planted) this.group.add(this.planted.mesh); if (this.plantedWhite) this.group.add(this.plantedWhite.mesh); if (this.plantedBig) this.group.add(this.plantedBig.mesh);
    this.group.visible = false;
    // Small shake per sword wave (each formation's stream), strong on every big sword.
    this.beats.push({ at: 1.58 + SHIFT, spot: 3, strength: .3 }, ...this.bigs.map(g => ({ at: g.land, spot: g.spot, strength: g.mid ? 1.2 : 1, ...(g.ox !== undefined ? { ox: g.ox, oz: g.oz ?? 0 } : {}) })));
    for (let k = 0; k < 7; k++) this.beats.push({ at: 2.45 + SHIFT + k * .1 + .5, spot: k, strength: .3 });
    this.beats.sort((p, q) => p.at - q.at);
    this.ready = this.load().catch(error => { this.atlases.dispose(); throw error; }).then(() => { this.loaded = !this.disposed; });
  }
  private async load(): Promise<void> {
    const tex = (path: string) => this.atlases.acquire(massArtPath(path)).ready;
    const [d4a, d4b, c4, c6, star, release, tremor, burst, shock, dustB, dustC, swordArt, tipGlow, landedArt, contactArt, craterArt, crackArt, crackGlowArt, debrisArt] = await Promise.all([V2 + "D4.v1-alpha.png", V2 + "D4.v3-alpha.png",
      FIELD_ART, BIG_ART.path, "/art-src/lab/tex/star_07.png",
      V3 + "release-r1.png", V3 + "tremor-v2.png", V3 + "burst-v2.png", V3 + "shock-w2.png", V3 + "dust2-b.png", V3 + "dust2-c.png", V3 + "energy/gold-G2d.png", TIP_GLOW, V3 + "energy/gold-G2d.png", V3 + "contact-C2.png", V3 + "contact-big1.png", K_ULT + "impact-crack-b.png", K_ULT + "impact-crack-b-glow.png", V3 + "big/debris-alpha.png"].map(tex));
    if (this.disposed) return;
    const make = (texture: THREE.Texture, n: number, name: string, add: boolean, order: number, premul: boolean | "mono" | "cut" = false, clip = false): Cards => {
      // Platinum bodies on the solid (normal-blend) cards only; the additive light keeps its warm champagne.
      const c = new Cards(texture, n, name, add, order, premul, clip, add ? 0 : this.options.desaturate ?? 0); this.batches.push(c); this.group.add(c.mesh); return c;
    };
    this.rune = make(c4!, 10, "runes", false, 1); this.runeGlow = make(c4!, 12, "runes-glow", true, 2);
    // Pooled: ~0.3 s each, so at most a few dozen live at once even with hundreds of landings.
    this.tremor = make(tremor!, 96, "tremor", true, 3, true);
    this.shock = make(shock!, 6, "shock", true, 4, true);
    // Pooled faint dust puffs (0.67 s each), random pick of two approved variants.
    this.dust = [make(dustB!, 80, "dust-b", true, 5, true), make(dustC!, 80, "dust-c", true, 5, true)];
    // Solid gold G2d swords (normal blend); the landed batch is cut at the ground so the tip never shows.
    this.swords = make(swordArt!, this.count, "small-swords", false, 8, false, true);
    this.landed = make(landedArt!, this.count, "small-swords-landed", false, 8, false, true);
    // C2 contact decal (owner-approved 04/12): dark dent with glowing cracks, normal blend, under the landed swords.
    this.contact = make(contactArt!, this.count, "contact", false, 2, "cut");
    this.tipGlow = make(tipGlow!, 120, "tip-glow", true, 3, "mono");
    this.sheaths = [make(d4a!, 24, "sheath-v1", true, 10), make(d4b!, 24, "sheath-v3", true, 10)];
    this.pillar = make(c6!, 6, "pillar", false, 9, false, true); this.pillarHot = make(c6!, 6, "pillar-hot", true, 11, false, true);
    // contact-big1 crater under each big sword (normal blend, its dark hole kept by alpha), plus a second pass of its
    // near half and a dust2-b puff drawn after the pillar so the near rim overlaps the blade base.
    this.crater = make(craterArt!, 6, "crater", false, 2);
    // v16: impact-crack-b (+glow) radiating from each big-sword base, additive over its black ground.
    // v17: owner-approved rock chunks (4x2 sheet), normal blend, drawn after the crater.
    this.debris = make(debrisArt!, 96, "debris", false, 9);
    this.crack = make(crackArt!, 6, "crack", true, 3); this.crackGlow = make(crackGlowArt!, 6, "crack-glow", true, 3);
    // v14: soft dust2-b/c puffs drawn after the pillar hide its base (no half-crater card, no straight edge).
    this.dustFront = [make(dustB!, 12, "dust-front-b", true, 10, true), make(dustC!, 12, "dust-front-c", true, 10, true)];
    this.burst = make(burst!, 60, "burst", true, 12, true);
    this.release = make(release!, 2, "release", true, 12, true);
    this.glint = make(star!, this.options.components ? 2600 : 480, "sparkles", true, 13);
    const comp = this.options.components;
    if (comp) {
      const [sealArt, streakArt, coreArt] = await Promise.all([comp.seal, comp.streak, comp.core].map(tex));
      if (this.disposed) return;
      this.seal = make(sealArt!, 2, "caster-seal", true, 3, true); this.seal.decal(); this.rune.decal(); this.runeGlow.decal();
      this.streak = make(streakArt!, this.count * 2 + 8, "fall-streak", true, 9, true);
      this.core = make(coreArt!, 60, "core-burst", true, 12, true);
      this.goldRays = make(coreArt!, this.count + this.bigs.length, "gold-rays", true, 12, true);
      // r21: the core-burst art as a small flare at each gold sword's top now and then (one instanced draw).
      this.goldFlare = make(coreArt!, this.count, "gold-flare", true, 13, true);
      // r22: a soft dark occlusion disc under each gold sword (library light_01 alpha, black, ~25 %) so the glow reads.
      const shade = await tex("/art-src/lab/tex/light_01.png");
      if (this.disposed) return;
      this.goldShade = make(shade, this.count, "gold-shade", false, 2); this.goldShade.decal();
      // r16: the approved silk sheath still around each gold planted blade (one instanced additive draw).
      const sheath = await tex("/art-src/lab/vfx/metal-components/sheath.v1-try1.png");
      if (this.disposed) return;
      this.goldSheath = make(sheath, this.count + this.bigs.length, "gold-sheath", true, 10, true);
      if (comp.blade && this.rainBlades) {
        const m = await loadSwordModels({ model: comp.blade.replace(/^\/art-src\//, artRoot) });
        if (this.disposed) return;
        if (!m.full.real) throw new Error("Swordfall components need the platinum sword GLB");
        // Platinum read on the dark play ground: a soft cool-white self light so the blade never goes grey-black.
        m.full.material.emissive.setRGB(.5, .49, .45); m.full.material.emissiveIntensity = 1; m.full.material.envMapIntensity = 1.6;
        this.rainBlades.setModel(m.full, m.full);
        // Planted: its own lit PBR copy (normal/roughness maps kept), a small room env so the metal is not grey,
        // and a warm champagne self-light read through the base map so it stays gold-platinum, not flat.
        // r14 (owner: "vẫn thích kiếm màu vàng kim và màu trắng"): the r12 two families, opaque and lit.
        // Gold: rich gold metal (#E8B64A, metal 1, rough .3 over the maps) with a warm gold self-light ≤ .9;
        // white: bright white-platinum with a soft white self-light ≤ .9. The thin rim edge (look) is the only HDR.
        const gl = this.host.renderer;
        if (gl) {
          const pmrem = new THREE.PMREMGenerator(gl), room = new RoomEnvironment();
          this.plantEnv = pmrem.fromScene(room, .04); room.dispose(); pmrem.dispose();
        }
        // r15: clean polished metal at play size: no base-colour map (Tripo noise read as sponge), normal map kept
        // only as a faint hint, no emissive map (uniform soft glow).
        const paint = (albedo: THREE.ColorRepresentation, emissive: readonly [number, number, number], glow: number, rough: number): THREE.MeshStandardMaterial => {
          const mat = m.full.material.clone();
          this.plantedMaterials.push(mat);
          mat.map = null; mat.roughnessMap = null; mat.metalnessMap = null; mat.normalScale.set(.15, .15);
          patchSwordMaterial(mat, m.full.look);
          mat.color.set(albedo); mat.metalness = 1; mat.roughness = rough; mat.transparent = false; mat.opacity = 1;
          mat.emissive.setRGB(emissive[0], emissive[1], emissive[2]); mat.emissiveMap = null; mat.emissiveIntensity = glow;
          if (this.plantEnv) { mat.envMap = this.plantEnv.texture; mat.envMapIntensity = .4; }
          return mat;
        };
        // r16 (owner: "màu năng lượng vàng kim / vàng óng"): gold energy, not dull metal: warm gold self-light ≤ .9 a
        // channel, half metal so the glow is not swallowed, the fresnel rim (look) carries the thin HDR gold edge.
        // r20: polished (rough .15) under the room env so a bright highlight slides along each blade as the camera moves.
        const material = paint("#f0ddaa", [.85, .76, .58], .06, .15); material.metalness = 1; if (this.plantEnv) material.envMapIntensity = .7; // r17: one gold hue, no white // owner ref: core-burst palette
        // r18: the gold metal's final colour is locked to the one gold hue (its own brightness kept, soft knee under
        // 1 so the sliding highlight reads but never clips to white): no env highlight, edge line or dissolve edge can read white.
        const baseCompile = material.onBeforeCompile;
        material.onBeforeCompile = (shader, r) => {
          baseCompile.call(material, shader, r);
          // r21: body in a richer mid gold (brightness kept, knee under .75); the silhouette (fresnel) and the cutting
          // edges (edge field) light up as bright gold lines, ~2x the body's luminance and HDR (blue kept low so the clipped
          // line stays gold), so bloom gives each blade a soft gold halo like the core-burst spokes.
          const v3 = (c: readonly number[]): string => `vec3(${c.map(v => v.toFixed(3)).join(", ")})`;
          shader.fragmentShader = shader.fragmentShader.replace("#include <tonemapping_fragment>", `{
    float swM = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
    swM = swM < .5 ? swM : .5 + .25 * (1. - exp(-(swM - .5) / .25));
    float swEdgeK = clamp(smoothstep(.3, .7, swFr) * (.5 + .5 * swOn) + swLine * 1.2, 0., 1.);
    gl_FragColor.rgb = mix(${v3(GOLD_BODY)} * swM, ${v3(GOLD_EDGE_HOT)}, swEdgeK);
  }
  #include <tonemapping_fragment>`);
        };
        material.customProgramCacheKey = () => "real-sword-gold-lock"; material.needsUpdate = true;
        const white = paint("#e4e6ea", [.9, .9, .87], .18, .22);
        const own = { ...m.full, material };
        // Small planted swords on the decimated copy (same UVs and maps, GPU budget); big ones keep the full mesh.
        const lod = comp.bladeLod ? (await loadSwordModels({ model: comp.bladeLod.replace(/^\/art-src\//, artRoot) })).full : null;
        if (this.disposed) return;
        // The approved mesh and maps unchanged; the small ones get a wider, thicker copy so the blade reads at the
        // 55° play camera like the r12 sprites did.
        const base = lod?.real ? lod : m.full, wide = base.geometry.clone().scale(1.3, 1, 1.2);
        const small = { ...base, geometry: wide, material }, smallWhite = { ...base, geometry: wide, material: white };
        this.planted?.setModel(small, small); this.plantedWhite?.setModel(smallWhite, smallWhite); this.plantedBig?.setModel(own, own);
      }
    }
    const models = await loadSwordModels(this.options.weapon ?? WEAPONS[0]!);
    if (this.disposed) return;
    if (!models.full.real || !models.lod.real) throw new Error("Mass rain requires the real sword GLBs; reload after the Vite optimizer is ready");
    this.blades.setModel(models.full, models.lod);
    if (this.options.inGame) return;
    // Lab-only: warm the silver hilt and guard to the skill's gold (the model cache is this page's own).
    for (const m of [models.full.material, models.lod.material].flat()) {
      const c = (m as THREE.Material & { color?: THREE.Color }).color;
      if (c) { if (this.options.desaturate) c.setRGB(1, .9, .74); else c.setRGB(1, .7, .28); }
    }
    // The whole blade glows gold (furnace heat band from the spine, no charring), white-gold edge.
    if (this.options.desaturate) applyBladeLook({ mode: "furnace", edge: [2.1, 1.95, 1.55], heat: [.62, .55, .38], char: 1, heatFrom: .05 });
    else applyBladeLook({ mode: "furnace", edge: [2.2, 1.15, .18], heat: [.9, .46, .05], char: 1, heatFrom: .05 });
  }

  cast(): boolean {
    if (!this.loaded || this.clock >= 0 && this.clock < MASS_RAIN.duration) return false;
    this.clock = 0; this.sent = 0; this.swordsSent = 0; this.releaseSent = false; this.group.visible = true; this.draw(); return true;
  }
  /**
   * In-game (05/12): centre the formations and every sword on (x, z), the spread scaled by `spread` (1 = the lab's
   * 11 m), and start the clock at `from` s (CHARGE_END + SHIFT skips the hero charge the game already draws).
   */
  castAt(x: number, z: number, spread: number, from: number): boolean {
    if (!this.loaded) return false;
    const c = this.spots[0]!, cx = c.x, cz = c.z, k = spread / this.spread;
    for (const p of [...this.spots, ...this.rain]) { p.x = x + (p.x - cx) * k; p.z = z + (p.z - cz) * k; }
    for (const p of this.spots) p.size *= k;
    this.spread = spread;
    this.clock = from; this.sent = 0; this.swordsSent = 0; this.releaseSent = true; this.group.visible = true;
    while (this.sent < this.beats.length && this.beats[this.sent]!.at < from) this.sent++;
    while (this.swordsSent < this.rain.length && this.rain[this.swordsSent]!.land < from) this.swordsSent++;
    this.draw(); return true;
  }
  private spread = 1;
  private get hot(): number { return this.options.hot ?? 1; }
  static readonly SKIP_CHARGE = CHARGE_END + SHIFT;
  clear(): void { this.clock = -1; this.group.visible = false; }
  get time(): number { return this.clock; }
  /** Components: the hero's typing charge for Swordfall (0–1), or -1 when not charging. */
  preCharge(progress: number): void { this.pre = progress; }
  update(dt: number): void {
    if (this.clock < 0) {
      if (!this.seal || !this.loaded) return;
      this.preAlpha = Math.max(0, Math.min(1, this.preAlpha + (this.pre >= 0 ? dt / .2 : -dt / .3)));
      this.preTime += dt;
      this.group.visible = this.preAlpha > 0;
      if (this.preAlpha > 0) this.drawPre();
      return;
    }
    this.preAlpha = 0;
    this.clock += dt;
    if (this.clock >= MASS_RAIN.duration) { this.clear(); return; }
    if (!this.releaseSent && this.clock >= CHARGE_END) { this.releaseSent = true; this.host.release(); }
    while (this.sent < this.beats.length && this.clock >= this.beats[this.sent]!.at) {
      const b = this.beats[this.sent]!, s = this.spots[b.spot]!; this.host.impact(this.sent++, s.x + (b.ox ?? 0) * this.spread, s.z + (b.oz ?? 0) * this.spread, b.strength);
    }
    while (this.swordsSent < this.rain.length && this.clock >= this.rain[this.swordsSent]!.land) {
      const s = this.rain[this.swordsSent++]!; this.host.swordHit?.(s.x, s.z);
    }
    this.draw();
  }

  /** D4 sheath from tail point to tip point (world), aligned to the sword's screen direction: the short glow trail. */
  private sheathe(cam: THREE.Camera, tail: THREE.Vector3, tip: THREE.Vector3, len: number, v: number, alpha: number, gain: number): void {
    const p0 = this.a.copy(tail).project(cam), p1 = this.b.copy(tip).project(cam);
    const screen = Math.atan2(p1.y - p0.y, (p1.x - p0.x) * 16 / 9);
    const cell = SHEATH[v]!, aspect = (cell[2] * 16 / 9) / cell[3];
    const diag = len * 2.0, h = diag / Math.hypot(aspect, 1), w = h * aspect;
    const k = diag * .46 / Math.max(.001, tip.distanceTo(tail));
    this.sheaths[v]!.put(cam, "camera", tip.x + (tail.x - tip.x) * k, tip.y + (tail.y - tip.y) * k, tip.z + (tail.z - tip.z) * k,
      w, h, screen - SHEATH_AXIS[v]!, cell, alpha, gain);
  }

  /** Hero charge (components): seal under the hero, a rising light column, motes drawn in, swords forming overhead. */
  private drawPre(): void {
    const cam = this.host.camera, a = this.preAlpha, p = Math.max(0, this.pre), tt = this.preTime;
    this.host.caster(this.origin); const ox = this.origin.x, oz = this.origin.z;
    for (const b of this.batches) b.begin(); this.blades.hideAll(); this.rainBlades?.hideAll(); this.planted?.hideAll(); this.plantedWhite?.hideAll(); this.plantedBig?.hideAll();
    const d = 7.5 * (.5 + .5 * smooth01(p * 1.5));
    this.seal!.put(cam, "ground", ox, .05, oz, d, d, tt * .45, FULL, a * (.6 + .4 * p), 1.2 + .8 * p);
    this.runeGlow.put(cam, "ground", ox, .06, oz, d * .55, d * .55, -tt * .3, RUNE[1]!, a * p * .7, 1.4 + p);
    this.release.put(cam, "vertical", ox, 2.6, oz, 1.4 + 1.2 * p, 5.4, 0, cellOf(RELEASE, 14), a * (.3 + .5 * p), 1.4);
    for (let i = 0; i < 28; i++) {
      const u = (tt * 1.3 + i * .137) % 1, ang = i * 2.39996, r = 5.5 * (1 - u), gs = .5 + .3 * p;
      this.glint.put(cam, "camera", ox + Math.cos(ang) * r, .3 + 3.4 * u, oz + Math.sin(ang) * r * .8, gs, gs, i, FULL, Math.sin(u * Math.PI) * a * (.5 + .5 * p), 2.4, GOLD);
    }
    for (let i = 0; i < 7; i++) {
      const born = smooth01((p * 7 - i) / 1.2) * a;
      if (born < .02) continue;
      const len = 1.6 * (.6 + .4 * born), sx = ox + (i - 3) * .62, sy = 3.1 + (i % 2) * .35 + Math.sin(tt * 2 + i) * .06, sz = oz + .2 - Math.abs(i - 3) * .15;
      this.blades.setWhole(i, sx, sy, sz, 0, 1, 0, len, tt * 1.5 + i);
      this.blades.look(i, born, .1, .92, .88, .78);
      this.sheathe(cam, this.tail.set(sx, sy - len, sz), this.tip.set(sx, sy + len / 2, sz), len, i % 2, born * .6, 1.3);
    }
    this.blades.sync(); this.rainBlades?.sync(); this.planted?.sync(); this.plantedWhite?.sync(); this.plantedBig?.sync(); for (const b of this.batches) b.end();
  }
  private draw(): void {
    const t = this.clock, cam = this.host.camera;
    this.host.caster(this.origin); const ox = this.origin.x, oz = this.origin.z;
    for (const b of this.batches) b.begin(); this.blades.hideAll(); this.rainBlades?.hideAll(); this.planted?.hideAll(); this.plantedWhite?.hideAll(); this.plantedBig?.hideAll();
    const fade = 1 - smooth01((t - FADE_AT) / FADE_LEN);
    // Charge at the hero: a rune seal wakes, seven gold swords rise and launch skyward.
    const charge = smooth01(t / .3) * (1 - smooth01((t - CHARGE_END) / .25));
    // v11: charge layers ~1.6× with a brightening ramp over the longer build.
    const ramp = smooth01(t / CHARGE_END), cd = (3 + 1.8 * ramp) * 1.6;
    // v14: the seal floats ~2.7 m above the hero's head facing the camera; a soft column (one release-r1 ray-bundle
    // frame stretched) joins it to the casting hand; motes gather into the seal.
    if (this.host.hand) this.host.hand(this.handAt); else this.handAt.set(ox, 1.3, oz);
    const hx = this.handAt.x, hy = this.handAt.y, hz = this.handAt.z, hd = cd * .42;
    const sx0 = ox, sy0 = 1.8 + 2.7, sz0 = oz;
    this.rune.put(cam, "camera", sx0, sy0, sz0, hd, hd, t * .3, RUNE[1]!, charge * (.5 + .35 * ramp), 1.1);
    this.runeGlow.put(cam, "camera", sx0, sy0, sz0, hd, hd, t * .3, RUNE[1]!, charge * (.3 + .4 * ramp), 1.4 + 1.2 * ramp);
    const colH = sy0 - hy;
    this.release.put(cam, "vertical", (sx0 + hx) / 2, (sy0 + hy) / 2, (sz0 + hz) / 2, 1.1 + .5 * ramp, colH * 1.15, 0, cellOf(RELEASE, 14), charge * (.35 + .45 * ramp), 1.3);
    // Gold motes drawn in from all around toward the seal.
    if (t < CHARGE_END) for (let i = 0; i < 40; i++) {
      const u = (t * 1.6 + i * .137) % 1, ang = i * 2.39996, r = 7.2 * (1 - u), gs = .72 * (.7 + .6 * ramp);
      this.glint.put(cam, "camera", sx0 + Math.cos(ang) * r, sy0 + (.3 - sy0) * (1 - u) + Math.sin(i * 1.7) * r * .25, sz0 + Math.sin(ang) * r * .8, gs, gs, i, FULL, Math.sin(u * Math.PI) * charge * (.6 + .4 * ramp), 3, GOLD);
    }
    // Caster seal (component): scales in and turns under the hero through the charge, flares at the release, fades by 1.9 s.
    if (this.seal && t < CHARGE_END + 1) {
      const grow = .55 + .45 * smooth01(t / .5), out = 1 - smooth01((t - CHARGE_END - .5) / .5), d = 7.5 * grow;
      const flare = t >= CHARGE_END && t < CHARGE_END + FLASH ? 2.2 : 1.25 + .5 * ramp;
      this.seal.put(cam, "ground", ox, .05, oz, d, d, t * .45, FULL, smooth01(t / .25) * out * .9, flare * Math.max(.5, this.hot));
    }
    // Release at the hero (TP5): a ≤ 3-frame gold flash, the upward ray bundle and the ground gust.
    const rAge = t - CHARGE_END;
    if (rAge >= 0 && rAge < bookLen(RELEASE)) {
      const flash = rAge < FLASH ? 2.2 : 1.3;
      this.release.put(cam, "camera", sx0, sy0, sz0, 16, 16, 0, cellOf(RELEASE, rAge * RELEASE.fps), this.hot, flash * this.hot);
      this.runeGlow.put(cam, "ground", ox, .07, oz, 14, 14, t * .3, RUNE[1]!, Math.exp(-rAge * 4) * .55, rAge < FLASH ? 3 : 1.6);
    }
    if (t < CHARGE_END + .3) {
      const launch = Math.max(0, t - CHARGE_END + .1);
      for (let i = 0; i < 7; i++) {
        const sx = ox + (i - 3) * .6, sz = oz + .2 - Math.abs(i - 3) * .15;
        const tipY = 2 + smooth01(t / .7) * .9 + (i % 2) * .3 + 34 * launch * launch, len = 1.5;
        this.blades.setWhole(i, sx, tipY - len / 2, sz, 0, 1, 0, len, t * 2 + i);
        this.blades.look(i, 1, .12, .9, .5, .08);
        this.sheathe(cam, this.tail.set(sx, tipY - len - .5, sz), this.tip.set(sx, tipY, sz), len, i % 2, charge * .9, 1.6);
      }
    }
    // Formations light up as their swords land; the main lotus is the brightest.
    for (const s of this.spots) s.lit = 0;
    this.audit.impacts = 0; this.audit.landedDrawn = 0; this.audit.twinkles = 0;
    for (let k = 0; k < this.rain.length; k++) {
      const s = this.rain[k]!;
      const age = t - (s.land - FALL);
      if (age < 0) break;
      const u = Math.min(1, age / FALL), hit = age - FALL;
      const spot = this.spots[s.spot]!, gs = !!this.planted && s.glb === undefined; // gs: a gold planted sword
      if (hit >= 0) spot.lit = Math.max(spot.lit, smooth01((t - s.land + .1) / .4));
      // Each sword keeps one axis from spawn to rest (owner 04/12: the landing must not change the flight angle).
      // It flies along that axis, drives in along it (~37 % of the blade, ±10 %), clipped at the ground.
      const fr = (k: number): number => (s.seed * k) % 1;
      const H = s.length / FILL * (1 + (fr(7.7) - .5) * .3), w = H / 4 * (fr(5.3) < .5 ? 1 : -1);
      const lean = (4 + 6 * fr(17.3)) * Math.PI / 180 * (fr(11.1) < .5 ? 1 : -1);
      const sink = SINK * H * (1 + (fr(3.1) - .5) * .2);
      const ccam = Math.atan2(cam.position.x - s.x, cam.position.z - s.z), ax = -Math.sin(lean) * Math.cos(ccam), az = Math.sin(lean) * Math.sin(ccam), ay = Math.cos(lean);
      const along = hit < 0 ? (1 - u * u) * DROP : -sink * smooth01(hit / .06); // tip distance along the axis from the ground point
      const px = s.x + ax * along, pz = s.z + az * along;
      const dissolve = smooth01((t - FADE_AT - s.seed * .8) / .6);
      let drawn = false;
      // Components: fewer, readable swords; every second plain sprite is skipped (its sim hit still lands).
      if (this.rainBlades && s.glb === undefined && (s.seed * 1000 | 0) % 2 === 1) continue;
      if (s.glb !== undefined && this.rainBlades && dissolve < .99) {
        const L = s.length * 1.7, tipY = ay * along, cxg = px + ax * L / 2, cyg = tipY + ay * L / 2, czg = pz + az * L / 2;
        if (hit < 0 || !this.planted) {
          this.rainBlades.setWhole(s.glb, cxg, cyg, czg, -ax, -ay, -az, L, s.seed * 6);
          this.rainBlades.look(s.glb, .8, hit >= 0 && hit < FLASH ? .8 : .05, .92, .9, .84, dissolve);
        } else this.plant(cam, s.glb, cxg, cyg, czg, ax, ay, az, tipY, px, pz, L, s.seed, hit, dissolve, true);
        if (hit < 0) this.streak!.put(cam, "vertical", px + ax * L * 1.1, tipY + ay * L * 1.1, pz + az * L * 1.1, L * .5, L * 2.2, lean, FULL, .9 * smooth01(u / .15), 1.6);
        drawn = true;
      } else if (dissolve < .99) {
        // Short settle shake on impact (≤ 1.5°, 0.15 s) back to the same axis.
        const shake = hit >= 0 && hit < .15 ? Math.sin(hit * 70) * (1 - hit / .15) * 1.5 * Math.PI / 180 : 0;
        const cx = px + ax * H / 2, cy = ay * along + ay * H / 2, cz = pz + az * H / 2;
        const batch = hit < 0 ? this.swords : this.landed;
        // Falling streak (component): a long light trail above the sword along its axis, tip at the blade tip.
        if (this.streak && hit < 0) {
          const sl = H * 2.2, sw = sl / 1.5 * .45;
          this.streak.put(cam, "vertical", px + ax * sl * .48, ay * along + ay * sl * .48, pz + az * sl * .48, sw, sl, lean, FULL, .85 * smooth01(u / .15), 1.5);
        }
        // r13: once planted the sprite cross-fades (5 frames) into the 3D sword, same axis, ~25 % of the blade sunk.
        const cross = this.planted && hit >= 0 ? smooth01(hit / .08) : 0;
        drawn = batch.put(cam, "vertical", cx, cy, cz, w, H, lean + shake, SPRITE(0), (1 - dissolve) * (1 - cross), hit >= 0 && hit < FLASH ? 1.5 : 1);
        if (this.planted && hit >= 0) {
          const L = s.length * 1.25, tipAlong = -.25 * L * smooth01(hit / .06), tx = s.x + ax * tipAlong, ty = ay * tipAlong, tz = s.z + az * tipAlong;
          this.plant(cam, k, tx + ax * L / 2, ty + ay * L / 2, tz + az * L / 2, ax, ay, az, ty, tx, tz, L, s.seed, hit, Math.max(dissolve, 1 - cross));
          drawn = true;
        }
      }
      // Ground contact (approved art only): short gold ground glow, a small burst-v2 spike flash, a faint dust puff.
      if (hit >= 0 && hit < TIP_FADE) {
        const g = 1.3 + s.seed * .5;
        this.tipGlow.put(cam, "ground", px, .035, pz, g, g, s.seed * 6, FULL, 1 - smooth01(hit / TIP_FADE), gs ? GOLD_MAX : 1, gs ? GOLD_HUE : TIP_GOLD);
      }
      // Impact effects only for a sword whose landed sprite is drawn this frame (lab audit counts both).
      if (hit >= 0 && hit < bookLen(BURST) * .45) { this.audit.impacts++; if (drawn) this.audit.landedDrawn++; }
      if (!drawn && hit >= 0) continue;
      if (hit >= 0 && hit < bookLen(BURST) * .45) {
        const b = 1.8 + s.seed * 1.2;
        if (this.core) { const k = hit / (bookLen(BURST) * .45), cb = b * .8 * (.6 + .5 * smooth01(k * 3));
          this.core.put(cam, "camera", px, .35, pz, cb, cb, s.seed * 6, FULL, (1 - smooth01(k)) * .9 * this.hot, gs ? GOLD_MAX : 1.3, gs ? GOLD_HUE : undefined); }
        else this.burst.put(cam, "camera", px, b * .12, pz, b, b, 0, cellOf(BURST, 3 + hit * BURST.fps * 1.6), .85 * this.hot, 1.2);
      }
      if (fr(2.9) < (this.quality === "medium" ? .3 : .45) && hit >= 0 && hit < bookLen(DUST)) this.drawDust(px, pz, hit, s.seed, gs);
      if (hit >= 0 && !this.nearBig(s.x, s.z)) this.drawContact(s.x, s.z, hit, s.seed, H, 1 - dissolve, gs);
      // Landed glint: star_07 flashes once at the guard (gold swords: ≤ .9 a channel, their own hue; white: as r17).
      if (hit >= .03 && hit < .25) {
        const gy = (GUARD_AT * H - sink) * Math.cos(lean), k = Math.sin((hit - .03) / .22 * Math.PI);
        this.glint.put(cam, "camera", px, gy, pz, .9, .9, s.seed * 6, FULL, k, gs ? GOLD_MAX : 2.4, gs ? GOLD_HUE : GOLD);
      }
      // Sword-forest aftermath (components on): a soft guard glow and one rising mote on every second landed sword.
      if (this.core && hit > .3 && dissolve < .9 && s.seed * 997 % 2 < 1) {
        const gy = (GUARD_AT * H - sink) * Math.cos(lean), pulse = .55 + .45 * Math.sin(t * 3 + s.seed * 20), uu = (t * .4 + s.seed * 3) % 1;
        this.glint.put(cam, "camera", px, gy, pz, 1.5, 1.5, t + s.seed * 6, FULL, pulse * .6 * (1 - dissolve), gs ? GOLD_MAX : 1.8, gs ? GOLD_HUE : GOLD);
        this.glint.put(cam, "camera", px + Math.sin(s.seed * 40) * .4, gy + uu * 2.4, pz, .22, .22, t, FULL, Math.sin(uu * Math.PI) * .8 * (1 - dissolve), gs ? GOLD_MAX : 2.4, gs ? GOLD_HUE : GOLD);
      }
      // Dissolve into gold sparkles at the end.
      if (dissolve > .02 && dissolve < .99) {
        this.glint.put(cam, "camera", s.x, s.length * (.3 + dissolve * 1.2), s.z, .5, .5, s.seed * 6, FULL, Math.sin(dissolve * Math.PI), gs ? GOLD_MAX : 2.6, gs ? GOLD_HUE : GOLD);
      }
    }
    for (let k = 0; k < this.spots.length; k++) {
      const s = this.spots[k]!, lit = s.lit * fade;
      if (lit < .01) continue;
      const d = s.size * (.7 + .3 * s.lit);
      this.rune.put(cam, "ground", s.x, .02 + k * .002, s.z, d, d, t * (k % 2 ? .05 : -.04), RUNE[s.cell]!, lit * (k === 0 ? .6 : .32), k === 0 ? 1.1 : .85);
      // Glow copy only on the main lotus: the outer formations' second card was pure overdraw.
      if (k === 0) this.runeGlow.put(cam, "ground", s.x, .03, s.z, d, d, t * -.04, RUNE[s.cell]!, lit * .45, 1.6);
      // Gold motes drift up around every lit formation.
      const motes = this.quality === "medium" ? 3 : 5;
      for (let i = 0; i < motes; i++) {
        const ang = i * 2.39996 + k, r = Math.sqrt(((i * .618) % 1)) * s.size * .5, uu = (t * .35 + i * .137) % 1;
        this.glint.put(cam, "camera", s.x + Math.cos(ang) * r, .2 + uu * 3, s.z + Math.sin(ang) * r * .8,
          i % 5 === 0 ? .32 : .14, i % 5 === 0 ? .32 : .14, t + i, FULL, Math.sin(uu * Math.PI) * lit * .85, 2, GOLD);
      }
    }
    // Big pillar swords: slam, white-gold flash, spiky gold flame burst at the base, dissolve into motes.
    for (let gi = 0; gi < this.bigs.length; gi++) {
      const g = this.bigs[gi]!;
      const sp = this.spots[g.spot]!, pAge = t - g.land;
      const s = g.ox === undefined ? sp : { ...sp, x: sp.x + g.ox * this.spread, z: sp.z + (g.oz ?? 0) * this.spread };
      if (pAge < -.32) continue;
      const fall = pAge < 0 ? 1 - smooth01((pAge + .32) / .32) : 0;
      const cell = BIG_ART.cells[g.variant]!, h = g.height, w = h * (cell[2] * 16 / 9) / cell[3];
      // Driven in: the tip ends ~32 % of the blade below ground (cut there), after a short slam past rest.
      const rest = -BIG_SINK * BIG_ART.blade * h;
      const slam = pAge >= 0 && pAge < BIG_SETTLE ? -Math.sin(pAge / BIG_SETTLE * Math.PI) * BIG_OVERSHOOT * h : 0;
      const base = rest + fall * 14 + slam;
      const gone = smooth01((pAge - .9) / .45);
      const alpha = smooth01((pAge + .32) / .06) * (1 - gone) * fade;
      // r13: on landing the C7 card cross-fades (5 frames) into the 3D platinum sword, scaled up, slightly tilted.
      const bigCross = this.plantedBig && pAge >= 0 ? smooth01(pAge / .08) : 0;
      this.pillar.put(cam, "vertical", s.x, base + h / 2, s.z, w, h, 0, cell, alpha * (1 - bigCross), 1.3);
      const flash = pAge >= 0 && pAge < FLASH;
      if (flash || pAge < 0) this.pillarHot.put(cam, "vertical", s.x, base + h / 2, s.z, w * 1.04, h * 1.02, 0, cell, alpha * (flash ? .8 : .25) * this.hot * (1 - bigCross), flash ? 2.4 : 1.4);
      if (this.plantedBig && pAge >= 0) {
        const L = h * BIG_ART.blade, tilt = (3 + 3 * ((gi * .37) % 1)) * Math.PI / 180, yaw = gi * 2.39996;
        const ax = Math.sin(tilt) * Math.cos(yaw), ay = Math.cos(tilt), az = Math.sin(tilt) * Math.sin(yaw);
        this.plantedBig.setWhole(gi, s.x + ax * L / 2, base + ay * L / 2, s.z + az * L / 2, -ax, -ay, -az, L, gi * 1.7);
        this.plantedBig.look(gi, .6 * (.85 + .15 * Math.sin(t * 2.2 + gi)), 0, GOLD_HUE[0], GOLD_HUE[1], GOLD_HUE[2], 1 - alpha * bigCross);
        this.goldSheath?.put(cam, "vertical", s.x + ax * L * .62, base + ay * L * .62, s.z + az * L * .62, L * 1.15, L * .3, -Math.PI / 2, FULL, alpha * bigCross * .5, .8, GOLD_HUE);
        this.goldRays?.put(cam, "camera", s.x, .3, s.z, 2.4, 2.4, t * .3 + gi, FULL, alpha * bigCross * .6, .85, GOLD_HUE);
      }
      if (this.streak && pAge < .05) { const sl = h * 1.4; this.streak.put(cam, "vertical", s.x, base + h * .2 + sl * .5, s.z, sl / 1.5 * .5, sl, 0, FULL, pAge < 0 ? .9 : 1 - pAge / .05, 1.6); }
      if (pAge < .08) {
        const a = pAge < 0 ? 1 : 1 - pAge / .08;
        this.sheathe(cam, this.tail.set(s.x, base + h * 1.2, s.z), this.tip.set(s.x, base + .5, s.z), h * .5, g.variant, a * .75, 1.4);
      }
      if (pAge >= 0) {
        this.drawBigCrack(s.x, s.z, pAge, g, smooth01((pAge + .32) / .06) * fade, w); // v13: stays through the aftermath, fades with the forest
        this.drawSwirl(s.x, s.z, base, h, pAge, g, alpha);
        const size = g.spot === 0 ? 15 : 11;
        if (pAge < bookLen(BURST)) {
          // TP1: spiky gold flame burst; the card's base sits ~12 % below its centre.
          if (this.core) { const k = pAge / bookLen(BURST), cs = size * .62 * (.55 + .55 * smooth01(k * 4));
            this.core.put(cam, "camera", s.x, 1.2, s.z, cs, cs, t * .2, FULL, (1 - smooth01(k)) * this.hot, (flash ? 1.6 : 1.3) * this.hot); }
          else this.burst.put(cam, "camera", s.x, size * .12, s.z, size, size, 0, cellOf(BURST, pAge * BURST.fps), this.hot, (flash ? 1.6 : 1.35) * this.hot);
          // Ground light: the formation under the hit flares white-gold and settles back.
          const gl = flash ? 1 : Math.exp(-pAge * 3);
          this.runeGlow.put(cam, "ground", s.x, .04, s.z, s.size * 1.25, s.size * 1.25, t * .05, RUNE[s.cell]!, gl * .7, flash ? 2.6 : 1.4);
        }
        // TP4: the wide shock ring sweeps the ground (~17 m across on the centre lotus).
        if (pAge < bookLen(SHOCK)) {
          const d = g.spot === 0 ? 19 : 14;
          this.shock.put(cam, "ground", s.x, .09, s.z, d, d, g.land * 3, cellOf(SHOCK, pAge * SHOCK.fps), 1, 1.5);
        }
        // The pillar breaks into sparkle motes as it fades.
        if (gone > 0 && gone < 1) {
          for (let i = 0; i < 14; i++) {
            const yy = base + h * ((i + .5) / 14), sp = gone * 1.2;
            this.glint.put(cam, "camera", s.x + Math.sin(i * 2.4) * sp, yy + gone * .8, s.z + Math.cos(i * 2.4) * sp * .5,
              .4, .4, i, FULL, Math.sin(gone * Math.PI), 2.4, GOLD);
          }
        }
      }
    }
    this.blades.sync(); this.rainBlades?.sync(); this.planted?.sync(); this.plantedWhite?.sync(); this.plantedBig?.sync(); for (const b of this.batches) b.end();
  }
  /** r13: one planted 3D sword (blade centre, axis up the blade, tip height), a champagne rim, and a thin glint that
   * runs from the ground up the blade once after landing. */
  private plant(cam: THREE.Camera, i: number, cx: number, cy: number, cz: number, ax: number, ay: number, az: number,
    tipY: number, tipX: number, tipZ: number, L: number, seed: number, hit: number, dissolve: number, white = false): void {
    const set = white ? this.plantedWhite! : this.planted!;
    set.setWhole(i, cx, cy, cz, -ax, -ay, -az, L, seed * 6);
    if (white) set.look(i, .25, hit < FLASH ? .6 : 0, 1, 1, .95, dissolve);
    else {
      // Gold energy: rim glow with a slow shimmer, and the silk sheath along the standing blade (tip down).
      const t = this.clock, shimmer = .85 + .15 * Math.sin(t * 2.2 + seed * 9);
      set.look(i, .6 * shimmer, 0, GOLD_HUE[0], GOLD_HUE[1], GOLD_HUE[2], dissolve);
      const k = .62 * L, a = (1 - dissolve) * smooth01(hit / .15) * (.45 + .15 * Math.sin(t * 1.7 + seed * 5)), sa = a * .6;
      const screen = Math.atan2(ax, ay); // the blade's lean in the card plane, close enough for a soft halo
      this.goldSheath?.put(cam, "vertical", tipX + ax * k, tipY + ay * k, tipZ + az * k, L * 1.1, L * .22, -Math.PI / 2 - screen, FULL, sa, .7, GOLD_HUE);
      // Core-burst look (owner ref): thin crisp rays where the blade meets the ground, champagne sparkles climbing it.
      const g = L * .25; // ground point along the axis from the tip
      // r22 (readable at play scale, ~43 px a metre at 1080p): the core-burst image as a big landing flare (~1.4 m lit,
      // .15 s flash), shrinking by .45 s to a ~.5 m lit twinkle that pulses on its own .8–1.6 s beat (lit ~35 % of it),
      // staggered per sword. The art's bright core and spokes fill ~60 % of the card, so the card is ~1.7x the lit size
      // (1.6 m flash, ~1 m twinkle). Centre raised so the ground does not clip its lower half; bright centre allowed.
      const on = 1 - dissolve, per = .8 + .8 * ((seed * 17.3) % 1), u = (t / per + seed * 3.3) % 1, tw = u < .35 ? Math.sin(u / .35 * Math.PI) : 0;
      let fs: number, fa: number, fg: number;
      if (hit < .15) { const k = smooth01(hit / .04); fs = 1.2 + .4 * smooth01(hit / .15); fa = k; fg = 3.2; }
      else if (hit < .45) { const k = smooth01((hit - .15) / .3); fs = 1.6 + (.95 - 1.6) * k; fa = 1 - k * (1 - tw); fg = 3.2 - .2 * k; }
      else { fs = .8 + .3 * tw; fa = tw; fg = 3; }
      if (fa > .3) this.audit.twinkles++;
      // Drawn a little toward the camera so the blade base does not hide its core; a crisp star_07 glint rides the
      // same beat at its centre so the twinkle still reads as a point of light at ~20 px.
      const gx = tipX + ax * g, gz = tipZ + az * g, cdx = cam.position.x - gx, cdz = cam.position.z - gz, cl = Math.hypot(cdx, cdz) || 1;
      const fx = gx + cdx / cl * .35, fz = gz + cdz / cl * .35, fy = Math.max(.05, fs * .4);
      this.goldRays?.put(cam, "camera", fx, fy, fz, fs, fs, seed * 6 + t * .15, FULL, fa * on, fg, GOLD_EDGE);
      if (fa > .05) this.glint.put(cam, "camera", fx, fy, fz, fs * .6, fs * .6, seed * 3, FULL, fa * on, 2.6, GOLD_STAR);
      this.goldShade?.put(cam, "ground", tipX + ax * g, .03, tipZ + az * g, 1.3, 1.3, seed * 6, FULL, .25 * on * smooth01(hit / .1), 1, [0, 0, 0]);
      const hh = (q: number, slot: number): number => { const v = Math.sin(slot * 12.9898 + seed * 78.233 + q) * 43758.5453; return v - Math.floor(v); };
      // A smaller flare flashes at the sword's top now and then (every ~2–4 s, ~.3 s).
      { const per = 2 + 2 * ((seed * 23.1) % 1), c = t / per + seed * 3.1, sl = Math.floor(c), u = (c - sl) * per;
        if (u < .3 && hh(4, sl) < .7) { const k = Math.sin(u / .3 * Math.PI), top = L * .97, z0 = .45 + .2 * hh(5, sl);
          this.goldFlare?.put(cam, "camera", tipX + ax * top, tipY + ay * top, tipZ + az * top, z0 + .25 * k, z0 + .25 * k, hh(6, sl) * 3, FULL, k * on, 1, GOLD_EDGE); } }
      // Thin gold light streaks shoot up the blade from the base now and then (every ~1.6–3 s, .4 s).
      { const per = 1.6 + 1.4 * ((seed * 41.9) % 1), c = t / per + seed * 7.7, sl = Math.floor(c), u = (c - sl) * per;
        if (u < .4 && this.streak) { const k = u / .4, sl2 = L * .45, head = g + (L * .95 - g) * smooth01(k), mid = head - sl2 * .5;
          const th = Math.atan2(cam.position.x - (tipX + ax * mid), cam.position.z - (tipZ + az * mid)), lx = ax * Math.cos(th) - az * Math.sin(th);
          this.streak.put(cam, "vertical", tipX + ax * mid, tipY + ay * mid, tipZ + az * mid, L * .07, -sl2, Math.atan2(-lx, ay), FULL, Math.sin(k * Math.PI) * on * .9, 1, GOLD_EDGE); } }
      // Gold motes drift up around the sword (two per sword, slow, staggered).
      for (let j = 0; j < 2; j++) {
        const u = (t * (.22 + .1 * ((seed * 13.7 + j * .41) % 1)) + seed * 2.9 + j * .5) % 1, ang = seed * 50 + j * 3.1 + t * .6, r = .35 + .25 * Math.sin(seed * 9 + j);
        this.glint.put(cam, "camera", tipX + ax * g + Math.cos(ang) * r, .15 + u * L * .9, tipZ + az * g + Math.sin(ang) * r, .1, .1, 0, FULL, Math.sin(u * Math.PI) * on * .8, .85, GOLD_EDGE);
      }
      for (let j = 0; j < 2; j++) {
        const u = (t * .45 + seed * 3.7 + j * .5) % 1, d = L * (.25 + .8 * u), tw = Math.sin(u * Math.PI) * (.6 + .4 * Math.sin(t * 9 + seed * 13 + j));
        this.glint.put(cam, "camera", tipX + ax * d, tipY + ay * d, tipZ + az * d, .26, .26, t * 2 + j, FULL, tw * a * 1.6, GOLD_MAX, GOLD_HUE);
      }
      // r20: three tiny pale-gold star glints per blade (same instanced sparkle batch), each a ~.25 s twinkle at a new
      // random point along the blade every cycle, staggered by sword and slot.
      const live = (1 - dissolve) * smooth01((hit - .2) / .2);
      for (let j = 0; live > 0 && j < 3; j++) {
        const per = 1.1 + .6 * ((seed * 31.7 + j * .29) % 1), clock = t / per + seed * 5.3 + j * .37, slot = Math.floor(clock), u = clock - slot;
        if (u > .24) continue;
        const h = (q: number): number => { const v = Math.sin(slot * 12.9898 + seed * 78.233 + j * 37.719 + q) * 43758.5453; return v - Math.floor(v); };
        const d = L * (.32 + .62 * h(1)), sz = .14 + .1 * h(2), tw = Math.sin(u / .24 * Math.PI);
        this.glint.put(cam, "camera", tipX + ax * d, tipY + ay * d, tipZ + az * d, sz, sz, h(3) * .5 - .25, FULL, tw * live, .9, GOLD_STAR);
      }
    }
    if (hit > .05 && hit < .5 && dissolve < .5) {
      const k = (hit - .05) / .45, d = L * (.25 + .7 * smooth01(k));
      this.glint.put(cam, "camera", tipX + ax * d, tipY + ay * d, tipZ + az * d, .22, .8, 0, FULL, Math.sin(k * Math.PI) * .9, white ? 2.2 : GOLD_MAX, white ? GOLD : GOLD_HUE);
    }
  }
  private nearBig(x: number, z: number): boolean {
    return this.bigs.some(g => { const s = this.spots[g.spot]!, bx = s.x + (g.ox ?? 0) * this.spread, bz = s.z + (g.oz ?? 0) * this.spread; return (bx - x) ** 2 + (bz - z) ** 2 < BIG_CLEAR * BIG_CLEAR; });
  }
  /** Hook: the big-sword crack decal at its base (art in progress; nothing drawn until approved). */
  private drawBigCrack(x: number, z: number, age: number, g: Big, alpha: number, w: number): void {
    w *= BIG_BASE_FIT;
    const cam = this.host.camera, d = w * 2, turn = g.land * 37.1 % (Math.PI * 2);
    const a = smooth01(age / .06) * alpha, tint: readonly [number, number, number] = [1.15, 1, .85];
    this.crater.put(cam, "ground", x, .05, z, d, d, turn, FULL, a, 1, tint);
    // v16: cracks grow out from the base over .15 s at the slam (alpha fades with the forest via `alpha`).
    const grow = smooth01(age / .15), cd = d * 1.5 * (.35 + .65 * grow), earth: readonly [number, number, number] = [1, .62, .3];
    this.crackGlow.put(cam, "ground", x, .06, z, cd * 1.1, cd * 1.1, turn, FULL, a * grow * .45, 1, earth);
    this.crack.put(cam, "ground", x, .07, z, cd, cd, turn, FULL, a * grow * .85, age < .2 ? 1.4 : 1, earth);
    this.drawBigDebris(x, z, age, g, alpha, w);
    // Three overlapping dust2-b/c puffs at the blade base: a short burst at the slam, then they hold a soft
    // mid frame low and faint through the aftermath so the base never shows a hard edge.
    const burst = Math.max(0, 1 - age / .67);
    for (let k = 0; k < 3; k++) {
      const off = (k - 1) * w * .28, sz = w * (1.1 + .25 * k) * (1.2 + .3 * (1 - burst)), f = age < .66 ? age * DUST.fps : 6 + k;
      this.dustFront[k % 2]!.put(cam, "camera", x + off * Math.cos(turn), sz * .18, z + off * Math.sin(turn), sz, sz * .6, (k - 1) * .25,
        cellOf(DUST, f), (.22 + .45 * burst) * alpha, 1);
    }
  }
  /** Hook: rock chunks thrown up at the big-sword slam (sprite in progress; nothing drawn until approved). */
  private drawBigDebris(x: number, z: number, age: number, g: Big, alpha: number, _w: number): void {
    const cam = this.host.camera, n = 14, seed = g.land * 97.3;
    for (let i = 0; i < n; i++) {
      // Hash per chunk: 10 big chunks, then 4 small ones kicked from the dust.
      const h = (k: number): number => { const v = Math.sin(seed + i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
      const small = i >= 10, fl = .6 + .3 * h(1), tt = age / fl;
      if (tt >= 1.15) continue;
      const ang = h(2) * Math.PI * 2, out = (small ? 1.2 + 1.3 * h(3) : 2 + 2 * h(3)) * Math.min(tt, 1);
      const top = small ? 1.2 + .8 * h(4) : 2.5 + h(4), yy = Math.max(0, 4 * top * tt * (1 - tt)) + .15;
      const size = small ? .5 + .3 * h(5) : 1 + h(5), cellI = Math.floor(h(6) * 8);
      const cell = box((cellI % 4) * 384 * 1.25, (cellI >> 2) * 512 * 1080 / 1024, 384 * 1.25, 512 * 1080 / 1024);
      const spin = (h(7) - .5) * 9 * age, mirror = h(8) < .5 ? -1 : 1;
      const a = alpha * smooth01(age / .03) * (tt < .85 ? 1 : 1 - smooth01((tt - .85) / .3));
      this.debris.put(cam, "camera", x + Math.cos(ang) * out, yy, z + Math.sin(ang) * out, size * mirror, size * 4 / 3, spin, cell, a, 1.5, DEBRIS_TINT);
    }
  }
  /** Hook: animated swirl around a big sword (a ribbon strip as a rising, rotating, scrolling spiral that forms on
   * landing and unwinds; art in progress, nothing drawn until approved). */
  private drawSwirl(_x: number, _z: number, _base: number, _h: number, _age: number, _g: Big, _alpha: number): void { /* swirl art pending */ }
  /** Hook: contact decal at the sword base (approved art pending; nothing is drawn until it lands). */
  private drawContact(x: number, z: number, age: number, seed: number, cardH: number, keep: number, gold = false): void {
    // ~1.6–2.2× the guard width (the guard spans the card width, the art fills ~80 % of its square), random turn,
    // warm gold on the cracks by tint; fades in with the landing and out with the forest's dissolve.
    const d = (1.6 + .6 * ((seed * 13.9) % 1)) * cardH / 4 / .8 * .35; // v12: half of v11
    this.contact.put(this.host.camera, "ground", x, .045 + seed * .004, z, d, d, seed * 41, FULL, smooth01(age / .08) * keep * .35, 1, gold ? [1.1, .88, .41] : [1.35, 1.05, .62]);
  }
  /** TP3b: one faint low dust puff per small landing, beside the tremor ring; random variant, rotation and scale. */
  private drawDust(x: number, z: number, age: number, seed: number, gold = false): void {
    const v = seed < .5 ? 0 : 1, d = 1.8 + ((seed * 13.7) % 1) * 1.2, a = .35 + ((seed * 7.3) % 1) * .15;
    this.dust[v]!.put(this.host.camera, "camera", x, d * .22, z, d, d * .7, (seed * 29) % 1 * .6 - .3, cellOf(DUST, age * DUST.fps), a, gold ? GOLD_MAX : 1, gold ? GOLD_HUE : undefined);
  }
  state(): Record<string, unknown> {
    return { audit: { ...this.audit }, revision: MASS_RAIN.revision, time: this.clock, swords: this.count, radius: MASS_RAIN.radius, waves: this.sent,
      instances: Object.fromEntries(this.batches.map(b => [b.mesh.name, b.mesh.count])) };
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clear(); for (const b of this.batches) b.dispose();
    for (const set of [this.blades, this.rainBlades, this.planted, this.plantedWhite, this.plantedBig]) {
      if (!set) continue;
      set.mesh.dispose();
      set.mesh.geometry.dispose();
    }
    for (const mat of this.plantedMaterials) mat.dispose();
    this.group.removeFromParent(); this.atlases.dispose(); this.plantEnv?.dispose();
  }
}
