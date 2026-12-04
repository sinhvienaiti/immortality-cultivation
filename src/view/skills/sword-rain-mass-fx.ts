/** xa75, dev-only: xm28 v2 art components; no sim or game-runtime import.
 * Reuses myriad-swords' instanced real blades/impostors and sword-rain's staggered strikes.
 * All silhouettes are supplied art. Shaders only place, tint and erode those images.
 */
import * as THREE from "three";
import { BladeSet, loadSwordModels } from "./blades";
import { loadSwordAtlas, SwordImpostors } from "./real-swords";
import { applyBladeLook } from "./sword-material";
import { WEAPONS } from "./weapons";
import { Rand, smooth01 } from "./fxkit";

export const MASS_RAIN = { revision: "xa75-r3", radius: 8.5, duration: 8.2, centreX: 3, centreZ: -8 } as const;
const ART = "/art-src/concept/";
const rect = (x: number, y: number, w: number, h: number): readonly number[] => [x / 1920, 1 - (y + h) / 1080, w / 1920, h / 1080];
const SEALS = [rect(150, 265, 550, 500), rect(700, 265, 530, 500), rect(1230, 265, 540, 500)];
const CLOUDS = [rect(155, 355, 545, 405), rect(700, 355, 525, 405), rect(1235, 355, 535, 405)];
const PILLARS = [rect(490, 85, 470, 915), rect(995, 85, 470, 915)];
const BODIES = [rect(150, 455, 550, 140), rect(700, 455, 535, 140), rect(1225, 455, 545, 140)];
const SILKS = [rect(150, 350, 550, 315), rect(700, 350, 535, 315), rect(1225, 350, 545, 315)];
const SHARDS = [rect(190, 200, 570, 475), rect(770, 245, 455, 375), rect(1295, 245, 395, 430)];
const FULL = [0, 0, 1, 1];

/** One instanced draw per source atlas; UV rectangles never bake a whole skill. */
class Cards {
  readonly mesh: THREE.InstancedMesh;
  private readonly uvRect: THREE.InstancedBufferAttribute;
  private readonly tone: THREE.InstancedBufferAttribute;
  private readonly erosion: THREE.InstancedBufferAttribute;
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly axis = new THREE.Vector3(0, 0, 1);
  private n = 0;
  constructor(texture: THREE.Texture, noise: THREE.Texture, capacity: number, name: string, additive = false) {
    const geometry = new THREE.PlaneGeometry(1, 1);
    this.uvRect = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.tone = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.erosion = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("iRect", this.uvRect); geometry.setAttribute("iTone", this.tone); geometry.setAttribute("iErode", this.erosion);
    const material = new THREE.ShaderMaterial({
      uniforms: { tArt: { value: texture }, tNoise: { value: noise } },
      vertexShader: `attribute vec4 iRect; attribute vec4 iTone; attribute vec3 iErode;
        varying vec2 vUv; varying vec2 vLocal; varying vec4 vTone; varying vec3 vErode;
        void main(){vec2 local=uv-.5;
          float c=cos(iErode.z),s=sin(iErode.z);
          local=mat2(c,-s,s,c)*local+.5;
          vUv=iRect.xy+clamp(local,0.,1.)*iRect.zw;vLocal=local;vTone=iTone;vErode=iErode;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform sampler2D tArt; uniform sampler2D tNoise;
        varying vec2 vUv; varying vec2 vLocal; varying vec4 vTone; varying vec3 vErode;
        void main(){vec4 art=texture2D(tArt,vUv);
          if(any(lessThan(vLocal,vec2(0.)))||any(greaterThan(vLocal,vec2(1.))))discard;
          float field=texture2D(tNoise,vLocal*1.8+vec2(vErode.y,0.)).r;
          float keep=1.-smoothstep(field-.12,field+.12,vErode.x);
          gl_FragColor=vec4(art.rgb*vTone.rgb,art.a*vTone.a*keep);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthTest: true, depthWrite: false, side: THREE.DoubleSide,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false;
    this.mesh.count = 0; this.mesh.name = `mass-rain-${name}`; this.mesh.renderOrder = additive ? 9 : 5;
  }
  begin(): void { this.n = 0; }
  put(camera: THREE.Camera, facing: "ground" | "camera" | "vertical", x: number, y: number, z: number,
    w: number, h: number, angle: number, cell: readonly number[], alpha: number, gain = 1, erode = -0.2, seed = 0): void {
    if (alpha < .002 || this.n >= this.mesh.instanceMatrix.count) return;
    const i = this.n++;
    if (facing === "ground") this.quaternion.setFromEuler(this.euler.set(-Math.PI / 2, 0, 0));
    else if (facing === "vertical") this.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(camera.position.x - x, camera.position.z - z));
    else { this.quaternion.copy(camera.quaternion); this.turn.setFromAxisAngle(this.axis, angle); this.quaternion.multiply(this.turn); }
    this.position.set(x, y, z); this.scale.set(w, h * (facing === "ground" ? .58 : 1), 1); this.matrix.compose(this.position, this.quaternion, this.scale);
    this.mesh.setMatrixAt(i, this.matrix);
    this.uvRect.setXYZW(i, cell[0]!, cell[1]!, cell[2]!, cell[3]!);
    this.tone.setXYZW(i, gain, gain * .94, gain * .72, Math.min(1, alpha));
    this.erosion.setXYZ(i, erode, seed, facing === "ground" ? angle : 0);
  }
  end(): void {
    this.mesh.count = this.n;
    for (const a of [this.mesh.instanceMatrix, this.uvRect, this.tone, this.erosion]) a.needsUpdate = true;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
interface RainSword { x: number; z: number; at: number; length: number; main: boolean; wave: number; seed: number }
export interface MassRainHost {
  readonly layer: THREE.Group;
  readonly camera: THREE.Camera;
  caster(out: THREE.Vector3): void;
  release(): void;
  impact(wave: number, x: number, z: number): void;
}
export class SwordRainMassFx {
  readonly ready: Promise<void>;
  readonly group = new THREE.Group();
  readonly strikes: { x: number; z: number; at: number; radius: number }[] = [];
  private readonly blades = new BladeSet(29, 1.1, 5, { hero: false, mid: false });
  private readonly far = new SwordImpostors(200, 8);
  private readonly origin = new THREE.Vector3();
  private readonly p0 = new THREE.Vector3();
  private readonly p1 = new THREE.Vector3();
  private readonly textures: THREE.Texture[] = [];
  private readonly batches: Cards[] = [];
  private seal!: Cards; private cloud!: Cards; private pillar!: Cards;
  private body!: Cards; private silk!: Cards; private shard!: Cards; private glint!: Cards; private ring!: Cards;
  private readonly rain: RainSword[] = [];
  private clock = -1;
  private releaseSent = false;
  private sent = 0;
  private loaded = false;
  readonly count: number;
  constructor(private readonly host: MassRainHost, readonly quality: string) {
    this.count = quality === "medium" ? 120 : 180;
    this.group.name = "sword-rain-mass-dev-only";
    host.layer.add(this.group); this.group.add(this.blades.mesh, this.far.mesh);
    this.group.visible = false;
    const random = new Rand(7504);
    for (let i = 0; i < this.count; i++) {
      const wave = Math.floor(i / (this.count / 3)), j = i % (this.count / 3);
      const a = random.range(0, Math.PI * 2), r = Math.sqrt(random.next()) * 7.9;
      this.rain.push({ x: MASS_RAIN.centreX + Math.cos(a) * r, z: MASS_RAIN.centreZ + Math.sin(a) * r,
        at: 1.45 + wave * .82 + random.range(0, .28), length: random.range(1.5, j < 8 ? 3.4 : 2.2), main: j < 8, wave, seed: random.next() });
    }
    // Every small impact has a seal, and every wave has a unique pillar strike.
    for (const s of this.rain) this.strikes.push({ x: s.x, z: s.z, at: s.at + 1.0, radius: 1.7 });
    for (let wave = 0; wave < 3; wave++) this.strikes.push({ x: MASS_RAIN.centreX + (wave - 1) * 2.4,
      z: MASS_RAIN.centreZ - (wave % 2) * 2.4, at: 2.5 + wave * .82, radius: MASS_RAIN.radius });
    this.ready = this.load().then(() => { this.loaded = true; });
  }
  private async load(): Promise<void> {
    const loader = new THREE.TextureLoader();
    const tex = async (path: string): Promise<THREE.Texture> => {
      const t = await loader.loadAsync(path); t.colorSpace = THREE.SRGBColorSpace; this.textures.push(t); return t;
    };
    const [c4, c5, c6, c1, c2, c3, noise, star, ring] = await Promise.all([
      tex(ART + "sword-rain-mass/C4-alpha.png"), tex(ART + "sword-rain-mass/C5-alpha.png"), tex(ART + "sword-rain-mass/C6-alpha.png"),
      ...[1, 2, 3].map(n => tex(ART + `flying-sword-energy/C${n}.v1-try1-alpha.png`)),
      tex("/art-src/lab/tex/smoke_01.png"), tex("/art-src/lab/tex/star_07.png"), tex("/art-src/lab/tex/circle_03.png"),
    ]);
    noise!.wrapS = noise!.wrapT = THREE.RepeatWrapping;
    const make = (t: THREE.Texture, n: number, name: string, add = false): Cards => {
      const b = new Cards(t, noise!, n, name, add); this.batches.push(b); this.group.add(b.mesh); return b;
    };
    this.seal = make(c4!, 200, "formations"); this.cloud = make(c5!, 28, "solid-clouds"); this.pillar = make(c6!, 120, "pillar");
    this.body = make(c1!, 220, "energy-bodies"); this.silk = make(c2!, 200, "thick-silk"); this.shard = make(c3!, 70, "shards");
    this.glint = make(star!, 300, "glints", true); this.ring = make(ring!, 16, "shock-rings", true);
    const weapon = WEAPONS[0]!;
    const [models, atlas] = await Promise.all([loadSwordModels(weapon), loadSwordAtlas(weapon.impostor)]);
    if (!models.full.real || !models.lod.real) throw new Error("Mass rain requires real sword GLBs; reload after the Vite optimizer is ready");
    if (!atlas) throw new Error("Mass rain requires the approved sword atlas");
    this.blades.setModel(models.full, models.lod); this.far.setAtlas(atlas);
    applyBladeLook({ mode: "furnace", edge: [2.8, 1.5, .24], heat: [1.6, .75, .08], char: .55 });
  }
  cast(): boolean {
    if (!this.loaded || this.clock >= 0 && this.clock < MASS_RAIN.duration) return false;
    this.clock = 0; this.sent = 0; this.releaseSent = false; this.group.visible = true; this.draw(); return true;
  }
  clear(): void { this.clock = -1; this.group.visible = false; }
  get time(): number { return this.clock; }
  update(dt: number): void {
    if (this.clock < 0) return;
    this.clock += dt;
    if (this.clock >= MASS_RAIN.duration) { this.clear(); return; }
    if (!this.releaseSent && this.clock >= 1.4) { this.releaseSent = true; this.host.release(); }
    while (this.sent < 3 && this.clock >= 2.5 + this.sent * .82) {
      const w = this.sent++; this.host.impact(w, MASS_RAIN.centreX + (w - 1) * 2.4, MASS_RAIN.centreZ - (w % 2) * 2.4);
    }
    this.draw();
  }
  private draw(): void {
    const t = this.clock, cam = this.host.camera, cx = MASS_RAIN.centreX, cz = MASS_RAIN.centreZ;
    this.host.caster(this.origin); const ox = this.origin.x, oz = this.origin.z;
    for (const b of this.batches) b.begin(); this.blades.hideAll(); this.far.begin();
    const charge = smooth01(t / .3) * (1 - smooth01((t - 1.38) / .4));
    this.seal.put(cam, "ground", ox, .08, oz, 5.4, 5.4, t * .12, SEALS[1]!, charge * .85, 1.5);
    // Five separated uprights, never a crown/fan silhouette.
    for (let i = 0; i < 5; i++) {
      const x = ox + (i - 2) * .85, y = 3.8 + (i % 2) * .7 + .12 * Math.sin(t * 4 + i);
      const len = 2.2 * (.75 + .25 * charge);
      if (charge > .01) { this.blades.setWhole(i, x, y, oz - .2, 0, 1, 0, len); this.blades.look(i, charge, 0, .9, .55, .1, 1 - charge); }
      this.pillar.put(cam, "camera", x, y, oz - .2, .8, len, Math.PI, PILLARS[i % 2]!, charge * .85, 1.3);
      this.glint.put(cam, "camera", x, y + .7, oz - .2, .45, .45, t, FULL, charge * .6, 2.4);
    }
    const link = charge * smooth01(t / .75);
    for (let j = 0; j < 6; j++) {
      const u = (j + .5) / 6, x = ox + (cx - ox) * u, z = oz + (cz - oz) * u;
      const p0 = this.p0.set(ox, .9, oz).project(cam), p1 = this.p1.set(cx, .6, cz).project(cam);
      const a = Math.atan2(p1.y - p0.y, (p1.x - p0.x) * 16 / 9);
      for (let lane = -1; lane <= 1; lane++) {
        this.silk.put(cam, "camera", x + lane * .48, 1.1 + Math.sin(u * Math.PI) * (.5 + lane * .12), z,
          4.0, 1.5 + .2 * Math.sin(t * 5 + j + lane), a + Math.sin(t * 4 + j) * .04,
          SILKS[(j + lane + 3) % 3]!, link * (lane === 0 ? .75 : .4), lane === 0 ? 1.65 : 1.15);
      }
    }
    let main = 5;
    for (let i = 0; i < this.rain.length; i++) {
      const s = this.rain[i]!, age = t - s.at, u = Math.max(0, Math.min(1, age / 1.0));
      if (age < 0 || age > 1.32) continue;
      const y = .2 + 7.8 * (1 - u * u), x = s.x + (1 - u) * .28;
      const a = smooth01(age / .1) * (1 - smooth01((age - 1.02) / .32));
      if (s.main && main < 29) {
        this.blades.setWhole(main, x, y + s.length / 2, s.z, 0, -1, 0, s.length);
        this.blades.look(main++, 1, age > 1 && age < 1.05 ? 1 : 0, .9, .5, .06, 1 - a);
      } else this.far.push(x, y + s.length, s.z, x, y, s.z, a, .05, .5);
      const bright = s.main ? 1.9 : 1.0;
      if (s.main || i % 3 === 0) {
        this.pillar.put(cam, "camera", x, y + s.length * .5, s.z, s.length * .45, s.length, 0,
          PILLARS[i % 2]!, a * (s.main ? .95 : .7), s.main ? 1.5 : .8);
      } else this.body.put(cam, "camera", x, y + s.length * .5, s.z, s.length, .42, -Math.PI / 2,
        BODIES[i % 3]!, a * .72, bright);
      if (age < 1.02) this.silk.put(cam, "camera", x, y + s.length + .9, s.z, s.length + 1.2 + s.seed * 1.8,
        s.main ? .7 : .52, -Math.PI / 2 + Math.sin(t * 9 + i) * .035, SILKS[i % 3]!, a * (s.main ? .7 : .42), bright);
      const hitAge = age - 1.0;
      if (hitAge > 0) this.glint.put(cam, "camera", s.x, .25, s.z, .8, .8, 0, FULL, Math.exp(-hitAge * 15), 3.4);
    }
    // Small formations bloom at individual impacts, then a hierarchy of larger clusters.
    for (let i = 0; i < this.rain.length; i++) {
      const s = this.rain[i]!, age = t - s.at - 1.0;
      if (age < 0) continue;
      const grow = smooth01(age / .35), cool = 1 - smooth01((t - 5.2 - s.seed * .7) / 2.1);
      const size = (s.main ? 2.6 : .85 + s.seed * .55) * (.3 + .7 * grow);
      this.seal.put(cam, "ground", s.x, .045 + (i % 3) * .002, s.z, size, size,
        s.seed * 6 + age * (s.main ? .08 : -.04), SEALS[i % 3]!, grow * cool * (s.main ? .44 : .16), s.main ? 1.25 : .65,
        t < 6.2 ? -.2 : -.1 + (t - 6.2) * .24, s.seed);
    }
    for (let wave = 0; wave < 3; wave++) {
      const x = cx + (wave - 1) * 2.4, z = cz - (wave % 2) * 2.4, age = t - 2.5 - wave * .82;
      if (age < -.42) continue;
      const flight = 1 - smooth01((age + .42) / .42), settle = 1 - smooth01((age - .32) / .38);
      const alpha = smooth01((age + .42) / .09) * settle;
      // The HDR highlight lasts three frames; the body remains rich gold afterward.
      this.pillar.put(cam, "vertical", x, 5.8 + flight * 10, z, 5.6, 12, 0, PILLARS[wave % 2]!, alpha,
        age >= 0 && age <= .05 ? 3.4 : 1.75);
      if (age < 0) continue;
      const bloom = smooth01(age / .32), cool = 1 - smooth01((age - 2.5) / 2.0);
      const d = (wave === 2 ? 7.8 : 6.0) * (.25 + .75 * bloom);
      this.seal.put(cam, "ground", x, .07, z, d, d, wave * 1.5 + age * .06, SEALS[wave === 2 ? 0 : wave + 1]!, bloom * cool * (wave === 2 ? .9 : .62),
        wave === 2 ? 2 : 1.1, age < 3.7 ? -.2 : -.1 + (age - 3.7) * .3, wave * .3);
      if (age < .8) {
        for (let ray = 0; ray < 8; ray++) {
          const a = ray * Math.PI / 4 + wave * .25, reach = smooth01(age / .5) * 6;
          this.silk.put(cam, "ground", x + Math.cos(a) * reach, .12, z + Math.sin(a) * reach,
            4.2, 1.7, a, SILKS[ray % 3]!, (1 - smooth01(age / .8)) * .8, 1.8);
        }
        this.glint.put(cam, "camera", x, .4, z, 3.8, 3.8, 0, FULL, Math.exp(-age * 18), 4);
      }
      for (let k = 0; k < 2; k++) {
        const rAge = age - k * .15;
        if (rAge < 0 || rAge > .85) continue;
        const size = MASS_RAIN.radius * 2 * smooth01(rAge / .72);
        this.ring.put(cam, "ground", x, .09, z, size, size, 0, FULL, (1 - smooth01(rAge / .85)) * .58, .9);
      }
    }
    // Solid painted billows separated by lanes through the crowd; dark cavities remain normal-blended.
    const clouds = this.quality === "medium" ? 16 : 24;
    for (let i = 0; i < clouds; i++) {
      const a = i * 2.39996, r = 3.0 + (i % 4) * 1.15, start = 2.65 + Math.floor(i / 8) * .55 + (i % 4) * .1, age = t - start;
      if (age < 0) continue;
      const grow = smooth01(age / .65), fade = 1 - smooth01((t - 5.3 - (i % 3) * .24) / 2.4);
      const size = (i % 3 === 0 ? 6.4 : 3.8 + (i % 3) * .5) * (.55 + .45 * grow);
      this.cloud.put(cam, "camera", cx + Math.cos(a) * (r + age * .17), .15 + size * .34 + (i % 3) * .15 + grow * .2,
        cz + Math.sin(a) * (r + age * .17), size * (1 + Math.sin(age * .8 + i) * .045), size * .68, Math.sin(age * .6 + i) * .09,
        CLOUDS[i % 3]!, grow * fade * .96, i % 4 === 0 ? 1.0 : .85,
        t < 6.1 ? -.2 : -.1 + (t - 6.1) * .22, i * .12);
    }
    // Embedded remnants, shards and fine gold dust share the impact footprint.
    for (let i = 0; i < 9; i++) {
      const s = this.rain[i * 5]!, age = t - s.at - 1.01;
      if (age < 0) continue;
      const fade = 1 - smooth01((t - 5.9) / 2.2);
      this.far.push(s.x + .1, 1.6, s.z, s.x, .04, s.z, .65 * fade, .1, .8);
      if (t > 4) this.shard.put(cam, "camera", s.x + Math.sin(age * 2 + i) * .4, .7 + .4 * Math.sin(age * 3 + i), s.z,
        .5, .4, age * .4, SHARDS[i % 3]!, .4 * fade, .8);
    }
    const dustFade = smooth01(t / .4) * (1 - smooth01((t - 6.2) / 2));
    for (let i = 0; i < (this.quality === "medium" ? 80 : 140); i++) {
      const a = i * 2.39996 + t * .18, r = Math.sqrt((i * .61803) % 1) * MASS_RAIN.radius;
      const u = (t * .22 + i * .137) % 1;
      this.glint.put(cam, "camera", cx + Math.cos(a) * r, .3 + u * 3, cz + Math.sin(a) * r,
        i % 11 === 0 ? .24 : .065, i % 11 === 0 ? .24 : .065, t * .3, FULL,
        Math.sin(u * Math.PI) * dustFade * .6, i % 11 === 0 ? 1.6 : .9);
    }
    this.blades.sync(); this.far.end(); for (const b of this.batches) b.end();
  }
  state(): Record<string, unknown> {
    return { revision: MASS_RAIN.revision, time: this.clock, swords: this.count, radius: MASS_RAIN.radius, waves: this.sent,
      instances: Object.fromEntries(this.batches.map(b => [b.mesh.name, b.mesh.count])) };
  }
  dispose(): void {
    this.clear(); for (const b of this.batches) b.dispose(); this.far.dispose();
    // Blade geometries/materials belong to the shared model cache.
    this.group.removeFromParent(); for (const t of this.textures) t.dispose();
  }
}
