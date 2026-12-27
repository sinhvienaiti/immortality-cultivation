import { gameImages } from "../../game-assets";
// Source: games/.wt-ic-lab-all/src/lab/sword-command-v7.ts sha256 c985f4c41ec8 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** Sword Command v5 (Claude, 23/12/2026), slot 1 in the lab, ?cmd=v5. The owner's approved xa153b stays the base: five swords rise out of
 * sight and come down one after another, the great one last. New: they are fed white-hot one by one, the court holds its breath twice, the
 * four stakes pour their light into the centre, and the last sword opens the ground. Material and beats of Hoi Kiem v17.
 * v7 is v5 with two changes: the four streams climb and close into a bud over the centre, and the great sword bursts it into curved petals
 * of fire that fall back to the ground. No round wave. */
import * as THREE from "three";
import { pickedSwords, SwordCharge, tone } from "./light-skill-kit";
import type { FlyingSwordV3Host } from "./host";
import { StarInst } from "./star-ult-cards";
import { BlastWave, Geysers } from "./sword-array-v5-burst";
import { buildNoise, Flares, Jets, LightBody, NOISE, RefractPass, ShockFront, Sparks, Spikes, Streak } from "./sword-guard-v17-kit";
import { RadialRocks } from "./sword-guard-v17-rocks";

type Host = FlyingSwordV3Host & { dim(k: number): void; mountPass(pass: RefractPass): void };

const tick = 1 / 60, TAU = Math.PI * 2, UP = THREE.Object3D.DEFAULT_UP;
const HUSH = 52 * tick, RELEASE = 60 * tick, RISE = .34, FIRST = 101 * tick, BEAT = 5 * tick, SLAM = 154 * tick, HOLD = 145 * tick, DROP = .19, FALL = .22;
const END = 7.5, QUAKE = 11, blades = 5;
/** The charge takes its own time; from the launch on the old clock runs. */
const GATHER = 1.85, LEAD = GATHER - RELEASE, GROWN = 9.4;
const hash = (x: number) => { const v = Math.sin(311.7 + x * 127.1) * 43758.5453; return v - Math.floor(v); };
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const fade = (t: number, start: number, span: number) => 1 - ease((t - start) / span);
const vec = () => new THREE.Vector3();

// Platinum: smoke, warm ash, champagne, ivory, white. Hoi Kiem keeps gold, the array and Van Kiem keep blue.
const ramp = [[.016, .010, .016], [.27, .125, .115], [1.12, .66, .47], [2.15, 1.72, 1.36], [4.3, 4.1, 3.8]].map(c => new THREE.Vector3(...c));
const steel = [[.012, .012, .017], [.085, .080, .088], [.31, .29, .28], [.78, .75, .71], [1.5, 1.46, 1.4]].map(c => new THREE.Vector3(...c));
const ink = [.05, .045, .042] as const, ash = [.30, .27, .25] as const, pale = [.9, .86, .80] as const;
const recolor = "flying-sword-v3/recolor/";
const parts = {
  fault: [recolor + "crack-a.v1-white.png", 6, 3],
  branch: [recolor + "crack-f.v1-white.png", 4, 3],
  scar: ["../tex/scorch_02.png", 6, 1],
  smoke: ["../tex/smoke_01.png", 220, 4],
  seal: ["metal-components/caster-seal.v1-try2.alpha.png", 3, 4],
} as const;
type Part = keyof typeof parts;

const makeBlade = (i: number) => ({
  lane: i - 2, great: i === 2, contact: 0, fan: 0, length: 0, phase: 0,
  anchor: vec(), up: vec(), down: vec(), land: vec(), centre: vec(), dir: vec(), tip: vec(), tail: vec(),
});
type Blade = ReturnType<typeof makeBlade>;

export class SwordCommandV7 {
  readonly group = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly grain: { value: THREE.Texture };
  private readonly pass: RefractPass;
  private readonly cards = {} as Record<Part, StarInst>;
  private readonly pools: StarInst[] = [];
  private swords: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private readonly set = Array.from({ length: blades }, (_, i) => makeBlade(i));
  private readonly gathering: SwordCharge;
  private readonly sheaths: Streak[];
  private readonly wakes: Streak[];
  private readonly streams: LightBody[];
  private readonly petals: LightBody[];
  private readonly heart: LightBody;
  private readonly fronts: ShockFront[];
  private readonly wave: BlastWave;
  private readonly geysers: Geysers;
  private readonly spikes: Spikes;
  private readonly crown: Spikes;
  private readonly jets: Jets;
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
    const g = this.group; g.name = "sword-command-v7"; g.visible = false; parent.add(g);
    this.grain = { value: NOISE.value ?? buildNoise() };
    const pass = this.pass = new RefractPass(host.camera);
    pass.material.uniforms.uTint = { value: new THREE.Color(1, .95, .88) };
    pass.material.uniforms.uLemon = { value: 0 };
    pass.material.uniforms.uShake = this.shake;
    pass.material.vertexShader = "uniform vec2 uShake;\n" + pass.material.vertexShader.replace("vUv = uv;", "vUv = uv + uShake;");
    host.mountPass(pass); pass.enabled = false;
    this.gathering = new SwordCharge(g, pass.scene, { ...tone([], [], [1, .95, .88], this.grain), ramp, steel, time: this.time }, host.camera, GATHER, .17);
    this.sheaths = this.set.map(() => new Streak(g, null, "sheath", 9));
    this.wakes = this.set.map(() => new Streak(g, pass.scene, "wake", 8));
    this.streams = [0, 1, 2, 3].map(i => this.stream(i));
    this.petals = Array.from({ length: 8 }, (_, i) => this.stream(i + 7));
    this.heart = new LightBody(g);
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
    this.spikes = new Spikes(g); this.crown = new Spikes(g); this.jets = new Jets(g);
    this.flares = new Flares(g); this.sparks = new Sparks(g); this.embers = new Sparks(g);
    const loader = gameImages;
    const cards = (Object.keys(parts) as Part[]).map(async key => {
      const [path, count, order] = parts[key], light = key === "seal", fracture = key === "fault" || key === "branch";
      const pool = new StarInst(g, "cmd7-" + key, count, light ? "add" : "normal", pale, order, .9), mat = pool.mesh.material;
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
    // Five of the owner's own swords: the great one ivory and gold, two amber with gems, two of red leaf.
    const model = pickedSwords(["c010", "c064r", "c013r", "c064r", "c010"], host.upload).then(({ swords }) => { this.swords = swords; g.add(...swords); });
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
    }).catch(e => { this.error = String(e); console.error("[cmd-v7]", e); });
  }

  /** Light poured along the ground from a stake to the centre: broad, lifted in the middle, never a thread. */
  private stream(i: number) {
    const body = new LightBody(this.group);
    body.u.uSeed!.value = hash(i + 3); body.u.uArc = { value: new THREE.Vector2(.7, .95) };
    for (const m of [body.sheet.material, body.strands.material]) {
      m.vertexShader = "uniform vec2 uArc; vec3 bow(vec3 d, float u) { return sin(3.14159 * clamp(u, 0., 1.)) * vec3(-d.z * uArc.x, uArc.y, d.x * uArc.x); }\n" + m.vertexShader
        .replace("axis * u, side", "axis * u + bow(dir, u), side").replace("axis * u + (x", "axis * u + bow(d, u) + (x");
    }
    body.sheet.material.fragmentShader = body.sheet.material.fragmentShader.replace(/float outline = [^;]*;/, "float outline = (.80 - .22 * vU) * smoothstep(0., .08, vU);");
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
    const h = this.host, field = h.targets;
    h.caster(this.from);
    this.to.copy(this.from); this.to.z -= 13;
    let best = -Infinity;
    for (let i = 0; i < field.size; i++) {
      if (!field.alive(i)) continue;
      const depth = this.from.z - field.z(i), side = field.x(i) - this.from.x;
      if (depth < 11 || depth > 14.5 || Math.abs(side) > 4) continue;
      const score = field.inCircle(field.x(i), field.z(i), 6, this.hits) - .55 * Math.abs(depth - 12.8) - .45 * Math.abs(side);
      if (score > best) { best = score; this.to.set(field.x(i), 0, field.z(i)); }
    }
    h.aim?.(this.to);
    this.turn = hash(seed) * TAU;
    this.audit.hits.length = 0;
    this.rubble.minClearance = Infinity;
    const lean = .2 * Math.sin(this.turn);
    for (const b of this.set) {
      const l = b.lane, rank = b.great ? 4 : 2 * (2 - Math.abs(l)) + Number(l > 0);
      b.phase = hash(seed * 7 + l * 31) * TAU;
      b.fan = 5 - .42 * Math.abs(l);
      b.length = b.great ? 12.5 : 6.4;
      b.contact = b.great ? SLAM : FIRST + rank * BEAT;
      b.anchor.set(this.from.x + l * 1.95, 4.7 - .55 * Math.abs(l), this.from.z - 1.5 + Math.abs(l) * .25);
      b.up.set(l * .20, 1, -.18).normalize();
      b.down.set(-l * .09, -1, .10 + .03 * Math.cos(b.phase)).normalize();
      b.land.copy(this.to);
      if (l) {
        const dx = l * (Math.abs(l) === 2 ? 2.75 : 4.6), dz = Math.abs(l) === 2 ? -3.3 : 3.6;
        b.land.x += dx * Math.cos(lean) - dz * Math.sin(lean); b.land.z += dz * Math.cos(lean) + dx * Math.sin(lean);
      }
    }
    this.gathering.plan(seed, GROWN);
    this.plan(seed); this.gathering.scatter(this.embers, this.a.copy(this.from).setZ(this.from.z - 2.2), 4.8, 9.5, seed, this.reduced ? 200 : 520, -LEAD);
    this.rocks.gather(this.a.copy(this.from).setZ(this.from.z - 2.2), seed);
    this.active = this.group.visible = true;
    h.sound?.("ult-preverb-swell", this.from);
    this.update(0);
  }

  /** Everything thrown is decided once, at the cast. */
  private plan(seed: number) {
    const { a, to, turn, from } = this, n = (k: number) => this.reduced ? k >> 1 : k;
    this.spikes.plan(); this.crown.plan(); this.jets.plan();
    let c = 0;
    for (const b of this.set) {
      if (b.great) continue;
      for (let j = 0; j < 6; j++) {
        const h = hash(seed * 3 + c * 5 + j), w = j * 1.05 + b.phase;
        this.spikes.add(a.set(.32 * Math.cos(w), 1, .32 * Math.sin(w)).normalize(), 2.4 + 4.4 * h, b.land.x - to.x + .5 * Math.cos(w), b.land.z - to.z + .5 * Math.sin(w), .15 + .12 * h, b.contact - FIRST);
      }
      for (let j = 0; j < n(90); j++) {
        const k = seed * 11 + c * 101 + j, w = TAU * hash(k), h = hash(k + 1), v = 5 + 17 * hash(k + 2);
        this.sparks.emit(b.contact + .02 * h, b.land.x, .3, b.land.z, v * Math.cos(w), 5 + 15 * h, v * Math.sin(w), .3 + .45 * hash(k + 3), .026 + .04 * hash(k + 4), 2.6, 17, .74 + .26 * h, 1, .5);
      }
      c++;
    }
    for (let j = 0; j < 24; j++) {
      const h = hash(seed + j * 7.1), k = hash(seed + j * 3.3), w = turn + j * 2.4, r = .4 + 2.8 * h;
      this.crown.add(a.set(.42 * Math.cos(w) * (.3 + h), 1, .42 * Math.sin(w) * (.3 + h)).normalize(), 6 + 10 * k * k, r * Math.cos(w), r * Math.sin(w), .24 + .28 * k, .012 * (j % 5));
    }
    for (let j = 0; j < 12; j++) {
      const w = turn + j * TAU / 12 + .3 * (hash(j + seed) - .5), h = hash(j * 5 + seed);
      this.jets.add(a.set(Math.cos(w), 0, Math.sin(w)), 6 + 5 * h, 3 + 4.5 * hash(j + 9), 1.3 + .8 * h, .01 * (j % 4), h);
    }
    for (let j = 0; j < n(420); j++) {
      const k = seed * 29 + j, w = TAU * hash(k), h = hash(k + 1), v = 6 + 26 * hash(k + 2) ** 1.4;
      this.sparks.emit(SLAM + .04 * hash(k + 5), to.x + .7 * Math.cos(w), .3, to.z + .7 * Math.sin(w), v * Math.cos(w), 6 + 24 * h * h, v * Math.sin(w), .45 + .7 * hash(k + 3), .03 + .055 * hash(k + 4), 2.3, 16, .78 + .22 * h, 1.2, .5);
    }
    // The hush before the slam: light and dust race in along the ground.
    for (let j = 0; j < n(420); j++) {
      const k = seed * 53 + j * 1.7, w = TAU * hash(k), r = 5 + 11 * hash(k + 1), life = .42 - .12 * hash(k + 2), birth = Math.min(FIRST + .34 + .45 * hash(k + 3) ** .7, HOLD - life), y = .2 + 2.4 * hash(k + 4) ** 2, v = (r - .5) / life;
      if (Math.hypot(to.x + r * Math.cos(w) - from.x, to.z + r * Math.sin(w) - from.z) < 3) continue;
      this.embers.emit(birth, to.x + r * Math.cos(w), y, to.z + r * Math.sin(w), -v * Math.cos(w), (1.4 - y) / life, -v * Math.sin(w), life, .022 + .03 * hash(k + 5), .01, 0, .7 + .3 * hash(k + 6), .05, 1.05);
    }
    for (let j = 0; j < n(560); j++) {
      const k = seed * 17 + j * 1.3, w = TAU * hash(k), r = 9.5 * hash(k + 1) ** .6, h = hash(k + 2);
      this.embers.emit(SLAM + .35 + 2.6 * hash(k + 3), to.x + r * Math.cos(w), .2 + 6 * h * h * (1 - r / 10), to.z + r * Math.sin(w), .5 * Math.cos(w * 3), 1.3 + 3 * hash(k + 4), .5 * Math.sin(w * 5), 1 + 1.4 * hash(k + 5), .024 + .045 * hash(k + 6), .5, -.4, .58 + .34 * hash(k + 7), 1.7, .22);
    }
    // Columns stand up where the four stakes are, then between them, and lean out of the hero's way.
    const g = this.geysers; g.clear();
    this.set.forEach((b, i) => { if (!b.great) g.add(b.land.x, b.land.z, SLAM + .05 + .012 * i, .74, 12 + 3 * hash(i + seed), 2.1, hash(i) * 9, 1); });
    for (let j = 0; j < 8; j++) {
      this.petal(j, a); const h = hash(j + 21), at = SLAM + .27 + .012 * (j % 4) + (j % 2 ? .05 : 0);
      g.add(a.x, a.z, at, .46 + .14 * h, 3.4 + 2.6 * h, 1.0 + .4 * h, h * 9, .8);
      for (let q = 0; q < n(34); q++) { const k = seed * 31 + j * 57 + q, w = TAU * hash(k), v = 2 + 8 * hash(k + 1), z = hash(k + 2); this.sparks.emit(at + .02 * z, a.x, .3, a.z, v * Math.cos(w), 4 + 10 * z, v * Math.sin(w), .3 + .4 * hash(k + 3), .024 + .036 * hash(k + 4), 2.5, 17, .74 + .26 * z, 1, .5); }
    }
    const bearing = Math.atan2(to.z - from.z, to.x - from.x);
    this.rocks.reset(0, to, from, seed, 1.5, this.rubble, bearing, 16);
    this.rocks.reset(1, to, from, seed + 9, 1.15, this.rubble, bearing + 2, 8, .05);
  }

  private scatter(at: THREE.Vector3, radius: number, shove: number) {
    const h = this.host, field = h.targets, n = field.inCircle(at.x, at.z, radius, this.hits);
    for (let j = 0; j < n; j++) {
      const i = this.hits[j]!, dx = field.x(i) - at.x, dz = field.z(i) - at.z, r = Math.hypot(dx, dz), power = 1 - .5 * r / radius;
      h.blow(i, r ? dx / r : 0, r ? dz / r : -1, power); h.knock(i, r ? dx / r : 0, r ? dz / r : -1, shove * power);
      this.audit.hits.push([Math.round((this.clock - LEAD) * 60), i]);
    }
  }

  /** Where a sword is: hung in the fan, thrown at the sky, or falling. */
  private pose(b: Blade, t: number) {
    const p = b.centre, d = b.dir;
    if (t < RELEASE + RISE + .02) {
      const c = this.clock, u = clamp((t - RELEASE) / RISE), draw = ease((c - this.gathering.hush) / this.gathering.quiet), shiver = this.reduced ? 0 : .012 + .035 * ease(c / GATHER) ** 2;
      const grow = ease((c - .06 * Math.abs(b.lane)) / .7), size = b.great ? GROWN * (.28 + .72 * this.gathering.swell(c)) : b.fan * (.4 + .6 * grow);
      d.copy(b.up);
      p.copy(b.anchor); if (b.great) p.set(this.from.x, 1.0 + .5 * size, this.from.z - 2.4);
      else { p.x = this.from.x + b.lane * 2.35; p.y += -2.6 * (1 - grow) - .4; }
      p.x += (this.from.x - p.x) * .10 * draw + (t < RELEASE ? shiver * Math.sin(c * 71 + b.phase) : 0); p.y += -.9 * draw + .16 * Math.sin(c * 2.4 + b.phase) * (1 - draw);
      p.addScaledVector(d, 36 * u * (.06 + .94 * u));
      return size;
    }
    const L = b.length, drop = b.great ? FALL : DROP, u = clamp(1 - (b.contact - t) / drop), age = t - b.contact;
    const bury = b.great ? .17 : .15, sink = age < 0 ? 0 : ease(age / .05);
    d.copy(b.down);
    p.copy(b.land).addScaledVector(d, -.5 * L + L * bury * sink - (b.great ? 32 : 24) * (1 - u) * (1 + .5 * u));
    // Struck home it rings: a short shiver, gone in a third of a second.
    if (age > 0 && !this.reduced) { const s = .018 * Math.exp(-age * 9) * Math.sin(age * 95); d.x += s; d.normalize(); }
    return L;
  }

  private sword(b: Blade, i: number, t: number, gain: number) {
    const mesh = this.swords[i]!, L = this.pose(b, t), { x, y, z, m } = this, age = t - b.contact, p = b.centre, d = b.dir, cam = this.host.camera;
    const hidden = t > RELEASE + RISE && t < b.contact - (b.great ? FALL : DROP);
    // The broad side of the blade stays turned to the player.
    y.copy(d).negate(); x.copy(cam.position).sub(p); x.addScaledVector(y, -x.dot(y)).normalize(); z.crossVectors(x, y).normalize(); x.crossVectors(y, z).normalize();
    mesh.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z)); mesh.position.copy(p); mesh.scale.setScalar(L);
    b.tip.copy(p).addScaledVector(d, .5 * L); b.tail.copy(p).addScaledVector(d, -.32 * L);
    const rank = b.great ? 4 : 2 * (2 - Math.abs(b.lane)) + Number(b.lane > 0), feed = ease((t - .10 - .115 * rank) / .34), flight = t >= RELEASE && age < 0;
    const after = t - SLAM, gone = b.great ? ease((after - 1.5) / 1.5) : ease((after - .10) / 1.1);
    const u = mesh.material.uniforms, struck = age >= 0, brew = struck && !b.great ? ease((t - b.contact) / .1) * fade(after, 0, .3) : 0;
    u.uFill!.value = struck ? (b.great ? .3 + .7 * fade(after, .4, 1.4) : .45 + .55 * brew) : feed; u.uBody!.value = L; u.uLen!.value = 1.6; u.uSeed!.value = hash(i + 1) * 3; u.uWide!.value = 0; u.uReal!.value = flight ? .7 : .9;
    u.uVein!.value = 1.2 * feed; u.uHot!.value = .03 * feed + (flight ? .16 : 0) + .10 * brew;
    u.uMelt!.value = struck ? (b.great ? .62 * fade(after, .12, .7) : .08 + .34 * brew) : (flight ? .70 : .05 * feed);
    u.uCool!.value = struck ? .75 * ease((after - (b.great ? 1.1 : .3)) / 1.3) : 0; u.uErode!.value = gone;
    u.uGlow!.value = (.55 + .35 * feed + .12 * gain) * (1 - (b.great ? .45 : .82) * ease(gone * 2.2)); u.uGripCool!.value = 0;
    mesh.visible = !hidden && gone < 1 && t > .02;
  }

  private lamp(i: number, at: THREE.Vector3, to: THREE.Vector3, width: number, power: number) {
    this.pass.lampA[i]!.set(at.x, at.y, at.z, width); this.pass.lampB[i]!.set(to.x, to.y, to.z, power);
  }

  private charge(c: number, gain: number) {
    const { flares, a, b, gathering } = this, great = this.set[2]!, hush = gathering.hush, held = ease((c - hush + .03) / .09), size = this.swords[2]!.scale.y;
    gathering.drive(this.swords[2]!, { p: great.centre, d: great.dir, length: size }, c, gain, flares, (i, x, y, w, k) => this.lamp(i, x, y, w, k), this.rocks, c, this.turn, this.reduced);
    let n = 0;
    this.set.forEach((s, i) => {
      if (s.great) return;
      // The four give what they have, a pair at each swell, and are left as cold steel round it.
      const k = n++, at = hush * (Math.abs(s.lane) === 2 ? .20 : .48), give = ease((c - at) / .22) * (1 - ease((c - at - .52) / .26)) * (1 - held);
      a.copy(s.centre).addScaledVector(s.dir, -.15 * s.fan); b.copy(great.centre).addScaledVector(great.dir, -.20 * size);
      flares.add(0, a, 1.7, .30 * give * gain); flares.add(1, a, .5 + .7 * give, .8 * give * gain, 1, i); flares.add(2, a, 4, .5 * give * gain, .03);
      (this.streams[k]!.u.uArc!.value as THREE.Vector2).set(0, 1.3 + .4 * (k % 2));
      this.streams[k]!.set(a, b, ease((c - at) / .20), .62, .85 * give * gain, .08 + .5 * ease((c - at - .5) / .3), .08, .10);
      this.lamp(i > 2 ? i : i + 1, a.setY(1), a, 1.8, 1.6 * give * gain);
      const u = this.swords[i]!.material.uniforms; u.uHot!.value = .14 * give; u.uFill!.value = give; u.uVein!.value = .8 * give;
    });
    for (let i = 0; i < 3; i++) { const e = c - hush * [.30, .58, .84][i]!; if (e > 0 && e < .42) this.fronts[i]!.set(a.copy(this.from).setY(.12), UP, { r: 1 + (4.4 + 1.8 * i) * (1 - (1 - e / .42) ** 2.6), l: 1.1 + .4 * i, bow: .7, tear: .10 + .86 * ease(e / .42), gain: (.5 + .15 * i) * gain * fade(e, .10, .32), heat: .56 + .08 * i, shell: 2.5, bend: this.reduced ? 0 : .005, seed: this.turn + i, wild: 2.3 }); }
    this.cards.seal.ground(a.copy(this.from).setY(.05), 7.5 + 3 * ease(c / GATHER), .55 * ease(c / .3) * (1 - held) * gain, 0, c * .35);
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

  /** While the swords are out of sight the ground already knows: a soft light on each bearing, tightening. */
  private portent(t: number, gain: number) {
    const { a, b, flares } = this;
    this.set.forEach((s, i) => {
      if (s.great || t >= s.contact - DROP) return;
      const k = ease((t - (s.contact - .42)) / .26) * gain;
      if (k <= 0) return;
      this.lamp(i, a.copy(s.land).setY(.5), a, 4.6 - 2.6 * k, 1.5 * k);
      b.copy(s.land).addScaledVector(s.down, -19); a.copy(s.land).addScaledVector(s.down, -.5);
      this.streams[i > 2 ? i - 1 : i]!.set(b, a, k, 1.9 - .7 * k, .50 * k, .22, .30, 0, 0); flares.add(0, a, 3.4, .30 * k, .5);
    });
  }

  private falling(t: number, gain: number) {
    const { a, b } = this;
    this.set.forEach((s, i) => {
      const drop = s.great ? FALL : DROP, age = t - s.contact;
      if (age < -drop || age > .16) return;
      const L = s.length, u = clamp(1 + age / drop), after = Math.max(0, age);
      a.copy(s.centre).addScaledVector(s.dir, .36 * L); b.copy(a).addScaledVector(s.dir, -(s.great ? 26 : 15) * (.35 + .65 * u) * (1 - .3 * ease(after / .16)));
      this.sheaths[i]!.set(a, b, s.great ? 3.2 : 1.55, (s.great ? 1.35 : 1.15) * gain * fade(after, .01, .14), .06 + .7 * ease(after / .16), .16, i + 7);
      this.wakes[i]!.set(b, a.addScaledVector(s.dir, -L * 1.2), s.great ? 3.6 : 1.9, .5 * gain * fade(after, 0, .15), .2 + .7 * ease(after / .16), .5, i + 11, this.reduced ? 0 : s.great ? 1.6 : .9);
      if (s.great) { this.flares.add(0, a.copy(s.centre).addScaledVector(s.dir, .2 * L), 11, .5 * gain * u); this.lamp(6, a.copy(this.to).setY(2), a, 8, 3.5 * u * u * gain); }
    });
  }

  private stakes(t: number, gain: number) {
    const { a, b, flares, to } = this, c = this.cards;
    let n = 0;
    this.set.forEach((s, i) => {
      if (s.great) return;
      const k = n++, age = t - s.contact;
      if (age < 0) return;
      const hot = fade(age, .015, .13), peak = age < 2 * tick - 1e-6 ? 1 : .3 * hot;
      a.copy(s.land).setY(.7);
      flares.add(1, a, 3.8, peak * gain, 1, s.phase); flares.add(3, a, 8.5, .85 * peak * gain, .9, s.phase); flares.add(2, a, 21, .9 * peak * gain, .013);
      if (t < SLAM + .3) this.lamp(i, a, a, 3.4 + 2 * hot, (4.2 * hot + 1.5 * fade(t, SLAM, .3)) * gain);
      if (age < .52 && t < SLAM) this.fronts[k]!.set(b.copy(s.land).setY(.08), UP, { r: .7 + 6.1 * (1 - (1 - age / .52) ** 3), l: 2.9 * fade(age, .2, .32), bow: .7, tear: ease((age - .08) / .44), gain: 1.55 * gain * fade(age, .16, .36), heat: .84, shell: 2.9, bend: this.reduced ? 0 : .006, seed: s.phase, wild: 2.4 });
      const cool = fade(t, SLAM + 1.4, 1.1);
      this.seam[0] = .55 * ease(age / .26); this.seam[1] = .10 + 1.0 * fade(age, .1, 1.1) + .8 * ease((t - SLAM + .5) / .4) * fade(t, SLAM + .3, 1.6);
      c.fault.ground(a.copy(s.land).setY(.19), 10.5, .92 * cool, 0, s.phase, this.seam);
      const dx = to.x - s.land.x, dz = to.z - s.land.z;
      c.branch.ground(a.copy(s.land).setY(.20), Math.hypot(dx, dz) * 3.1, cool, 0, Math.atan2(-dz, dx) - .19, this.seam);
      c.scar.ground(a.copy(s.land).setY(.036), 6.4, .85 * cool, 0, s.phase, ink);
      if (age < 1.5) for (let j = 0; j < (this.reduced ? 5 : 9); j++) {
        const h = hash(s.phase + j * 11), w = s.phase + j * 2.4, r = (1 + 2.8 * h) * ease(age / .5);
        c.smoke.billboard(this.host.camera, a.set(s.land.x + r * Math.cos(w), .3 + 1.5 * h * ease(age / .7), s.land.z + r * Math.sin(w)), 2.6 + 2.4 * h + 1.6 * age, .40 * gain * ease(age / .07) * fade(age, .2, 1.2), 0, w, ash);
      }
      // Its light runs to the middle, thicker with every breath, and is all there before the silence.
      const brew = ease((t - s.contact - .10) / .34), stop = fade(t, HOLD - .08, .09);
      (this.streams[k]!.u.uArc!.value as THREE.Vector2).set(0, 1.5);
      if (t < HOLD + .02) this.streams[k]!.set(a.copy(s.land).setY(2.6), b.copy(to).setY(6.4), brew, .95 + .45 * brew, (.55 + .5 * brew) * gain * stop, .10 * (1 - brew), .10, .06 + .10 * brew);
    });
    const load = ease((t - FIRST - .28) / .42), held = t >= HOLD ? 1 : 0;
    if (load > 0 && t < SLAM) {
      const beat = .5 + .5 * Math.sin((t - FIRST) * 27), size = (1.2 + 2.7 * load) * (1 - .62 * held * ease((t - HOLD) / .06));
      a.copy(to).setY(6.4);
      flares.add(0, a, size * 2.3, .75 * load * gain * (1 - .6 * held)); flares.add(1, a, size * (1 + .08 * beat), (.9 + .3 * beat) * load * gain, 1, this.turn + t); flares.add(2, a, 9 + 10 * load, .6 * load * gain * (1 - held), .014);
      this.lamp(7, a, a, 4.4 * (1 - .4 * held), 3.8 * load * gain * (1 - .55 * held));
    }
  }

  /** Where petal `i` comes down, how high it goes, how broad it is. */
  private petal(i: number, out: THREE.Vector3) {
    const long = i % 2 === 0, w = this.turn + i * TAU / 8 + .16 * (hash(i * 3.7 + this.turn) - .5);
    let r = (long ? 14.6 : 10.2) + 1.2 * (hash(i + 2) - .5);
    for (let k = 0; k < 8; k++) { out.set(this.to.x + r * Math.cos(w), .1, this.to.z + r * Math.sin(w)); if (Math.hypot(out.x - this.from.x, out.z - this.from.z) > 4.4) break; r *= .9; }
    return { up: (long ? 5.6 : 3.8) + 1.0 * hash(i * 5), wide: long ? 2.7 : 2.0, r };
  }

  private slam(t: number, gain: number) {
    const age = t - SLAM, { a, b, flares, to, pass } = this, c = this.cards, hot = 1 - ease((age - .03) / .17), peak = age < 2 * tick - 1e-6 ? 1 : .22 * hot;
    if (!this.reduced && age < .17) {
      a.copy(to).setY(1.2).project(this.host.camera);
      pass.material.uniforms.uAt!.value.set(.5 + a.x * .5, .5 + a.y * .5); pass.material.uniforms.uBlur!.value = .15 * fade(age, .02, .14);
    }
    a.copy(to).setY(1.3);
    flares.add(2, a, 80, (1.9 * peak + .7 * hot) * gain, .011); flares.add(3, a, 26, (1.25 * peak + .45 * hot) * gain, .88, this.turn);
    flares.add(1, a, 7.2, (.85 * peak + .14 * hot + .10 * fade(age, .5, .9)) * gain, .9, this.turn); flares.add(0, b.copy(to).setY(4), 18, .24 * gain * fade(age, .3, 1.2));
    this.lamp(6, a, a, 5.5, (3.6 * hot + 1.1) * gain * fade(age, .6, 1.4)); this.lamp(7, b.copy(to).setY(5), b, 13 + 5 * ease(age / .3), (2.2 * hot + 1.1 * fade(age, .4, 1.5)) * gain);
    // The blade's own light goes on up after it has struck: a standing body, eaten from outside.
    const erode = .02 + .22 * ease((age - .10) / .5) + .8 * ease((age - .5) / 1.25);
    this.heart.set(b.copy(to).setY(-.3), a.copy(to).setY(27), 1, 1.9 + 1.7 * hot, (.26 + .40 * hot) * gain * fade(age, .22, .4), erode, .06 + .5 * ease((age - .5) / 1.2), .6 * hot);
    this.crown.show(b.copy(to).setY(.05), age, .36, .62 * gain); this.jets.show(b.copy(to).setY(.35), age, .85, .28 * gain);
    // Nine petals, long and short, thrown up out of the strike and curling down; each splashes where it lands.
    this.petals.forEach((petal, i) => {
      const long = i % 2 === 0, dt = age - .012 * (i % 4) - (long ? 0 : .05), q = this.petal(i, a);
      if (dt < 0 || dt > 1.5) return;
      const grow = 1 - (1 - clamp(dt / .30)) ** 2.2, flash = 1 - ease((dt - .04) / .24);
      (petal.u.uArc!.value as THREE.Vector2).set((i % 3 - 1) * 1.6, q.up);
      petal.set(b.copy(to).setY(.9), a, grow, q.wide * (1 + .5 * ease(dt / .9)), (.46 + .36 * flash) * gain * fade(dt, .55, .8), .10 + .20 * ease(dt / .4) + .75 * ease((dt - .34) / .95), .06 + .52 * ease((dt - .22) / .9), .35 * flash);
    });
    if (age < .95) this.wave.set(b.copy(to), this.from, 1.5 + 19.5 * (1 - (1 - Math.min(1, age / .70)) ** 2.2), 2.4, 2.0, .42 * gain * fade(age, .3, .5), .20 + .78 * ease((age - .05) / .6));
    if (age < .5) this.fronts[0]!.set(b.copy(to).setY(.1), UP, { r: 1.2 + 9 * (1 - (1 - age / .5) ** 3), l: 5 * fade(age, .12, .36), bow: .72, tear: ease((age - .05) / .42), gain: .75 * gain * fade(age, .14, .34), heat: .74, shell: 3.3, bend: this.reduced ? 0 : .010, seed: this.turn, wild: 2.6 });
    const cool = fade(age, 1.6, 1.2);
    this.seam[0] = .56 * ease(age / .3); this.seam[1] = .04 + 1.5 * fade(age, .25, 1.7) + .85 * Math.exp(-(((age - .95) / .13) ** 2)) + .55 * Math.exp(-(((age - 1.5) / .15) ** 2));
    c.fault.ground(a.copy(to).setY(.205), 27, cool, 0, this.turn, this.seam); c.fault.ground(a.setY(.2), 18, .9 * cool, 0, this.turn + 2.1, this.seam);
    c.scar.ground(a.copy(to).setY(.04), 13, .95 * cool, 0, this.turn, ink);
    if (age < 2.6) for (let j = 0; j < (this.reduced ? 26 : 62); j++) {
      const h = hash(this.turn + j * 3.1), w = j * 2.4 + this.turn, late = .02 + .16 * hash(j + 5), dt = age - late;
      if (dt <= 0) continue;
      const out = 1 - Math.exp(-dt * 3.4), r = 1.5 + (4 + 9 * h) * out, x = to.x + r * Math.cos(w), z = to.z + r * Math.sin(w);
      if (Math.hypot(x - this.from.x, z - this.from.z) < 3) continue;
      c.smoke.billboard(this.host.camera, a.set(x, .5 + 2.6 * hash(j + 8) * ease(dt / 1.1), z), 4 + 4 * h + 2.4 * dt, .50 * gain * ease(dt / .09) * fade(dt, .35, 1.7), 0, w + dt * .4 * (j % 2 ? 1 : -1), ash);
    }
  }

  update(dt: number) {
    if (!this.active) return;
    const prev = this.clock, next = prev + dt, at = Math.round(next * 60) / 60, now = this.clock = Math.abs(next - at) < 1e-9 ? at : next, warp = (c: number) => c < GATHER ? RELEASE * c / GATHER : c - LEAD, t = warp(now), was = warp(prev);
    if (t >= END) { this.clear(); return; }
    const h = this.host, gain = this.reduced ? .62 : 1, age = t - SLAM, p = this.pass.material.uniforms, passed = (s: number) => was < s && t >= s;
    this.time.value = now - LEAD;
    h.dim(1 - (.70 * ease(now / 1.1) + .14 * ease((t - FIRST - .3) / .4)) * fade(age, .7, 2.4));
    this.pass.enabled = true; p.uBlur!.value = 0;
    for (const l of this.pass.lampB) l.w = 0;
    for (const pool of this.pools) pool.begin();
    this.flares.begin();
    for (const o of [this.gathering, ...this.sheaths, ...this.wakes, ...this.streams, ...this.petals, this.heart, ...this.fronts, this.wave, this.spikes, this.crown, this.jets]) o.hide();
    this.set.forEach((b, i) => this.sword(b, i, t, gain));
    if (t < RELEASE) { h.anticipate(t / RELEASE); this.charge(now, gain); }
    if (passed(RELEASE)) { this.rocks.hold(0, 0, this.to, now); h.release(this.to); h.jolt(1); h.sound?.("fs-launch", this.from, { gain: .9 }); h.sound?.("cutin-sword-swarm", this.from, { gain: .74 }); }
    if (t >= RELEASE) { h.hand(this.hand); if (t < RELEASE + .5) this.launch(t, gain); }
    if (passed(1.16)) h.sound?.("fs-flyby-2", this.from, { gain: .72 });
    if (t >= RELEASE + RISE && t < SLAM) this.portent(t, gain);
    this.falling(t, gain);
    if (passed(FIRST - DROP)) h.sound?.("fs-whoosh-4", this.to, { gain: .9 });
    for (const b of this.set) if (!b.great && passed(b.contact)) {
      this.scatter(b.land, 4.6, 3.4); h.jolt(1); h.light(this.a.copy(b.land).setY(1), 5 * gain);
      h.sound?.(b.lane < 0 ? "fs-stake-2" : "fs-stake-4", b.land, { gain: .58, rate: 1 + b.lane * .05 });
    }
    this.stakes(t, gain);
    this.spikes.show(this.a.copy(this.to).setY(.05), t - FIRST, .24, .9 * gain);
    if (passed(FIRST + .33)) h.sound?.("ult-preverb-swell", this.to, { gain: .8, rate: 1.55 });
    if (passed(SLAM - FALL)) h.sound?.("fs-whoosh-2", this.to, { gain: 1, rate: .8 });
    if (passed(SLAM)) {
      this.scatter(this.to, QUAKE, 5.4); h.jolt(2); h.light(this.a.copy(this.to).setY(1.8), 20 * gain);
      h.sound?.("fs-stake-1", this.to, { gain: .95, rate: .82 }); h.sound?.("ult-climax-boom", this.to); h.sound?.("boss-phase-shockwave", this.to, { gain: .85 });
    }
    if (passed(SLAM + .4)) h.sound?.("ult-close-tail", this.to);
    this.shake.value.set(0, 0);
    if (age >= 0) {
      this.slam(t, gain);
      if (!this.reduced && age < .9) { const amp = 20 * Math.exp(-age * 5.2), f = Math.floor(age * 60 + .01); this.shake.value.set((hash(f * 1.7) - .5) * 2 * amp / 1920, (hash(f * 2.9 + 4) - .5) * 2 * amp / 1080); }
    }
    this.geysers.show(age >= 0 && age < 1.2, .60 * gain);
    this.rocks.update([age, age - .02, -1], [fade(age, 2.9, 1.3), fade(age, 2.9, 1.3), 1], this.reduced, this.cards.smoke, h.camera);
    this.audit.clearance = this.rubble.minClearance;
    this.sparks.mesh.visible = t >= FIRST; this.embers.mesh.visible = true;
    this.sparks.flush(); this.embers.flush(); this.flares.end();
    for (const pool of this.pools) { pool.end(); pool.mesh.visible = pool.count > 0; }
  }
}
