import { Camera, Color, CustomBlending, DataTexture, FloatType, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, NearestFilter, NoBlending, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, RedFormat, RGBAFormat, RGFormat, Scene, ShaderMaterial, TextureLoader, Vector3, Vector4, WebGLRenderTarget, type IUniform, type Texture, type WebGLRenderer } from "three";
import { CARD_VERTEX, cardFragment, GRAIN_FRAGMENT, GRAIN_VERTEX, GRAINS, HEADS, ROW, ROWS, SIM_FRAGMENT, SIM_VERTEX, TONES } from "./qi-shader";
import { QI_BOOKS, type QiClip } from "./qi-book";

/** Smoke cards drawn at once. */
export const CARDS = 96;
const ART = "/assets/immortality-cultivation/ui/souls/";

/** One body of energy: up to HEADS moving centres that its grains follow, and the word it becomes or was. */
export class QiRow {
  id = -1;
  seen = false;
  /** The grains start afresh on the next step. */
  reset = false;
  home = false;
  seed = 0;
  halfW = 1;
  halfH = .5;
  readonly at = new Vector3();
  /** Metres per em of its word. */
  em = 1;
  /** 0..1: how far the energy has become letters. */
  form = 0;
  /** While a word hangs 1; going home, seconds since the hit (0 before it). */
  hang = 0;
  clock = 0;
  alpha = 0;
  heads = 1;
  look = 0;
  /** Radius of a body, metres. */
  size = .42;
  /** How much of a flying body its own grains draw: little where smoke cards already do. */
  core = 1;
  readonly hero = new Vector3();
  /** xyz and strength; xyz speed and gathering 0..1. */
  readonly head = new Float32Array(HEADS * 4);
  readonly speed = new Float32Array(HEADS * 4);
  constructor(readonly index: number) {}
  /** Moves a head; its speed is how far it went, so the grains are carried exactly along. */
  move(i: number, x: number, y: number, z: number, power: number, pull: number, dt: number, fresh = false) {
    const k = i * 4, { head: h, speed: v } = this, r = dt > 0 && !fresh ? 1 / dt : 0;
    v[k] = (x - h[k]!) * r; v[k + 1] = (y - h[k + 1]!) * r; v[k + 2] = (z - h[k + 2]!) * r; v[k + 3] = pull;
    h[k] = x; h[k + 1] = y; h[k + 2] = z; h[k + 3] = power;
  }
}

export function instanced(count: number) {
  const quad = new PlaneGeometry(1, 1), geo = new InstancedBufferGeometry();
  geo.setIndex(quad.index); geo.setAttribute("position", quad.getAttribute("position")); quad.dispose();
  geo.instanceCount = count;
  return geo;
}

/** The smoke cards of one atlas. */
class Cards {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly smoke: Texture;
  readonly flow: Texture;
  readonly data = ["place", "shape", "light", "lean"].map(name => { const size = name === "lean" ? 1 : 4; return new InstancedBufferAttribute(new Float32Array(CARDS * size), size); });
  count = 0;
  constructor(qi: Qi, scene: Scene, loader: TextureLoader, book: typeof QI_BOOKS[number], order: number) {
    this.smoke = loader.load(ART + book.file + "-khoi.webp"); this.flow = loader.load(ART + book.file + "-dong.webp");
    this.smoke.format = RedFormat; this.flow.format = RGFormat;
    for (const t of [this.smoke, this.flow]) { t.generateMipmaps = false; t.minFilter = t.magFilter = LinearFilter; }
    const geo = instanced(0);
    ["place", "shape", "light", "lean"].forEach((name, i) => geo.setAttribute(name, this.data[i]!));
    this.mesh = qi.mesh("souls-smoke-" + book.file, geo, order, CARD_VERTEX, cardFragment(book), { FLOW_MAX: book.flow.toFixed(4), TAU_MAX: book.tau.toFixed(4) },
      { smokeMap: { value: this.smoke }, flowMap: { value: this.flow } });
    scene.add(this.mesh);
  }
  end() {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count) for (const a of this.data) { a.clearUpdateRanges(); a.addUpdateRange(0, this.count * a.itemSize); a.needsUpdate = true; }
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.smoke.dispose(); this.flow.dispose(); }
}

/**
 * Draws energy as moving smoke. The caller moves rows and lays cards; `step` carries every grain one frame on the GPU.
 * Three draws at most and one small off-screen pass. Nothing is allocated after the constructor.
 */
export class Qi {
  readonly rows = Array.from({ length: ROWS }, (_, i) => new QiRow(i));
  /** Points on a word's strokes, ems from its middle: where its energy goes to become letters. */
  readonly ink = new Float32Array(GRAINS * ROWS * 2);
  readonly uniforms: Record<string, IUniform>;
  private readonly data = new Float32Array(ROW * ROWS * 4);
  private readonly rowMap = new DataTexture(this.data, ROW, ROWS, RGBAFormat, FloatType);
  private readonly inkMap = new DataTexture(this.ink, GRAINS, ROWS, RGFormat, FloatType);
  private readonly state: [WebGLRenderTarget, WebGLRenderTarget];
  private readonly sim = new Scene();
  private readonly eye = new Camera();
  private readonly simMaterial: ShaderMaterial;
  private readonly grains: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly books: Cards[];
  private readonly lens = new Vector4();
  readonly right = new Vector3(1, 0, 0);
  readonly up = new Vector3(0, 1, 0);

  constructor(scene: Scene, private readonly gl: WebGLRenderer | null = null, readonly drawn = GRAINS, tone: keyof typeof TONES = "jade", private readonly bare = false) {
    for (const t of [this.rowMap, this.inkMap]) { t.minFilter = t.magFilter = NearestFilter; t.needsUpdate = true; }
    const target = () => new WebGLRenderTarget(GRAINS, ROWS, { count: 2, type: FloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false, generateMipmaps: false });
    this.state = [target(), target()];
    const colours = TONES[tone], tint = (c: readonly number[]) => ({ value: new Color().setRGB(c[0]!, c[1]!, c[2]!) });
    this.uniforms = {
      rowMap: { value: this.rowMap }, inkMap: { value: this.inkMap }, posMap: { value: null }, velMap: { value: null },
      time: { value: 0 }, dt: { value: 0 }, lens: { value: this.lens }, right: { value: this.right }, up: { value: this.up },
      tEdge: tint(colours.edge), tBody: tint(colours.body), tFold: tint(colours.fold), tCore: tint(colours.core),
    };
    this.simMaterial = new ShaderMaterial({ glslVersion: GLSL3, uniforms: this.uniforms, vertexShader: SIM_VERTEX, fragmentShader: SIM_FRAGMENT, depthTest: false, depthWrite: false, blending: NoBlending });
    const pass = new Mesh(new PlaneGeometry(2, 2), this.simMaterial);
    pass.frustumCulled = false; this.sim.add(pass); this.sim.matrixWorldAutoUpdate = false;
    const loader = new TextureLoader();
    // Bare: only the rows and their letters; something else draws the energy.
    this.books = bare ? [] : QI_BOOKS.map((book, i) => new Cards(this, scene, loader, book, 9996 - i));
    this.grains = this.mesh("souls-grain", instanced(0), 9998, GRAIN_VERTEX, GRAIN_FRAGMENT);
    scene.add(this.grains);
    // The first pass links the program now, while the match loads.
    this.grains.visible = !bare;
    if (gl && !bare) { for (const r of this.rows) r.reset = true; this.pass(0); this.pass(0); for (const r of this.rows) r.reset = false; }
  }
  mesh(name: string, geo: InstancedBufferGeometry, order: number, vertexShader: string, fragmentShader: string, defines: Record<string, string> = {}, own: Record<string, IUniform> = {}) {
    const m = new Mesh(geo, new ShaderMaterial({
      glslVersion: GLSL3, uniforms: { ...this.uniforms, ...own }, vertexShader, fragmentShader, defines, transparent: true, depthWrite: false, toneMapped: false,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, side: 2, forceSinglePass: true,
    }));
    m.name = name; m.frustumCulled = false; m.renderOrder = order;
    return m;
  }
  /** Called with the frame's last camera, before the energy is drawn; also when there is none. */
  onDraw(run: (camera: Camera) => void) { this.grains.onBeforeRender = (_gl, _scene, camera) => run(camera); }
  /** A free row, or the one that has been going the longest. */
  take(id: number) {
    const row = this.rows.find(r => r.id < 0) ?? this.rows.reduce((a, b) => a.clock > b.clock ? a : b);
    row.id = id; row.reset = true; row.clock = 0; row.form = row.hang = row.alpha = 0; row.head.fill(0); row.speed.fill(0);
    return row;
  }
  begin(dt: number, W: number, H: number, focal: number) {
    this.uniforms.time!.value = (this.uniforms.time!.value + dt) % 1000;
    this.lens.set(W * .5, H * .5, focal, this.drawn);
    for (const b of this.books) b.count = 0;
    for (const r of this.rows) r.seen = false;
  }
  /** The screen's axes in the world: words face the screen. */
  face(camera: { matrixWorld: { elements: ArrayLike<number> } }) {
    const e = camera.matrixWorld.elements;
    this.right.set(e[0]!, e[1]!, e[2]!); this.up.set(e[4]!, e[5]!, e[6]!);
  }
  /** Angle on the screen of a direction in the world. */
  angle(x: number, y: number, z: number) {
    const { right: r, up: u } = this;
    return Math.atan2(x * u.x + y * u.y + z * u.z, x * r.x + y * r.y + z * r.z);
  }
  /**
   * One card of smoke, its middle on the point. `frame` runs in frames of its clip and is held at both ends.
   */
  card(clip: QiClip | null, x: number, y: number, z: number, roll: number, w: number, h: number, frame: number, alpha: number, heat: number, mirror = 1, erode = 0, lean = 0) {
    const book = this.books[clip?.book ?? 0];
    if (!book || alpha <= .004 || book.count >= CARDS) return;
    const i = book.count++ * 4;
    book.data[3]!.setX(i / 4, lean);
    book.data[0]!.set([x, y, z, roll], i);
    book.data[1]!.set([w, h, clip ? clip.first : -1, clip ? Math.min(clip.frames - 1.001, Math.max(0, frame)) : 0], i);
    book.data[2]!.set([alpha, heat, mirror, erode], i);
  }
  private pass(dt: number) {
    const gl = this.gl!, [now, next] = this.state, u = this.uniforms, old = gl.getRenderTarget();
    this.write();
    u.posMap!.value = now.textures[0]; u.velMap!.value = now.textures[1]; u.dt!.value = dt;
    gl.setRenderTarget(next); gl.render(this.sim, this.eye); gl.setRenderTarget(old);
    this.state.reverse();
    u.posMap!.value = next.textures[0]; u.velMap!.value = next.textures[1];
  }
  private write() {
    const d = this.data;
    for (const r of this.rows) {
      let i = r.index * ROW * 4;
      const put = (x: number, y: number, z: number, w: number) => { d[i++] = x; d[i++] = y; d[i++] = z; d[i++] = w; };
      put(r.seed, r.home ? 1 : 0, r.halfW, r.halfH);
      put(r.at.x, r.at.y, r.at.z, r.em);
      put(r.form, r.hang, r.clock, r.reset ? 1 : 0);
      put(r.id < 0 ? 0 : r.alpha, r.heads, r.look, r.size);
      put(r.hero.x, r.hero.y, r.hero.z, r.core);
      d.set(r.head, i); d.set(r.speed, i + HEADS * 4);
    }
    this.rowMap.needsUpdate = true;
  }
  inked() { this.inkMap.needsUpdate = true; }
  end(dt: number) {
    let top = 0;
    for (const r of this.rows) { if (!r.seen) r.id = -1; if (r.id >= 0) top = r.index + 1; }
    if (top && dt > 0 && this.gl && !this.bare) {
      const steps = dt > 1 / 45 ? 2 : 1;
      for (let i = 0; i < steps; i++) { this.pass(Math.min(dt, .1) / steps); for (const r of this.rows) r.reset = false; }
    } else if (top) this.write();
    this.grains.geometry.instanceCount = top * GRAINS;
    for (const b of this.books) b.end();
  }
  dispose() {
    for (const b of this.books) b.dispose();
    this.grains.removeFromParent(); this.grains.geometry.dispose(); this.grains.material.dispose();
    for (const t of this.state) {
      t.dispose();
      for (const texture of t.textures) texture.dispose();
    }
    (this.sim.children[0] as Mesh).geometry.dispose(); this.simMaterial.dispose();
    this.rowMap.dispose(); this.inkMap.dispose();
  }
}
