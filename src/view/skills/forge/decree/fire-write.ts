// Source: captures/tu-tien/fire-write-r5/r5-src/fire-write.ts sha256 30ba8b6f07fe @25/12/2026 (adapted for the game field and clock).
/** Hoa Tu Quyet (round 2, 25/12/2026): four blows of the fire sword, each in the direction of one stroke, cut one giant 火 into the court; the character sinks into the stone, and
 * every stroke breaks open. The strokes, the blows, their clock and their map are in fire-write-ink.ts, the blades of light in fire-write-cuts.ts, the fire in fire-write-fire.ts, the court in
 * fire-write-court.ts. */
import * as THREE from "three";
import { decreeRim } from "./rim";
import { FLAME_DECREE_SCALE } from "../../../../content/data/flame-decree";
import { gameImages } from "../../../game-assets";
import { inkForLow } from "../low-ink";
import type { LabHost } from "../lab/host";
import { volumeNoise } from "../../volume-noise";
import { ElementAir } from "../meteor/element-air";
import { FIRE } from "../sea/fire-sea-body";
import { Melt, slabShape } from "../sea/fire-sea-melt";
import { DecreeFire } from "./fire-write-soft";
import { BLAZE } from "./fire-sword-ramp";
import { WriteCourt } from "./fire-write-court";
import { Slashes, Sweep } from "./fire-write-cuts";
import { BlackSnow } from "./fire-write-drop";
import type { WriteFire } from "./fire-write-fire";
import { edgeOn, layTurned, inBlow, LONG, swordKeys, turn } from "./fire-write-sword";
import { BLAST, BLOWS, BREAKS, BURST, burstTo, cutTo, END, FROM, LATE, LEFT, onStroke, outAt, pace, passes, SINKS, stands, STAY, STROKES, strokes, sunk, surges, WRITTEN, writtenTo } from "./fire-write-ink";
import { Debris, type Mineral } from "../meteor/meteor-fall-stone";
import { bindTone, clamp, ease, fade, framePass, hash, pickedSwords, type Sword, tone, UP } from "../light-skill-kit";
import { buildNoise, Flares, ShockFront, Sparks, Streak } from "../sword-guard-v17-kit";

type Host = LabHost & { low(): boolean };
const TOP = (i: number) => BLOWS[i]!.cut + BLOWS[i]!.takes;
/** What each stroke weighs when it breaks open. */
const WEIGHT = [1.2, 0.7, 1, 1.45] as const;

/** Torn lumps and drops of melt: torn out of the cuts, and what the breaking strokes throw up. Times in seconds of the skill. */
class InkMelt extends Melt {
  constructor(parent: THREE.Object3D) {
    super(parent);
    const m = this.parts[0]!.mesh.material;
    if (!m.fragmentShader.includes(FIRE)) throw Error("fire-write: the melt moved");
    m.fragmentShader = m.fragmentShader.replace(FIRE, BLAZE);
  }
  private begin() { for (const p of this.parts) p.n = 0; }
  private done() {
    for (const p of this.parts) { for (const a of p.rows) a.needsUpdate = true; p.g.instanceCount = p.n; }
  }
  /** What a blow tears out of the stone flies on ahead of the edge. */
  splash(seed: number) {
    this.begin();
    BLOWS.forEach((b, i) => {
      const long = strokes[i]!.long, n = Math.round(46 * b.force + 1.6 * long);
      for (let j = 0; j < n; j++) {
        const h = (k: number) => hash(seed * 1.7 + i * 9.1 + j * 3.3 + k * 1.37), u = long * h(1) ** 0.9, k = onStroke(i, u), s = h(2) < 0.5 ? -1 : 1, on = b.force * (5 + 19 * h(3)), out = s * (1.5 + 8 * h(4) ** 1.5);
        this.add(j % 6 ? 2 : 1, [k.x - k.dz * s * k.w * 0.6, 0.2, k.z + k.dx * s * k.w * 0.6], [k.dx * on - k.dz * out, (5 + 12 * h(5)) * (0.6 + 0.4 * b.force), k.dz * on + k.dx * out], h(6), passes(i, u) / 60 + 0.05 * h(7) ** 2, 0.04 + 0.08 * h(8), j % 6 ? 0.035 + 0.14 * h(9) ** 2.6 : 0.07 + 0.16 * h(9));
      }
    });
  }
  strew(seed: number, hero: THREE.Vector3, few: boolean) {
    this.begin();
    const put = (part: number, n: number, up: readonly [number, number], wide: readonly [number, number]) => {
      for (let j = 0; j < n; j++) {
        const h = (k: number) => hash(seed * 2.3 + part * 41 + j * 5.17 + k * 1.91), r = h(0), i = r < 0.16 ? 0 : r < 0.28 ? 1 : r < 0.62 ? 2 : 3, s = strokes[i]!, u = s.long * (0.04 + 0.9 * h(1)), k = onStroke(i, u), side = j % 2 ? 1 : -1, big = 0.55 + BURST[i]!.high / 18, out = side * (2 + 13 * h(2) ** 1.4), on = 8 * (h(3) - 0.3);
        if (Math.hypot(k.x - hero.x, k.z - hero.z) < 3) continue;
        this.add(part, [k.x, 0, k.z], [k.dx * on - k.dz * out, big * (up[0] + (up[1] - up[0]) * h(4)), k.dz * on + k.dx * out], h(5), (BURST[i]!.at + u / BURST[i]!.run) / 60 + 0.10 * h(6) ** 2, 0.05 + 0.13 * h(7) ** 1.5, wide[0] + (wide[1] - wide[0]) * h(8) ** 2.6);
      }
    };
    put(1, few ? 26 : 64, [12, 32], [0.07, 0.3]);
    put(2, few ? 150 : 520, [9, 36], [0.035, 0.24]);
  }
  flies(t: number, on: boolean, hot: number) {
    this.u.uAt.value.set(0, 0, 0);
    this.u.uT.value = t;
    this.u.uHot.value = hot;
    this.parts.forEach((p, i) => (p.mesh.visible = i > 0 && on));
  }
}

export class FireWrite {
  readonly group = new THREE.Group();
  private readonly T = tone(
    [[0.03, 0.002, 0.002], [0.5, 0.022, 0.001], [1.25, 0.16, 0.003], [1.9, 0.78, 0.02], [3.6, 2.5, 0.7]],
    [[0.01, 0.011, 0.015], [0.065, 0.07, 0.085], [0.24, 0.25, 0.28], [0.74, 0.72, 0.7], [1.5, 1.42, 1.32]],
    [1, 0.3, 0.05],
    { value: buildNoise() },
  );
  private readonly soft: DecreeFire;
  private readonly fire: WriteFire;
  private readonly court: WriteCourt;
  private readonly splashes: InkMelt;
  private readonly melt: InkMelt;
  private readonly rock: Mineral = { value: null };
  private readonly stones: Debris;
  private readonly slabs: Debris;
  private readonly frame;
  private readonly flares = new Flares(this.group);
  private readonly sparks = new Sparks(this.group);
  private readonly sheath = new Streak(this.group, null, "sheath", 22);
  private readonly shock: ShockFront;
  private readonly slashes: Slashes;
  private readonly sweep: Sweep;
  private readonly poses = (f: number, h: THREE.Vector3, d: THREE.Vector3) => this.pose(f, h, d);
  private readonly snow: BlackSnow;
  private readonly pivot = new THREE.Vector3(0, 5.6, 5.2);
  private keys = swordKeys(this.pivot);
  private readonly low = { value: 0 };
  private readonly rush = new THREE.Vector3();
  private readonly air: ElementAir;
  private readonly lights;
  private readonly tint = { body: new THREE.Color(), dark: new THREE.Color() };
  private sword!: Sword;
  private readonly edge = { value: new THREE.Vector2() };
  private readonly lead = { value: 1 };
  private readonly p2 = new THREE.Vector3();
  readonly loaded;
  private readonly hero = new THREE.Vector3();
  private readonly tip = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Vector3();
  private readonly hand = new THREE.Vector3();
  private readonly hilt = new THREE.Vector3();
  private readonly q2 = new THREE.Vector3();
  private readonly d2 = new THREE.Vector3();
  private readonly burn = new THREE.Vector4();
  private readonly thrown = new Map<number, { x: number; z: number; dx: number; dz: number; at: number }>();
  private readonly strike = (serial: number, x: number, z: number, angle: number, killed: boolean) => {
    const dx = Math.cos(angle), dz = Math.sin(angle);
    this.group.worldToLocal(this.p.set(x, 0, z));
    x = this.p.x; z = this.p.z;
    this.spray(killed ? 16 : 6, x, z, .3, [dx,dz], { out: 4, on: 15, up: [3,10], size: .07, life: .55, heat: .8, fall: 13, seed: 40 + serial });
    if (killed) this.thrown.set(serial, { x,z,dx,dz,at: this.clock });
  };
  private seed = 0;
  
  clock = 0;
  private previous = -1;
  private queued: number | null = null;
  ready = false;
  error = "";
  active = false;
  constructor(
    parent: THREE.Object3D,
    readonly host: Host,
    base: string,
    private readonly reduced: boolean,
    slabs?: THREE.BufferGeometry,
  ) {
    const g = this.group;
    g.visible = false;
    this.lights = [0, 1, 2].map(() => host.lamp(0xff7a30, 0, 40, 2));
    parent.add(g, ...this.lights);
    this.soft = new DecreeFire(g, host.eye, 8);
    this.fire = this.soft.fire;
    this.splashes = new InkMelt(g);
    this.melt = new InkMelt(g);
    this.slashes = new Slashes(g, this.T, 12);
    this.sweep = new Sweep(g, this.T, 13);
    this.snow = new BlackSnow(g, reduced ? 260 : 620);
    const kit = { tone: this.T, vol: { value: volumeNoise() } };
    this.stones = new Debris(g, kit, this.rock);
    this.slabs = new Debris(g, kit, this.rock, slabShape(5));
    this.frame = framePass(host.camera, this.T);
    host.mountPass(this.frame.pass);
    const look = this.frame.pass.material;
    look.uniforms.uCap!.value = 2.5;
    look.uniforms.uNoise = this.T.grain;
    const own = "smoothstep(.75, 1.3, peak);";
    if (!look.fragmentShader.includes(own)) throw Error("fire-write: the refraction shader moved");
    look.fragmentShader = look.fragmentShader.replace(own, "max(smoothstep(.75, 1.3, peak), smoothstep(.02, .09, c.r - 1.25 * max(c.g, c.b)));");
    this.air = new ElementAir(look, "fire", this.T.grain);
    look.uniforms.uAirHot!.value.set(1.55, .40, .04);
    look.uniforms.uAirHow!.value.x = .62;
    look.fragmentShader = look.fragmentShader.replace("13., t, .10, drift", "15., t, .062, drift").replace("22., t, .12, drift", "27., t, .085, drift");
    this.tint.body = look.uniforms.uAirBody!.value = new THREE.Color();
    this.tint.dark = look.uniforms.uAirDark!.value = new THREE.Color();
    host.targets.setBurnKills({ hot: [2.3, 0.72, 0.05], mid: [1.35, 0.17, 0.008], deep: [0.55, 0.03, 0.003], char: 0.9 });
    const warp = this.frame.pass.scene;
    this.shock = new ShockFront(g, warp);
    this.court = new WriteCourt(g, this.fire.ink, host.court, slabs);
    const mineral = gameImages.loadAsync(base + "../../third-party/ambientcg/Rock030/Rock030_2K-JPG_Color.jpg").then((m) => {
        m.wrapS = m.wrapT = THREE.RepeatWrapping;
        m.colorSpace = THREE.SRGBColorSpace;
        m.anisotropy = 4;
        host.upload(m);
        this.rock.value = m;
      }),
      swords = pickedSwords(["c013"], host.upload).then(({ swords: s }) => {
        this.sword = s[0]!;
        const m = this.sword.material, warmth = "c += ramp(heat) * smoothstep(.12, mix(.55, .78, uReal), heat)";
        if (!m.fragmentShader.includes(warmth)) throw Error("fire-write: the steel moved");
        m.fragmentShader = m.fragmentShader.replace(warmth, "c *= 1. - .82 * smoothstep(.10, .50, heat); vec3 K = normalize(vec3(-.62, .66, .42)); float key = dot(n, K), flank = smoothstep(-.30, .30, sign(vP.z) * dot(vAZ, K)), lit = mix(1., mix(.13, 1., flank), blade); c = c * mix(.14, mix(.95, 1.5, blade), smoothstep(-.15, .85, key)) * lit + vec3(1.05, .26, .03) * max(0., -n.y) * (.35 + .5 * carve) + vec3(1.5, 1.05, .6) * pow(max(0., key), 22.) * mix(.25, .6, blade) * lit; float rim1 = blade * smoothstep(uEdge.y, uEdge.y - .25, along); float ahead = smoothstep(-.35, .35, uLead * sign(vP.z)); rim1 *= mix(.16, 1., ahead); c += rim1 * uEdge.x * (.75 + .5 * texture2D(uNoise, vec2(L * 3. - uTime * .7, e * .2)).r) * mix(vec3(1.5, .42, .03), vec3(6.6, 5.1, 2.9), smoothstep(.80, .96, e)) * smoothstep(.84, .975, e); c += ramp(heat * mix(.62 + .38 * lit, 1., spine)) * mix(lit, 1., spine) * smoothstep(.06, .30, heat)");
        const flank = "ridge * (.3 + .22 * e";
        if (!m.fragmentShader.includes(flank)) throw Error("fire-write: the blade's section moved");
        m.fragmentShader = "uniform vec2 uEdge; uniform float uLead;\n" + m.fragmentShader.replace(flank, "ridge * (.62 + .22 * e"); // steeper flanks: one takes the light, the other lies in shade
        m.uniforms.uLead = this.lead; // the edge itself: how white-hot, how far up the blade
        m.uniforms.uEdge = this.edge;
        this.sword.visible = false;
        g.add(this.sword);
      });
    this.loaded = Promise.all([mineral, swords, this.court.load()])
      .then(() => {
        bindTone(this.T, [g, warp]);
        this.ready = true;
        if (this.queued !== null) this.cast(this.queued);
      })
      .catch((e) => { this.error = String(e); console.error("[fire-write]", e); });
  }
  get apart() { return this.soft.apart; }
  prepareWater(r: THREE.WebGLRenderer) {
    this.low.value = this.host.low() ? r.toneMappingExposure : 0;
    inkForLow(this.group, this.low);
    this.soft.hook(this.host.scene);
    this.soft.warm(r);
  }
  dispose() { this.soft.dispose(); }
  clear() {
    this.active = this.group.visible = this.frame.pass.enabled = false;
    this.soft.idle();
    this.air.off();
    this.rush.setScalar(0);
    for (const l of this.lights) l.intensity = 0;
    this.court.stop();
    this.stones.clear();
    this.slabs.clear();
    this.sparks.clear();
    this.queued = null;
    this.previous = -1;
    this.clock = 0;
    this.frame.still();
    this.host.dim(1);
    this.thrown.clear();
    const b = this.host.herd.burns;
    if (b.sparks === this.strike) {
      b.active = false; b.sparks = undefined;
      decreeRim(this.host.scene).value.setHex(0);
    }
  }
  cast(_seed = 37) {
    const seed = 37;
    if (!this.ready) { this.queued = seed; return; }
    this.clear();
    this.host.herd.burns.active = true;
    this.host.herd.burns.sparks = this.strike;
    this.seed = seed;
    this.host.caster(this.hero);
    this.court.start(this.hero);
    this.splashes.splash(seed);
    this.melt.strew(seed, this.hero, this.reduced);
    this.active = this.group.visible = this.frame.pass.enabled = true;
    this.update(0);
  }
  /** The sword at tick `f`: where its hilt is, the way it points. In a blow its point runs along the edge of the cut, hilt ahead at first, then the point whips through; between two it flies high from the end of one to the place of the next. */
  private pose(f: number, hilt: THREE.Vector3, dir: THREE.Vector3) {
    for (let i = 0; i < STROKES; i++) {
      const b = BLOWS[i]!;
      if (f >= b.cut && f <= b.cut + b.takes) { inBlow(this.pivot, i, pace((f - b.cut) / b.takes), hilt, dir); return; }
    }
    const { keys } = this;
    let n = 1;
    while (n < keys.length - 1 && keys[n]!.f < f) n++;
    const a = keys[n - 1]!, b = keys[n]!, x = clamp((f - a.f) / (b.f - a.f)), k = b.how === "out" ? 1 - (1 - x) ** 2.6 : b.how === "in" ? x ** 2.2 : b.how === "even" ? x : ease(x);
    hilt.lerpVectors(a.h, b.h, k).y += b.arc * 4 * k * (1 - k);
    turn(a.d, b.d, k, dir);
  }
  private spray(n: number, x: number, z: number, wide: number, way: readonly [number, number], o: { out: number; on: number; up: readonly [number, number]; size: number; life: number; heat: number; fall: number; seed: number }) {
    for (let i = 0; i < (this.reduced ? n / 2 : n); i++) {
      const k = this.seed * 3 + this.clock * 97 + o.seed * 31 + i * 6.13, h = (j: number) => hash(k + j * 0.91), s = i % 2 ? 1 : -1, out = s * o.out * h(1) ** 1.5, on = o.on * (h(2) - 0.15);
      this.sparks.emit(this.clock - 0.02 * h(3), x - way[1] * s * wide * h(4), 0.2 + 0.8 * h(5), z + way[0] * s * wide * h(4), way[0] * on - way[1] * out, o.up[0] + (o.up[1] - o.up[0]) * h(6), way[1] * on + way[0] * out, o.life * (0.4 + 0.9 * h(7)), o.size * (0.35 + 1.1 * h(8) ** 2), 1.2, o.fall, o.heat + 0.35 * h(9), 1.4, 0.36);
    }
  }
  /** Stone thrown off a stroke to both sides, out over the court. */
  private fling(i: number, u0: number, u1: number, n: number, out: number, up: readonly [number, number], size: readonly [number, number], flat: boolean) {
    for (let j = 0; j < (this.reduced ? n / 2 : n); j++) {
      const h = (k: number) => hash(this.seed * 5 + this.clock * 71 + i * 13 + j * 7.7 + k * 0.83 + (flat ? 50 : 0)), k = onStroke(i, u0 + (u1 - u0) * h(0)), s = j % 2 ? 1 : -1, v = s * out * (0.35 + 0.8 * h(1)), w = 5 * (h(2) - 0.3);
      if (Math.hypot(k.x - this.hero.x, k.z - this.hero.z) < 3) continue;
      (flat ? this.slabs : this.stones).slab(k.x - k.dz * s * k.w * 0.7, k.z + k.dx * s * k.w * 0.7, this.clock, [k.dx * w - k.dz * v, up[0] + (up[1] - up[0]) * h(3), k.dz * w + k.dx * v], size[0] + (size[1] - size[0]) * h(4) ** 1.9, flat ? 0.16 + 0.12 * h(5) : 0.5 + 0.4 * h(5), 0.2 + 0.4 * h(6) ** 2, h(7), j % 3 ? 0 : 0.5 + 0.5 * h(8));
    }
  }
  private events(f: number) {
    const { previous: was } = this, cross = (n: number) => was < n && f >= n;
    for (let i = 0; i < STROKES; i++) {
      const w = WEIGHT[i]!, B = BLOWS[i]!, { long } = strokes[i]!, a = clamp(cutTo(i, was) / long) * long, b = clamp(cutTo(i, f) / long) * long;
      if (b > a) {
        // The edge goes through the stone: sparks and splinters the whole way it has come this tick, thrown on with the blow and to both sides.
        const n = Math.ceil((b - a) / 1.3);
        for (let j = 0; j < n; j++) {
          const k = onStroke(i, a + ((b - a) * (j + 0.5)) / n), way = [k.dx, k.dz] as const;
          this.spray((15 * B.force * 6) / B.takes, k.x, k.z, k.w, way, { out: 13 * B.force, on: 34 * B.force, up: [2, 9 + 9 * B.force], size: 0.075, life: 0.6, heat: 0.82, fall: 17, seed: i * 20 + j });
        }
        this.fling(i, a, b, Math.round((5 * B.force * 5) / B.takes + hash(f)), 12 * B.force, [6, 11 + 5 * B.force], [0.08, 0.36], false);
        this.fling(i, a, b, Math.round((2.2 * B.force * 5) / B.takes + hash(f + 3) - 0.1), 8 * B.force, [7, 10 + 4 * B.force], [0.4, 0.55 + 0.5 * B.force], true);
      }
      // player-view drives the four gestures directly from the same clock.
      const e0 = clamp(writtenTo(i, was) / long) * long, e1 = clamp(writtenTo(i, f) / long) * long;
      if (e1 > e0) for (let j = 0; j < 3; j++) { const k = onStroke(i, e0 + ((e1 - e0) * (j + 0.5)) / 3); this.spray(12 * B.force, k.x, k.z, k.w, [k.dx, k.dz], { out: 7, on: 12, up: [6, 16 + 10 * B.force], size: 0.07, life: 0.8, heat: 0.72, fall: 13, seed: 90 + i * 9 + j }); }
      const hit = passes(i, 0); if (f >= hit && f < hit + 16) this.frame.jolt(f / 60, (this.reduced ? 3 : 12) * B.force * fade(f, hit + 5, 11));
      const c = Math.max(0, burstTo(i, was)), e = Math.min(strokes[i]!.long, burstTo(i, f));
      if (e > c) {
        const k = onStroke(i, (c + e) / 2);
        this.spray(70 * w, k.x, k.z, k.w, [k.dx, k.dz], { out: 14, on: 8, up: [8, 34 * (0.6 + 0.4 * w)], size: 0.085, life: 1.1, heat: 0.7, fall: 17, seed: 9 + i });
        this.fling(i, c, e, 3, 14 * w, [9, 22 * (0.7 + 0.3 * w)], [0.07, 0.45], false);
        if (Math.floor(f) % 3 === 0) this.fling(i, c, e, 2, 10 * w, [11, 20], [0.8, 1.5 * w], true);
      }
    }
    // Embers and ash of the whole court are drawn to the blade and run into its edge.
    if (f > 5 && f < 56)
      for (let n = 0; n < (this.reduced ? 3 : 9); n++) {
        const h = (k: number) => hash(this.seed * 3 + f * 2.9 + n * 7.3 + k), a = 6.28 * h(0), r = 3 + 11 * h(1) ** 1.4, life = 0.34 + 0.3 * h(2), { tip, dir } = this, u = LONG * 0.7 * h(9), X = tip.x - dir.x * u, Y = tip.y - dir.y * u, Z = tip.z - dir.z * u, y = Math.max(0.3, Y - 5 + 6 * h(3)), x = X + Math.cos(a) * r, z = Z + Math.sin(a) * r;
        this.sparks.emit(this.clock, x, y, z, ((X - x) / life) * 0.98, (Y - y) / life, ((Z - z) / life) * 0.98, life, 0.03 + 0.06 * h(4) ** 2, 0.02, 0, 0.55 + 0.35 * h(5), 0.5, 0.2);
      }
    // Where the sword has been, motes and glints hang in the air: dense behind a blow, few behind its flight.
    if (f > 8 && f < 178 + LATE) {
      const swift = BLOWS.some((b) => f >= b.cut - 2 && f < b.cut + b.takes + 5);
      for (let n = 0; n < (this.reduced ? 3 : swift ? 22 : 5); n++) {
        const h = (k: number) => hash(this.seed * 3 + f * 5.1 + n * 3.7 + k), k = h(0);
        this.pose(f - k, this.q2, this.d2); this.p.copy(this.q2).addScaledVector(this.d2, LONG * (0.3 + 0.7 * h(1) ** 0.6));
        this.sparks.emit(this.clock - 0.016 * k, this.p.x + 0.3 * (h(2) - 0.5), Math.max(0.2, this.p.y + 0.3 * (h(3) - 0.5)), this.p.z + 0.3 * (h(4) - 0.5), 1.6 * (h(5) - 0.5), 0.9 * (h(6) - 0.5), 1.6 * (h(7) - 0.5), 0.35 + 0.6 * h(8), 0.035 + 0.07 * h(9) ** 2, 0.6, 1.8, 0.62 + 0.35 * h(10), 0.9, 0.3);
      }
    }
    // Foes in the air trail fire.
    for (const [i, foe] of this.thrown) {
      const end = foe.at * 60 + 34, t = this.reduced ? 0 : clamp((this.clock - foe.at) / .58), slide = (1-(1-t)**2) * 3.4 / FLAME_DECREE_SCALE;
      if (f > end) { this.thrown.delete(i); continue; }
      const h = (k: number) => hash(f * 3.3 + i * 7.7 + k);
      // Dense and short right behind the body, thinning out as it slows; every spark another size.
      const left = (end - f) / 34;
      for (let n = 0; n < 3; n++) if (h(n + 20) < left * 1.2) this.sparks.emit(this.clock, foe.x + foe.dx * slide + 0.3 * (h(n) - 0.5), 0.3 + 8.8*t*(1-t)/FLAME_DECREE_SCALE + 0.4 * h(n + 2), foe.z + foe.dz * slide + 0.3 * (h(n + 4) - 0.5), 3 * (h(n + 6) - 0.5), 0.8 + 2.4 * h(n + 8), 3 * (h(n + 10) - 0.5), 0.12 + 0.3 * h(n + 12) ** 2, 0.02 + 0.06 * h(n + 14) ** 3, 0.8, 3, 0.5 + 0.3 * h(n + 16), 1.2, 0.5);
    }
    // Embers off what burns, slow and few; more off the ends of the strokes, where the brush ran dry.
    if (f > BLOWS[0].fire && f < LEFT[3][0])
      for (let n = 0; n < (this.reduced ? 2 : 5); n++) {
        const h = (k: number) => hash(this.seed + f * 3.7 + n * 9.1 + k), i = Math.floor(4 * h(0)), u = strokes[i]!.long * (1 - h(1) ** 1.5), k = onStroke(i, u);
        if (writtenTo(i, f) < u || f > LEFT[i]![0]) continue;
        this.sparks.emit(this.clock, k.x + 2 * k.w * (h(2) - 0.5), 0.6 + h(3), k.z + 2 * k.w * (h(4) - 0.5), 1.2 * (h(5) - 0.4), 1.4 + 3.4 * h(6), 1.2 * (h(7) - 0.6), 1 + 1.4 * h(8), 0.025 + 0.055 * h(9) ** 2, 0.2, -0.3, 0.5 + 0.3 * h(10), 1.7, 0.12);
      }
    // A few flakes close to the eye, for depth.
    if (Math.floor(f) % 5 === 0 && f < END - 130) {
      const h = (k: number) => hash(this.seed * 7 + Math.floor(f) * 1.37 + k), y = 24 + 9 * h(0), e = this.host.camera.position, k = (e.y - y) / e.y, px = 200 + 1520 * h(1), py = 80 + 900 * h(2), x = (px / 960 - 1) * 22, z = -18 + 27 * (py / 1000);
      this.sparks.emit(this.clock, e.x + (x - e.x) * k, y, e.z + (z - e.z) * k, 0.7 * (h(3) - 0.3), 0.3 + 0.7 * h(4), 0.5 * (h(5) - 0.5), 1.8 + 1.2 * h(6), 0.05 + 0.09 * h(7) ** 2, 0.1, -0.05, 0.36 + 0.14 * h(8), 0.8, 0.3);
    }
  }
  private steel(f: number) {
    const { sword, hilt, tip, dir, p, q, host, flares } = this, u = sword.material.uniforms, gone = ease((f - 180 - LATE) / 12);
    this.pose(f, hilt, dir);
    p.copy(tip); tip.copy(hilt).addScaledVector(dir, LONG); p.sub(tip); if (f < 2) p.set(0, 0, 0);
    q.copy(hilt).addScaledVector(dir, LONG / 2);
    // Hanging it stands turned away from the eye and rocks a little; in a blow its edge goes ahead.
    let roll = 0.72 + 0.16 * Math.sin(f / 23), lead = 1;
    BLOWS.forEach((b) => {
      const w = ease((f - b.cut + 9) / 9) * (1 - ease((f - b.cut - b.takes - 2) / 14));
      if (w <= 0) return;
      const at = Math.min(b.cut + b.takes - 0.6, Math.max(b.cut + 0.6, f));
      this.pose(at + 0.5, this.q2, this.d2); this.p2.copy(this.q2).addScaledVector(this.d2, LONG * 0.7);
      this.pose(at - 0.5, this.q2, this.d2); this.p2.sub(this.q2).addScaledVector(this.d2, -LONG * 0.7).normalize();
      const [turned, first] = edgeOn(q, dir, this.p2, host.camera.position);
      roll += (Math.max(-0.95, Math.min(0.95, Math.abs(turned) < 0.42 ? 0.42 * (turned < 0 ? -1 : 1) : turned)) - roll) * w; lead += (first - lead) * w;
    });
    this.lead.value = lead;
    layTurned(sword, q, dir, LONG, host.camera.position, roll, 1.9);
    sword.visible = f > 3 && gone < 1;
    const hot = ease((f - 4) / 46), blow = BLOWS.findIndex((b) => f >= b.cut - 1.5 && f <= b.cut + b.takes + 1.5), flash = f > WRITTEN ? Math.exp(-(((f - 168 - LATE) / 5) ** 2)) : 0;
    u.uBody!.value = 6;
    u.uFill!.value = hot;
    u.uVein!.value = 0.1 + 0.25 * hot;
    u.uHot!.value = 0.02 + 0.06 * hot + 0.16 * flash;
    u.uMelt!.value = blow >= 0 ? 0.25 : 0;
    // The edge turns white from the guard to the point while it is drawn back, and stays so until all is cut.
    this.edge.value.set(1.15 * ease((f - 14) / 20) * (1 - 0.72 * ease((f - WRITTEN) / 24)) + 1.1 * flash, 1.3 * clamp((f - 16) / 40));
    u.uGlow!.value = 0.9 + 0.1 * hot;
    u.uReal!.value = 1;
    u.uCool!.value = 0;
    u.uErode!.value = gone;
    u.uSeed!.value = 1.7;
    // The blur of the steel, from where it was drawn back until it has swung through.
    const B = BLOWS.find((b) => f >= b.cut && f <= b.cut + b.takes + 3);
    if (B) this.sweep.show(Math.max(B.cut - 1, f - 1.7), f, (this.reduced ? 0.4 : 1) * (f > B.cut + B.takes ? 0.45 : 1), this.seed * 0.31 + B.cut * 0.17, this.poses);
    else this.sweep.mesh.visible = false;
    // Its flames stream off against the way it goes; hanging, they climb the blade.
    const v = p.length(); this.rush.lerp(q.copy(p).multiplyScalar(v > 1e-3 ? Math.min(4.2, 0.5 + 1.6 * v) / v : 0).addScaledVector(UP, 0.9), 0.45);
    this.fire.blade(tip, q.copy(dir).negate(), LONG * 0.62, this.rush, sword.visible ? 0.95 * ease((f - 12) / 34) * (1 - gone) : 0);
    if (!sword.visible) return;
    this.sheath.set(q.copy(tip).addScaledVector(dir, 0.3), p.copy(tip).addScaledVector(dir, -LONG * 0.74), 0.7, (0.42 + 0.35 * ease((f - 44) / 14) * (f < WRITTEN ? 1 : 0.3) + 0.6 * flash) * hot * (1 - gone), 0.2, 0, 3, 0, 0);
    // One glint runs up the edge as it is drawn back, and once more when all is cut.
    for (const [from, n] of [[50, 13], [162 + LATE, 13]] as const) {
      const k = (f - from) / n;
      if (k > 0 && k < 1) { p.copy(tip).addScaledVector(dir, -LONG * 0.74 * (1 - k)); flares.add(3, p, 3.6 * Math.sin(Math.PI * k) ** 0.6, 0.95, 1, 0.3); flares.add(0, p, 2.4, 0.6 * Math.sin(Math.PI * k)); }
    }
    flares.add(0, p.copy(tip).addScaledVector(dir, -1), 2 + (blow >= 0 ? 2 : 0), 0.25 * hot * (1 - gone));
  }
  update(dt: number) {
    if (!this.active) return;
    if (dt <= 0 && this.previous >= 0) return;
    this.clock += dt;
    const f = this.clock * 60 + 1e-6;
    if (f >= END) { this.clear(); return; }
    const t = f / 60, { frame, flares, host, hero, p, q, burn } = this, uniforms = frame.pass.material.uniforms;
    this.host.caster(hero);
    // The blade follows the shoulder. Only the strokes stay on the ground where cast.
    if (this.pivot.x !== hero.x || this.pivot.z !== hero.z + 2.2) {
      this.pivot.set(hero.x, 5.6, hero.z + 2.2);
      this.keys = swordKeys(this.pivot);
    }
    this.T.time.value = t;
    p.copy(hero).setY(1.2).project(host.camera);
    (uniforms.uHero!.value as THREE.Vector3).set(0.5 + p.x * 0.5, 0.5 + p.y * 0.5, 0.045);
    frame.still();
    this.fire.hide();
    flares.begin();
    this.shock.hide();
    this.sheath.hide();
    this.slashes.show(f, this.seed);
    (uniforms.uWave!.value as THREE.Vector4).w = 0;
    this.events(f);
    this.fire.set(f, t, this.seed, hero);
    this.steel(f);
    const down = sunk(f), day = ease((f - 356 - LATE - STAY) / 74), whole = ease((f - 436 - LATE - STAY) / 54), blow = f < BLAST ? 0 : Math.exp(-(f - BLAST) / 30);
    // How brightly each stroke lights the court: as it is written, sunk, broken open, dying.
    const lit = [0, 1, 2, 3].map((i) => {
      const w = writtenTo(i, f), b = burstTo(i, f);
      if (w < 0) return 0;
      return ([0.85, 0.7, 1, 1.1][i]! * (1 - 0.62 * down) + 0.42 * surges(i, f) + (b > 0 ? 2.4 * WEIGHT[i]! * ease(b / 6) * (0.16 + 0.84 * stands(i, f)) : 0)) * (0.94 + 0.06 * Math.sin(t * 9 + i * 2)) * fade(f, LEFT[i]![0] - 40, 40 + LEFT[i]![1]);
    });
    burn.fromArray(lit);
    const warm = (0.9 + 0.22 * ease((f - BREAKS + 10) / 10)) * fade(f, BLAST + 24 + STAY, 146);
    this.snow.set(Math.max(0, t - BLAST / 60 - 0.1), ease((f - BLAST - 14) / 40) * fade(f, 438 + LATE + STAY, 44), fade(f, LEFT[1][0], 90));
    this.court.update(f, down, warm, burn, outAt(f), whole, day, hero);
    this.splashes.flies(t, f > FROM[0]! && f < WRITTEN + 40, 0.92 - 0.42 * ease((f - BLOWS.reduce((m, b) => (f >= b.cut ? b.cut : m), 0) - 5) / 16));
    this.melt.flies(t, f > BREAKS && f < 410 + LATE + STAY, 1.0 - 0.4 * ease((f - BLAST) / 40));
    // Light on foes, plants and the hero: off the sword while it is drawn, along every cut as the blade of light goes through, then from both legs of the character and its head.
    const [a, b, c] = this.lights as [ReturnType<Host["lamp"]>, ReturnType<Host["lamp"]>, ReturnType<Host["lamp"]>], n = BLOWS.reduce((m, x, i) => (f >= x.cut ? i : m), -1), B = BLOWS[Math.max(0, n)]!, struck = n < 0 ? 0 : B.force * Math.exp(-Math.max(0, f - B.cut - B.takes - 1) / 7) * fade(f, WRITTEN + 8, 16);
    if (struck > 0.03) [a, b, c].forEach((l, j) => {
      const u = strokes[n]!.long * [0.18, 0.52, 0.86][j]!, k = onStroke(n, u);
      l.position.set(k.x, 4.2, k.z); l.intensity = 210 * struck * ease((cutTo(n, f) - u + 6) / 6) + 40 * lit[n]!;
    });
    else {
      if (f < WRITTEN + 30) { a.position.copy(this.tip).addScaledVector(this.dir, -LONG * 0.35); a.position.y = Math.max(2.5, a.position.y - 3); a.intensity = 190 * ease((f - 8) / 44) * fade(f, WRITTEN, 28) + 50 * lit[2]! * ease((f - WRITTEN) / 28); if (f > WRITTEN) a.position.lerp(p.set(0.4, 3.4, -9), ease((f - WRITTEN) / 28)); }
      else { a.position.set(0.4, 3.4, -9); a.intensity = 50 * lit[2]!; }
      b.position.set(-6.4, 2.8, 2.6); b.intensity = 32 * lit[2]!;
      c.position.set(8.2, 2.8, 1.2); c.intensity = 40 * lit[3]!;
    }
    [0, 1, 2, 3].forEach((i) => {
      const w = Math.min(cutTo(i, f), strokes[i]!.long);
      if (w <= 0) return;
      const s = onStroke(i, Math.min(w, strokes[i]!.long * 0.12)), sx = s.x, sz = s.z, e = onStroke(i, w), blade = BLOWS[i]!.force * Math.exp(-Math.max(0, f - TOP(i)) / 6);
      frame.lamp(i, p.set(sx, 0.8, sz), q.set(e.x, 0.8, e.z), 3 + 2 * blade, 0.7 * lit[i]! + 2.4 * blade);
    });
    if (f < FROM[0]!) { host.hand(this.hand); flares.add(0, this.hand, 0.9, 0.3 * ease(f / 16)); }
    decreeRim(host.scene).value.setHex(0xff4c0a).multiplyScalar(.3 * fade(f, 340 + LATE + STAY, 70));
    if (f >= BREAKS && f < BLAST + 40) frame.jolt(t, (this.reduced ? 5 : 15) * (f < BLAST ? 0.6 : fade(f, BLAST + 4, 34)));
    // The last blow strikes the whole court: a low ring of pressure off its deepest place.
    const heavy = (f - BLOWS[3].cut - 9) / 60, deep = onStroke(3, strokes[3]!.long * 0.62);
    if (heavy > 0 && heavy < 0.3) this.shock.set(p.set(deep.x, 0.2, deep.z), UP, { r: 2 + 15 * (1 - (1 - clamp(heavy / 0.3)) ** 2.2), l: 1.0 + 2 * heavy, bow: 1.1, tear: ease(heavy / 0.32), gain: 0.10 * fade(heavy, 0.06, 0.22), heat: 0.7, shell: 2, bend: this.reduced ? 0 : 0.010, seed: this.seed + 5, wild: 4 });
    if (f > BLAST && f < BLAST + 34) {
      const e = (f - BLAST) / 60;
      this.shock.set(p.set(0.5, 0.2, -4), UP, { r: 4 + 26 * (1 - (1 - clamp(e / 0.55)) ** 2.4), l: 1.4 + 2 * e, bow: 1.2, tear: ease(e / 0.6), gain: 0.1 * fade(e, 0.1, 0.4), heat: 0.7, shell: 2.4, bend: this.reduced ? 0 : 0.012, seed: this.seed + 2, wild: 4 });
    }
    // The air: dark and warm, thicker once the strokes break.
    const open = f < BREAKS ? 0 : ease((f - BREAKS) / 24);
    this.tint.body.setRGB(0.034 + 0.08 * open, 0.010 + 0.010 * open, 0.008);
    this.tint.dark.setRGB(0.005, 0.004, 0.005);
    this.air.set(t, (0.26 * ease(f / 80) + 0.3 * open) * (1 - day) * (this.reduced ? 0.5 : 1), 0.12 + 0.35 * open * blow, p.set(0, 2.5, -4), host.camera, f < BLAST ? 0 : 1.2 * (1 - blow), 0.4 * blow, this.seed);
    const dark = (0.88 * ease(f / 50) + 0.05 * ease((f - WRITTEN) / 10) - 0.10 * open * fade(f, BLAST + 10, 40)) * (1 - day);
    host.dim(1 - dark);
    uniforms.uCast!.value = 0.94 * ease(t / 0.9) * (1 - day);
    uniforms.uDim!.value = 1 - 0.92 * dark;
    for (const d of [this.stones, this.slabs]) {
      d.u.uGlare!.value = 0.25 + 1.1 * (f < BREAKS ? 0.75 : fade(f, BLAST + 6, 40));
      d.u.uChar!.value = 0.15 + 0.3 * ease((f - BLAST) / 40);
      d.show(hero, 0.5, ease((f - 430 - LATE - STAY) / 50), p.set(0, 0, -4), 1, 0);
    }
    this.soft.frame();
    flares.end();
    this.sparks.flush();
    this.previous = f;
  }
}

