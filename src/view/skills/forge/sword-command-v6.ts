import { gameModels, gameImages } from "../../game-assets";
// Source: games/.wt-ic-lab-all/src/lab/sword-command-v6.ts sha256 7162edfd7049 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** Sword Command v6 (Claude, 23/12/2026), ?cmd=v6. The owner passed v5 but found its end too close to the other sword skills (a great sword
 * and a round wave). Charge, hush and launch are v5's. New end: five swords, five fingers. They come down in front of the hero, rake five
 * furrows that fan out over the court, everything holds still, and the furrows blow open from near to far as five walls of light. */
import * as THREE from "three";
import { fitSword } from "./cloudpiercer-v5b-kit";
import type { FlyingSwordV3Host } from "./host";
import { StarInst } from "./star-ult-cards";
import { BlastWave, Geysers } from "./sword-array-v5-burst";
import { buildNoise, Flares, Inflow, LightBody, NOISE, RefractPass, ShockFront, Sparks, Streak } from "./sword-guard-v17-kit";
import { RadialRocks } from "./sword-guard-v17-rocks";

type Host = FlyingSwordV3Host & { dim(k: number): void; mountPass(pass: RefractPass): void };

const tick = 1 / 60, TAU = Math.PI * 2, UP = THREE.Object3D.DEFAULT_UP;
const HUSH = 52 * tick, RELEASE = 60 * tick, RISE = .34, FIRST = 98 * tick, BEAT = 4 * tick, RAKE = .46, SLAM = 156 * tick, HOLD = 145 * tick, DROP = .19;
const END = 6.4, blades = 5;
const hash = (x: number) => { const v = Math.sin(311.7 + x * 127.1) * 43758.5453; return v - Math.floor(v); };
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const beat = (t: number, at: number) => Math.exp(-(((t - at) / .13) ** 2));
const fade = (t: number, start: number, span: number) => 1 - ease((t - start) / span);
const vec = () => new THREE.Vector3();

// Platinum: smoke, warm ash, champagne, ivory, white. Hoi Kiem keeps gold, the array and Van Kiem keep blue.
const ramp = [[.016, .010, .016], [.27, .125, .115], [1.12, .66, .47], [2.15, 1.72, 1.36], [4.3, 4.1, 3.8]].map(c => new THREE.Vector3(...c));
const steel = [[.012, .012, .017], [.085, .080, .088], [.31, .29, .28], [.78, .75, .71], [1.5, 1.46, 1.4]].map(c => new THREE.Vector3(...c));
const ink = [.05, .045, .042] as const, ash = [.30, .27, .25] as const, pale = [.9, .86, .80] as const;
const recolor = "flying-sword-v3/recolor/";
const parts = {
  fault: [recolor + "crack-a.v1-white.png", 40, 3],
  branch: [recolor + "crack-f.v1-white.png", 4, 3],
  scar: ["../tex/scorch_02.png", 40, 1],
  smoke: ["../tex/smoke_01.png", 220, 4],
  seal: ["metal-components/caster-seal.v1-try2.alpha.png", 3, 4],
} as const;
type Part = keyof typeof parts;

const makeBlade = (i: number) => ({
  lane: i - 2, great: i === 2, contact: 0, fan: 0, length: 0, phase: 0,
  anchor: vec(), up: vec(), down: vec(), land: vec(), centre: vec(), dir: vec(), tip: vec(), tail: vec(),
});
type Blade = ReturnType<typeof makeBlade>;

/** Five trenches ploughed in the paving: one ragged dark cut each, molten at the bottom, that runs out with its blade. */
export class Furrows {
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  constructor(parent: THREE.Object3D, time: THREE.IUniform, noise: THREE.IUniform, colours: readonly THREE.Vector3[] = ramp, count: number = blades, private readonly half = 1.25) {
    const N = 44, index: number[] = [], uv: number[] = [];
    for (let j = 0; j <= N; j++) { uv.push(j / N, -1, j / N, 1); if (j) index.push(2 * j - 2, 2 * j - 1, 2 * j, 2 * j, 2 * j - 1, 2 * j + 1); }
    this.mesh = Array.from({ length: count }, () => {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((N + 1) * 6), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: time, uNoise: noise, uRamp: { value: colours }, uRun: { value: 0 }, uAge: { value: 0 }, uOpen: { value: -1 }, uCool: { value: 1 }, uSeed: { value: 0 } },
        vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }",
        fragmentShader: /* glsl */ `
        uniform sampler2D uNoise; uniform vec3 uRamp[5]; uniform float uTime, uRun, uAge, uOpen, uCool, uSeed; varying vec2 vUv;
        vec3 heat(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.)); c = mix(c, uRamp[2], clamp(h - 1., 0., 1.)); c = mix(c, uRamp[3], clamp(h - 2., 0., 1.)); return mix(c, uRamp[4], clamp(h - 3., 0., 1.)); }
        void main() {
          float u = vUv.x, L = u * 14.;
          float n = texture2D(uNoise, vec2(L * .11 + uSeed, uSeed * 3.)).r, k = texture2D(uNoise, vec2(L * .37 + uSeed, .3 + vUv.y * .10)).g, q = texture2D(uNoise, vec2(L * 1.1, vUv.y * .45 + uSeed)).b;
          float y = abs(vUv.y + (n - .5) * .5), wide = (.24 + .20 * k + .10 * q) * smoothstep(0., .06, u) * (1. - .6 * smoothstep(.9, 1., u)) * (1. + .5 * smoothstep(0., .25, uOpen - u * .4));
          float cut = 1. - smoothstep(wide - .05, wide + .03, y), lip = (1. - smoothstep(wide + .02, wide + .20 + .12 * q, y)) * (1. - cut);
          float on = 1. - smoothstep(uRun - .01, uRun + .01, u), since = max(0., uAge - u * .3);
          float flow = texture2D(uNoise, vec2(L * .22 - uTime * .35 + uSeed, vUv.y * .5)).g, blown = uOpen - u * .4;
          float hot = .30 + .62 * exp(-since * 3.2) + step(0., blown) * (1.05 * exp(-max(0., blown) * 1.15) + .45 * exp(-pow((blown - 1.1) / .16, 2.)));
          hot *= (1. - y / max(wide, .02)) * (.55 + .9 * flow) * mix(.35, 1., uCool);
          vec3 c = mix(vec3(.15, .145, .15) * (.6 + .8 * q) + heat(.42) * .10 * hot, vec3(.010) + heat(.18 + .74 * hot) * smoothstep(.10, .45, hot), cut);
          gl_FragColor = vec4(c, max(cut, lip * .75) * on * uCool);
        }` }));
      m.frustumCulled = false; m.renderOrder = 3; m.visible = false; m.name = "rake-furrow"; parent.add(m); return m;
    });
  }
  set(i: number, at: (s: number) => THREE.Vector3, run: number, age: number, open: number, cool: number, seed: number) {
    const m = this.mesh[i]!, pos = m.geometry.getAttribute("position") as THREE.BufferAttribute, n = pos.count / 2, u = m.material.uniforms;
    for (let j = 0; j < n; j++) { const p = at(j / (n - 1)), x = p.x, z = p.z, q = at(Math.min(1, j / (n - 1) + .01)), dx = q.x - x, dz = q.z - z, l = Math.hypot(dx, dz) || 1, w = this.half; const nx = l > 1e-5 ? -dz / l * w : w, nz = l > 1e-5 ? dx / l * w : 0; pos.setXYZ(2 * j, x - nx, .205, z - nz); pos.setXYZ(2 * j + 1, x + nx, .205, z + nz); }
    pos.needsUpdate = true; u.uRun!.value = run; u.uAge!.value = age; u.uOpen!.value = open; u.uCool!.value = cool; u.uSeed!.value = seed; m.visible = cool > .01;
  }
  hide() { for (const m of this.mesh) m.visible = false; }
}

export class SwordCommandV6 {
  readonly group = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly grain: { value: THREE.Texture };
  private readonly pass: RefractPass;
  private readonly cards = {} as Record<Part, StarInst>;
  private readonly pools: StarInst[] = [];
  private swords: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private readonly set = Array.from({ length: blades }, (_, i) => makeBlade(i));
  private readonly inflows: Inflow[];
  private readonly sheaths: Streak[];
  private readonly wakes: Streak[];
  private readonly streams: LightBody[];
  private readonly fronts: ShockFront[];
  private readonly wave: BlastWave;
  private readonly geysers: Geysers;
  private readonly furrows: Furrows;
  private readonly flares: Flares;
  private readonly sparks: Sparks;
  private readonly embers: Sparks;
  private readonly rocks = new RadialRocks();
  private readonly rubble = { minClearance: Infinity };
  private readonly from = vec();
  private readonly to = vec();
  private readonly hand = vec();
  private readonly a = vec();
  private readonly b = vec();
  private readonly x = vec();
  private readonly y = vec();
  private readonly z = vec();
  private readonly face = vec();
  private readonly m = new THREE.Matrix4();
  private readonly seam = [0, 0, 0];
  private readonly hits = new Int32Array(256);
  private readonly raked = new Float32Array(4096);
  private readonly shake = { value: new THREE.Vector2() };
  readonly audit = { hits: [] as number[][], clearance: 0 };
  readonly loaded: Promise<void>;
  private turn = 0;
  private queued: number | null = null;
  private serial = 0;
  ready = false;
  error: string | null = null;
  active = false;
  clock = 0;

  constructor(parent: THREE.Object3D, private readonly host: Host, base: string, private readonly reduced: boolean) {
    const g = this.group; g.name = "sword-command-v6"; g.visible = false; parent.add(g);
    this.grain = { value: NOISE.value ?? buildNoise() };
    const pass = this.pass = new RefractPass(host.camera);
    pass.material.uniforms.uTint = { value: new THREE.Color(1, .95, .88) };
    pass.material.uniforms.uLemon = { value: 0 };
    pass.material.uniforms.uShake = this.shake;
    pass.material.vertexShader = "uniform vec2 uShake;\n" + pass.material.vertexShader.replace("vUv = uv;", "vUv = uv + uShake;");
    host.mountPass(pass); pass.enabled = false;
    this.inflows = this.set.map(() => new Inflow(g, pass.scene));
    this.sheaths = this.set.map(() => new Streak(g, null, "sheath", 9));
    this.wakes = this.set.map(() => new Streak(g, pass.scene, "wake", 8));
    this.streams = [0, 1, 2, 3, 4].map(i => this.stream(i));
    this.fronts = [0, 1, 2, 3].map(() => new ShockFront(g, pass.scene));
    this.wave = new BlastWave(g, this.grain, this.time, 2.3);
    this.geysers = new Geysers(g, this.grain, this.time);
    // The array's eruption parts are written in its blue. Give them this skill's metal.
    for (const mesh of [this.wave.mesh, this.geysers.mesh]) {
      const s = mesh.material.fragmentShader;
      mesh.material.fragmentShader = s.replace(/vec3 qi\(float h\) \{[^}]*\}/, `uniform vec3 uRamp[5];
        vec3 qi(float h) {
          h = clamp(h, 0., 1.) * 4.;
          vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.));
          c = mix(c, uRamp[2], clamp(h - 1., 0., 1.)); c = mix(c, uRamp[3], clamp(h - 2., 0., 1.));
          return mix(c, uRamp[4], clamp(h - 3., 0., 1.)) * .8;
        }`);
      mesh.material.uniforms.uRamp = { value: ramp };
    }
    const foot = this.geysers.mesh.material, sweep = this.wave.mesh.material;
    foot.fragmentShader = foot.fragmentShader.replace("smoothstep(-.02, .05, vV - .05 * s * s)", "smoothstep(.0, .17, vV - .10 * vS * vS - .06 * f2) * smoothstep(1., .62, abs(vS))");
    sweep.vertexShader = sweep.vertexShader.replace("(.35 + 1.3 * m)", "(.62 + .76 * m)").replace("(m - .5) * .6 * uT", "(m - .5) * .22 * uT");
    // A blast front, not a ring of glass: no hard hem, and its height comes in tongues.
    sweep.fragmentShader = sweep.fragmentShader.replace("foot * (.35 + fil)", "foot * .10 * fil").replace("* smoothstep(0., .14, vV)", "* smoothstep(0., .14, vV) * smoothstep(1., .70, vV + .22 * (h - .5)) * (.30 + 1.2 * smoothstep(.34, .72, texture2D(uNoise, vec2(vA * 3. + uSeed, .3)).r))");
    this.furrows = new Furrows(g, this.time, this.grain);
    this.flares = new Flares(g); this.sparks = new Sparks(g); this.embers = new Sparks(g);
    const loader = gameImages;
    const cards = (Object.keys(parts) as Part[]).map(async key => {
      const [path, count, order] = parts[key], light = key === "seal", fracture = key === "fault" || key === "branch";
      const pool = new StarInst(g, "cmd6-" + key, count, light ? "add" : "normal", pale, order, .9), mat = pool.mesh.material;
      mat.forceSinglePass = true;
      if (light) mat.fragmentShader = mat.fragmentShader.replace("c.rgb * vTint", "vec3(1.5, 1.36, 1.16) * c.r");
      if (key === "smoke") mat.fragmentShader = mat.fragmentShader.replace("c.rgb * vTint", "mix(c.rgb, sqrt(c.rgb), smoothstep(.2,.49,vTint.r)) * vTint");
      // iTint: how far it has run, how hot it still is.
      if (fracture) mat.fragmentShader = `
        uniform sampler2D uMap; varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
        void main() {
          float far = distance(vUv, vec2(.5)), front = 1. - smoothstep(vTint.x, vTint.x + .09, far);
          float line = texture2D(uMap, vUv).r, lip = texture2D(uMap, vUv + vec2(.0026, -.0035)).r;
          float cut = smoothstep(.015, .29, line), rim = smoothstep(.03, .33, lip) * (1. - cut), hot = vTint.y * (1. - .7 * smoothstep(.05, .45, far));
          vec3 rgb = vec3(.012, .011, .012) + vec3(.17, .165, .17) * rim + (vec3(1.5, .92, .52) * smoothstep(.30, .85, line) + vec3(2.2, 2., 1.8) * smoothstep(.70, 1., line)) * hot + vec3(.5, .38, .28) * rim * hot;
          gl_FragColor = vec4(rgb, max(cut, rim) * vAlpha * front);
        }`;
      this.pools.push(pool); this.cards[key] = pool;
      const map = await loader.loadAsync(base + path);
      map.colorSpace = THREE.SRGBColorSpace; host.upload?.(map);
      pool.attach(map, pool.meta);
    });
    const model = gameModels.loadAsync(base + "metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1.glb").then(file => {
      const first = fitSword(file.scene.getObjectByProperty("isMesh", true) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>);
      this.swords = this.set.map((_, i) => {
        if (!i) return first;
        const mesh = new THREE.Mesh(first.geometry, first.material.clone());
        for (const [k, u] of Object.entries(first.material.uniforms)) if (u.value instanceof THREE.Texture) mesh.material.uniforms[k]!.value = u.value;
        mesh.renderOrder = first.renderOrder; mesh.frustumCulled = false;
        return mesh;
      });
      g.add(...this.swords);
    });
    const stones = this.rocks.prepare(g, base.replace(/vfx\/$/, "models/stress-props/"), host.upload);
    this.loaded = Promise.all([...cards, model, stones]).then(() => {
      for (const tree of [g, pass.scene]) tree.traverse(o => {
        if (!(o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial)) return;
        const u = o.material.uniforms;
        if (u.uRamp) u.uRamp = { value: ramp };
        if (u.uMetal) u.uMetal = { value: steel };
        if (u.uTime) u.uTime = this.time;
        if (u.uNoise) u.uNoise = this.grain;
      });
      this.ready = true;
      if (this.queued !== null) this.cast(this.queued);
    }).catch(e => { this.error = String(e); console.error("[cmd-v6]", e); });
  }

  /** Light poured along the ground from a stake to the centre: broad, lifted in the middle, never a thread. */
  private stream(i: number) {
    const body = new LightBody(this.group);
    body.u.uSeed!.value = hash(i + 3);
    for (const m of [body.sheet.material, body.strands.material]) {
      m.vertexShader = "vec3 bow(vec3 d, float u) { return sin(3.14159 * clamp(u, 0., 1.)) * vec3(0., .25, 0.); }\n" + m.vertexShader
        .replace("axis * u, side", "axis * u + bow(dir, u), side").replace("axis * u + (x", "axis * u + bow(d, u) + (x");
    }
    body.sheet.material.fragmentShader = body.sheet.material.fragmentShader.replace(/float outline = [^;]*;/, "float outline = (.62 + .30 * vU) * smoothstep(0., .06, vU) * (1. - .5 * smoothstep(.94, 1., vU));");
    return body;
  }

  async prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) {
    await this.loaded;
    if (this.error) throw new Error(this.error);
    const target = renderer.getRenderTarget(), all = [this.group, ...this.group.children, ...this.pass.scene.children];
    const saved = all.map(o => ({ visible: o.visible, count: o instanceof THREE.InstancedMesh ? o.count : 0 }));
    try {
      for (const o of all) { o.visible = true; if (o instanceof THREE.InstancedMesh) o.count = 1; }
      renderer.render(scene, this.host.camera); renderer.render(scene, this.host.camera);
      if (target) this.pass.render(renderer, scratch, target);
    } finally {
      renderer.setRenderTarget(target);
      all.forEach((o, i) => { o.visible = saved[i]!.visible; if (o instanceof THREE.InstancedMesh) o.count = saved[i]!.count; });
    }
  }

  clear() {
    this.queued = null;
    this.active = this.group.visible = this.pass.enabled = false;
    this.host.dim(1);
    this.shake.value.set(0, 0);
    this.sparks.clear(); this.embers.clear(); this.geysers.clear(); this.rocks.clear();
    this.clock = 0;
  }

  cast(seed = ++this.serial) {
    this.clear();
    if (!this.ready) { this.queued = seed; return; }
    const h = this.host;
    h.caster(this.from);
    this.turn = hash(seed) * TAU;
    this.to.set(this.from.x, 0, this.from.z - 11);
    this.audit.hits.length = 0; this.raked.fill(0);
    this.rubble.minClearance = Infinity;
    for (const b of this.set) {
      const l = b.lane, rank = b.great ? 4 : 2 * (2 - Math.abs(l)) + Number(l > 0);
      b.phase = hash(seed * 7 + l * 31) * TAU;
      b.fan = 5 - .42 * Math.abs(l); b.length = b.great ? 7.8 : 6.9 - .35 * Math.abs(l);
      b.contact = FIRST + rank * BEAT;
      b.anchor.set(this.from.x + l * 1.95, 4.7 - .55 * Math.abs(l), this.from.z - 1.5 + Math.abs(l) * .25);
      b.up.set(l * .20, 1, -.18).normalize(); b.down.set(-l * .05, -1, .10).normalize();
      this.along(b, 0, b.land);
    }
    // Each sword drinks its own share, one after another, the great one last.
    this.set.forEach((b, i) => { const at = .13 * (b.great ? 4 : 2 * (2 - Math.abs(b.lane)) + Number(b.lane > 0)); this.inflows[i]!.plan(b.great ? 10 : 6, .02 + at * .7, .55 + at * .62, b.great ? 6 : 4.2, seed + i * 5, 2, .5); });
    this.plan(seed);
    this.active = this.group.visible = true;
    h.sound?.("ult-preverb-swell", this.from);
    this.update(0);
  }

  /** The furrow of a sword: `s` 0 at the hero's side, 1 at the far end. A shallow curve that opens outwards. */
  private along(b: Blade, s: number, out: THREE.Vector3) {
    const l = b.lane, f = this.from, x0 = l * 2.15, x1 = l * 5.3, m = x0 + (x1 - x0) * .34, z1 = 18.2 - 1.15 * Math.abs(l), v = 1 - s;
    return out.set(f.x + v * v * x0 + 2 * v * s * m + s * s * x1, 0, f.z - (v * v * 4.6 + 2 * v * s * 10.5 + s * s * z1));
  }
  private readonly run = (b: Blade, t: number) => 1 - (1 - clamp((t - b.contact) / RAKE)) ** 1.8;

  /** Everything thrown is decided once, at the cast. */
  private plan(seed: number) {
    const { a, b, to, turn } = this, n = (k: number) => this.reduced ? k >> 1 : k, g = this.geysers;
    g.clear();
    let c = 0;
    for (const s of this.set) {
      const l = s.lane;
      this.along(s, 1, b); g.add(b.x, b.z, SLAM + .40 + .012 * Math.abs(l), .7, 15 + 4 * hash(c + seed), 1.7, hash(c) * 9, 1.1);
      // The blade throws stone light to both sides all the way along.
      for (let j = 0; j < n(150); j++) {
        const k = seed * 11 + c * 101 + j, at = RAKE * hash(k), h = hash(k + 1), side = j % 2 ? 1 : -1, v = 3 + 9 * hash(k + 2);
        this.along(s, this.run(s, s.contact + at), b);
        this.sparks.emit(s.contact + at, b.x + .2 * side, .25, b.z, side * v, 4 + 10 * h, 2 + 5 * hash(k + 5), .28 + .42 * hash(k + 3), .024 + .036 * hash(k + 4), 2.6, 17, .72 + .28 * h, 1, .5);
      }
      // Then the furrow opens, near to far: a wall of columns, low beside the hero.
      for (let j = 0; j < 11; j++) {
        const u = (j + .5 + .5 * (hash(seed + c * 13 + j) - .5)) / 11, h = hash(seed * 5 + c * 17 + j), at = SLAM + .40 * u + .012 * Math.abs(l); this.along(s, u, b);
        g.add(b.x + .3 * (h - .5), b.z, at, .52 + .18 * h, (3 + 10.5 * ease(u * 1.35)) * (.75 + .5 * h), .62 + .22 * u + .42 * hash(j * 3 + c), h * 9 + c, 1);
        for (let q = 0; q < n(13); q++) { const k = seed * 29 + c * 211 + j * 17 + q, z = hash(k), side = q % 2 ? 1 : -1; this.sparks.emit(at + .03 * z, b.x, .3, b.z, side * (2 + 12 * hash(k + 1)), 7 + 17 * z, -3 - 8 * hash(k + 2), .4 + .55 * hash(k + 3), .028 + .046 * hash(k + 4), 2.2, 17, .76 + .24 * z, 1.1, .5); }
      }
      // Embers leave the furrows for two seconds; before the hush dust runs back into them.
      for (let j = 0; j < n(130); j++) { const k = seed * 17 + c * 71 + j * 1.3, h = hash(k + 2); this.along(s, hash(k), b); this.embers.emit(SLAM + .4 + 2.3 * hash(k + 3), b.x + 1.2 * (hash(k + 1) - .5), .2 + 2 * h * h, b.z, .5 * Math.cos(k), 1.2 + 2.8 * hash(k + 4), .5 * Math.sin(k * 3), 1 + 1.3 * hash(k + 5), .024 + .042 * hash(k + 6), .5, -.4, .58 + .34 * hash(k + 7), 1.7, .22); }
      for (let j = 0; j < n(70); j++) { const k = seed * 53 + c * 31 + j * 1.7, side = j % 2 ? 1 : -1, r = 1.2 + 2.6 * hash(k + 1), life = .30 - .08 * hash(k + 2), birth = Math.min(s.contact + RAKE * .6 + .5 * hash(k + 3), HOLD - life); this.along(s, hash(k + 4), b); this.embers.emit(birth, b.x + side * r, .3 + hash(k + 5), b.z, -side * r / life, -.4, 0, life, .022 + .026 * hash(k + 6), .01, 0, .75, .05, 1); }
      c++;
    }
    this.rocks.reset(0, a.copy(to).setZ(to.z + 2), this.from, seed, 1.25, this.rubble, -Math.PI / 2, 12);
    this.rocks.reset(1, a.copy(to).setZ(to.z - 4.5), this.from, seed + 9, 1.35, this.rubble, -Math.PI / 2 + turn * .05, 12, .16);
  }

  private scatter(at: THREE.Vector3, radius: number, shove: number) {
    const h = this.host, field = h.targets, n = field.inCircle(at.x, at.z, radius, this.hits);
    for (let j = 0; j < n; j++) {
      const i = this.hits[j]!, dx = field.x(i) - at.x, dz = field.z(i) - at.z, r = Math.hypot(dx, dz), power = 1 - .5 * r / radius;
      h.blow(i, r ? dx / r : 0, r ? dz / r : -1, power); h.knock(i, r ? dx / r : 0, r ? dz / r : -1, shove * power);
      this.audit.hits.push([Math.round(this.clock * 60), i]);
    }
  }

  /** Where a sword is: hung in the fan, thrown at the sky, or falling. */
  private pose(b: Blade, t: number) {
    const p = b.centre, d = b.dir;
    if (t < RELEASE + RISE + .02) {
      const grow = ease((t - .05 * Math.abs(b.lane)) / .6), draw = ease((t - .74) / .24), u = clamp((t - RELEASE) / RISE);
      const size = b.fan * (.4 + .6 * grow) * (1 + .10 * ease((t - .3) / .5));
      d.copy(b.up);
      p.copy(b.anchor); p.x += (this.from.x - p.x) * .10 * draw; p.y += -2.6 * (1 - grow) - 1.0 * draw + .10 * Math.sin(t * 4 + b.phase) * (1 - draw);
      p.addScaledVector(d, 34 * u * (.06 + .94 * u));
      return size;
    }
    const L = b.length, age = t - b.contact, s = this.run(b, t), u = clamp(1 + age / DROP), rake = ease(age / .06) * fade(t, b.contact + RAKE - .10, .16);
    // Dragged hilt first: it leans away from the camera and the whole blade shows.
    d.copy(b.down); d.z += .62 * rake; d.x -= b.lane * .10 * rake; d.normalize();
    const done = t - b.contact - RAKE; if (done > 0 && !this.reduced) { d.x += .03 * Math.exp(-done * 10) * Math.sin(done * 80); d.normalize(); }
    this.along(b, s, p); p.addScaledVector(d, -.5 * L + L * .16 * ease(age / .05) - 24 * (1 - u) * (1 + .5 * u));
    return L;
  }

  private sword(b: Blade, i: number, t: number, gain: number) {
    const mesh = this.swords[i]!, L = this.pose(b, t), { x, y, z, m } = this, age = t - b.contact, p = b.centre, d = b.dir, cam = this.host.camera;
    const hidden = t > RELEASE + RISE && t < b.contact - DROP;
    // The broad side of the blade stays turned to the player.
    y.copy(d).negate(); x.copy(cam.position).sub(p); x.addScaledVector(y, -x.dot(y)).normalize(); z.crossVectors(x, y).normalize(); x.crossVectors(y, z).normalize();
    mesh.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z)); mesh.position.copy(p); mesh.scale.setScalar(L);
    b.tip.copy(p).addScaledVector(d, .5 * L); b.tail.copy(p).addScaledVector(d, -.32 * L);
    const rank = b.great ? 4 : 2 * (2 - Math.abs(b.lane)) + Number(b.lane > 0), feed = ease((t - .10 - .115 * rank) / .34), flight = t >= RELEASE && age < 0;
    const after = t - SLAM, gone = ease((after - .34) / 1.3);
    const u = mesh.material.uniforms, struck = age >= 0, brew = struck ? Math.max(1 - ease((t - b.contact - RAKE) / .2), ease((t - HOLD) / .1)) * fade(after, .3, .5) : 0;
    u.uFill!.value = struck ? 1 : feed; u.uBody!.value = L; u.uLen!.value = 1.6; u.uSeed!.value = hash(i + 1) * 3; u.uWide!.value = b.great ? .5 : .28;
    u.uVein!.value = 1.2 * feed; u.uHot!.value = .10 * feed + (flight ? .22 : 0) + .12 * brew;
    u.uMelt!.value = struck ? .34 + .58 * brew : (flight ? .95 : .50 * feed + .22 * ease((t - .72) / .16));
    u.uCool!.value = struck ? .75 * ease((after - .6) / 1.3) : 0; u.uErode!.value = gone;
    u.uGlow!.value = (.55 + .35 * feed + .12 * gain) * (1 - .8 * ease(gone * 2.2)); u.uGripCool!.value = 0;
    mesh.visible = !hidden && gone < 1 && t > .02;
  }

  private lamp(i: number, at: THREE.Vector3, to: THREE.Vector3, width: number, power: number) {
    this.pass.lampA[i]!.set(at.x, at.y, at.z, width); this.pass.lampB[i]!.set(to.x, to.y, to.z, power);
  }

  private charge(t: number, gain: number) {
    const { flares, a, x, y, face } = this, cam = this.host.camera, live = fade(t, HUSH, 4 * tick);
    this.set.forEach((b, i) => {
      const rank = b.great ? 4 : 2 * (2 - Math.abs(b.lane)) + Number(b.lane > 0), feed = ease((t - .10 - .115 * rank) / .34);
      const hub = a.copy(b.centre).addScaledVector(b.dir, -.20 * b.fan);
      face.copy(cam.position).sub(hub).normalize(); x.crossVectors(b.dir, face).normalize(); y.crossVectors(face, x).normalize();
      this.inflows[i]!.show(hub, x, y, face, t, 1.05 * gain * live);
      const pulse = Math.exp(-(((t - .34 - .115 * rank) / .07) ** 2));
      flares.add(0, hub, 1.9 + 1.1 * feed, (.20 + .34 * feed) * gain * live);
      flares.add(1, hub, .62 + .75 * feed + 1.1 * pulse, (.30 * feed + .75 * pulse) * gain * live, 1, i);
      flares.add(2, hub, 5 + 4 * pulse, .75 * pulse * gain, .03);
      // The light goes along the steel, not to a star on its point.
      flares.add(0, b.centre, b.fan * .52, .26 * feed * gain * (1 - .4 * (1 - live)), .9);
      if (i < 5) this.lamp(i, a.copy(b.centre).setY(1.6), a, 2.2, (.6 + 2.4 * feed) * gain * (.35 + .65 * live));
    });
    this.cards.seal.ground(a.copy(this.from).setY(.05), 7.5 + 3 * ease(t), .55 * ease(t / .3) * live * gain, 0, t * .35);
  }

  private launch(t: number, gain: number) {
    const age = t - RELEASE, { flares, a, b } = this, hot = fade(age, .02, .16), hand = this.hand;
    flares.add(1, hand, 3.4, 1.0 * hot * gain, 1, this.turn); flares.add(2, hand, 22, 1.0 * hot * gain, .014); flares.add(3, hand, 8, .7 * hot * gain, 1, this.turn);
    this.lamp(5, hand, a.copy(hand).setY(3), 5, 5 * hot * gain);
    if (age < .42) this.fronts[0]!.set(a.copy(this.from).setY(.2), UP, { r: .8 + 7.2 * (1 - (1 - age / .42) ** 3), l: 2.2, bow: .7, tear: ease((age - .08) / .34), gain: 1.1 * gain * fade(age, .14, .28), heat: .72, shell: 2.6, bend: this.reduced ? 0 : .016, seed: this.turn, wild: 2.2 });
    this.set.forEach((s, i) => {
      if (age > RISE + .12) return;
      const u = clamp(age / RISE), run = 34 * u * (.06 + .94 * u);
      a.copy(s.centre).addScaledVector(s.dir, .34 * s.fan); b.copy(a).addScaledVector(s.dir, -Math.min(run + 2, 15));
      this.sheaths[i]!.set(a, b, 1.25, .95 * gain * fade(age, RISE - .06, .16), .12, .25, i + 1);
      this.wakes[i]!.set(b.addScaledVector(s.dir, 1.5), a.copy(s.anchor).setY(1.2), 1.5, .55 * gain * fade(age, .16, .3), .25 + .6 * ease(age / .42), .5, i + 4, this.reduced ? 0 : 1.8);
    });
  }

  private falling(t: number, gain: number) {
    const { a, b } = this;
    this.set.forEach((s, i) => {
      const age = t - s.contact, L = s.length;
      if (age < -DROP || age > RAKE + .14) return;
      if (age < .10) {
        const u = clamp(1 + age / DROP), after = Math.max(0, age);
        a.copy(s.centre).addScaledVector(s.dir, .36 * L); b.copy(a).addScaledVector(s.dir, -15 * (.35 + .65 * u) * (1 - .4 * ease(after / .1)));
        this.sheaths[i]!.set(a, b, 1.6, 1.15 * gain * fade(after, .0, .10), .06 + .6 * ease(after / .1), .16, i + 7);
      } else {
        // Air torn along the ground behind the raking blade.
        const v = this.run(s, t), k = fade(age, RAKE - .12, .24); this.along(s, v, a).setY(1.0); this.along(s, Math.max(0, v - .34), b).setY(.6);
        this.sheaths[i]!.set(a, b, 1.35, .9 * gain * k, .10 + .5 * (1 - k), .3, i + 7);
      }
    });
  }

  private rake(t: number, gain: number) {
    const { a, b, flares } = this, c = this.cards, after = t - SLAM, field = this.host.targets, cool = fade(after, 1.7, 1.5);
    this.set.forEach((s, i) => {
      const age = t - s.contact;
      if (age < 0) return;
      const v = this.run(s, t), moving = age < RAKE, hot = fade(age, .015, .13), peak = age < 2 * tick - 1e-6 ? 1 : .3 * hot;
      a.copy(s.land).setY(.6);
      if (age < .2) { flares.add(1, a, 3, peak * gain, 1, s.phase); flares.add(3, a, 7, .8 * peak * gain, .9, s.phase); flares.add(2, a, 17, .8 * peak * gain, .013); }
      this.along(s, v, a).setY(.5);
      this.furrows.set(i, k => this.along(s, k, b), v, t - s.contact, after, cool, s.phase);
      const live = moving ? 1 : fade(age, RAKE, .3);
      flares.add(1, a, 2.0, .9 * live * gain, 1, s.phase + t); flares.add(0, a, 3.6, .42 * live * gain);
      // The furrow: molten behind the blade, sinking to a dull seam in the hush, then white.
      const dull = ease((t - s.contact - RAKE * .8) / .3) * (t < HOLD ? 1 : 1), open = after >= 0 ? 1 : 0, wake = after < 0 ? 1.0 - .72 * dull : 0;
      const flash = after >= 0 ? 1 - ease((after - .05) / .3) : 0;
      this.along(s, 0, a).setY(.3); this.along(s, v, b).setY(.3);
      this.streams[i]!.set(a, b, 1, open ? .62 + .5 * ease(after / .3) : .62 + .3 * live, (open ? .5 * fade(after, .30, .9) + .22 * flash : .85 * wake) * gain, open ? .04 + .9 * ease((after - .12) / 1.0) : .05 + .22 * dull, .10 + (open ? .4 * ease((after - .4) / .8) : .30 * dull), open ? .55 * flash : .10 * live, open);
      this.lamp(i, this.along(s, .18, a).setY(.5), this.along(s, v * .92, b).setY(.5), open ? 2.6 : 1.7, (open ? 3.2 * flash + 1.6 * fade(after, .4, 1.2) : 2.2 * live + .5) * gain);
      for (let j = 0; j < 4; j++) {
        const u = (j + .3 + .5 * hash(j + i * 3)) / 4, at = s.contact + RAKE * (1 - (1 - u) ** (1 / 1.8)), e = t - at;
        if (e < 0) continue;
        const blow = after - .40 * u; this.along(s, u, a);
        this.seam[0] = .55 * ease(e / .2); this.seam[1] = .05 + .5 * fade(e, .06, .4) + (blow > 0 ? .6 * fade(blow, .2, 1.0) : 0);
        c.fault.ground(a.setY(.19), 3.4 + 1.2 * hash(j + i * 7), .7 * cool, 0, s.phase + j * 1.9, this.seam); c.scar.ground(a.setY(.036), 3.6, .85 * cool, 0, j + i, ink);
      }
    });
    // Whoever a blade passes is thrown to its side, once.
    if (after < 0) for (const s of this.set) {
      if (t < s.contact || t > s.contact + RAKE + tick) continue;
      this.along(s, this.run(s, t), a); const n = field.inCircle(a.x, a.z, 1.7, this.hits);
      for (let j = 0; j < n; j++) { const i = this.hits[j]!; if (this.raked[i]) continue; this.raked[i] = 1; const side = Math.sign(field.x(i) - a.x) || 1; this.host.blow(i, side * .8, -.6, .7); this.host.knock(i, side * .8, -.6, 2.6); this.audit.hits.push([Math.round(t * 60), i]); }
    }
  }

  private open(t: number, gain: number) {
    const age = t - SLAM, { a, b, flares, to, pass } = this, c = this.cards, hot = 1 - ease((age - .03) / .17), peak = age < 2 * tick - 1e-6 ? 1 : .22 * hot, front = clamp(age / .42);
    a.copy(this.from); a.z -= 5.5 + 11 * front; a.y = 1;
    if (!this.reduced && age < .17) { b.copy(a).project(this.host.camera); pass.material.uniforms.uAt!.value.set(.5 + b.x * .5, .5 + b.y * .5); pass.material.uniforms.uBlur!.value = .11 * fade(age, .02, .14); }
    flares.add(2, a, 70, (1.6 * peak + .6 * hot) * gain, .010); flares.add(3, a, 20, (.9 * peak + .3 * hot) * gain, .8, this.turn);
    this.lamp(6, a, a, 8, 3 * fade(age, .2, .5) * gain); this.lamp(7, b.copy(to).setY(5), b, 15, (1.4 * hot + 1.0 * fade(age, .4, 1.4)) * gain);
    // At the far end every sword answers with its own flash.
    this.set.forEach((s, i) => { const e = age - .40 - .012 * Math.abs(s.lane); if (e < 0 || e > .4) return; this.along(s, 1, a).setY(1.2); const k = fade(e, .02, .24); flares.add(1, a, 3.6, k * gain, 1, i); flares.add(3, a, 9, .8 * k * gain, .9, i); flares.add(2, a, 24, .9 * k * gain, .012); });
    // Pressure runs one way, out over the court, never round.
    for (let i = 0; i < 3; i++) {
      const dt = age - [.02, .10, .22][i]!, span = [.5, .62, .7][i]!, u = dt / span;
      if (dt < 0 || dt > span) continue;
      b.copy(this.from); b.z -= 4.5; b.y = .1;
      this.fronts[i]!.set(b, UP, { r: 2 + [11, 9.5, 12][i]! * (1 - (1 - u) ** 2.4), l: [5, 3.6, 2.6][i]! * fade(u, .4, .6), bow: .72, tear: .08 + .9 * ease((u - .10) / .86), gain: [1.0, .7, .5][i]! * gain * fade(u, .4, .6), heat: [.8, .64, .5][i]!, shell: 3.2, bend: this.reduced ? 0 : .008, seed: this.turn + i * 1.9, wild: 2.6 + i, along: [0, -1, 1.45], fore: 1 });
    }
    if (age < 2.4) for (let j = 0; j < (this.reduced ? 26 : 60); j++) {
      const s = this.set[j % 5]!, h = hash(this.turn + j * 3.1), u = hash(j * 5.7 + 2), dt = age - .40 * u - .03; if (dt <= 0) continue;
      this.along(s, u, a); const side = j % 2 ? 1 : -1, out = 1 - Math.exp(-dt * 3.2); a.x += side * (.4 + 2.2 * h) * out; a.z -= 1.5 * out; a.y = .4 + 2.4 * hash(j + 8) * ease(dt / 1.1);
      if (Math.hypot(a.x - this.from.x, a.z - this.from.z) < 3) continue;
      c.smoke.billboard(this.host.camera, a, 3 + 3 * h + 2.2 * dt, .42 * gain * ease(dt / .08) * fade(dt, .3, 1.6), 0, j * 2.4 + dt * .4 * side, ash);
    }
  }

  update(dt: number) {
    if (!this.active) return;
    const prev = this.clock, next = prev + dt, at = Math.round(next * 60) / 60, t = this.clock = Math.abs(next - at) < 1e-9 ? at : next;
    if (t >= END) { this.clear(); return; }
    const h = this.host, gain = this.reduced ? .62 : 1, age = t - SLAM, p = this.pass.material.uniforms, passed = (s: number) => prev < s && t >= s;
    this.time.value = t;
    h.dim(1 - (.66 * ease(t / .7) + .14 * ease((t - FIRST - .3) / .4)) * fade(age, .7, 2.4));
    this.pass.enabled = true; p.uBlur!.value = 0;
    for (const l of this.pass.lampB) l.w = 0;
    for (const pool of this.pools) pool.begin();
    this.flares.begin();
    for (const o of [...this.inflows, ...this.sheaths, ...this.wakes, ...this.streams, ...this.fronts, this.wave, this.furrows]) o.hide();
    this.set.forEach((b, i) => this.sword(b, i, t, gain));
    if (t < RELEASE) { h.anticipate(t / RELEASE); this.charge(t, gain); }
    if (passed(RELEASE)) { h.release(this.to); h.jolt(1); h.sound?.("fs-launch", this.from, { gain: .9 }); h.sound?.("cutin-sword-swarm", this.from, { gain: .74 }); }
    if (t >= RELEASE) { h.hand(this.hand); if (t < RELEASE + .5) this.launch(t, gain); }
    if (passed(1.16)) h.sound?.("fs-flyby-2", this.from, { gain: .72 });
    this.falling(t, gain);
    if (passed(FIRST - DROP)) h.sound?.("fs-whoosh-4", this.to, { gain: .9 });
    for (const b of this.set) if (passed(b.contact)) {
      h.jolt(1); h.light(this.a.copy(b.land).setY(1), 4 * gain);
      h.sound?.(b.lane < 0 ? "fs-stake-2" : "fs-stake-4", b.land, { gain: .5, rate: 1 + b.lane * .05 });
      if (b.lane % 2 === 0) h.sound?.("fs-qislash-1", b.land, { gain: .55, rate: 1.05 + .06 * b.lane });
    }
    this.rake(t, gain);
    if (passed(HOLD - .28)) h.sound?.("ult-preverb-swell", this.to, { gain: .7, rate: 1.9 });
    if (passed(SLAM)) {
      this.scatter(this.a.copy(this.to).setZ(this.from.z - 8), 5.6, 4.6); h.jolt(2); h.light(this.a.copy(this.to).setY(1.8), 18 * gain);
      h.sound?.("fs-stake-1", this.to, { gain: .8, rate: .86 }); h.sound?.("ult-climax-boom", this.to); h.sound?.("fs-qislash-1", this.to, { gain: .9, rate: .8 });
    }
    if (passed(SLAM + .36)) { this.scatter(this.a.copy(this.to).setZ(this.from.z - 14), 7, 5.2); h.jolt(1); h.sound?.("boss-phase-shockwave", this.a, { gain: .85 }); }
    if (passed(SLAM + .5)) h.sound?.("ult-close-tail", this.to);
    this.shake.value.set(0, 0);
    if (age >= 0) {
      this.open(t, gain);
      if (!this.reduced && age < .9) { const amp = 20 * Math.exp(-age * 5.2), f = Math.floor(age * 60 + .01); this.shake.value.set((hash(f * 1.7) - .5) * 2 * amp / 1920, (hash(f * 2.9 + 4) - .5) * 2 * amp / 1080); }
    }
    this.geysers.show(age >= 0 && age < 1.2, .74 * gain);
    this.rocks.update([age - .04, age - .06, -1], [fade(age, 2.4, 1.3), fade(age, 2.4, 1.3), 1], this.reduced, this.cards.smoke, h.camera);
    this.audit.clearance = this.rubble.minClearance;
    this.sparks.mesh.visible = t >= FIRST; this.embers.mesh.visible = t >= FIRST;
    this.sparks.flush(); this.embers.flush(); this.flares.end();
    for (const pool of this.pools) { pool.end(); pool.mesh.visible = pool.count > 0; }
  }
}
