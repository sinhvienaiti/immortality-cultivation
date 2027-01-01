import { CustomBlending, DstColorFactor, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, RedFormat, RGFormat, ShaderMaterial, ImageLoader, Vector4, ZeroFactor, type IUniform, type PixelFormat, type Scene, type Texture, type Vector3, type WebGLRenderer } from "three";
import { SizedPicture } from "../shared-files";
import { textureTier } from "../texture-budget";
import { FIRE, FIRE_ATLAS, type FireName } from "./hoa-book";
import { DUSK_FRAGMENT, DUSK_VERTEX, FIRE_FRAGMENT, FIRE_VERTEX, PIECES, POOL_FRAGMENT, POOL_VERTEX, SPARK_FRAGMENT, SPARK_VERTEX } from "./hoa-shader";

const ART = "/assets/immortality-cultivation/ui/souls/";
const NAMES = Object.keys(FIRE) as FireName[];
const CARDS = 180, SPARKS = 320, POOLS = 40, EMBERS = 260;

/** How a card of fire looks: everything has a resting value, so a call names only what it changes. */
export interface Look { heat?: number; smoke?: number; halo?: number; bend?: number; eaten?: number; dust?: number; mirror?: number }

/** One kind of quad, drawn in one call. Arrays are allocated once. */
export class Batch {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly parts: InstancedBufferAttribute[];
  count = 0;
  constructor(scene: Scene, name: string, order: number, readonly max: number, sizes: Record<string, number>, pieces: number, vertexShader: string, fragmentShader: string, uniforms: Record<string, IUniform>, blend: "over" | "times", depthTest: boolean, defines: Record<string, string> = {}) {
    const quad = new PlaneGeometry(1, 1, pieces, pieces), geo = new InstancedBufferGeometry();
    geo.setIndex(quad.index); geo.setAttribute("position", quad.getAttribute("position")); quad.dispose();
    this.parts = Object.entries(sizes).map(([key, size]) => { const a = new InstancedBufferAttribute(new Float32Array(max * size), size); geo.setAttribute(key, a); return a; });
    geo.instanceCount = 0;
    this.mesh = new Mesh(geo, new ShaderMaterial({
      glslVersion: GLSL3, uniforms, vertexShader, fragmentShader, defines, transparent: true, depthWrite: false, depthTest, toneMapped: false, side: 2, forceSinglePass: true,
      blending: CustomBlending, blendSrc: blend === "over" ? OneFactor : DstColorFactor, blendDst: blend === "over" ? OneMinusSrcAlphaFactor : OneFactor,
    }));
    this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
    scene.add(this.mesh);
  }
  end(hide = true) {
    this.mesh.geometry.instanceCount = this.count;
    if (hide) this.mesh.visible = this.count > 0;
    if (this.count) for (const a of this.parts) { a.clearUpdateRanges(); a.addUpdateRange(0, this.count * a.itemSize); a.needsUpdate = true; }
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/**
 * Everything a soul of fire is drawn with: cards of our simulated fire (one atlas, one call), sparks, jade light on the
 * stones and the dusk round a soul going home. Nothing is allocated after the constructor.
 */
export class FireLayer {
  readonly fire: Batch;
  /** The same fire standing behind the body it burns round. */
  readonly behind: Batch;
  readonly sparks: Batch;
  readonly pools: Batch;
  readonly dusk: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly maps: Texture[];
  private disposed = false;
  /** xyz, speed xyz, age, life, half width, heat. */
  protected readonly embers = new Float32Array(EMBERS * 10);
  protected born = 0;
  private dice = 1;
  private readonly shade = new Vector4(0, 0, 1, 0);
  constructor(scene: Scene, gl: WebGLRenderer | null = null, element: import("./element").Element = "jade") {
    const loader = typeof document === "undefined" ? null : new ImageLoader(), map = (file: string, format?: PixelFormat, far = false) => {
      const half = format === RGFormat && (textureTier() === "low" || textureTier() === "medium");
      // These maps already have their final dimensions. A second resize during warm-up
      // would upload a miniature sheet into the corner of the existing GPU texture.
      const t = new SizedPicture();
      loader?.load(ART + file, image => {
        if (this.disposed) return;
        const upload = (pixels: HTMLImageElement | ImageBitmap) => {
          t.image = pixels;
          t.needsUpdate = true;
          gl?.initTexture(t);
        };
        // Publish only the final image, so an early draw cannot allocate full-size
        // storage while the half-size heat map is still being prepared.
        if (!gl || !half || typeof createImageBitmap !== "function") return upload(image);
        const ticket = ART + file + "#" + t.uuid;
        loader.manager.itemStart(ticket);
        void createImageBitmap(image, {
          resizeWidth: FIRE_ATLAS.wide / 2, resizeHeight: FIRE_ATLAS.tall / 2,
          imageOrientation: "flipY", resizeQuality: "high", premultiplyAlpha: "none", colorSpaceConversion: "none",
        }).then(bitmap => {
          if (this.disposed) return bitmap.close();
          t.addEventListener("dispose", () => bitmap.close());
          upload(bitmap);
        }, () => { if (!this.disposed) upload(image); }).finally(() => loader.manager.itemEnd(ticket));
      });
      if (format !== undefined) t.format = format;
      t.generateMipmaps = far; t.minFilter = far ? LinearMipmapLinearFilter : LinearFilter; t.magFilter = LinearFilter;
      return t;
    };
    this.maps = [map("hoa-lua.webp", RGFormat), map("hoa-dong.webp"), map("hoa-tia.webp", RedFormat, true)];
    this.pools = new Batch(scene, "souls-fire-pool", 3, POOLS, { pool: 4, power: 1 }, 1, POOL_VERTEX, POOL_FRAGMENT(element), {}, "times", true);
    this.dusk = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ glslVersion: GLSL3, uniforms: { dusk: { value: this.shade }, aspect: { value: 16 / 9 } }, vertexShader: DUSK_VERTEX, fragmentShader: DUSK_FRAGMENT(element), transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      blending: CustomBlending, blendSrc: DstColorFactor, blendDst: ZeroFactor }));
    this.dusk.name = "souls-fire-dusk"; this.dusk.frustumCulled = false; this.dusk.renderOrder = 9990; this.dusk.visible = false;
    scene.add(this.dusk);
    const own = { heatMap: { value: this.maps[0] }, flowMap: { value: this.maps[1] } }, sizes = { place: 4, shape: 4, light: 4, twist: 4 };
    this.behind = new Batch(scene, "souls-fire-behind", 9992, 16, sizes, PIECES, FIRE_VERTEX, FIRE_FRAGMENT(element), own, "over", true, { BEHIND: ".7" });
    this.fire = new Batch(scene, "souls-fire", 9997, CARDS, sizes, PIECES, FIRE_VERTEX, FIRE_FRAGMENT(element), own, "over", false);
    this.sparks = new Batch(scene, "souls-fire-spark", 9998, SPARKS, { spot: 4, stretch: 4, fire: 1 }, 1, SPARK_VERTEX, SPARK_FRAGMENT(element), { rayMap: { value: this.maps[2] } }, "over", false);
  }
  /** Even numbers in 0..1, the same run every time. */
  roll() { this.dice = (this.dice * 16807) % 2147483647; return this.dice / 2147483647; }
  begin() { this.fire.count = this.behind.count = this.sparks.count = this.pools.count = 0; this.shade.w = 0; }
  /** Fire with its heart on the point; `roll` turns the picture, `frame` runs on for ever in a loop and is held at the end of a burst. */
  card(name: FireName, x: number, y: number, z: number, roll: number, sx: number, sy: number, frame: number, alpha: number, look: Look = {}, b = this.fire) {
    const c = FIRE[name];
    if (alpha <= .004 || b.count >= b.max) return;
    const i = b.count++ * 4, f = c.loop ? ((frame % c.frames) + c.frames) % c.frames : Math.min(c.frames - 1.001, Math.max(0, frame));
    b.parts[0]!.set([x, y, z, roll], i);
    b.parts[1]!.set([sx, sy, NAMES.indexOf(name), f], i);
    b.parts[2]!.set([Math.min(1, alpha), look.heat ?? 1, look.smoke ?? 1, look.halo ?? .5], i);
    b.parts[3]!.set([look.bend ?? 0, look.eaten ?? 0, look.dust ?? 0, look.mirror ?? 1], i);
  }
  /** kind 0: a streak; 1, 2: the needle bursts. Half sizes in metres. */
  spark(kind: 0 | 1 | 2, x: number, y: number, z: number, long: number, wide: number, roll: number, heat: number, alpha: number) {
    const b = this.sparks;
    if (alpha <= .004 || b.count >= b.max) return;
    const i = b.count++;
    b.parts[0]!.setXYZW(i, x, y, z, kind); b.parts[1]!.setXYZW(i, long, wide, roll, heat); b.parts[2]!.setX(i, Math.min(1.6, alpha));
  }
  pool(x: number, z: number, w: number, d: number, power: number) {
    const b = this.pools;
    if (power <= .004 || b.count >= b.max) return;
    const i = b.count++;
    b.parts[0]!.setXYZW(i, x, z, w, d); b.parts[1]!.setX(i, power);
  }
  /** x, y on the screen (-1..1), how far it reaches in half screens, and how dark; the darkest asked for holds. */
  dim(x: number, y: number, reach: number, dark: number) { if (dark > this.shade.w) this.shade.set(x, y, reach, dark); }
  ember(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, wide: number, heat: number) {
    this.embers.set([x, y, z, vx, vy, vz, 0, life, wide, heat], this.born++ % EMBERS * 10);
  }
  end(dt: number, right: Vector3, up: Vector3, aspect: number) {
    const e = this.embers, drag = Math.exp(-dt * 2.6);
    for (let i = 0; i < e.length; i += 10) {
      if (e[i + 6]! >= e[i + 7]!) continue;
      const t = e[i + 6] = e[i + 6]! + dt, life = e[i + 7]!, k = t / life;
      e[i + 3] = e[i + 3]! * drag; e[i + 4] = e[i + 4]! * drag - 2.2 * dt; e[i + 5] = e[i + 5]! * drag;
      const vx = e[i + 3]! + Math.sin(t * 13 + i) * .5, vy = e[i + 4]!, vz = e[i + 5]!;
      e[i] = e[i]! + vx * dt; e[i + 1] = Math.max(.06, e[i + 1]! + vy * dt); e[i + 2] = e[i + 2]! + vz * dt;
      const r = vx * right.x + vy * right.y + vz * right.z, u = vx * up.x + vy * up.y + vz * up.z, fast = Math.hypot(r, u);
      // It glows, flares once or twice, and goes out.
      this.spark(0, e[i]!, e[i + 1]!, e[i + 2]!, e[i + 8]! + Math.min(.26, fast * .022), e[i + 8]! * (1 - .4 * k), Math.atan2(u, r), e[i + 9]! * (1 - .55 * k), (1 - k * k) * (.65 + .55 * Math.max(0, Math.sin(t * 21 + i * 1.7))));
    }
    this.fire.end(false); this.behind.end(); this.sparks.end(); this.pools.end();
    this.dusk.visible = this.shade.w > .004; this.dusk.material.uniforms.aspect!.value = aspect;
  }
  dispose() {
    this.disposed = true;
    for (const b of [this.fire, this.behind, this.sparks, this.pools]) b.dispose();
    this.dusk.removeFromParent(); this.dusk.geometry.dispose(); this.dusk.material.dispose();
    for (const t of this.maps) t.dispose();
  }
}
