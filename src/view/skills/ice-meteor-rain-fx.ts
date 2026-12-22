/** xm26 K1–K5, lab only. Authored images supply every shape; code supplies placement and time. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Quality } from "../../content/types";
import { clamp01, smooth01, Rand } from "./fxkit";

export const ICE_METEOR = {
  count: 6, charge: 1.15, flight: 0.78, stagger: 0.36, radius: 8.5,
  flash: 3 / 60, aftermath: 3.8, duration: 8.0,
} as const;
const V = "/art-src/lab/vfx/";
const COMPONENT = "/assets/immortality-cultivation/fx/ice-meteor-rain-v4/";
const COLD = new THREE.Color(0.32, 0.71, 1.0);
const WHITE = new THREE.Color(0.74, 0.91, 1.0);
const UP = new THREE.Vector3(0, 1, 0);

/** Only approved stills are enabled. An atlas must cite the owner's DECISIONS.md approval. */
type AtmosphereSource = { kind: "image"; path: string } | {
  kind: "flipbook"; path: string; grid: [number, number]; frames: number; fps: number; ownerApproval: string;
};
const ATMOSPHERE: { sky: AtmosphereSource; mist: AtmosphereSource[]; burst: AtmosphereSource[] } = {
  sky: { kind: "image", path: "components-xm31/J1.v2.png" },
  mist: [1, 2, 3].map(n => ({ kind: "image", path: `components-xm29/I3.v${n}.png` })),
  burst: [1, 2, 3].map(n => ({ kind: "image", path: `components-xm31/J4.fix1-try${n}.png` })),
};
export interface IceMistDepth {
  texture: THREE.IUniform<THREE.DepthTexture>;
  resolution: THREE.IUniform<THREE.Vector2>;
  near: THREE.IUniform<number>;
  far: THREE.IUniform<number>;
}

/** A reusable batch of painted cards. No generated silhouettes, stars, rings or smoke. */
class ArtBatch {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly pos: THREE.InstancedBufferAttribute;
  private readonly shape: THREE.InstancedBufferAttribute;
  private readonly colour: THREE.InstancedBufferAttribute;
  private readonly dir: THREE.InstancedBufferAttribute;
  private animation: { frames: number; fps: number } | null = null;
  private n = 0;
  constructor(texture: THREE.Texture, capacity: number, add: boolean, ground = false, grid = [1, 1], keyed = false, mono = false, bottom = false) {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute("position", base.getAttribute("position"));
    g.setAttribute("uv", base.getAttribute("uv"));
    const attr = (size: number): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size).setUsage(THREE.DynamicDrawUsage);
    this.pos = attr(4); this.shape = attr(4); this.colour = attr(4); this.dir = attr(3);
    g.setAttribute("iPos", this.pos); g.setAttribute("iShape", this.shape); g.setAttribute("iColour", this.colour); g.setAttribute("iDir", this.dir);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: texture }, mask: { value: texture }, masked: { value: 0 }, grid: { value: new THREE.Vector2(grid[0], grid[1]) }, density: { value: 1 }, frameCount: { value: grid[0]! * grid[1]! } },
      defines: { ...(grid[0]! * grid[1]! > 1 ? { ANIMATED: 1 } : {}), ...(ground ? { GROUND: 1 } : {}), ...(keyed ? { KEYED: 1 } : {}), ...(mono ? { MONO: 1 } : {}), ...(bottom ? { BOTTOM: 1 } : {}) },
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      // These cards have no thickness; one double-sided pass preserves both orientations.
      forceSinglePass: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor,
      blendDst: add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor, toneMapped: false,
      vertexShader: `attribute vec4 iPos; attribute vec4 iShape; attribute vec4 iColour; attribute vec3 iDir;
        varying vec2 vUv; varying vec4 vCol; varying float vFrame;
        void main(){vUv=uv;vCol=iColour;vFrame=iShape.w;
          vec2 p=position.xy;
          #ifdef BOTTOM
          p.y+=0.5;
          #endif
          p*=iShape.xy;
          float c=cos(iShape.z),s=sin(iShape.z);p=mat2(c,s,-s,c)*p;
          #ifdef GROUND
          vec4 mv=viewMatrix*vec4(iPos.xyz+vec3(p.x,0.,p.y),1.);
          #else
          vec4 mv=viewMatrix*vec4(iPos.xyz,1.);
          vec2 d=(viewMatrix*vec4(iDir,0.)).xy;
          if(dot(d,d)>0.0001){d=normalize(d);p=mat2(d.x,d.y,-d.y,d.x)*p;}
          mv.xy+=p;
          #endif
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `uniform sampler2D map;uniform sampler2D mask;uniform float masked;uniform vec2 grid;uniform float density;uniform float frameCount;
        #ifdef SOFT_DEPTH
        uniform sampler2D sceneDepth;uniform vec2 depthResolution;uniform float cameraNear;uniform float cameraFar;
        float linearDepth(float z){return cameraNear*cameraFar/(cameraFar-z*(cameraFar-cameraNear));}
        #endif
        varying vec2 vUv;varying vec4 vCol;varying float vFrame;
        vec4 cell(float f){vec2 k=vec2(mod(f,grid.x),grid.y-1.-floor(f/grid.x));return texture2D(map,(k+clamp(vUv,vec2(.012),vec2(.988)))/grid);}
        void main(){
          #ifdef ANIMATED
          float f=floor(vFrame);
          #ifdef LOOPED
          float next=mod(f+1.,frameCount);
          #else
          float next=min(f+1.,frameCount-1.);
          #endif
          vec4 t=mix(cell(f),cell(next),fract(vFrame));
          #else
          vec4 t=texture2D(map,clamp(vUv,vec2(.012),vec2(.988)));
          #endif
          #ifdef KEYED
          t.a*=max(t.r,max(t.g,t.b));
          #endif
          #ifdef MONO
          t.rgb=vec3(1.);
          #endif
          #ifdef DENSE
          t.a=1.-pow(max(0.0001,1.-t.a),density);
          #else
          t.a=min(t.a,.9999);
          #endif
          #ifdef MASKED
          t.a*=texture2D(mask,vUv).a;
          #endif
          #ifdef SKY_DEPTH
          // Shade the painted cavity; the image still supplies its entire silhouette.
          t.rgb*=mix(.24,1.,smoothstep(.055,.32,length((vUv-vec2(.50,.38))*vec2(1.,1.15))));
          #endif
          float edge=smoothstep(0.,.07,min(min(vUv.x,1.-vUv.x),min(vUv.y,1.-vUv.y)));
          float a=t.a*vCol.a*edge;
          #ifdef SOFT_DEPTH
          float sceneZ=linearDepth(texture2D(sceneDepth,gl_FragCoord.xy/depthResolution).r);
          a*=smoothstep(0.,.85,max(0.,sceneZ-linearDepth(gl_FragCoord.z)));
          #endif
          if(a<.003)discard;
          gl_FragColor=vec4(t.rgb*vCol.rgb*a,a);
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false;
    this.mesh.renderOrder = ground ? 2 : add ? 8 : 5;
    base.dispose();
  }
  animate(source: AtmosphereSource): void {
    if (source.kind === "image") return;
    if (!source.ownerApproval.trim() || source.frames < 1 || source.frames > source.grid[0] * source.grid[1] || source.fps <= 0) {
      throw new Error("Ice atmosphere atlas needs valid metadata and the owner's DECISIONS.md approval");
    }
    this.animation = source;
    this.mesh.material.uniforms.frameCount!.value = source.frames;
    this.mesh.material.defines.LOOPED = 1;
  }
  frameAt(age: number, phase = 0): number {
    return this.animation ? ((Math.max(0, age) * this.animation.fps + phase) % this.animation.frames) : 0;
  }
  soften(depth: IceMistDepth): void {
    Object.assign(this.mesh.material.uniforms, { sceneDepth: depth.texture, depthResolution: depth.resolution, cameraNear: depth.near, cameraFar: depth.far });
    this.mesh.material.defines.SOFT_DEPTH = 1;
  }
  begin(): void { this.n = 0; }
  /** Fit approved components' padded canvases without changing any source pixels. */
  fitComponent(image: HTMLImageElement): void {
    const w = image.naturalWidth, h = image.naturalHeight;
    const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("Component alpha inspection unavailable");
    ctx.drawImage(image, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    let left = w, top = h, right = 0, bottom = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = data[(y * w + x) * 4 + 3]!;
      if (a <= 5) continue;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) throw new Error("Unsafe component alpha border: " + image.src);
      left = Math.min(left, x); right = Math.max(right, x + 1);
      top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
    }
    if (left >= right || top >= bottom) throw new Error("Empty ice component: " + image.src);
    const pad = Math.ceil(Math.max(right - left, bottom - top) * .025);
    const u0 = Math.max(0, left - pad) / w, u1 = Math.min(w, right + pad) / w;
    const v0 = 1 - Math.min(h, bottom + pad) / h, v1 = 1 - Math.max(0, top - pad) / h;
    this.mesh.geometry.setAttribute("uv", new THREE.Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2));
  }
  /** Crop only empty borders of large alpha cards, preserving their original UV/world mapping. */
  trimEmptyBorder(image: HTMLImageElement): void {
    const w = image.naturalWidth, h = image.naturalHeight;
    const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    ctx.drawImage(image, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    let left = w, top = h, right = 0, bottom = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] === 0) continue;
      left = Math.min(left, x); right = Math.max(right, x + 1);
      top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
    }
    if (left >= right || top >= bottom) return;
    // Wide padding retains bilinear/mipmap spill; tiny glints and flying shards keep full quads.
    const u0 = Math.max(0, left / w - .04), u1 = Math.min(1, right / w + .04);
    const v0 = Math.max(0, 1 - bottom / h - .04), v1 = Math.min(1, 1 - top / h + .04);
    this.mesh.geometry.setAttribute("position", new THREE.Float32BufferAttribute([
      u0 - .5, v1 - .5, 0, u1 - .5, v1 - .5, 0, u0 - .5, v0 - .5, 0, u1 - .5, v0 - .5, 0,
    ], 3));
    this.mesh.geometry.setAttribute("uv", new THREE.Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2));
    // Transparent sorting must retain the uncropped card's centre, including for instanced cards.
    this.mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.SQRT1_2);
  }
  put(x: number, y: number, z: number, w: number, h: number, alpha: number, colour = WHITE, intensity = 1, rot = 0, frame = 0, dir?: THREE.Vector3): void {
    if (alpha <= .001 || w <= 0 || h <= 0 || this.n >= this.pos.count) return;
    const i = this.n++;
    this.pos.setXYZW(i, x, y, z, 0); this.shape.setXYZW(i, w, h, rot, frame);
    this.colour.setXYZW(i, colour.r * intensity, colour.g * intensity, colour.b * intensity, alpha);
    this.dir.setXYZ(i, dir?.x ?? 0, dir?.y ?? 0, dir?.z ?? 0);
  }
  end(): void {
    this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) for (const a of [this.pos, this.shape, this.colour, this.dir]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
  dispose(): void { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

export interface IceMeteorHost {
  readonly layer: THREE.Group;
  readonly camera: THREE.Camera;
  readonly mistDepth?: IceMistDepth;
  hand(out: THREE.Vector3): void;
  release(): void;
  impact(index: number, x: number, z: number): void;
}

export class IceMeteorRainFx {
  readonly revision = "xa76-r1";
  readonly group = new THREE.Group();
  readonly ready: Promise<void>;
  readonly centres: readonly THREE.Vector3[] = [
    new THREE.Vector3(0, 0, -9), new THREE.Vector3(-7, 0, -5), new THREE.Vector3(7, 0, -11),
    new THREE.Vector3(-6, 0, -15), new THREE.Vector3(6, 0, -3), new THREE.Vector3(1, 0, -17),
  ];
  time = -1;
  private readonly textures: THREE.Texture[] = [];
  private readonly batches: ArtBatch[] = [];
  private readonly models: THREE.Group[] = [];
  private readonly modelMaterials: THREE.MeshStandardMaterial[][] = [];
  private readonly lights = [new THREE.PointLight(0x69ceff, 0, 22, 1.6), new THREE.PointLight(0x7edfff, 0, 22, 1.6)];
  private readonly hand = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly d = new THREE.Vector3(10, -13, 4).normalize();
  private readonly q = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(-10, 13, -4).normalize());
  private readonly rng = new Rand(70);
  private readonly shards = new Float32Array(6 * 32 * 6);
  private readonly landed = new Uint8Array(6);
  private released = false;
  private loaded = false;
  private readonly sky: ArtBatch;
  private readonly orb: ArtBatch;
  private readonly silk: ArtBatch;
  private readonly silkB: ArtBatch;
  private readonly ring: ArtBatch;
  private readonly frostFront: ArtBatch;
  private readonly seal: ArtBatch;
  private readonly cracks: ArtBatch;
  private readonly mist: ArtBatch;
  private readonly smoke: ArtBatch;
  private readonly glint: ArtBatch;
  private readonly shardsArt: ArtBatch[];
  private readonly clusters: ArtBatch[];
  private readonly tails: ArtBatch[];
  private readonly sheaths: ArtBatch[];
  private readonly formations: ArtBatch[];
  private readonly billows: ArtBatch[];
  private readonly bursts: ArtBatch[];
  private readonly splinters: ArtBatch[];
  private readonly growth = new Float32Array(6 * 4 * 5);
  private readonly ground: ArtBatch;
  private readonly rays: ArtBatch;
  private readonly sideCount: number;
  private readonly cloudCount: number;
  private readonly burstCount: number;

  constructor(private readonly host: IceMeteorHost, quality: Quality) {
    this.group.name = "ice-meteor-rain-xm26"; host.layer.add(this.group);
    this.sideCount = quality === "low" ? 8 : quality === "medium" ? 12 : 24;
    this.cloudCount = quality === "low" ? 6 : quality === "medium" ? 8 : 12;
    this.burstCount = quality === "high" || quality === "ultra" ? 4 : 2;
    const jobs: Promise<unknown>[] = [];
    const loader = new THREE.TextureLoader();
    const art = (path: string, cap: number, add: boolean, ground = false, grid = [1, 1], keyed = false, mono = false, bottom = false, trim = false, component = false): ArtBatch => {
      let loaded!: () => void; let failed!: (e: unknown) => void;
      jobs.push(new Promise<void>((resolve, reject) => { loaded = resolve; failed = reject; }));
      let b: ArtBatch;
      const t = loader.load((component ? COMPONENT : V) + path, texture => {
        try {
          if (component && grid[0]! * grid[1]! === 1) b.fitComponent(texture.image as HTMLImageElement);
          else if (trim) b.trimEmptyBorder(texture.image as HTMLImageElement);
          loaded();
        } catch (error) { failed(error); }
      }, undefined, failed); this.textures.push(t);
      t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = grid[0]! === 1;
      t.minFilter = t.generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      b = new ArtBatch(t, cap, add, ground, grid, keyed, mono, bottom);
      this.batches.push(b); this.group.add(b.mesh); return b;
    };
    const part = (kit: number, file: string, cap: number, add = false, ground = false, bottom = false): ArtBatch =>
      art(`components-xm${kit}/${file}.png`, cap, add, ground, [1, 1], false, false, bottom, false, true);
    const atmosphere = (source: AtmosphereSource, cap: number, ground = false): ArtBatch => {
      const batch = art(source.path, cap, false, ground, source.kind === "flipbook" ? source.grid : [1, 1], false, false, false, false, true);
      batch.animate(source); return batch;
    };
    this.sky = atmosphere(ATMOSPHERE.sky, 4, true);
    this.sky.mesh.material.defines.SKY_DEPTH = 1;
    this.tails = [1, 2, 3].map(n => part(31, `J2.v${n}`, 12));
    this.sheaths = [1, 2, 3].map(n => part(29, `I4.v${n}`, 12, true));
    this.formations = [1, 2, 3].map(n => part(29, `I1.v${n}`, 8, true, true));
    this.billows = ATMOSPHERE.mist.map(source => atmosphere(source, 64));
    this.bursts = ATMOSPHERE.burst.map(source => atmosphere(source, 8));
    if (host.mistDepth) for (const cloud of [...this.billows, ...this.bursts]) cloud.soften(host.mistDepth);
    this.splinters = [1, 2, 3].map(n => part(29, `I2.v${n}`, 16, false, false, true));
    this.orb = art("ice/ice-orb-loop.atlas.png", 16, true, false, [8, 8], true, true);
    this.silk = art("silk-wind/demo-2d-v2/G6.v1-try1-alpha.png", 70, true, false, [1, 1], false, true);
    this.silkB = art("silk-wind/demo-2d/W2.v1-try1-alpha.png", 70, true, false, [1, 1], false, true);
    this.ring = art("../tex/circle_03.png", 32, true, true, [1, 1], false, true);
    this.frostFront = art("silk-wind/demo-2d-v2/G6.v1-try1-alpha.png", 180, true, true, [1, 1], false, true);
    this.seal = art("sigils/ice/ice-hex.png", 16, true, true, [1, 1], true, true);
    this.cracks = art("ice-ult/cracked-surface.png", 8, true, true, [1, 1], true);
    this.mist = art("ice-ult/dust.png", 250, false, false, [1, 1], false, true, false, true);
    this.smoke = art("../tex/smoke_07.png", 150, false, false, [1, 1], false, true, false, true);
    this.smoke.mesh.material.uniforms.density!.value = 2.6;
    this.smoke.mesh.material.defines.DENSE = 1;
    this.glint = art("ice-ult/glint.png", 520, true);
    this.ground = art("../tex/circle_05.png", 80, true, true);
    this.cracks.mesh.material.uniforms.mask!.value = this.ground.mesh.material.uniforms.map!.value;
    this.cracks.mesh.material.uniforms.masked!.value = 1;
    this.cracks.mesh.material.defines.MASKED = 1;
    this.rays = art("../../skills/impact-tex/radial-rays-mask.png", 10, true, false, [1, 1], true, true);
    this.shardsArt = [0, 1, 2].map(i => art(`ice-ult/shard-${i}.png`, 100, false));
    this.clusters = [1, 2, 3, 4].map(n => part(31, `J3.v${n}`, 12, false, false, true));
    this.group.add(...this.lights);
    for (let i = 0; i < this.shards.length; i += 6) {
      const a = this.rng.range(0, Math.PI * 2), v = this.rng.range(4, 11);
      this.shards[i] = Math.cos(a) * v; this.shards[i + 1] = this.rng.range(3, 9); this.shards[i + 2] = Math.sin(a) * v;
      this.shards[i + 3] = this.rng.range(.3, .85); this.shards[i + 4] = this.rng.range(-4, 4); this.shards[i + 5] = this.rng.range(0, 6.28);
    }
    for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) {
      const o = (i * 4 + k) * 5;
      this.growth[o] = this.rng.range(0, Math.PI * 2);
      this.growth[o + 1] = k === 0 ? 0 : this.rng.range(2.3, 6.2);
      this.growth[o + 2] = k === 0 ? 6.0 + this.rng.range(0, 2) : this.rng.range(2.6, 4.8);
      this.growth[o + 3] = this.rng.range(-.16, .16);
      this.growth[o + 4] = this.rng.range(0, .5);
    }
    jobs.push(this.loadModels());
    this.ready = Promise.all(jobs).then(() => { this.loaded = true; });
  }

  private async loadModels(): Promise<void> {
    const loader = new GLTFLoader();
    const sources = await Promise.all(["A", "B"].map(id => loader.loadAsync(V + `ice/meteor-3d/r5/lab-8k/ice-meteor-${id}.glb`)));
    for (let i = 0; i < 6; i++) {
      const model = sources[i % 2]!.scene.clone(true), mats: THREE.MeshStandardMaterial[] = [];
      const box = new THREE.Box3().setFromObject(model), centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      const scale = 2.65 / Math.max(size.x, size.y, size.z);
      model.position.copy(centre).multiplyScalar(-scale); model.scale.setScalar(scale);
      model.traverse(o => {
        if (!(o instanceof THREE.Mesh)) return;
        const materials = (Array.isArray(o.material) ? o.material : [o.material]).map((m: THREE.MeshStandardMaterial) => {
          const c = m.clone(); c.emissive.set(0x48bcff); c.emissiveMap ??= c.map; c.emissiveIntensity = .8;
          // Screen-sized meteors use opaque PBR; keep all authored textures and their surface detail.
          if (c instanceof THREE.MeshPhysicalMaterial) c.transmission = 0;
          mats.push(c); return c;
        });
        o.material = Array.isArray(o.material) ? materials : materials[0]!;
      });
      const root = new THREE.Group(); root.add(model); root.visible = false; this.group.add(root);
      this.models.push(root); this.modelMaterials.push(mats);
    }
  }

  cast(): boolean {
    if (!this.loaded) return false;
    this.time = 0; this.landed.fill(0); this.released = false;
    return true;
  }
  clear(): void { this.time = -1; this.draw(); }
  update(dt: number): void {
    if (this.time >= 0) {
      this.time += dt;
      if (!this.released && this.time >= ICE_METEOR.charge) { this.released = true; this.host.release(); }
      for (let i = 0; i < 6; i++) {
        if (!this.landed[i] && this.time >= this.impactAt(i)) { this.landed[i] = 1; const c = this.centres[i]!; this.host.impact(i, c.x, c.z); }
      }
      if (this.time >= ICE_METEOR.duration) this.time = -1;
    }
    this.draw();
  }
  impactAt(i: number): number { return ICE_METEOR.charge + ICE_METEOR.flight + i * ICE_METEOR.stagger; }
  waveRadius(i: number): number { const a = this.time - this.impactAt(i); return a < 0 || a > 2.7 ? 0 : ICE_METEOR.radius * smooth01(a / .48); }

  private draw(): void {
    for (const b of this.batches) b.begin();
    for (const m of this.models) m.visible = false;
    for (const l of this.lights) l.intensity = 0;
    const t = this.time;
    if (t >= 0) {
      this.host.hand(this.hand);
      const charge = smooth01(t / .55) * (1 - smooth01((t - ICE_METEOR.charge) / .28));
      const skyA = smooth01(t / .6) * (1 - smooth01((t - 2.7) / .65));
      // K1: a broad, layered vortex suspended over the pack, with an open centre.
      this.sky.put(-4, 10, -12, 23 + Math.sin(t * 2) * .7, 11, skyA * .65, WHITE, .8, Math.sin(t * .4) * .025);
      this.sky.put(-4.2, 10.5, -12.2, 15, 6.5, skyA * .18, COLD, .9, -t * .12);
      this.orb.put(-4, 10, -12, 1.6, 1.6, skyA * smooth01(t / 1.1) * .45, WHITE, 1.6, 0, (t * 24) % 47);
      this.orb.put(this.hand.x, this.hand.y + .25, this.hand.z, 2.2, 2.2, charge, WHITE, 2.4, t, (t * 24) % 47);
      for (let k = 0; k < 5; k++) {
        const u = (t * .7 + k / 5) % 1, a = u * Math.PI * 3 + k * 1.1;
        const rr = (1 - u) * 8;
        this.silkB.put(-4 + Math.cos(a) * rr, 9 + u * 1.8, -12 + Math.sin(a) * rr, 7 - 3 * u, 2.6, skyA * .17, COLD, .9, a + 1.57);
        this.silk.put(this.hand.x + Math.sin(t * 2 + k) * .4, this.hand.y + u * 4.3, this.hand.z - u * 1.7, 2.4, 1.1, charge * Math.sin(u * Math.PI) * .65, WHITE, 1.8, 1.2);
      }
      this.glint.put(this.hand.x, this.hand.y, this.hand.z, .65, .65, charge, WHITE, 2.5, -t * .6);
      if (charge > .01) {
        this.lights[0]!.position.copy(this.hand); this.lights[0]!.intensity = charge * 9;
        for (let n = 0; n < 16; n++) {
          const u = (t * .7 + n / 16) % 1, a = n * 2.4 + t * 1.4, r = 2.6 * (1 - u);
          this.glint.put(this.hand.x + Math.cos(a) * r, this.hand.y + (1 - u) * 1.4, this.hand.z + Math.sin(a) * r, .09 + u * .07, .09 + u * .07, charge * Math.sin(u * Math.PI), WHITE, 1.4);
        }
      }
      for (let i = 0; i < 6; i++) this.drawMeteor(i, t);
    }
    for (const b of this.batches) b.end();
  }

  private drawMeteor(i: number, t: number): void {
    const c = this.centres[i]!, start = ICE_METEOR.charge + i * ICE_METEOR.stagger, hit = this.impactAt(i);
    const u = clamp01((t - start) / ICE_METEOR.flight), a = t - hit;
    if (t >= start - .18 && a < 0) {
      const v = 1 - u, entry = smooth01((t - start + .18) / .18);
      const sx = -4 + (i % 3 - 1) * 2, sy = 10.2, sz = -12 + (Math.floor(i / 3) - .5) * 2;
      this.d.set(c.x - sx, .65 - sy, c.z - sz).normalize();
      this.axis.copy(this.d).negate(); this.q.setFromUnitVectors(UP, this.axis);
      this.p.set(c.x * u + sx * v, .65 * u + sy * v, c.z * u + sz * v);
      const m = this.models[i]!; m.visible = true; m.position.copy(this.p); m.quaternion.copy(this.q); m.rotateY(t * .65 + i); m.scale.setScalar(entry * (i === 0 ? 1.7 : 1.35));
      // K2: a dressed body at every instant, with three broad painted frost bands and a dense wake.
      const tail = 6.5 + 2.0 * u;
      for (let k = 0; k < 2; k++) {
        const bend = Math.sin(t * 6 + k * 2 + i) * .22, back = tail * (.43 + k * .12);
        this.tails[(i + k) % 3]!.put(this.p.x - this.d.x * back, this.p.y - this.d.y * back + bend, this.p.z - this.d.z * back,
          tail, 3.0 + k * .7, entry * (k ? .33 : .85), WHITE, 1.5, bend * .06, 0, this.d);
      }
      this.sheaths[i % 3]!.put(this.p.x - this.d.x * 1.2, this.p.y - this.d.y * 1.2, this.p.z - this.d.z * 1.2,
        4.4, 3.6 + .2 * Math.sin(t * 9 + i), entry * .6, WHITE, 2.8, .72 + Math.sin(t * 5 + i) * .07, 0, this.d);
      this.glint.put(this.p.x + .4, this.p.y - .25, this.p.z + .15, 1.0, 1.0, entry * .8, WHITE, 3.2, t * .9);
      this.ground.put(this.p.x, .045, this.p.z, 5.0, 5.0, entry * .33, COLD, 1.4);
      for (let n = 0; n < this.sideCount; n++) {
        const r = ((t * 1.5 + n / this.sideCount) % 1), angle = n * 2.4 + t * 2.0;
        this.glint.put(this.p.x - this.d.x * r * tail + Math.cos(angle) * .7, this.p.y - this.d.y * r * tail + Math.sin(angle) * .7, this.p.z - this.d.z * r * tail, .09 + .1 * (1 - r), .09 + .1 * (1 - r), entry * (1 - r), WHITE, 1.5);
        if (n % 4 === 0) this.mist.put(this.p.x - this.d.x * r * tail, this.p.y - this.d.y * r * tail, this.p.z - this.d.z * r * tail, 2.2, 1.7, entry * (1 - r) * .24, COLD, .85, angle);
      }
    }
    if (a < 0 || a >= ICE_METEOR.aftermath) return;
    const fade = 1 - smooth01((a - 1.9) / 1.9), grow = smooth01(a / .25), r = this.waveRadius(i);
    const newest = Math.min(5, Math.floor((t - this.impactAt(0)) / ICE_METEOR.stagger));
    const dominant = i === newest ? 1 : .54;
    // K3/K4: three-frame contact only, then a readable crystal crown above a wide rolling frost front.
    if (a < ICE_METEOR.flash) {
      const peak = 1 - a / ICE_METEOR.flash;
      this.orb.put(c.x, .8, c.z, 5, 5, peak, WHITE, 5.0, 0, 15);
      this.rays.put(c.x, .8, c.z, 11, 9, peak, WHITE, 3.8, i * .7);
    }
    const light = this.lights[1]!;
    if (a < .23 && dominant === 1) { light.position.set(c.x, 2, c.z); light.intensity = 65 * (1 - a / .23); }
    this.formations[i % 3]!.put(c.x, .055 + i * .001, c.z, 2 * ICE_METEOR.radius * grow, 2 * ICE_METEOR.radius * grow, fade * .42, WHITE, 1.65, a * .12 + i * 1.1);
    this.cracks.put(c.x, .04 + i * .001, c.z, 2 * ICE_METEOR.radius, 2 * ICE_METEOR.radius, fade * grow * .25, COLD, .9, i * 1.7);
    this.ground.put(c.x, .03, c.z, 15 * grow, 15 * grow, fade * .3 * dominant, COLD, 1.2);
    const burstAge = a - ICE_METEOR.flash;
    if (burstAge >= 0 && burstAge < 1.3) {
      const spread = smooth01(burstAge / .3), burstFade = 1 - smooth01((burstAge - .25) / 1.05);
      this.bursts[i % 3]!.put(c.x, .5 + spread * .6, c.z, 4 + 14 * spread, 1.5 + 4 * spread,
        burstFade * .78, WHITE, 1.7, Math.sin(i * 2) * .055);
    }
    for (let w = 0; w < 2; w++) {
      const wa = a - w * .12;
      if (wa < 0 || wa > 1.25) continue;
      const wr = w === 0 ? r : ICE_METEOR.radius * smooth01(wa / .65);
      this.ring.put(c.x, .10 + w * .025, c.z, wr * 2.15, wr * 2.15, (1 - smooth01(wa / 1.25)) * .19 * dominant, WHITE, 1.0, w * 2.1 + i);
      for (let n = 0; n < 8; n++) {
        const angle = n * Math.PI / 4 + i * .7 + w * .4;
        this.frostFront.put(c.x + Math.cos(angle) * wr * .84, .13 + w * .02, c.z + Math.sin(angle) * wr * .84, 6.5, 3.0, (1 - smooth01(wa / 1.25)) * .32 * dominant, WHITE, 1.6, -angle + 1.57 + Math.sin(wa * 5 + n) * .15);
        this.mist.put(c.x + Math.cos(angle) * wr, .32 + wa * .2, c.z + Math.sin(angle) * wr, 4.0, 1.9, (1 - smooth01(wa / 1.25)) * .36 * dominant, WHITE, .9, angle * .2);
      }
    }
    for (let k = 0; k < 4; k++) {
      const o = (i * 4 + k) * 5, angle = this.growth[o]!, offset = this.growth[o + 1]!;
      const delay = .055 + offset * .035, age = a - delay, seed = this.growth[o + 4]!;
      if (age < 0) continue;
      const rise = smooth01(age / (.18 + seed * .15)), melt = 1 - smooth01((age - 1.8 - seed) / 1.35);
      const height = this.growth[o + 2]! * rise * (.65 + .35 * melt);
      const x = c.x + Math.cos(angle) * offset, z = c.z + Math.sin(angle) * offset;
      const cluster = k < 2 ? this.clusters[(i + Math.floor(seed * 8)) % 4]! : this.splinters[(i + k) % 3]!;
      cluster.put(x, .025 - (1 - melt) * .7, z, height * (k === 0 ? .85 : .9), height, melt, WHITE, 1.25, this.growth[o + 3]!);
      this.glint.put(x, height * .75, z, .45, .45, melt * rise * (.35 + .3 * Math.sin(a * 7 + k) ** 2), WHITE, dominant * 1.9);
    }
    for (let n = 0; n < 6; n++) {
      const angle = n * 2.4 + i, drift = 1.0 + smooth01(a / 1.1) * 5.0;
      const cloud = smooth01((a - .08 - n * .025) / .25) * (1 - smooth01((a - 1.6 - n * .06) / 1.8));
      this.billows[(i + n) % 3]!.put(c.x + Math.cos(angle) * drift + a * .17, .55 + Math.sin(n) * .18 + a * .08,
        c.z + Math.sin(angle) * drift, 5.2 + Math.sin(a * 2 + n) * .35, 2.4 + n % 2 * .5, cloud * .43, WHITE, 1.1, Math.sin(a + n) * .045);
    }
    for (let n = 0; n < this.sideCount; n++) {
      const o = (i * 32 + n) * 6, age = Math.min(a, 1.25);
      const x = c.x + this.shards[o]! * age, z = c.z + this.shards[o + 2]! * age;
      const y = .5 + this.shards[o + 1]! * age - 5 * age * age;
      if (y > .06) this.shardsArt[n % 3]!.put(x, y, z, this.shards[o + 3]!, this.shards[o + 3]! * 1.8, 1 - smooth01(a / 1.3), WHITE, 1.25, this.shards[o + 5]! + a * this.shards[o + 4]!);
      const flutter = (a * .65 + n / this.sideCount) % 1;
      this.glint.put(c.x + Math.cos(n * 2.4) * (1.0 + n % 7), .5 + flutter * 3, c.z + Math.sin(n * 2.4) * (1 + n % 7), .12, .12, fade * Math.sin(flutter * Math.PI) * .7, WHITE, 1.25);
    }
  }

  dispose(): void {
    for (const b of this.batches) b.dispose();
    for (const t of this.textures) t.dispose();
    const geos = new Set<THREE.BufferGeometry>();
    for (const m of this.models) m.traverse(o => { if (o instanceof THREE.Mesh) geos.add(o.geometry); });
    for (const g of geos) g.dispose();
    const embedded = new Set<THREE.Texture>();
    for (const ms of this.modelMaterials) for (const m of ms) {
      for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.emissiveMap]) if (t) embedded.add(t);
      m.dispose();
    }
    for (const t of embedded) t.dispose();
    this.group.removeFromParent();
  }
}
