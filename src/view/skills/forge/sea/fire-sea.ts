// Source: captures/tu-tien/fire-sea-r10/r10-src/fire-sea.ts sha256 5d56a03fe17f @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
import * as THREE from "three";
import { gameImages } from "../../../game-assets";
import { END as ENDS, HIT as HITS, HUSH as HUSHES, RELEASE as RELEASES, SHUT as SHUTS, SWELLS as BEAT_AT, tickOf } from "../../../../content/data/fire-sea-clock";
import type { LabHost } from "../lab/host";
import { inkForLow } from "../low-ink";
import { FireField } from "./fire-sea-field";
import { volumeNoise } from "../../volume-noise";
import { FireSpill } from "./fire-sea-spill";
import { FireStorm, FOOT, front, SPREAD, spread, swell, WALL } from "./fire-sea-storm";
import { BREAK, Melt, slabShape, WELLS } from "./fire-sea-melt";
import { chipped, Debris, type Mineral } from "../meteor/meteor-fall-stone";
import { ElementAir } from "../meteor/element-air";
import { SoftFire } from "./fire-sea-soft";
import { FireSun, type Blaze } from "./fire-sea-sun";
import { FireCourt, type Beats } from "./fire-sea-court";
import { beat, clamp, hash, TAU, UP, bindTone, ease, fade, framePass, tone } from "../light-skill-kit";
import { Flares, ShockFront, Sparks, buildNoise } from "../sword-guard-v17-kit";

/** One event: a sun is fed by the court's own fire and climbs a step with every pull, is pressed, falls out of the height and bursts; its fire rolls out
 * over the rim and is gone. Where it went into the ground the melt stirs: its light spreads outwards under the shut crust, the crust swells and breaks
 * out once, as melt, which rains down, runs over the lip and cools where it lies. What is thrown out never comes back (rule 15).
 * Ticks. Three swells, a held breath at the top, a fall of seven ticks; what follows is timed in seconds after the blow (fire-sea-storm.ts).
 * In the game (25/12/2026): the ticks are the law's (content/data/fire-sea-clock.ts); it hurts, pushes and kills nobody and makes no sound, those are the rules'; foes that
 * stand in the fire are only drawn black, and to ash if they die there (../local-court.ts `char`); the ground is the game's endless field (fire-sea-court.ts). */
const SWELLS = BEAT_AT.map(tickOf) as [number, number, number],
  HUSH = tickOf(HUSHES),
  RELEASE = tickOf(RELEASES),
  HIT = tickOf(HITS),
  END = tickOf(ENDS);
/** Each beat bursts out this far over the court (m) and dies there; the fire it wakes in the court is what is drawn in. */
const BEATS: Beats = { at: [SWELLS[0] / 60, SWELLS[1] / 60, SWELLS[2] / 60], reach: [6.4, 9.6, 13.4] };
/** Seconds after the blow: the rim begins to shut. */
const SHUT = SHUTS - HITS;
/** Metres from the heart of the grown sun to its crust. Its middle: where it is born, how far each pull lifts it, how far the last breath does (m). */
const SUN = 3.95,
  LOW = 2.5,
  LIFT = [2.0, 2.1, 2.2] as const,
  LAST = 1.7,
  TOP = LOW + LIFT[0] + LIFT[1] + LIFT[2] + LAST;
/** What stands higher over its place than this (m) left the picture of the film; how high up in the picture that is there (−1…1); from its middle to the top of the grown sun (m). */
const ROOF = 17.2,
  EDGE = 0.86,
  CREST = 3.2;
/** How high its middle is at tick f of the gathering. `share`: 1 as in the film; less where the picture has no room for it. */
const climb = (f: number, share: number) => {
  let y = LOW - 1.1 * (1 - ease(f / 26));
  LIFT.forEach((m, k) => {
    const e = f / 60 - BEATS.at[k]! - 0.2;
    if (e > 0) y += m * share * (1 - Math.exp(-e * 7.5) * Math.cos(e * 7));
  });
  return y + LAST * share * ease((f - HUSH - 2) / 17);
};
/** The owner passed one film of it: every cast is thrown as that one was. */
const FILM = 37;
/** Shares of the fall, one a frame: slow off the top, faster and faster into the ground. */
const DROP = [0, 0.03, 0.11, 0.24, 0.41, 0.61, 0.81, 1] as const;
/** On High the frame's pass takes the colour out of all that is not fire (sword-guard-v17-kit.ts `own`); on Low nothing does, and smoke and stone would be blue. The same measure, written into the parts themselves. */
function ashenOnLow(tree: THREE.Object3D, low: { value: number }) {
  tree.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (!(m instanceof THREE.ShaderMaterial) || m.blending === THREE.AdditiveBlending || m.uniforms.uLow) return;
    const last = m.fragmentShader.lastIndexOf("}");
    m.uniforms.uLow = low;
    m.fragmentShader =
      "uniform float uLow;\n" +
      m.fragmentShader.slice(0, last) +
      ` if (uLow > 0.) { vec3 c8 = gl_FragColor.rgb; float p8 = max(c8.r, max(c8.g, c8.b)), s8 = .72 * (1. - max(smoothstep(.75, 1.3, p8), smoothstep(.02, .09, c8.r - 1.25 * max(c8.g, c8.b))));
        gl_FragColor.rgb = mix(c8, vec3(dot(c8, vec3(.2126, .7152, .0722))), .84 * s8) * (1. - .56 * s8 * smoothstep(.02, .12, p8)); } }`;
  });
}
/** `low`: the page is drawn straight to the canvas now, without the post chain. */
export type SeaHost = LabHost & { low(): boolean };
export class FireSea {
  readonly group = new THREE.Group();
  private readonly T = tone(
    [
      [0.03, 0.002, 0.002],
      [0.5, 0.022, 0.001],
      [1.25, 0.16, 0.003],
      [1.9, 0.78, 0.02],
      [3.6, 2.5, 0.7],
    ],
    [],
    [1, 0.3, 0.05],
    { value: buildNoise() },
  );
  private readonly soft: SoftFire;
  private readonly storm: FireStorm;
  private readonly rock: Mineral = { value: null };
  /** Broken stone and the slabs that fly past the eye, each with its smoke. */
  private readonly stones: Debris;
  private readonly slabs: Debris;
  /** Whole plates of the court, torn off when the melt breaks out. */
  private readonly plates: Debris;
  private readonly melt: Melt;
  /** What runs over the lip of the hole. */
  private readonly spill: FireSpill;
  private readonly frame;
  private readonly at = new THREE.Vector3();
  /** Where he stood when he cast it: the court breaks, and the melt falls, round that place. */
  private readonly hero = new THREE.Vector3();
  /** Where he is now. */
  private readonly man = new THREE.Vector3();
  private seed = 0;
  /** Seconds since the cast: the law's. */
  clock = 0;
  private readonly hub = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  /** Under the coal sun, close beside the hero: the fire creeps in to here. */
  private readonly foot = new THREE.Vector3();
  private readonly hand = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly field: FireField;
  private readonly flares = new Flares(this.group);
  private readonly sparks = new Sparks(this.group);
  private readonly sun;
  private readonly court;
  private readonly show: Blaze = { R: 0, tall: 0, crown: 0, river: 0, inner: 16, wallAt: 0, wallHigh: 0, melt: 0, heat: 0, white: 0, soot: 0 };
  /** Real light on foes, trees and stones: the shared court's lamp takes it over at the end of every update. */
  private readonly light = { position: new THREE.Vector3(), intensity: 0 };
  private late = 0;
  /** 0 on High; on Low the exposure in force. */
  private readonly low = { value: 0 };
  private exposure = () => 1;
  /** How high the picture reaches over its place (m), and the share of the film's climb that fits under it. */
  private roof = ROOF;
  private share = 1;
  private readonly shock;
  readonly loaded;
  private readonly air: ElementAir;
  private readonly tint = { body: new THREE.Color(), dark: new THREE.Color() };
  private previous = -1;
  ready = false;
  error: string | null = null;
  active = false;
  constructor(
    parent: THREE.Object3D,
    readonly host: SeaHost,
    base: string,
    private readonly reduced: boolean,
  ) {
    const g = this.group;
    g.name = "fire-sea";
    g.visible = false;
    parent.add(g);
    this.soft = new SoftFire(g, host.eye, 8);
    this.storm = new FireStorm(this.soft.scene);
    this.melt = new Melt(g);
    this.spill = new FireSpill(g);
    const kit = { tone: this.T, vol: { value: volumeNoise() } };
    this.stones = new Debris(g, kit, this.rock);
    this.slabs = new Debris(g, kit, this.rock, chipped(57, 7, 15, 0, 0.13));
    this.plates = new Debris(g, kit, this.rock, slabShape(5));
    this.frame = framePass(host.camera, this.T);
    host.mountPass(this.frame.pass);
    this.frame.pass.material.uniforms.uCap!.value = 2.5;
    this.frame.pass.material.uniforms.uNoise = this.T.grain;
    // The set goes grey while the skill plays; deep red flame must not go with it.
    const own = "smoothstep(.75, 1.3, peak);",
      look = this.frame.pass.material;
    if (!look.fragmentShader.includes(own)) throw Error("fire-sea: the refraction shader moved");
    look.fragmentShader = look.fragmentShader.replace(
      own,
      "max(smoothstep(.75, 1.3, peak), smoothstep(.02, .09, c.r - 1.25 * max(c.g, c.b)));",
    );
    // The rays of the fire are cast on a fine grain; its near neighbours are averaged here, edges kept, so no dots are left to see.
    const plain = "else c = texture2D(tDiffuse, vUv).rgb;";
    if (!look.fragmentShader.includes(plain)) throw Error("fire-sea: the refraction shader moved");
    look.fragmentShader = look.fragmentShader.replace(
      plain,
      plain +
        `
          if (uBlur <= .0005 && c.r > .035 && c.r > 1.3 * c.b) {
            vec3 sum = c; float all = 1.;
            for (int i = 0; i < 5; i++) {
              float a = float(i) * 1.256637 + .3; // five neighbours, each already the mean of four pixels
              vec3 q = texture2D(tDiffuse, vUv + w + uTexel * 1.5 * vec2(cos(a), sin(a))).rgb;
              float k = exp(-2.6 * abs(q.r - c.r) / (c.r + .16) - 2. * abs(q.g - c.g) / (c.g + .16)); sum += q * k; all += k;
            }
            c = sum / all;
          }`,
    );
    this.air = new ElementAir(look, "fire", this.T.grain);
    // Meteor Fall's air, with this fire's own heat and finer embers.
    (look.uniforms.uAirHot!.value as THREE.Vector3).set(1.55, 0.4, 0.04);
    (look.uniforms.uAirHow!.value as THREE.Vector4).x = 0.62;
    for (const [was, is] of [["13., t, .10, drift", "15., t, .062, drift"], ["22., t, .12, drift", "27., t, .085, drift"]] as const) {
      if (!look.fragmentShader.includes(was)) throw Error("fire-sea: the specks of the air moved");
      look.fragmentShader = look.fragmentShader.replace(was, is);
    }
    // Its colours move with the skill: red while it gathers, cold after the blow.
    this.tint.body = look.uniforms.uAirBody!.value = new THREE.Color();
    this.tint.dark = look.uniforms.uAirDark!.value = new THREE.Color();
    const warp = this.frame.pass.scene;
    this.shock = new ShockFront(g, warp);
    this.sun = new FireSun(g, warp, this.soft.scene, host.camera, reduced);
    this.court = new FireCourt(g, host.herd, host.court, BEATS, reduced);
    this.field = new FireField(host.camera);
    const mineral = gameImages.loadAsync(base + "../../third-party/ambientcg/Rock030/Rock030_2K-JPG_Color.jpg").then((m) => {
      m.wrapS = m.wrapT = THREE.RepeatWrapping;
      m.colorSpace = THREE.SRGBColorSpace;
      m.anisotropy = 4;
      host.upload(m);
      this.rock.value = m;
    });
    this.loaded = Promise.all([mineral, this.field.load(g, base, host.upload), this.sun.load(base.replace(/vfx\/$/, "models/stress-props/"), host.upload), this.court.load()])
      .then(() => {
        bindTone(this.T, [g, warp]);
        this.ready = true;
      })
      .catch((e) => {
        this.error = String(e);
        console.error("[fire-sea]", e);
      });
  }
  /** What is marched into its own picture. */
  get apart(): THREE.Object3D {
    return this.soft.scene;
  }
  /** Links and draws the fire's own picture once, and draws it from now on just before the page. */
  prepareWater(renderer: THREE.WebGLRenderer) {
    // On Low its parts end with the page's own tone, as on High the post chain does for them (../low-ink.ts).
    this.exposure = () => renderer.toneMappingExposure;
    this.low.value = this.host.low() ? this.exposure() : 0;
    ashenOnLow(this.group, this.low);
    inkForLow(this.group, this.low);
    this.soft.hook(this.host.scene);
    this.soft.warm(renderer);
  }
  dispose() {
    this.storm.volume?.dispose();
    this.sun.volume?.dispose();
    this.soft.dispose();
  }
  clear() {
    this.active = this.group.visible = this.frame.pass.enabled = false;
    this.air.off();
    this.light.intensity = 0;
    this.court.stop();
    this.stones.clear();
    this.slabs.clear();
    this.plates.clear();
    this.previous = -1;
    this.sparks.clear();
    this.frame.still();
    this.soft.idle();
    this.host.dim(1);
    this.clock = 0;
  }
  cast() {
    if (!this.ready) return;
    this.clear();
    this.low.value = this.host.low() ? this.exposure() : 0;
    const seed = (this.seed = FILM);
    this.hero.set(0, 0, 0);
    // The middle of the picture: sun, whirl, throw and blast share one centre.
    this.at.copy(this.hero);
    this.at.z -= 6.5;
    this.room();
    this.from.copy(this.at).setY(LOW + (TOP - LOW) * this.share);
    this.foot.copy(this.from).setY(0);
    this.court.start(this.foot, this.hero);
    this.melt.plan(seed, this.storm.foot, new THREE.Vector2(this.hero.x - this.at.x, this.hero.z - this.at.z), this.reduced);
    this.court.vent(this.storm.foot.x, this.storm.foot.y, BREAK, FOOT.tear, [...this.melt.lands].sort((a, b) => b.size - a.size));
    this.active = this.group.visible = this.frame.pass.enabled = true;
    this.update(0);
  }
  /** The whole sun stays in the picture wherever he casts it: far up the field, or with the eye drawn near, it climbs less high. */
  private room() {
    const { camera } = this.host;
    let lo = 0,
      hi = ROOF;
    const over = (y: number) => this.p.copy(this.at).setY(y).project(camera).y > EDGE;
    if (over(hi)) for (let i = 0; i < 12; i++) if (over((lo + hi) / 2)) hi = (lo + hi) / 2; else lo = (lo + hi) / 2;
    this.roof = hi;
    this.share = clamp((hi - CREST - LOW) / (TOP - LOW));
  }
  /** `jets`: thrown in that many uneven sprays instead of all round; `up`: how much of it goes skywards; `spread`: seconds over which it leaves. */
  private particles(f: number, count: number, radius: number, power: number, life: number, at: THREE.Vector3, fall: number, jets = 0, up = 0.61, spread = 0, heat = 0.72, stretch = 0.56) {
    const { sparks, seed } = this;
    for (let i = 0; i < (this.reduced ? count / 2 : count); i++) {
      const k = seed + f * 97 + i * 7,
        a = jets ? hash(seed + f + (i % jets) * 3.3) * TAU + (hash(k) - 0.5) * (0.24 + 0.5 * hash(i % jets)) : hash(k) * TAU,
        u = hash(k + 1),
        v = hash(k + 2),
        w = hash(k + 3);
      const d = radius * Math.sqrt(v),
        speed = power * (0.14 + 0.86 * v),
        x = Math.sin(a),
        z = Math.cos(a);
      sparks.emit(
        (f + this.late) / 60 + spread * hash(k + 5) ** 1.6,
        at.x + x * d,
        at.y + 0.2 + hash(k + 4),
        at.z + z * d,
        x * speed,
        (0.12 + u) * power * up + 1.8,
        z * speed,
        life * (0.54 + 0.46 * w),
        0.024 + 0.063 * u * u,
        1.35 + v,
        fall,
        heat + 0.4 * w,
        2.7,
        stretch,
      );
    }
  }
  private events(f: number) {
    const { at, previous } = this;
    const cross = (n: number) => previous < n && f >= n;
    for (let i = 0; i < 3; i++) {
      const n = SWELLS[i]!;
      if (cross(n)) {
        // Out: a ring of fire, stone breaking, sparks thrown over the court and past the lens.
        this.late = 0;
        this.particles(n, 90 + 60 * i, 1.5 + i * 0.7, 11 + 6 * i, 0.95, this.hub, 9, 9 + 2 * i, 0.2, 0.08, 0.5);
        this.past(n, this.reduced ? 0 : 9 + 8 * i);
        this.court.strike(i);
      }
    }
    if (cross(RELEASE)) this.late = 0;
    const after = (s: number) => cross(HIT + s * 60),
      many = this.reduced ? 0.5 : 1;
    if (after(0)) {
      this.court.blast(at, 15, 0.85, 62);
      this.particles(HIT, 260 * many, 3, 46, 1.3, at, 21, 15, 0.7, 0.05);
      const born = HIT / 60;
      // The court itself flies: broken stone low and far, a few whole slabs past the eye.
      this.fling(at.x, at.z, born, 90, 9, [9, 30], [3, 14], [0.1, 0.6], TAU / 2, false);
      this.fling(at.x, at.z, born, 12, 8, [26, 38], [12, 20], [0.55, 1.2], 1.1, true);
      this.fling(at.x, at.z, born, 20, 7, [13, 25], [5, 13], [0.35, 0.85], TAU / 2, true);
    }
    if (after(WALL[0])) {
      this.particles(HIT + WALL[0] * 60, 240 * many, 5, 24, 1.5, at, 11, 17, 0.55, 0.3);
    }
    const foot = this.storm.foot,
      mouth = this.p.set(at.x + foot.x, 0.2, at.z + foot.y);
    if (after(BREAK)) {
      this.court.blast(mouth, 15, 0.7, 40);
      const n = HIT + BREAK * 60,
        born = n / 60;
      this.particles(n + 1, 190 * many, 2.4, 13, 1.7, mouth, 15, 0, 2.1, 0.4, 0.72, 0.2);
      this.particles(n + 1, 200 * many, 3, 25, 1.1, mouth, 17, 13, 0.4, 0.12, 0.7, 0.3);
      this.fling(mouth.x, mouth.z, born, 15, 4.4, [4, 11], [11, 21], [0.75, 1.6], TAU / 2, true, this.plates);
      this.fling(mouth.x, mouth.z, born, 5, 4, [24, 32], [15, 21], [0.9, 1.5], 0.9, true, this.plates);
      this.fling(mouth.x, mouth.z, born, 70, 4.4, [3, 17], [7, 20], [0.1, 0.7], TAU / 2, false);
    }
    // Every heavy drop strikes where it was going to: a flash, a handful of sparks.
    for (const d of this.melt.lands) {
      if (!after(d.t)) continue;
      this.p.set(at.x + d.x, 0.15, at.z + d.z);
      this.particles(HIT + d.t * 60, Math.round((9 + 22 * d.size) * many), 0.2, 6 + 9 * d.size, 0.6, this.p, 17, 0, 0.9, 0.04, 0.26, 0.2);
    }
    for (const [late, force] of WELLS)
      if (after(BREAK + late)) {
        this.particles(HIT + (BREAK + late) * 60, 70 * many * force, 2.4, 11 * force ** 0.5, 0.9, mouth, 15, 0, 0.95, 0.12, 0.42, 0.25);
      }
    for (let n = Math.floor(previous) + 1; n <= f; n++) {
      this.late = 0;
      // Embers climb from the court into the sun, the thrown sun sheds its own.
      if (n > 6 && n < HUSH - 12) this.draw(n);
      if (n > RELEASE && n < HIT) this.particles(n, 34, 2.4, 4, 0.7, this.hub, -3, 0, 1.5, 0, 0.5);
      const s = (n - HIT) / 60;
      // Embers off the burning cracks; they are pressed out of the joints the glow has reached; the last ones and the ash all drift one way.
      if (s > 0.5 && s < SPREAD[1]) this.particles(n, 5, 13, 3, 1.1, at, -0.7, 0, 0.61, 0, 0.5);
      if (s > SPREAD[0] && s < SPREAD[1]) this.pressed(n, spread(s));
      if (s > BREAK + 1.0 && s < 5.1) this.ashes(n, s < 4.4 ? 8 : 4);
      // Blocks tip over the lip of the hole and splash.
      if (s > BREAK + 1.2 && s < BREAK + 3 && n % 5 === 0) this.splash(n);
    }
    this.previous = f;
  }
  /** Broken stone thrown from a ring of `r` metres round (x, z), with its smoke; `spread`: how far round, from straight at the eye; `flat`: slabs of the
   * paving instead of lumps. What would come to rest beside the court goes on past the picture. */
  private fling(x: number, z: number, born: number, n: number, r: number, out: readonly [number, number], up: readonly [number, number], size: readonly [number, number], spread: number, flat: boolean, into = flat ? this.slabs : this.stones) {
    const { at } = this;
    for (let i = 0; i < (this.reduced ? n / 2 : n); i++) {
      const k = this.seed * 3 + born * 41 + i * 6.1 + r,
        h = (j: number) => hash(k + j * 0.83),
        w = TAU / 4 + spread * (2 * ((i * 0.618034 + 0.2 * h(0)) % 1) - 1),
        rise = up[0] + (up[1] - up[0]) * h(4),
        d = r * (0.45 + 0.55 * h(2)),
        a = x + Math.cos(w) * d,
        b = z + Math.sin(w) * d,
        far = (rise / 9.5) * 1.2; // metres of flight and roll to each metre a second
      let v = out[0] + (out[1] - out[0]) * h(1);
      const lx = a + Math.cos(w) * v * far - at.x,
        lz = b + Math.sin(w) * v * far - at.z;
      if (Math.abs(lx) > 17 || lz < -11 || lz > 10) v = Math.max(v, 36 / far);
      into.slab(a, b, born + 0.09 * h(3), [Math.cos(w) * v, rise, Math.sin(w) * v], size[0] + (size[1] - size[0]) * h(5) ** (flat ? 1.6 : 2.4), flat ? (into === this.plates ? 0.12 + 0.08 * h(6) : 0.2 + 0.16 * h(6)) : 0.5 + 0.4 * h(6), 0.55 + 0.5 * h(7), h(8), i % 2 ? 0.5 + 0.5 * h(9) : 0);
    }
  }
  /** Motes that leave the ground and are pulled into the sun. */
  private draw(n: number) {
    const { foot, from, man: hero, seed, sparks } = this;
    for (let i = 0; i < (this.reduced ? 4 : 10); i++) {
      const k = seed + n * 13 + i * 5,
        w = hash(k) * TAU,
        d = 5 + 7 * hash(k + 1),
        life = 0.6 + 0.5 * hash(k + 2),
        x = foot.x + Math.cos(w) * d,
        z = foot.z + Math.sin(w) * d;
      if (n / 60 + life > HUSH / 60 + 0.05) continue;
      sparks.emit(n / 60, x, 0.2, z, ((from.x - x) * 0.7) / life, (from.y - 2.4) / life, ((from.z - z) * 0.7) / life, life, 0.03 + 0.06 * hash(k + 3) ** 2, 0.01, 0, 0.42 + 0.3 * hash(k + 4), 1.8, 0.35);
    }
    // The hero's share, never a line: a ring of embers that turns at the feet, and loose clouds of them that rise and drift over.
    for (let i = 0; i < 6; i++) {
      const k = seed + n * 7 + i * 3.1,
        w = n * 0.075 + (i * TAU) / 6 + 0.5 * hash(k),
        r = 1.35 + 0.35 * hash(k + 1);
      sparks.emit(n / 60, hero.x + Math.cos(w) * r, 0.12 + 0.25 * hash(k + 2), hero.z + Math.sin(w) * r, -Math.sin(w) * 4.2, 0.6 + 1.3 * hash(k + 3), Math.cos(w) * 4.2, 0.4 + 0.35 * hash(k + 4), 0.035 + 0.05 * hash(k + 5), 1.2, -0.4, 0.56 + 0.3 * hash(k + 6), 0.4, 0.2);
    }
    const cloud = hash(Math.floor(n / 9) + seed) > 0.4 ? (this.reduced ? 3 : 8) : 0;
    for (let i = 0; i < cloud; i++) {
      const k = seed + n * 17 + i * 9,
        w = hash(k) * TAU,
        r = 0.5 + 1.9 * hash(k + 1),
        life = 0.9 + 0.7 * hash(k + 2),
        x = hero.x + Math.cos(w) * r,
        z = hero.z + Math.sin(w) * r;
      if (n / 60 + life > HUSH / 60 + 0.1) continue;
      sparks.emit(n / 60, x, 0.3 + hash(k + 3), z, (from.x - x + 5 * (hash(k + 4) - 0.5)) / life / 1.5, (2.2 + 3.4 * hash(k + 5)) / life, (from.z - z) / life / 1.6, life, 0.04 + 0.075 * hash(k + 6) ** 2, 0.25, -0.5, 0.5 + 0.3 * hash(k + 7), 2.6, 0.12);
    }
  }
  /** Embers pressed up out of the joints, `out` metres from the middle: a jet here, a jet there, all of them outwards. */
  private pressed(n: number, out: number) {
    const { at, seed, sparks } = this,
      foot = this.storm.foot;
    for (let i = 0; i < (this.reduced ? 7 : 18); i++) {
      const k = seed + n * 11 + i * 5.7,
        w = hash(k) * TAU,
        d = Math.max(0.8, out * (i % 3 ? 0.9 + 0.12 * hash(k + 1) : hash(k + 1)));
      sparks.emit(n / 60, at.x + foot.x + Math.cos(w) * d, 0.2, at.z + foot.y + Math.sin(w) * d * (Math.sin(w) > 0 ? 0.74 : 1), Math.cos(w) * 2.2, 3 + 6 * hash(k + 3), Math.sin(w) * 2.2, 0.35 + 0.4 * hash(k + 2), 0.035 + 0.06 * hash(k + 4) ** 2, 1, 14, 0.6 + 0.3 * hash(k + 5), 0.9, 0.3);
    }
  }
  /** Where a block has gone in. */
  private splash(n: number) {
    const { at, seed } = this,
      foot = this.storm.foot,
      w = hash(seed + n * 3.7) * TAU,
      d = FOOT.tear * (0.6 + 0.3 * hash(seed + n));
    this.p.set(at.x + foot.x + Math.cos(w) * d, 0.1, at.z + foot.y + Math.sin(w) * d * 0.85);
    this.particles(n, this.reduced ? 9 : 24, 0.7, 7, 0.75, this.p, 15, 0, 0.95, 0.05, 0.34, 0.2);
  }
  /** Embers and glowing ash off the cooling melt: up, and all of it one way. */
  private ashes(n: number, count: number) {
    const { at, seed, sparks } = this;
    for (let i = 0; i < (this.reduced ? count / 2 : count); i++) {
      const k = seed + n * 19 + i * 7.7,
        w = hash(k) * TAU,
        d = 12 * Math.sqrt(hash(k + 1));
      sparks.emit(n / 60, at.x + Math.cos(w) * d, 0.1, at.z + Math.sin(w) * d * 0.8, 1.7 + 1.1 * hash(k + 2), 1.5 + 1.8 * hash(k + 3), -0.5, 1.3 + 0.9 * hash(k + 4), 0.022 + 0.05 * hash(k + 5) ** 2, 0.15, -0.25, 0.36 + 0.24 * hash(k + 6), 1.5, 0.1);
    }
  }
  /** Scraps of fire flung at the lens: they grow, blur by and are gone. */
  private past(n: number, count: number) {
    const { hub, seed, sparks, p } = this,
      eye = this.host.camera.position;
    for (let i = 0; i < count; i++) {
      const k = seed + n * 3 + i * 7.7,
        life = 0.62 + 0.3 * hash(k);
      p.copy(eye).sub(hub).multiplyScalar(0.62 / life);
      const w = hash(k + 7) * TAU,
        r = 4.5 + 7 * hash(k + 8);
      sparks.emit(n / 60 + 0.12 * hash(k + 1), hub.x + Math.cos(w) * r, 1 + 3 * hash(k + 9), hub.z + Math.sin(w) * r, p.x + 26 * (hash(k + 2) - 0.5), p.y + 12 * (hash(k + 3) - 0.5), p.z + 20 * (hash(k + 4) - 0.5), life, 0.07 + 0.1 * hash(k + 5), 0.01, 0, 0.55 + 0.25 * hash(k + 6), 0.8, 0.12);
    }
  }
  private gather(f: number, pulse: number) {
    const { hub, foot, host, frame, flares, seed, man, show, court } = this;
    const t = f / 60,
      pull = ease((f - HUSH) / 11),
      on = 1 - pull;
    // The heart: alight at once, a size larger with each beat.
    let R = 1.7 * ease(f / 24),
      step = 0;
    show.wallAt = show.wallHigh = 0;
    for (let k = 0; k < 3; k++) {
      const e = t - BEATS.at[k]!;
      if (e <= 0) continue;
      R += [0.65, 0.75, 0.85][k]! * (1 - Math.exp(-e * 9) * Math.cos(e * 15));
      step = k + ease(e / 0.3);
      // Its ring of fire: out in 0.3 s, and there it is spent. It does not come back.
      if (e < 0.62) {
        show.wallAt = BEATS.reach[k]! * (1 - (1 - clamp(e / 0.42)) ** 2.4);
        show.wallHigh = (1.7 + 0.5 * k) * ease(e / 0.07) * fade(e, 0.2, 0.4);
      }
    }
    const k = clamp(R / SUN);
    host.hand(this.hand);
    flares.add(0, this.hand, 1 + 0.4 * pulse, (0.4 + 0.3 * pulse) * ease(f / 16));
    flares.add(1, this.hand, 0.5 + 0.25 * pulse, (0.5 + 0.5 * pulse) * ease(f / 16), 1, 3.1);
    // A step up with every pull; the last breath lifts it once more. White hot, it shivers.
    hub.y = climb(f, this.share);
    hub.x += pull * 0.06 * Math.sin(t * 97);
    hub.y += pull * 0.05 * Math.sin(t * 83 + 1);
    show.R = R * (1 - 0.27 * pull);
    // All of its tongues stay in the picture, however high it stands.
    show.tall = Math.min(2.5 + 0.5 * step + 0.9 * pulse, (this.roof - hub.y) / Math.max(1, show.R));
    show.stretch = 1;
    show.rush = 0;
    show.crown = ease((f - 4) / 20) * (0.62 + 0.13 * step + 0.12 * pulse) * on;
    show.river = ease((t - 0.6) / 0.6) * (0.72 + 0.16 * step) * on;
    show.inner = 16 - (16 - 0.7 * R) * ease((t - 0.5) / 0.75);
    show.melt = clamp(0.04 + 0.24 * step + 0.12 * pulse + 0.5 * pull);
    show.heat = 0.2 + 0.2 * step + 0.4 * pulse;
    show.white = 0.86 * pull;
    show.soot = (0.4 + 0.12 * step) * on;
    this.sun.show(hub, man, t, seed, show, flares);
    this.sun.orbit(hub, foot, R, t, BEATS.at[0] + 0.12, HUSH / 60 + 0.08, seed);
    // Its light beats over the whole court, and holds through the still beat.
    const lit = (0.3 + 0.7 * k + 0.8 * pulse + 0.07 * Math.sin(t * 13) * Math.sin(t * 7.3)) * (1 - 0.62 * pull) * ease(f / 18);
    court.update(t, hub, clamp(0.3 + 0.55 * k + 0.4 * pulse) * (1 - 0.7 * pull) * ease(f / 20), pull, 0, this.alight, this.shed);
    // The higher it stands, the wider and softer its light lies on the court.
    const high = clamp((hub.y - LOW) / (TOP - LOW));
    frame.lamp(0, this.p.copy(hub).setY(1.5), this.p, 7 + 6 * high, (6.5 - 2.5 * high) * lit);
    this.light.position.copy(hub).y = Math.max(4, hub.y);
    this.light.intensity = (330 + 330 * high) * lit;
    court.under(0, high);
    if (pulse > 0.1 && !this.reduced) frame.jolt(t, (4 + 3 * step) * pulse);
      }
  private readonly alight = (x: number, y: number, z: number, size: number, age: number, id: number) => this.field.tongue(x, y, z, size, age, id);
  /** A burning leaf or stalk, torn off and drawn into the fire. */
  private readonly shed = (x: number, y: number, z: number, id: number, leaf: boolean) => {
    const { hub, clock, sparks } = this,
      k = id * 7.3 + clock * 61,
      life = 0.55 + 0.4 * hash(k);
    if (clock + life > HUSH / 60 + 0.12) return;
    sparks.emit(clock, x + hash(k + 1) - 0.5, y, z + hash(k + 2) - 0.5, (hub.x - x) / life, (hub.y - y) / life + 1.5, (hub.z - z) / life, life, (leaf ? 0.075 : 0.05) + 0.05 * hash(k + 3), 0.01, 0, 0.42 + 0.3 * hash(k + 4), 2.6, 0.12);
  };
  /** Let go, it falls: seven frames, drawn out, its fire torn off behind it, its light rushing together under it; the slabs are pressed over before it is there. */
  private flight(f: number) {
    const { hub, frame, shock, flares, host, seed, show, court } = this;
    const t = (f - RELEASE) / 60,
      u = clamp((f - RELEASE) / (HIT - RELEASE)),
      gone = f < HIT ? 1 : fade(f, HIT, 6);
    if (f < HIT) {
      show.R = SUN * 0.73;
      show.stretch = 1 + 1.15 * ease(u * 1.5);
      show.rush = 26 * t;
      show.crown = ease((f - RELEASE + 1) / 3);
      show.tall = 1.6 + 2.2 * ease(u * 1.5);
      show.river = show.wallHigh = 0;
      show.melt = 0.85;
      show.heat = 1;
      show.white = 0.86 - 0.3 * u;
      show.soot = 0.5;
      this.sun.show(hub, this.man, f / 60, seed, show, flares);
      court.under(ease((u - 0.25) / 0.75), 1 - 2.6 * u);
      court.update(f / 60, hub, 0.45 + 0.5 * u, 1, 0, this.alight, this.shed);
      // Its light runs together on the court, from all of it to one white spot.
      this.p.copy(hub).setY(0.4);
      frame.lamp(1, this.p, this.p, 15 - 8.5 * u, 3 + 13 * u * u);
      frame.jolt(t, this.reduced ? 0 : 3 + 9 * u);
      if (!this.reduced) frame.blur(hub, 0.012 + 0.03 * u);
      flares.add(0, hub, 6.5, 0.5);
    }
    if (t < 0.3) {
      // The air it tears open: a cone round its nose, streaming upwards.
      shock.set(this.p.copy(hub).setY(hub.y - 1.6), UP, { r: 2.2 + 9 * t, l: 5 + 20 * t, bow: 0.7, tear: ease(t / 0.26), gain: 0.55 * fade(t, 0.05, 0.14), heat: 0.86, shell: 2.7, bend: this.reduced ? 0 : 0.02, seed, wild: 2.8 });
      host.hand(this.hand);
      flares.add(1, this.hand, 1.4, 0.8 * fade(t, 0, 0.2));
    }
    this.light.position.copy(hub).y = Math.max(2.6, hub.y);
    this.light.intensity = (640 + 500 * u) * gone;
  }
  /** 0…1: how much daylight the melt gives, `t` seconds after the blow. */
  private day(t: number) {
    const k = t - BREAK;
    return k < 0 ? 0 : ease(k / 0.05) * (0.45 * fade(k, 0.45, 0.5) + 0.55 * fade(k, 0.7, 1.3));
  }
  private impact(t: number) {
    const { at, frame, storm, field, seed, shock, flares, court, melt } = this,
      r = front(t),
      k = this.reduced ? 0.35 : 1;
    // Whoever stands on the burning court is black and glows at the rim, and is seen again as the melt goes dark; those who die there stand in flames and fall to ash.
    court.char(Math.min(r, 14), (0.95 - 0.4 * ease((t - 2.9) / 1.2)) * fade(t, 4.7, 0.75));
    if (t > 0.5 && t < 1.2)
      for (const x of court.fallen()) if (Math.hypot(x.x - at.x, x.z - at.z) < 13) field.burning(x.x, x.z, 2, t, x.id, ease((t - 0.5) / 0.3) * fade(x.gone, 0.7, 0.3) * fade(t, 0.85, 0.35));
    // The glow spreads under the shut crust; the crust beyond it has gone dark; all of it swells.
    const k2 = t - BREAK,
      foot = storm.foot;
    court.after(t);
    court.under(0, 0);
    court.rush(spread(t), ease((t - SPREAD[0]) / 0.14) * (0.6 + 0.45 * clamp((t - SPREAD[0]) / 0.9)) * fade(t, BREAK - 0.03, 0.1), swell(t), ease((t - 0.5) / 0.3) * fade(k2, 0.02, 0.5));
    this.spill.show(at, foot, this.hero, k2, ease((t - SHUT + 0.15) / 0.75));
    storm.set(at, this.man, t, seed);
    melt.show(at, t);
    const flash = fade(t, 0.02, 0.1);
    this.p.copy(at).setY(3.4);
    // Fire light on the paving round about: the burst, then the wall running out, then only what burns.
    frame.lamp(2, this.p, this.p, 12, (15 * flash + 7 * fade(t, 0.15, 0.7) + 1.5 * fade(t, 1, 0.5)) * ease(t / 0.02));
    let glow = 210 * fade(t, 0.5, 0.7) + 900 * flash + (95 + 24 * Math.sin(t * 9.1) * Math.sin(t * 5.3)) * fade(t, 1.1, 0.4);
    this.light.position.copy(at).y = 6;
    this.p.set(at.x + foot.x, 1.6, at.z + foot.y);
    if (t > SPREAD[0] && k2 < 0) {
      // Light comes up out of the middle and widens with the glow.
      const in1 = clamp((t - SPREAD[0]) / 0.8);
      frame.lamp(3, this.p, this.p, 4 + 7 * in1, 1.2 + 2.6 * in1 * in1);
      glow += 170 * in1 ** 3;
      this.light.position.lerp(this.a.set(this.p.x, 5.4, this.p.z + 1), in1);
      flares.add(0, this.p, 6, 0.24 * in1 ** 3);
      frame.jolt(t, k * (1 + 4.6 * in1 * in1));
    }
    if (k2 >= 0) {
      // The melt lights the court like day, and sinks with it.
      const day = this.day(t),
        burst = fade(k2, 0.03, 0.16),
        left = fade(t, 3.2, 1.9);
      let well = 0;
      for (const [late, force] of WELLS) well += force * ease((k2 - late) / 0.1) * fade(k2, late + 0.12, 0.55);
      frame.lamp(3, this.p, this.a.copy(this.p).setY(9), 11, 6 * day + 5 * burst);
      glow += 950 * day + 450 * burst + (70 + 14 * Math.sin(t * 7.1) * Math.sin(t * 4.3)) * left + 210 * well;
      flares.add(0, this.p, 5, 0.34 * well);
      this.light.position.set(this.p.x, 3 + 6 * day, this.p.z + 3.4 * day + 0.4);
      flares.add(0, this.a.copy(this.p).setY(6), 13, 0.13 * day + 0.4 * burst * k);
      flares.add(4, this.a.setY(2.2), 9, 0.5 * burst * k, 1.5, seed + 3);
      if (k2 < 0.8) {
        shock.set(this.p.setY(0.2), UP, { r: 1.6 + 22 * (1 - (1 - clamp(k2 / 0.55)) ** 2.2), l: 1.2 + 1.9 * k2, bow: 1.2, tear: ease(k2 / 0.75), gain: 0.2 * fade(k2, 0.08, 0.3), heat: 0.6, shell: 2.4, bend: this.reduced ? 0 : 0.013, seed: seed + 2, wild: 3.6 });
        frame.jolt(t, k * (16 * fade(k2, 0.02, 0.5) + 5 * fade(k2, 0.3, 0.5)));
        if (!this.reduced) frame.blur(this.a.setY(3), 0.08 * fade(k2, 0.02, 0.08));
      }
      // A flash where a heavy drop fell; the melt in the joints keeps the glow (uSplash).
      for (const d of melt.lands) {
        const e = t - d.t;
        if (e < 0 || e > 0.16) continue;
        this.p.set(at.x + d.x, 0.35, at.z + d.z);
        flares.add(0, this.p, 0.7 + 1.6 * d.size, 0.26 * fade(e, 0.02, 0.1));
      }
    }
    this.light.intensity = glow;
    const wave = frame.pass.material.uniforms.uWave!.value as THREE.Vector4;
    wave.set(at.x, at.z, 1 + r * 1.1, 3.4 * fade(t, 0.35, 0.6));
    if (t < 1) {
      // The torn front of the blow, low over the ground, out of the picture in a third of a second.
      shock.set(at, UP, { r: 1.5 + 24 * (1 - (1 - clamp(t / 0.42)) ** 2.4), l: 1.5 + 2.6 * t, bow: 1.1, tear: ease(t / 0.75), gain: 0.85 * fade(t, 0.24, 0.5), heat: 0.9, shell: 2.3, bend: this.reduced ? 0 : 0.014, seed, wild: 3.2 });
      this.p.copy(at).setY(1.6);
      flares.add(4, this.p, 16, 3.2 * flash * k, 1.1, seed);
      flares.add(0, this.p, 21, 0.62 * fade(t, 0.16, 0.36));
      if (t < 0.9) frame.jolt(t, k * (17 * fade(t, 0.02, 0.42) + 6 * beat(t, 0.5, 0.2)));
      if (!this.reduced) frame.blur(at, 0.2 * fade(t, 0.02, 0.13));
    }
  }
  /** Soot, embers and shaking heat over the whole picture: they gather with the swells, the blow drives them out, the sea keeps them there. */
  private haze(t: number, age: number, pulse: number) {
    const swell = ease(t / 1.9),
      hang = (0.24 + 0.5 * fade(age, 0.4, 0.9)) * ease(age / 0.1) * fade(age, 4.3, 1.2),
      second = age < 0 ? 0 : this.day(age);
    // While it gathers the air is red with fire; after the blow it is cold black smoke that only the pillars light.
    const cold = age < 0 ? 0 : ease(age / 0.5);
    this.tint.body.setRGB(0.17 - 0.142 * cold, 0.03 + 0.004 * cold, 0.006 + 0.044 * cold);
    this.tint.dark.setRGB(0.01 - 0.006 * cold, 0.005, 0.004 + 0.005 * cold);
    let blown = 0,
      puff = 0;
    for (const at of BEATS.at)
      if (t > at) {
        blown = 1.25 * (1 - Math.exp(-(t - at) * 3.4));
        puff = Math.exp(-(t - at) * 3) * ease((t - at) / 0.05);
      }
    this.p.copy(age < 0 ? this.hub : this.at).setY(age < 0 ? this.hub.y : 2.5);
    this.air.set(
      t,
      (age < 0 ? 0.6 * swell * fade(t, HUSH / 60, 0.14) : hang) * (this.reduced ? 0.5 : 1),
      age < 0 ? 0.3 * swell + 0.4 * pulse : 0.7 * Math.exp(-age * 2.4) + 0.12 * fade(age, 1, 0.5) + 0.7 * second,
      this.p,
      this.host.camera,
      age < 0 ? blown : 1.3 * (1 - Math.exp(-age * 3)),
      age < 0 ? 0.55 * puff : 0.5 * fade(age, 0.2, 0.8) * ease(age / 0.04) + 0.42 * second,
      this.seed,
    );
  }
  update(dt: number) {
    if (!this.active) return;
    this.clock += dt;
    const t = this.clock,
      f = t * 60 + 1e-6,
      age = (f - HIT) / 60;
    if (f >= END) {
      this.clear();
      return;
    }
    const { frame, hub, host, from, at } = this;
    const pulse = f < RELEASE ? 0.75 * beat(f, SWELLS[0] + 4, 7) + 0.9 * beat(f, SWELLS[1] + 4, 7) + beat(f, SWELLS[2] + 4, 8) : 0;
    hub.copy(from);
    if (f >= RELEASE) {
      const x = Math.min(HIT - RELEASE, f - RELEASE),
        i = Math.min(HIT - RELEASE - 1, Math.floor(x));
      hub.y = from.y + (2.3 - from.y) * (DROP[i]! + (DROP[i + 1]! - DROP[i]!) * (x - i));
    }
    this.T.time.value = t;
    this.court.tread(host.caster(this.man));
    // The hero keeps his drawing in the dark and in the blur.
    this.p.copy(this.man).setY(1.2).project(host.camera);
    (frame.pass.material.uniforms.uHero!.value as THREE.Vector3).set(0.5 + this.p.x * 0.5, 0.5 + this.p.y * 0.5, 0.045);
    const out = fade(age, 4.75, 1.05),
      day = age < 0 ? 0 : this.day(age),
      still = age < 0 ? 0 : ease((age - SPREAD[0]) / 0.6) * fade(age, BREAK - 0.01, 0.02); // the rest goes dark while it runs in
    // The sun drinks the light of the court, one step with every swell.
    const drink = 0.46 * ease(f / 34) + 0.16 * ease((f - SWELLS[1]) / 14) + 0.16 * ease((f - SWELLS[2]) / 14) + 0.17 * ease((f - HUSH) / 10);
    host.dim(1 - (f < HIT ? drink : 0.7 + 0.16 * still - 0.18 * day) * out);
    frame.still();
    this.storm.begin();
    this.melt.hide();
    this.spill.hide();
    this.field.begin();
    this.flares.begin();
    this.sun.begin();
    this.shock.hide();
    const uniforms = frame.pass.material.uniforms;
    uniforms.uCast!.value = 0.72 * ease(t / 1.2) * out;
    uniforms.uDim!.value = 1 - (f < HIT ? 0.92 * drink : 0.64 + 0.2 * still - 0.16 * day) * out;
    (uniforms.uWave!.value as THREE.Vector4).w = 0;
    this.events(f);
    if (f < RELEASE) this.gather(f, pulse);
    else if (f < HIT + 6) this.flight(f);
    if (age >= 0) {
      this.impact(age);
      // The broken court lies there to the end; what stood where the melt broke out comes back as it shuts.
      this.court.update(t, at, 0, 1, 1, this.alight, this.shed);
      this.court.swallow(ease((age - BREAK) / 0.06) * (1 - ease((age - 5.35) / 0.45)));
    }
    this.court.light(this.light.position, this.light.intensity);
    this.haze(t, age, pulse);
    const sunk = age < 0 ? 0 : ease((age - SHUT + 0.7) / 0.7);
    // Charred stone: black with hot edges once it has left the light of the burst.
    for (const d of [this.stones, this.slabs, this.plates]) {
      d.u.uGlare!.value = 0.22 + 0.78 * fade(age, 0.15, 0.4) + 0.5 * day;
      d.u.uChar!.value = 0.62 * ease((age - 0.2) / 0.5);
    }
    // The plates torn off by the melt are seen in its light, one side bright, one black.
    this.plates.u.uGlare!.value = 0.3 + 0.55 * day;
    this.plates.u.uChar!.value = 0.5 * fade(day, 0.2, 0.5);
    this.stones.show(this.man, 0.42, sunk, this.at, 1, 0);
    this.slabs.show(this.man, 0.42, sunk, this.at, 1, 0);
    this.plates.show(this.man, 0.42, sunk, this.at, 1, 0);
    this.soft.frame();
    this.flares.end();
    this.sparks.flush();
    this.field.end();
  }
}
