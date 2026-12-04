/** Vạn kiếm v2 (dev-only lab). Replaces the rejected xa75 build.
 * Every visible shape is owner-approved art (sword-rain-v2 D1–D4, sword-rain-mass C4/C6) or the real sword GLB.
 * Code only places, rotates, scales, times and tints those images; nothing is drawn by shader maths.
 */
import * as THREE from "three";
import { BladeSet, loadSwordModels } from "./blades";
import { applyBladeLook } from "./sword-material";
import { WEAPONS } from "./weapons";
import { Rand, smooth01 } from "./fxkit";

export const MASS_RAIN = { revision: "v2-r3", radius: 8.5, duration: 8.8, centreX: 3, centreZ: -8 } as const;
const V2 = "/art-src/concept/sword-rain-v2/";
const MASS = "/art-src/concept/sword-rain-mass/";
type Rect = readonly [number, number, number, number];
/** Pixel box in a 1920×1080 source → UV rect (u, v, w, h). */
const box = (x: number, y: number, w: number, h: number): Rect => [x / 1920, 1 - (y + h) / 1080, w / 1920, h / 1080];
// Trimmed alpha bounds of each approved component (ImageMagick %@ at 3 %).
const CRACK: readonly Rect[] = [box(385, 196, 1151, 689), box(385, 196, 1150, 688), box(314, 196, 1293, 685)];
const DUST: readonly Rect[] = [box(451, 224, 1018, 632), box(341, 178, 1238, 723)];
const DEBRIS: readonly Rect[] = [box(408, 253, 1104, 573), box(600, 253, 719, 573)];
const SHEATH: readonly Rect[] = [box(577, 229, 765, 621), box(502, 215, 916, 649)];
/** Screen angle of each sheath's tail → tip diagonal inside its card (v1 points down-right, v3 down-left). */
const SHEATH_AXIS = [Math.atan2(-621, 765), Math.atan2(-649, -916)];
const LOTUS: readonly Rect[] = [box(169, 316, 528, 421), box(697, 316, 528, 421), box(1225, 316, 529, 421)];
const PILLAR: Rect = box(572, 116, 358, 826);

type Facing = "ground" | "camera" | "vertical";
/** One instanced draw per source image; each instance reads one UV rect of it. */
class Cards {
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
  constructor(texture: THREE.Texture, capacity: number, name: string, additive: boolean, order: number) {
    const geometry = new THREE.PlaneGeometry(1, 1);
    this.uv = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.tone = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("iRect", this.uv); geometry.setAttribute("iTone", this.tone);
    const material = new THREE.ShaderMaterial({
      uniforms: { tArt: { value: texture } },
      vertexShader: `attribute vec4 iRect; attribute vec4 iTone; varying vec2 vUv; varying vec4 vTone;
        void main(){vUv=iRect.xy+uv*iRect.zw;vTone=iTone;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform sampler2D tArt; varying vec2 vUv; varying vec4 vTone;
        void main(){vec4 art=texture2D(tArt,vUv);
          gl_FragColor=vec4(art.rgb*vTone.rgb,art.a*vTone.a);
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
  begin(): void { this.n = 0; }
  /** `angle`: around Y for ground cards, around the view axis for camera cards. `gain` brightens (HDR when > 1). */
  put(cam: THREE.Camera, facing: Facing, x: number, y: number, z: number, w: number, h: number, angle: number,
    cell: Rect, alpha: number, gain = 1, warm = 1): void {
    if (alpha < .003 || w <= 0 || this.n >= this.mesh.instanceMatrix.count) return;
    const i = this.n++;
    if (facing === "ground") { this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, angle).multiply(this.flat); }
    else if (facing === "vertical") this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(cam.position.x - x, cam.position.z - z));
    else { this.q.copy(cam.quaternion); this.r.setFromAxisAngle(this.z, angle); this.q.multiply(this.r); }
    this.m.compose(this.p.set(x, y, z), this.q, this.s.set(w, h, 1));
    this.mesh.setMatrixAt(i, this.m);
    this.uv.setXYZW(i, cell[0], cell[1], cell[2], cell[3]);
    this.tone.setXYZW(i, gain, gain * (warm < 1 ? 1 : .97), gain * (warm < 1 ? 1 : .9), Math.min(1, alpha));
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true; this.uv.needsUpdate = true; this.tone.needsUpdate = true;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

interface RainSword {
  x: number; z: number; land: number; length: number; main: boolean; wave: number; seed: number;
  /** Fall direction (unit, pointing at the tip) and the stuck tilt. */
  dx: number; dz: number; crack: number; sheath: number; stay: boolean; marks: boolean;
}
export interface MassRainHost {
  readonly layer: THREE.Group;
  readonly camera: THREE.Camera;
  caster(out: THREE.Vector3): void;
  release(): void;
  impact(wave: number, x: number, z: number): void;
}

const CHARGE_END = 1.3;
const WAVE_AT = [1.45, 2.4, 3.35];
const FALL = .55;
const PILLAR_LAND = 4.3;
const FLASH = .055; // ≤ 4 frames at 60 Hz: white-out is limited by time, never by dimming.

export class SwordRainMassFx {
  readonly ready: Promise<void>;
  readonly group = new THREE.Group();
  readonly count: number;
  private readonly blades: BladeSet;
  private readonly heroSlots = 34;
  private readonly rain: RainSword[] = [];
  private readonly clusters: { x: number; z: number }[] = [];
  private readonly origin = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly tail = new THREE.Vector3();
  private readonly tip = new THREE.Vector3();
  private readonly textures: THREE.Texture[] = [];
  private readonly batches: Cards[] = [];
  private lotus!: Cards; private lotusGlow!: Cards; private crack!: Cards; private crackHot!: Cards;
  private dust!: Cards; private debris!: Cards; private sheath!: Cards; private pillar!: Cards; private pillarHot!: Cards;
  private clock = -1;
  private releaseSent = false;
  private sent = 0;
  private loaded = false;
  private hitAt = -1;
  constructor(private readonly host: MassRainHost, readonly quality: string) {
    const perWave = quality === "medium" ? 26 : 44;
    this.count = perWave * 3;
    this.blades = new BladeSet(this.heroSlots + this.count, 1.1, this.heroSlots, { hero: false, mid: false });
    this.group.name = "sword-rain-mass-dev-only";
    host.layer.add(this.group); this.group.add(this.blades.mesh);
    this.group.visible = false;
    const rnd = new Rand(9104);
    const cx = MASS_RAIN.centreX, cz = MASS_RAIN.centreZ;
    for (let w = 0; w < 3; w++) {
      const a = w * 2.1 + .5;
      this.clusters.push({ x: cx + Math.cos(a) * 4.8, z: cz + Math.sin(a) * 4.2 });
    }
    for (let w = 0; w < 3; w++) {
      const c = this.clusters[w]!;
      for (let j = 0; j < perWave; j++) {
        const main = j < 8;
        const ang = rnd.range(0, Math.PI * 2);
        // Primaries ring the wave's cluster; secondaries fill the whole 8.5 m disc.
        const r = main ? 1 + rnd.range(0, 3.6) : Math.sqrt(rnd.next()) * 8.3;
        const ox = main ? c.x : cx, oz = main ? c.z : cz;
        const tilt = rnd.range(.12, .3), dir = rnd.range(-.6, .6) - Math.PI / 2;
        this.rain.push({
          x: ox + Math.cos(ang) * r, z: oz + Math.sin(ang) * r * .85,
          land: WAVE_AT[w]! + FALL + (main ? rnd.range(0, .22) : rnd.range(.05, .45)),
          length: main ? rnd.range(2.6, 3.1) : rnd.range(1.3, 1.8), main, wave: w, seed: rnd.next(),
          dx: Math.cos(dir) * tilt, dz: Math.sin(dir) * tilt * .5,
          crack: j % 3, sheath: j % 2, stay: main && j % 2 === 0, marks: main || j % 3 === 0,
        });
      }
    }
    this.ready = this.load().then(() => { this.loaded = true; });
  }
  private async load(): Promise<void> {
    const loader = new THREE.TextureLoader();
    const tex = async (path: string): Promise<THREE.Texture> => {
      const t = await loader.loadAsync(path); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.textures.push(t); return t;
    };
    // One image per variant; variant choice per instance is the image (D1 v1–v3, D2 v1/v3, D3 v1/v2, D4 v1/v3).
    const files = ["D1.v1", "D1.v2", "D1.v3", "D2.v1", "D2.v3", "D3.v1", "D3.v2", "D4.v1", "D4.v3"].map(n => V2 + n + "-alpha.png");
    const t = await Promise.all([...files, MASS + "C4-alpha.png", MASS + "C6-alpha.png"].map(tex));
    const make = (texture: THREE.Texture, n: number, name: string, add: boolean, order: number): Cards => {
      const c = new Cards(texture, n, name, add, order); this.batches.push(c); this.group.add(c.mesh); return c;
    };
    // Variants of one component share an index into these arrays.
    this.crackSet = [0, 1, 2].map(i => make(t[i]!, 64, `crack-v${i + 1}`, false, 3));
    this.crackHotSet = [0, 1, 2].map(i => make(t[i]!, 64, `crack-hot-v${i + 1}`, true, 4));
    this.dustSet = [3, 4].map(i => make(t[i]!, 48, `dust-v${i === 3 ? 1 : 3}`, false, 7));
    this.debrisSet = [5, 6].map(i => make(t[i]!, 24, `debris-v${i - 4}`, false, 8));
    this.sheathSet = [7, 8].map(i => make(t[i]!, 80, `sheath-v${i === 7 ? 1 : 3}`, true, 10));
    this.lotus = make(t[9]!, 6, "lotus", false, 5); this.lotusGlow = make(t[9]!, 6, "lotus-glow", true, 6);
    this.pillar = make(t[10]!, 2, "pillar", false, 9); this.pillarHot = make(t[10]!, 2, "pillar-hot", true, 11);
    this.crack = this.crackSet[0]!; this.crackHot = this.crackHotSet[0]!; this.dust = this.dustSet[0]!;
    this.debris = this.debrisSet[0]!; this.sheath = this.sheathSet[0]!;
    const weapon = WEAPONS[0]!;
    const models = await loadSwordModels(weapon);
    if (!models.full.real || !models.lod.real) throw new Error("Mass rain requires the real sword GLBs; reload after the Vite optimizer is ready");
    this.blades.setModel(models.full, models.lod);
    // Bright steel with a gold edge, not the charred furnace look the owner rejected.
    applyBladeLook({ mode: "steel", edge: [2.4, 1.55, .45] });
  }
  private crackSet: Cards[] = []; private crackHotSet: Cards[] = []; private dustSet: Cards[] = [];
  private debrisSet: Cards[] = []; private sheathSet: Cards[] = [];

  cast(): boolean {
    if (!this.loaded || this.clock >= 0 && this.clock < MASS_RAIN.duration) return false;
    this.clock = 0; this.sent = 0; this.releaseSent = false; this.hitAt = -1; this.group.visible = true; this.draw(); return true;
  }
  clear(): void { this.clock = -1; this.group.visible = false; }
  get time(): number { return this.clock; }
  /** Seconds since the last primary impact (for the host's ground light and post flash); -1 before any. */
  get lastHit(): number { return this.hitAt < 0 ? -1 : this.clock - this.hitAt; }
  update(dt: number): void {
    if (this.clock < 0) return;
    this.clock += dt;
    if (this.clock >= MASS_RAIN.duration) { this.clear(); return; }
    if (!this.releaseSent && this.clock >= CHARGE_END) { this.releaseSent = true; this.host.release(); }
    const beats = [...WAVE_AT.map(w => w + FALL + .08), PILLAR_LAND];
    while (this.sent < 4 && this.clock >= beats[this.sent]!) {
      const w = this.sent++, c = w < 3 ? this.clusters[w]! : { x: MASS_RAIN.centreX, z: MASS_RAIN.centreZ };
      this.hitAt = beats[w]!; this.host.impact(w, c.x, c.z);
    }
    this.draw();
  }

  /** D4 sheath around a sword from tail point a to tip point b (world), aligned to its screen direction. */
  private sheathe(cam: THREE.Camera, tail: THREE.Vector3, tip: THREE.Vector3, len: number, v: number, alpha: number, gain: number): void {
    const p0 = this.a.copy(tail).project(cam), p1 = this.b.copy(tip).project(cam);
    const screen = Math.atan2(p1.y - p0.y, (p1.x - p0.x) * 16 / 9);
    const cell = SHEATH[v]!, aspect = (cell[2] * 16 / 9) / cell[3];
    const diag = len * 2.1, h = diag / Math.hypot(aspect, 1), w = h * aspect;
    // Card centre sits back from the tip along the sword so the painted tip meets the real tip.
    const k = diag * .46 / Math.max(.001, tip.distanceTo(tail));
    const x = tip.x + (tail.x - tip.x) * k, y = tip.y + (tail.y - tip.y) * k, z = tip.z + (tail.z - tip.z) * k;
    this.sheathSet[v]!.put(cam, "camera", x, y, z, w, h, screen - SHEATH_AXIS[v]!, cell, alpha, gain);
  }

  private impactLayers(cam: THREE.Camera, x: number, z: number, age: number, size: number, v: number, main: boolean, seed: number, t: number): void {
    // D1 crack spreads from the hit point, glows hot, cools, then fades in the aftermath.
    const spread = .3 + .7 * smooth01(age / .2), rot = seed * 6.28;
    const fade = main || size > 4 ? 1 - smooth01((t - 7.0 - seed * .4) / 1.2) : 1 - smooth01((age - 1.1) / .7);
    this.crackSet[v]!.put(cam, "ground", x, .03 + seed * .004, z, size * spread, size * spread, rot, CRACK[v]!, .4 * fade);
    const hot = age < FLASH ? 4 : 1.2 + 2 * Math.exp(-(age - FLASH) * 1.1);
    this.crackHotSet[v]!.put(cam, "ground", x, .04 + seed * .004, z, size * spread, size * spread, rot, CRACK[v]!,
      Math.min(1, hot) * fade * (main ? 1 : .6), Math.max(1, hot));
    if (!main) return;
    // D2 dark rock dust rises and rolls outward; it settles and thins in the aftermath.
    for (let k = 0; k < 2; k++) {
      const da = age - k * .08;
      if (da < 0) continue;
      const grow = smooth01(da / 1.1), out = (k ? 1 : -1) * size * .22 * grow;
      const w = size * (.45 + .55 * grow) * (k ? .85 : 1);
      const settle = 1 - smooth01((da - 1.6) / 1.8);
      this.dustSet[(k + v) % 2]!.put(cam, "camera", x + out, w * .34 + da * .35 * settle, z + k * .3, w, w * .62,
        (k ? .05 : -.05) * grow, DUST[(k + v) % 2]!, .6 * smooth01(da / .12) * settle, 1, 0);
    }
    // D3 debris bursts out of the crack and falls back.
    if (age < 1.1) {
      const burst = smooth01(age / .18), drop = 1 - smooth01((age - .55) / .5);
      const w = size * (.35 + .65 * burst);
      this.debrisSet[v % 2]!.put(cam, "camera", x, w * .22 + 1.4 * age - 1.6 * age * age, z, w, w * .52, 0,
        DEBRIS[v % 2]!, drop, 1, 0);
    }
  }

  private draw(): void {
    const t = this.clock, cam = this.host.camera, cx = MASS_RAIN.centreX, cz = MASS_RAIN.centreZ;
    this.host.caster(this.origin); const ox = this.origin.x, oz = this.origin.z;
    for (const b of this.batches) b.begin(); this.blades.hideAll();
    let hero = 0, mid = this.heroSlots;
    // 1. Charge at the hero: a lotus seal wakes under the feet, five real swords rise in sheaths, then launch skyward.
    const charge = smooth01(t / .35) * (1 - smooth01((t - CHARGE_END) / .3));
    this.lotus.put(cam, "ground", ox, .05, oz, 6 * (.6 + .4 * smooth01(t / .6)), 6 * (.6 + .4 * smooth01(t / .6)),
      t * .25, LOTUS[1]!, charge * .7, 1.1);
    this.lotusGlow.put(cam, "ground", ox, .06, oz, 6, 6, t * .25, LOTUS[1]!, charge * .55, 1.8);
    if (t < CHARGE_END + .35) {
      const launch = Math.max(0, t - CHARGE_END + .1);
      for (let i = 0; i < 7; i++) {
        const sx = ox + (i - 3) * .75, sz = oz + .3 - Math.abs(i - 3) * .2;
        const tipY = 2.4 + smooth01(t / .9) * 1.2 + (i % 2) * .4 + 30 * launch * launch;
        const len = 2.3;
        this.blades.setWhole(hero, sx, tipY - len / 2, sz, 0, 1, 0, len, t * 2 + i);
        this.blades.look(hero++, .6 + .4 * charge, 0, .9, .62, .18);
        this.sheathe(cam, this.tail.set(sx, tipY - len - .6, sz), this.tip.set(sx, tipY, sz), len, i % 2, charge * .9, 1.5);
      }
    }
    // 2–3. Waves: primaries big and bright, secondaries smaller and dimmer; every landing cracks the ground.
    for (const s of this.rain) {
      const age = t - (s.land - FALL);
      if (age < 0) continue;
      const u = Math.min(1, age / FALL), hit = age - FALL;
      const tipY = hit < 0 ? 6.5 * (1 - u * u) : -s.length * .32;
      // The sword travels along its own tilted axis and lands tip-first at (x, z).
      const back = hit < 0 ? (1 - u * u) * 6.5 : 0;
      const px = s.x + s.dx * back, pz = s.z + s.dz * back;
      const keep = hit < 0 ? 1 : s.stay ? 1 - smooth01((t - 6.6) / .9) : 1 - smooth01((hit - .35) / .3);
      if (keep > .01) {
        const flash = hit >= 0 && hit < FLASH ? 1.5 : 0;
        const dissolve = hit < 0 ? 0 : 1 - keep;
        const slot = s.main && hero < this.heroSlots ? hero++ : mid < this.heroSlots + this.count ? mid++ : -1;
        if (slot >= 0) {
          this.blades.setWhole(slot, px + s.dx * s.length / 2, tipY + s.length / 2, pz + s.dz * s.length / 2, -s.dx, -1, -s.dz, s.length, s.seed * 6);
          this.blades.look(slot, s.main ? 1 : .75, flash, .9, .6, .16, dissolve);
        }
      }
      if (hit < .12) {
        // Travel is never bare: a thick D4 sheath trails each falling sword and snaps off on landing.
        const a = hit < 0 ? smooth01(age / .08) : 1 - hit / .12;
        this.tail.set(px + s.dx * s.length * 1.5, tipY + s.length * 1.5, pz + s.dz * s.length * 1.5);
        this.sheathe(cam, this.tail, this.tip.set(px, Math.max(.1, tipY), pz), s.length * 1.1, s.sheath, a * (s.main ? .95 : .55), s.main ? 1.7 : .9);
      }
      if (hit >= 0 && s.marks) this.impactLayers(cam, s.x, s.z, hit, s.main ? 3.2 : 1.4, s.crack, s.main, s.seed, t);
    }
    // Secondary lotus seals: one dim seal under each wave's cluster.
    for (let w = 0; w < 3; w++) {
      const c = this.clusters[w]!, age = t - WAVE_AT[w]! - FALL;
      if (age < 0) continue;
      const bloom = smooth01(age / .3), fade = 1 - smooth01((t - 5.6) / 1.4);
      this.lotus.put(cam, "ground", c.x, .015, c.z, 4.6 * (.5 + .5 * bloom), 4.6 * (.5 + .5 * bloom), w * 1.3 + age * .05,
        LOTUS[w === 1 ? 2 : 1]!, bloom * fade * .32, .85);
    }
    // 4. The one accent: a giant C6 pillar sword plunges into the centre lotus.
    const pAge = t - PILLAR_LAND;
    if (pAge > -.4) {
      const fall = pAge < 0 ? 1 - smooth01((pAge + .4) / .4) : 0;
      const h = 15, w = h * (PILLAR[2] * 16 / 9) / PILLAR[3];
      const base = -1.1 + fall * 16;
      const alpha = smooth01((pAge + .4) / .08) * (1 - smooth01((pAge - 1.8) / .7));
      this.pillar.put(cam, "vertical", cx, base + h / 2, cz, w, h, 0, PILLAR, alpha, 1.25);
      this.pillarHot.put(cam, "vertical", cx, base + h / 2, cz, w * 1.04, h * 1.02, 0, PILLAR, alpha * (pAge >= 0 && pAge < FLASH ? 1 : .18), pAge >= 0 && pAge < FLASH ? 3.5 : 1.3);
      if (pAge < .1) {
        const a = pAge < 0 ? 1 : 1 - pAge / .1;
        this.sheathe(cam, this.tail.set(cx + .3, base + h * 1.25, cz), this.tip.set(cx, base + .4, cz), h * .55, 0, a * .7, 1.3);
        this.sheathe(cam, this.tail.set(cx - .3, base + h * 1.25, cz), this.tip.set(cx, base + .4, cz), h * .55, 1, a * .7, 1.3);
      }
      if (pAge >= 0) {
        const bloom = smooth01(pAge / .35), fade = 1 - smooth01((t - 7.2) / 1.0);
        this.lotus.put(cam, "ground", cx, .02, cz, 10 * (.4 + .6 * bloom), 10 * (.4 + .6 * bloom), pAge * .06, LOTUS[0]!, bloom * fade, 1.2);
        this.lotusGlow.put(cam, "ground", cx, .025, cz, 10.2, 10.2, pAge * .06, LOTUS[0]!, (pAge < FLASH ? 1 : .45 * Math.exp(-pAge * .8)) * fade, pAge < FLASH ? 3 : 1.3);
        this.impactLayers(cam, cx, cz, pAge, 6.0, 0, false, .2, t);
        // Wide main burst: a ring of dust banks and debris around the 8.5 m footprint.
        for (let k = 0; k < (this.quality === "medium" ? 5 : 7); k++) {
          const ang = k * Math.PI * 2 / (this.quality === "medium" ? 5 : 7) + .3, r = 3 + 4.5 * smooth01(pAge / 1.2);
          this.impactLayers(cam, cx + Math.cos(ang) * r, cz + Math.sin(ang) * r * .8, pAge - k * .02, 4, (k + 1) % 3, true, (k * .37) % 1, t);
        }
      }
    }
    this.blades.sync(); for (const b of this.batches) b.end();
  }
  state(): Record<string, unknown> {
    return { revision: MASS_RAIN.revision, time: this.clock, swords: this.count, radius: MASS_RAIN.radius, waves: this.sent,
      instances: Object.fromEntries(this.batches.map(b => [b.mesh.name, b.mesh.count])) };
  }
  dispose(): void {
    this.clear(); for (const b of this.batches) b.dispose();
    this.group.removeFromParent(); for (const t of this.textures) t.dispose();
  }
}
