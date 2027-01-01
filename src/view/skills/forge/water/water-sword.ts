// Source: captures/tu-tien/element-gather/water-r19-src/water-sword.ts sha256 a914a443144c @25/12/2026 (approved; only paths, loaders, the ground and the page changed; unused parts left out).
/** The water sword, r19 (Claude, 24/12/2026; docs/work/tasks/kiem-thuy-r19.md: behind the great ring the water of the wall still runs out, the two after-waves have a body; r18: kiem-thuy-r18.md; the owner on r17: "what is shot out must go out"). One event and its consequences: a giant sword is driven into the sea. Because it is so heavy, the sea sinks and darkens under it;
 * because it falls so hard, the sea is torn open to the floor and stands round the hole; because it was thrown OUT it goes on outward: the crown leans over its own foot, breaks forward, is one ring of surf that rolls away over the court, over the glass,
 * out of the picture; because the water is gone the court lies bare, broken and wet; what was thrown high rains down, runs off through the joints and drives two weaker rings out after the first; the stone dries from the middle, the sword goes last.
 * After the blow nothing moves toward the sword. All before 4.0 s of the film is r17. */
import * as THREE from "three";
import { AFTER, BLOW, CALL, DRY, END, FADE, GO, HIT, HOLD, LEFT, MEETS, MEND, RAISE, STILL, STROKE, TURN } from "../../../../content/data/water-clock";
import { cells, Print } from "../earth/earth-ground";
import type { PageLamp } from "../lab/lamp";
import { inkForLow } from "../low-ink";
import { ElementAir } from "../space/element-air";
import type { FilmHost } from "../film-look";
import { bindTone, clamp, ease, fade, framePass, hash, layBlade, pickedSwords, type Sword, TAU, tone, type Tone } from "../light-skill-kit";
import { buildNoise, Flares, NOISE, ShockFront, Sparks } from "../sword-guard-v17-kit";
import { Crown, type CrownLook } from "./water-crown";
import { Deep, type DeepLook, Rills, swellAt } from "./water-deep";
import { Breaker, Stroke } from "./water-breaker";
import { Floor, Shades, Tide } from "./water-ground";
import { Jets } from "./water-jets";
import { Puffs } from "./water-puffs";
import { Chunks, KEEP, mixTo, RIPS } from "./water-sword-body";
import { Collars } from "./water-sword-mass";
import { LensWater } from "./lens-water";
import { Echoes, Spear } from "./water-thrust";
import { Runoff } from "./water-runoff";
import { Bore, Sheet, crackSteps } from "./water-runout";

/** Its moments are the law's (content/data/water-clock.ts). How far ahead of him the element swords of the lab strike; this one 1.8 m nearer. */
const AHEAD = 7.3;
/** The event stands still while the blow lands, and has caught up again after four frames. */
const held = (w: number) => w <= HIT || w >= HIT + 3 * HOLD ? w : w <= HIT + HOLD + 1e-6 ? HIT : HIT + 1.5 * (w - HIT - HOLD);
/** Seconds since the blow was let go. */
const since = (t: number) => t <= HIT ? 0 : t < HIT + 3 * HOLD ? (t - HIT) / 1.5 : t - HIT - HOLD;
/** What stands up out of the point grows from there to its size of .55 s later in one curve: from (y0, speed v0) to (y1, speed v1). */
const GROW = .55, rises = (g: number, y0: number, v0: number, y1: number, v1: number) => { const x = clamp(g / GROW), x2 = x * x, x3 = x2 * x; return (2 * x3 - 3 * x2 + 1) * y0 + (x3 - 2 * x2 + x) * v0 * GROW + (3 * x2 - 2 * x3) * y1 + (x3 - x2) * v1 * GROW; };
/** The arcs of the ring of surf: bearing, how high and how far ahead against the others, how late each breaks. */
const ARCS = [[.20, 1.12, 1.03, .00], [1.32, .84, .95, .07], [2.30, 1.02, 1.05, .03], [3.36, .80, .97, .10], [4.40, 1.18, 1.02, .02], [5.42, .92, .96, .06]] as const;
/** How far the court breaks at a bearing (m). */
export function waterMap() { return crackSteps(cells(41, REACH, 118)); }
const REACH = (a: number) => 11.6 * (1 + .14 * Math.sin(a * 2 + 2) + .10 * Math.sin(a * 7));
/** The breakers: the way each runs (x, z), from how far (m), when it starts and when it is there, how high (m); how it is bent (radius, m), half its length (m), how it hurries (< 1: it rushes in and rears up before the others). None like the other. */
const FRONTS = [{ x: .13, z: .99, from: 31, at: .19, there: 1.25, high: 7.8, R: 46, half: 19, e: .86, seed: .43 }, { x: .95, z: -.31, from: 30, at: .27, there: 1.34, high: 5.9, R: 34, half: 15, e: .92, seed: .11 }, { x: -.87, z: .49, from: 31, at: .23, there: 1.27, high: 7.0, R: 38, half: 16, e: .84, seed: .77 }, { x: -.79, z: -.61, from: 28, at: .37, there: 1.37, high: 5.0, R: 27, half: 13, e: .96, seed: .23 }, { x: .77, z: .64, from: 33, at: .31, there: 1.31, high: 5.5, R: 27, half: 13, e: .90, seed: .91 }, { x: .29, z: -.96, from: 25, at: .39, there: 1.38, high: 4.4, R: 30, half: 13, e: .92, seed: .59 }] as const;
/** By now they have all run together. */
const SHUT = 1.32;
/** Fronts that run side by side: where they meet they climb and burst. */
const MEET = [[0, 4], [4, 1], [1, 5], [5, 3], [3, 2], [2, 0]] as const;
/** Length of the sword (m); its breadth against the model as it is loaded (that is widened by 1.22: here it gets its own slender shape back); how it leans away, so that the eye sees all its length; how high its point hangs over the sea, how deep it goes (both along the blade). */
const LONG = 13.9, SLIM = .92, LEAN = 40 * Math.PI / 180, HIGH = .55, SUNK = .37, LEVEL = .95, /** How much higher the sea stands round the funnel, how deep that is (m), */ RISE = 2.0, DIP = 3.0, G = 15, /** What the great blow throws comes down again in little more than a second. */ FALL = 62;
const RAMP = [[.002, .010, .020], [.010, .13, .20], [.05, .52, .66], [.62, 1.35, 1.5], [2.6, 3.6, 3.9]] as const;
const bell = (t: number, at: number, wide: number) => Math.exp(-(((t - at) / wide) ** 2));

export class WaterSword {
  readonly group = new THREE.Group(); ready = false; error: string | null = null; active = false; clock = 0;
  private readonly tone: Tone = tone(RAMP, [[.006, .012, .018], [.04, .09, .12], [.20, .33, .38], [.62, .82, .88], [1.3, 1.5, 1.6]], [.34, .80, .95], { value: NOISE.value ?? buildNoise() }); private readonly frame: ReturnType<typeof framePass>; private readonly air: ElementAir;
  private readonly sea: Deep; private readonly main: Crown; private readonly fronts: readonly Breaker[]; private readonly stroke: Stroke;  private readonly jets: Jets; private readonly puffs: Puffs; private readonly collars: Collars; /** The glass the viewer looks through. */ private readonly glass: LensWater; private readonly spear: Spear; private readonly echoes: Echoes; private readonly bell: ShockFront; private readonly gust: ShockFront; private readonly rills: Rills; private readonly runoff: Runoff; private readonly sheet: Sheet; private readonly bores: readonly Bore[]; /** What rains down, what the after-waves throw: a pool of its own (r18 had it in `spray`, and lost the first drops of the opening). */ private readonly drip: Sparks;
  private readonly print: Print; private readonly broken: Floor; private readonly sway = new Tide(); private readonly dark: Shades; private readonly chunks: Chunks; private readonly bulb: PageLamp;
  private readonly flares: Flares; private readonly drops: Sparks; private readonly spray: Sparks; private readonly rain: Sparks; /** What the breakers throw where they meet, and the great blow: a pool of its own, for a pool holds 3600. */ private readonly burst: Sparks; /** The fringe of the crown. */ private readonly edge: Sparks; /** What the thrust draws in and throws. */ private readonly thrown: Sparks; private sword!: Sword; private readonly own = Array.from({ length: 5 }, () => new THREE.Vector3());
  /** Where he stood at the cast; where he stands now; that from the sword, and how far he has gone (0…1). */ private readonly hero = new THREE.Vector3(); private readonly now = new THREE.Vector3(); private readonly stand = new THREE.Vector3(); /** From the sword to the farthest corner of the picture (m on the ground). */ private far = 0; private readonly T = new THREE.Vector3(); private readonly mid = new THREE.Vector3(); private readonly a = new THREE.Vector3(); private readonly b = new THREE.Vector3(); private readonly p = new THREE.Vector3(); private readonly up = new THREE.Vector3(0, Math.cos(LEAN), -Math.sin(LEAN)); private readonly d = new THREE.Vector3(); private readonly c = new THREE.Vector3(); /** The light that lies in the mist: place, power. */ private readonly glow = new THREE.Vector4();
  private seed = 1; private serial = 0; private queued: number | null = null; private real = 0; private run = 0; /** How far the foam has run in to the sword, how far it has turned. */ private pull = 0; private spin = 0; /** How far up the lamps of the hall are, how far this sword asks for. */ private lit = 1; private asked = 1; /** How far the grain has run on the wall of the hole and in the light of the column: summed, for their pace changes. */ private wallRun = 0; /** How far the water has run down again on the inside of the crown (m). */ private wallDown = 0; private taken = false; private raised = false; private orders: [THREE.Object3D, number][] = []; private dry = false;

  constructor(parent: THREE.Object3D, readonly host: FilmHost, private readonly reduced: boolean, map?: THREE.DataTexture) {
    this.print = new Print(() => host.view?.direct() === true); this.bulb = host.lamp(0xffffff, 0, 30, 1.7); const g = this.group, T = this.tone; g.name = "water-sword"; g.visible = false; parent.add(g); this.frame = framePass(host.camera, T); this.frame.pass.material.uniforms.uCap!.value = 5; { const m = this.frame.pass.material, was = m.vertexShader; /* A jolt shows nothing from beyond the edge of the picture. */ m.vertexShader = was.replace("vUv = uv + uShake;", "vUv = (uv - .5) * (1. - 2. * max(abs(uShake.x), abs(uShake.y))) + .5 + uShake;"); if (m.vertexShader === was) console.error("[water-sword] jolt"); } this.air = new ElementAir(this.frame.pass.material, "water", T.grain); (this.frame.pass.material.uniforms.uAirHow!.value as THREE.Vector4).x = .14; (this.frame.pass.material.uniforms.uAirHow!.value as THREE.Vector4).z = 0; this.glass = new LensWater(this.frame.pass as unknown as ConstructorParameters<typeof LensWater>[0], T.grain, { reduced }); host.mountPass(this.frame.pass);
    const none = { body: Array.from({ length: 5 }, () => [.02, .16, .24]), hot: Array.from({ length: 5 }, () => [.20, .85, 1.1]) }; this.broken = new Floor(g, this.print, T.time, T.grain, none, 41, REACH, 118); this.dark = new Shades(g, 60, 3); this.chunks = new Chunks(g, T, 110);
    this.sea = new Deep(g, T, 3.2); this.main = new Crown(g, T, 5); this.fronts = FRONTS.map((_, i) => new Breaker(g, T, 5.1 + i * .05, "ws-front-" + i, 240, 56)); this.stroke = new Stroke(g, T, this.print, 2.6); this.jets = new Jets(g, T, 8); this.puffs = new Puffs(g, T, 8.5, reduced ? 360 : 720, { value: this.glow }); this.collars = new Collars(g, T, 4.8); this.spear = new Spear(g, T, 16); this.echoes = new Echoes(g, 4, 15.2); { const w = this.frame.pass.scene; this.bell = new ShockFront(g, w); this.gust = new ShockFront(g, w); } this.rills = new Rills(g, T, 15.5);
    this.runoff = new Runoff(g, T, 2.4); this.sheet = new Sheet(g, T, map ?? cells(41, REACH, 118), 5.02); this.bores = [0, 1].map(i => new Bore(g, T, 5.12 + i * .02, "ws-bore-" + i)); this.drip = new Sparks(g);
    this.flares = new Flares(g); this.drops = new Sparks(g); this.spray = new Sparks(g); this.rain = new Sparks(g); this.burst = new Sparks(g); this.edge = new Sparks(g); this.thrown = new Sparks(g); bindTone(T, [g, this.frame.pass.scene]); this.bulb.color.setRGB(.62, .94, 1);
    pickedSwords(["c058"], host.upload).then(({ swords }) => { this.sword = swords[0]!; const u = this.sword.material.uniforms; u.uRamp = { value: T.ramp }; this.sword.renderOrder = 15; this.sword.visible = false; g.add(this.sword); this.echoes.take(this.sword); bindTone(T, [this.sword]); u.uMetal = { value: this.own }; this.ready = true; if (this.queued !== null) this.cast(this.queued); }).catch(e => { this.error = String(e); console.error("[water-sword]", e); });
  }
  /** Low: straight to the canvas (low-ink.ts). */
  private readonly low = { value: 0 }; private inks(r: THREE.WebGLRenderer | undefined) { this.low.value = r && this.host.view?.direct() ? r.toneMappingExposure ?? 1 : 0; }
  /** Seconds since the cast as the page counts them; `clock` stands still for a moment when the blow lands. */
  get watch() { return this.active ? this.real : 0; }
  /** What is slow only the first time. */
  *prepareWater(renderer: THREE.WebGLRenderer) {
    this.inks(renderer); inkForLow(this.group, this.low);
    if (this.host.view) this.print.ready(renderer);
    yield;
    this.glass.prepare(renderer);
    // Prime both plans. Never leave the pass, terrain or a dry cast active between turns.
    yield;
    this.clear();
    for (const seed of [1, 2]) {
      this.dry = true;
      try {
        this.queuePlan(seed);
        // Only private buffers change here. Enter and leave the live scene in the same turn.
        while (this.tasks.length) {
          this.plan(4800);
          if (this.tasks.length) yield;
        }
        this.begin();
      } finally {
        this.clear();
        this.dry = false;
      }
      if (seed === 1) yield;
    }
  }
  dispose() { this.clear(); this.print.dispose(); this.glass.dispose(); }
  private hide() { for (const x of [this.sea, this.main, ...this.fronts, this.stroke, this.jets, this.puffs, this.collars, this.spear, this.echoes, this.bell, this.gust, this.rills, this.runoff, this.sheet, ...this.bores, this.broken, this.chunks]) x.hide(); this.dark.mesh.visible = false; if (this.sword) this.sword.visible = false; this.bulb.intensity = 0; }
  clear() {
    this.queued = null; this.tasks = []; this.active = this.group.visible = this.frame.pass.enabled = false; this.frame.still(); this.frame.pass.material.uniforms.uCast!.value = 0; this.air.off(); this.glass.clear(); this.host.dim(1); this.hide(); for (const s of [this.drops, this.spray, this.rain, this.burst, this.edge, this.thrown, this.drip]) s.clear(); this.jets.clear(); this.puffs.clear(); this.sway.stop(); for (const [o, n] of this.orders) o.renderOrder = n; this.orders = []; this.clock = this.real = this.run = this.pull = this.spin = this.wallRun = this.wallDown = 0; this.taken = this.raised = false; KEEP.value.w = 0;
  }
  private n(k: number) { return this.reduced ? k >> 1 : k; }

  /** What will fly, in the order of the film, still to be worked out. */
  private tasks: { readonly n: number; j: number; readonly by: number; readonly cost: number; readonly go: (j: number) => void }[] = [];
  /** Works out some more of it. The film did all of it at the cast; here that cost a frame. After a second it is all there, each part before it is due. */
  private plan(most: number) { const q = this.tasks; if (!q.length) return; for (let left = most; left > 0 && q.length;) { const k = q[0]!; for (; k.j < k.n && left > 0; k.j += k.by) { k.go(k.j); left -= k.cost; } if (k.j >= k.n) q.shift(); } this.jets.flush(); this.puffs.flush(); }

  /** The sea sinks under the point in three beats, 0…1. */
  private beat(t: number) { return .34 * ease((t - CALL) / .30) + .30 * ease((t - 1.52) / .26) + .36 * ease((t - 1.84) / .28); }
  /** Height of the sea (m), `R` metres from the blade: it stands higher and higher outside, and is a funnel under the point. */
  private bowl(R: number, t: number) { const k = t <= HIT ? this.beat(t) : 0, lvl = LEVEL + (t < BLOW ? RISE * this.beat(t) : RISE * fade(t - BLOW, .02, .42)), w = 2.6 + 4.4 * k; return lvl + DIP * k * (-Math.exp(-R * R / (w * w)) + .52 * Math.exp(-(((R - 2 * w) / w) ** 2))); }

  // ── The clock of the water, all from the one blow ──
  /** Radius of the hole in the sea (m): it opens slower and slower, holds; as the walls come down the sea runs in under them. */
  private hole(t: number) { const g = since(t); if (g <= 0) return 0; if (t > TURN) return this.surf(t) - 6.55; const s = t - BLOW - .06; return g < GROW ? rises(g, 1.2, 34, 7.84, 7.3) : 10.2 * (1 - Math.exp(-3.1 * s)); }
  /** Where the crest of the surf stands (m from the blade): it rises where the lip of the crown comes down, never nearer to the sword, and never slows; how high it is. */
  private surf(t: number) { return 16.5 + 23 * Math.max(0, (t - TURN) / (LEFT + .04 - TURN)) ** 1.4; }
  /** It has left the picture on every side; the wider the picture, the later. */
  private left(t: number) { return t > LEFT + .05 && .93 * this.surf(t) > this.far; }
  private reach() { const c = this.host.camera, p = this.p; let far = 0; for (let i = 0; i < 4; i++) { p.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, .5).unproject(c).sub(c.position); const k = p.y < -.02 ? -c.position.y / p.y : 1e3; far = Math.max(far, Math.hypot(c.position.x + p.x * k - this.T.x, c.position.z + p.z * k - this.T.z)); } return Math.min(70, far); }
  private surfHigh(t: number) { return 5.6 * ease((t - TURN - .04) / .26) * (1 - .22 * clamp((t - TURN - .3) / .8)); }
  /** The two after-waves: where, how high; the second lower and slower. */
  private ring(i: 0 | 1, t: number) { const q = t - AFTER[i]; return q <= 0 ? 0 : 3.0 + [30, 21][i]! * (1 - Math.exp(-q * [1.35, 1.05][i]!)); }
  private ringHigh(i: 0 | 1, t: number) { const q = t - AFTER[i]; return q <= 0 ? 0 : [2.7, 1.65][i]! * ease(q / .34) * fade(q, .55, [1.0, 1.15][i]!); }
  /** The one crown, all its life: thrown up, leaning out, its throw spent, its walls toppling outward and breaking forward. */
  private crown(t: number): CrownLook { const now = t - BLOW, g = since(t), late = ease((now - .82) / .75), s = clamp((now - .05) / .85), foot = this.hole(t); return { now, foot, out: true, high: ((g < GROW ? rises(g, 4.0, 34, 9.57, 10.2) : 11.2 * (1 - (1 - s) ** 2.3)) + 1.3 * late) * (1 - .34 * ease((t - TURN) / .45)), thick: 1.3 + 2.1 * ease(g / .22), late, down: this.wallDown, lean: .14 + .20 * ease(g / .22) + .36 * ease(now / 1.1), fall: TURN - BLOW, spread: .14, takes: .46, run: this.wallRun, tear: .07 * ease((now - .85) / .4) * (1 - ease((t - TURN) / .15)) + .30 * ease((t - TURN - .12) / .3), foam: .2 + .8 * ease((now - .9) / .7), light: 1.5 * fade(now, .2, 1.2) + .9, gain: (g > 0 ? 1 : 0) * (1 - ease((t - TURN - .27) / .17)) }; }
  /** How far a breaker has come along its way (m from the blade), and how high it stands. */
  private way(i: number, t: number) { const f = FRONTS[i]!, k = clamp((t - f.at) / (f.there - f.at)); return -f.from * (1 - k ** f.e) + 1.2 * Math.max(0, t - f.there) * 9; }
  private rise(i: number, t: number) { const f = FRONTS[i]!; return Math.max(.02, f.high * ease((t - f.at) / .26) * (1 + .22 * ease((t - f.there + .14) / .14)) * (1 - ease((t - f.there - .01) / .13))); }
  /** A place on the crest of a breaker, `u` rad from its middle. */
  private crestAt(i: number, t: number, u: number) { const f = FRONTS[i]!, o = this.way(i, t) - f.R, c = Math.cos(u) * f.R + o, q = Math.sin(u) * f.R; return { x: this.T.x + f.x * c - f.z * q, z: this.T.z + f.z * c + f.x * q }; }
  /** The front of the blow (m), g seconds after it is let go: the foot of the crown, running ahead of it. */
  private race(g: number) { return (g < GROW ? rises(g, 1.2, 34, 7.84, 7.3) : 7.84 + 7.3 * (g - GROW)) + .7 + 27 * (1 - Math.exp(-1.9 * Math.max(0, g))); }
  /** Where two of them meet now. */
  private crossing(i: number, j: number, t: number) { const g = FRONTS[j]!, o = this.way(j, t) - g.R, gx = this.T.x + g.x * o, gz = this.T.z + g.z * o; let best = 99, at = this.crestAt(i, t, 0); for (let k = -20; k <= 20; k++) { const p = this.crestAt(i, t, k * .05 * FRONTS[i]!.half / FRONTS[i]!.R), d = Math.abs(Math.hypot(p.x - gx, p.z - gz) - g.R) + .10 * Math.hypot(p.x - this.T.x, p.z - this.T.z); if (d < best) { best = d; at = p; } } return at; }
  private readonly near = () => this.surf(this.clock);

  cast(seed = ++this.serial) {
    this.clear(); if (!this.ready) { this.queued = seed; return; }
    this.queuePlan(seed);
    this.begin();
  }
  private queuePlan(seed: number) {
    this.seed = seed; const h = this.host, { hero, T, jets: J } = this; h.caster(hero).setY(0); T.set(hero.x, 0, hero.z - AHEAD + 1.8); this.mid.set(hero.x, 0, hero.z - 4); const few = this.reduced ? 2 : 1; this.tasks = []; const later = (n: number, by: number, go: (j: number) => void, cost = 1) => { this.tasks.push({ n, j: 0, by, go, cost }); };
    const each = (n: number, salt: number, go: (h: (o: number) => number, j: number) => void) => later(n, few, j => go(o => hash(seed * 1.7 + salt * 57 + j * 3.1 + o), j));
    const fine = (s: Sparks, n: number, salt: number, go: (h: (o: number) => number, j: number) => readonly number[]) => later(this.n(n), 1, j => { const k = seed * 23 + salt * 311 + j * 1.9, v = go(o => hash(k + o * 7.7), j); s.emit(v[0]!, v[1]!, v[2]!, v[3]!, v[4]!, v[5]!, v[6]!, v[7]!, v[8]!, v[9]!, v[10]!, v[11]!, v[12]!, v[13]!); });
    // ── The breakers: spray torn back off their crests by the wind of their run, white water thrown on before them ──
    FRONTS.forEach((f, i) => { const along = (t: number, u: number) => ({ ...this.crestAt(i, t, u * f.half / f.R), h: this.rise(i, t) * Breaker.tall(u * f.half, t, f.seed) }), when = (k: number) => f.at + .16 + (f.there - f.at - .16) * k;
      fine(this.drops, 280, 60 + i, h => { const t = when(h(0)), q = along(t, 1.7 * (h(1) - .5)), v = 3 + 9 * h(2); return [t, q.x, q.h * (.92 + .15 * h(3)), q.z, -f.x * v + 3 * (h(4) - .5), 3 + 7 * h(5), -f.z * v + 3 * (h(6) - .5), .35 + .35 * h(7), .014 + .05 * h(8) ** 3, .6, 16, .55 + .4 * h(9), .5, .32]; });
      each(26, 70 + i, h => { const t = when(h(0)), q = along(t, 1.7 * (h(1) - .5)); this.puffs.add(t, q.x + .6 * f.x, q.h * 1.08 + .4, q.z + .6 * f.z, 27 * f.x, 1.0 + 3.0 * h(2), 27 * f.z, .30 + .22 * h(3), .8 + .5 * h(4), 2.2 + 1.2 * h(5), h(6), .34 + .22 * h(7)); }); });
    FRONTS.forEach((f, i) => { const at = (h: (o: number) => number) => { const t = f.at + .14 + (f.there - f.at - .22) * h(0), u = 1.6 * (h(1) - .5) * f.half / f.R; return { t, h: this.rise(i, t) * Breaker.tall(u * f.R, t, f.seed), ...this.crestAt(i, t, u) }; };
      fine(this.drops, 85, 130 + i, h => { const q = at(h), v = 33 + 9 * h(2); return [q.t, q.x + 1.2 * f.x, q.h * (.95 + .2 * h(3)), q.z + 1.2 * f.z, f.x * v + 4 * (h(4) - .5), 2 + 6 * h(5), f.z * v + 4 * (h(6) - .5), .22 + .2 * h(7), .016 + .05 * h(8) ** 2.4, .3, 26, .62 + .36 * h(9), .4, .45]; });
      each(14, 140 + i, h => { const q = at(h); this.puffs.add(q.t, q.x + 1.6 * f.x, q.h * 1.02, q.z + 1.6 * f.z, 34 * f.x, 1 + 2 * h(2), 34 * f.z, .22 + .14 * h(3), .5 + .3 * h(4), 1.5 + .7 * h(5), h(6), .40 + .2 * h(7)); }); });
    // Where two of them meet neither gives way: the water climbs, and bursts off the top.
    MEET.forEach(([i, j], n) => { const f = FRONTS[i]!, g = FRONTS[j]!, from = Math.max(f.at, g.at) + .20, to = Math.min(f.there, g.there) - .08, ox = f.x + g.x, oz = f.z + g.z;
      fine(this.spray, 330, 100 + n, h => { const t = to - (to - from) * .75 * h(0) ** 1.7, q = this.crossing(i, j, t), y = 9 + 17 * h(1), w = TAU * h(2), v = 1 + 4.5 * h(3); return [t, q.x + .8 * Math.cos(w), 3 + 3 * h(4), q.z + .8 * Math.sin(w), v * Math.cos(w) + 6 * ox, y, v * Math.sin(w) + 6 * oz, .40 + .40 * h(5), .015 + .062 * h(6) ** 3, .5, 30, .62 + .36 * h(7), .5, .25]; });
      each(6, 120 + n, h => { const t = to - (to - from) * .4 * h(0) ** 1.5, q = this.crossing(i, j, t), w = TAU * h(1), v = 1 + 3 * h(2); J.add(t, q.x, 3.5 + 1.5 * h(3), q.z, v * Math.cos(w) + 4 * ox, 8 + 6 * h(4), v * Math.sin(w) + 4 * oz, .34 + .42 * h(5) ** 1.5, h(6), .10 + .05 * h(7), 92, .33); });
      each(13, 110 + n, h => { const t = to - (to - from) * .7 * h(0) ** 1.4, q = this.crossing(i, j, t); this.puffs.add(t, q.x, 4 + 3.0 * h(1), q.z, 12 * ox, 10 + 9 * h(2), 12 * oz, .30 + .18 * h(3), .8, 2.7 + 1.3 * h(4), h(5), .38 + .22 * h(6)); }); });
    // They meet under the point and the water has nowhere to go: a low ragged heave, no more; from here on it turns and sinks.
    const up = this.up; each(24, 94, h => { const w = TAU * h(0), v = 2 + 6 * h(1); this.puffs.add(MEETS - .03 + .14 * h(2), T.x + 5 * Math.sqrt(h(8)) * Math.cos(w), .9 + h(3), T.z + 5 * Math.sqrt(h(9)) * Math.sin(w), v * Math.cos(w), 1.5 + 3 * h(4), v * Math.sin(w), .35 + .3 * h(5), .9, 2.4 + 1.2 * h(6), h(7), .26 + .18 * h(10)); });
    fine(this.spray, 420, 92, h => { const w = TAU * h(0), R = 5 * Math.sqrt(h(1)), v = 1 + 4 * h(2); return [MEETS + .16 * h(3), T.x + R * Math.cos(w), 1.4, T.z + R * Math.sin(w), v * Math.cos(w), 4 + 7 * h(4), v * Math.sin(w), .5 + .4 * h(5), .013 + .045 * h(6) ** 3, .5, 22, .55 + .40 * h(7), .5, .2]; });
    // While it hangs the sea gives it its spray: off the water, inward, up along the blade.
    fine(this.drops, 900, 2, h => { const w = TAU * h(0), r = 1.2 + 6.5 * h(1) ** 1.4, life = .50 + .35 * h(2), k = h(3) ** .8, y = 3 + 9 * h(4); return [CALL + .10 + (GO - CALL - .62) * k, T.x + r * Math.cos(w), LEVEL - .5, T.z + r * Math.sin(w), -(r - .5) * Math.cos(w) / life, y / life * .55, -(r - .5) * Math.sin(w) / life - .70 * y / life * .55, life, .011 + .026 * h(5) ** 2, .02, -9 - 8 * h(6), .50 + .38 * h(7), .12, .55]; });
    // Glints that run in along the flow, faster and faster.
    fine(this.rain, 760, 95, h => { const w = TAU * h(0), R = 4 + 13 * h(1) ** .8, life = .45 + .40 * h(2), v = (R - 1.5) / life * .85; return [CALL + .10 + (GO - CALL - .75) * h(3) ** .75, T.x + R * Math.cos(w), LEVEL + .5 + .09 * R, T.z + R * Math.sin(w), -v * Math.cos(w) - .5 * v * Math.sin(w), -.9, -v * Math.sin(w) + .5 * v * Math.cos(w), life, .012 + .028 * h(4) ** 2, .02, .5, .55 + .38 * h(5), .25, .60]; });
    // It draws up, and the spray that hangs over the funnel is sucked to its point: all of it has arrived when the beat falls still.
    fine(this.thrown, 620, 201, h => { const w = TAU * h(0), R = 2.5 + 8 * h(1), life = .20 + .24 * h(2), at = STILL - .30 * h(3) - .01, tip = this.tipAt(at), x = R * Math.cos(w), z = R * Math.sin(w), y = .8 + 6.5 * h(4) ** 1.5, px = .2 * (h(5) - .5), py = LEVEL * .6 + this.up.y * (tip + .8 * h(6)), pz = this.up.z * (tip + .8 * h(6)); return [at - life, T.x + x, y, T.z + z, (px - x) / life, (py - y) / life, (pz - z) / life, life, .012 + .030 * h(7) ** 2, .02, 0, .62 + .36 * h(8), .10, .16]; });
    // The blow is let go: straight thick jets low over the water, the white front with its spray and mist.
    each(46, 202, (h, j) => { const w = TAU * (j + .7 * h(0)) / 46, v = 26 + 26 * h(1); J.add(HIT + .003 + .02 * h(2), T.x + 1.2 * Math.cos(w), 1.0, T.z + 1.2 * Math.sin(w), v * Math.cos(w), 2.5 + 4.5 * h(3) ** 2, v * Math.sin(w), .60 + .75 * h(4) ** 1.3, h(5), .075 + .04 * h(6), 58, .36, 4); });
    fine(this.thrown, 1100, 203, h => { const w = TAU * h(0), v = 56 * (.55 + .55 * h(1)), R = 1.5 + 2 * h(2); return [HIT + .003 + .012 * h(3), T.x + R * Math.cos(w), 1.2 + 1.2 * h(4), T.z + R * Math.sin(w), v * Math.cos(w), 2 + 11 * h(5) ** 2, v * Math.sin(w), .20 + .22 * h(6), .016 + .060 * h(7) ** 3, 2.0, 22, .60 + .38 * h(8), .5, .10]; });
    each(44, 204, (h, j) => { const w = TAU * (j * .618 + .2 * h(0)), v = 54 * (.75 + .30 * h(1)); this.puffs.add(HIT + .003 + .02 * h(2), T.x + 2 * Math.cos(w), 1.4 + 1.3 * h(3), T.z + 2 * Math.sin(w), v * Math.cos(w), 4 + 8 * h(4), v * Math.sin(w), .24 + .16 * h(5), .9, 2.2 + 1.3 * h(6), h(7), .24 + .16 * h(8)); });
    // Off the lip of the crown from its first frame on.
    fine(this.thrown, 1050, 206, h => { const w = TAU * h(0), t = HIT + .012 + .20 * h(1), q = Crown.lip(this.crown(t), w, .55 + .45 * h(2)), out = 3 + 9 * h(3) + .5 * Math.max(0, q.vr); return [t, T.x + q.r * Math.cos(w), q.y, T.z + q.r * Math.sin(w), out * Math.cos(w), .7 * q.vy + 4 * h(4), out * Math.sin(w), .35 + .45 * h(5), .015 + .070 * h(6) ** 3, .5, 20, .58 + .40 * h(7), .4, .24]; });
    // ── Contact: a thin ring of jets straight up round the blade, needles low over the water ──
    fine(this.spray, 520, 4, h => { const w = TAU * h(0), v = 1.5 + 4.5 * h(1); return [BLOW + .02 + .10 * h(2), T.x + (.8 + .8 * h(3)) * Math.cos(w), .8, T.z + (.8 + .8 * h(3)) * Math.sin(w), v * Math.cos(w), 10 + 17 * h(4), v * Math.sin(w) - 2.5, .5 + .6 * h(5), .014 + .05 * h(6) ** 3, .7, 26, .65 + .33 * h(7), .3, .3]; });
    fine(this.spray, 36, 5, h => { const b = Math.floor(h(0) * 9), w = TAU * hash(b * 3.7 + seed) + .2 * (h(1) - .5), v = 26 + 34 * h(2); return [BLOW + .04 * h(3), T.x + 1.2 * Math.cos(w), 1 + .5 * h(4), T.z + 1.2 * Math.sin(w), v * Math.cos(w), 1 + 6 * h(5) ** 2, v * Math.sin(w), .16 + .2 * h(6), .03 + .04 * h(7) ** 2, 2.0, 10, .85 + .15 * h(8), 0, .8]; });
    // ── The hole opens: the crest of the wall tears off all the way up, drops and mist with it ──
    const lip = (t: number, w: number, k = .92) => { const q = Crown.lip(this.crown(t), w, k); return { x: T.x + q.r * Math.cos(w), y: q.y, z: T.z + q.r * Math.sin(w), vr: q.vr, vy: q.vy }; };
    fine(this.edge, 3400, 6, h => { const w = TAU * h(0), t = BLOW + .10 + 1.35 * h(1) ** 1.15, k = .62 + .46 * h(2), q = lip(t, w, k), out = 3.0 + 8 * h(3) + .55 * Math.max(0, q.vr), up1 = .75 * q.vy + 3.5 * h(4) - 1.0; return [t, q.x, q.y, q.z, out * Math.cos(w) + 2.4 * (h(5) - .5), up1, out * Math.sin(w) + 2.4 * (h(6) - .5), .55 + .75 * h(7), .015 + .085 * h(8) ** 3.0, .35, 15, .50 + .44 * h(9), .45, .30]; });
    each(70, 2, (h, j) => { const w = TAU * (j * .618 + .3 * h(0)), t = BLOW + .16 + .95 * h(1), q = lip(t, w, .86 + .14 * h(8)), v = 3 + 6 * h(2) + .5 * Math.max(0, q.vr); J.add(t, q.x, q.y, q.z, v * Math.cos(w), .7 * q.vy + 2 + 3 * h(3), v * Math.sin(w), .14 + .34 * h(4) ** 2, h(5), .10 + .06 * h(6), G + 3, .42); });
    each(105, 3, h => { const w = TAU * h(0), t = BLOW + .16 + 1.25 * h(1), q = lip(t, w, .80 + .22 * h(8)), v = 3 + 4 * h(9); this.puffs.add(t, q.x, q.y, q.z, v * Math.cos(w), .5 * q.vy + 1.5 * h(2), v * Math.sin(w), .40 + .36 * h(3), .9 + .6 * h(4), 2.6 + 1.7 * h(5), h(6), .20 + .20 * h(7)); });
    // It stands no moment: the lip stretches on, tears into fingers, and they fall.
    fine(this.burst, 1100, 207, h => { const w = TAU * h(0), t = BLOW + .92 + 1.0 * h(1), q = lip(t, w, .90 + .16 * h(2)), v = 1.0 + 3.0 * h(3); return [t, q.x, q.y, q.z, v * Math.cos(w) + 1.2 * (h(4) - .5), .5 * q.vy - .6 + 1.4 * h(5), v * Math.sin(w) + 1.2 * (h(6) - .5), .50 + .45 * h(7), .018 + .085 * h(8) ** 2.6, .15, 17, .55 + .40 * h(9), .25, .34]; });
    // It breaks forward: off the lip as it goes over, then off the crest of the surf all the way out, each drop on its own line; spray and mist torn back over it, white water thrown on before it.
    fine(this.burst, 1000, 7, h => { const w = TAU * h(0), t = TURN + .02 + .40 * h(1), q = lip(t, w, .70 + .32 * h(2)), v = 13 + 17 * h(3); return [t, q.x, Math.max(.6, q.y), q.z, v * Math.cos(w) + 3 * (h(4) - .5), 2 + 8 * h(5), v * Math.sin(w) + 3 * (h(6) - .5), .40 + .50 * h(7), .016 + .085 * h(8) ** 2.8, .25, 22, .55 + .42 * h(9), .4, .34]; });
    fine(this.burst, 1500, 17, h => { const w = TAU * h(0), t = TURN + .20 + .92 * h(1) ** .9, R = this.surf(t) + 1.2 * h(2), v = 20 + 20 * h(3); return [t, T.x + R * Math.cos(w), this.surfHigh(t) * (.65 + .5 * h(4)), T.z + R * Math.sin(w), v * Math.cos(w) + 4 * (h(5) - .5), 3 + 9 * h(6) ** 1.4, v * Math.sin(w) + 4 * (h(7) - .5), .35 + .45 * h(8), .015 + .080 * h(9) ** 3, .3, 24, .52 + .42 * h(10), .4, .34]; });
    each(100, 10, h => { const w = TAU * h(0), t = TURN + .12 + .95 * h(1), R = this.surf(t) + .5, v = 19 + 15 * h(3); this.puffs.add(t, T.x + R * Math.cos(w), this.surfHigh(t) * (.7 + .5 * h(2)) + .4, T.z + R * Math.sin(w), v * Math.cos(w), 1.5 + 4.5 * h(4), v * Math.sin(w), .40 + .34 * h(5), 1.0 + .6 * h(6), 2.9 + 1.8 * h(7), h(8), .28 + .24 * h(9)); });
    each(34, 12, (h, j) => { const w = TAU * (j * .618 + .3 * h(0)), t = TURN + .15 + .75 * h(1), R = this.surf(t) + 1, v = 18 + 12 * h(2); J.add(t, T.x + R * Math.cos(w), this.surfHigh(t) * .8, T.z + R * Math.sin(w), v * Math.cos(w), 3 + 6 * h(4), v * Math.sin(w), .20 + .34 * h(5) ** 1.6, h(6), .10 + .06 * h(7), 30, .40, 3); });
    // What was thrown high comes down in heavy rain, straight or outward, and leaps where it strikes.
    const falls = (h: (o: number) => number) => { const w = TAU * h(0), R = 1.5 + 17 * Math.sqrt(h(1)), y = 13 + 7 * h(2), v = 25 + 9 * h(3), at = TURN + .30 + 2.0 * h(4) ** 1.7; return { w, R, y, v, at, down: at + y / v }; };
    fine(this.rain, 1900, 9, h => { const q = falls(h), o = 1.0 + 2.0 * h(5); return [q.at, T.x + q.R * Math.cos(q.w), q.y, T.z + q.R * Math.sin(q.w) * .9, o * Math.cos(q.w), -q.v, o * Math.sin(q.w), q.y / q.v, .020 + .044 * h(6) ** 2, .0, 0, .54 + .38 * h(7), 0, .72]; });
    fine(this.drip, 1150, 18, h => { const q = falls(h), w = TAU * h(8), v = .8 + 2.6 * h(9), o = 1.6 + 1.6 * h(10); return [q.down + .02 * h(11), T.x + (q.R + .15) * Math.cos(q.w), .12, T.z + (q.R + .15) * Math.sin(q.w) * .9, v * Math.cos(w) + o * Math.cos(q.w), 2.4 + 4.2 * h(12), v * Math.sin(w) + o * Math.sin(q.w), .22 + .26 * h(13), .013 + .036 * h(14) ** 2, .2, 17, .56 + .34 * h(15), .1, .24]; });
    // It pours off the slabs, off the guard of the sword; the two weaker rings throw a little before them; mist goes out low over the stone.
    fine(this.thrown, 760, 205, h => { const w = TAU * h(0), R = 2.5 + 9.5 * Math.sqrt(h(1)), at = 4.25 + 2.0 * h(2) ** 1.2, v = 1.4 + 2.2 * h(3); return [at, T.x + R * Math.cos(w), .55 + .45 * h(4), T.z + R * Math.sin(w), v * Math.cos(w), .3 + .8 * h(5), v * Math.sin(w), .30 + .22 * h(6), .014 + .028 * h(7) ** 2, .2, 15, .50 + .34 * h(8), .1, .30]; });
    fine(this.rain, 420, 10, h => { const s = .22 + .10 * h(0), x = (h(1) - .5) * 3.1, at = 4.2 + 2.6 * h(2), y = LONG * (s + .5 - SUNK); return [at, T.x + x, y * this.up.y + .4, T.z + y * this.up.z + .5, .3 * (h(3) - .5), -.4 * h(4), .2, .75 + .35 * h(5), .018 + .035 * h(6) ** 2, .1, 13, .6 + .35 * h(7), .1, .28]; });
    ([0, 1] as const).forEach(i => fine(this.drip, 620, 30 + i, h => { const w = TAU * h(0), t = AFTER[i] + .14 + 1.0 * h(1), R = this.ring(i, t) + .8, v = [13, 8][i]! + 9 * h(2); return [t, T.x + R * Math.cos(w), .3 + .95 * this.ringHigh(i, t), T.z + R * Math.sin(w), v * Math.cos(w), 1.5 + 4 * h(3), v * Math.sin(w), .25 + .25 * h(4), .014 + .044 * h(5) ** 2.4, .4, 17, .52 + .34 * h(6), .3, .30]; }));
    ([0, 1] as const).forEach(i => each([30, 22][i]!, 230 + i, h => { const w = TAU * h(0), t = AFTER[i] + .30 + .75 * h(1), R = this.ring(i, t) + .9, v = [17, 10][i]! + 8 * h(2); this.puffs.add(t, T.x + R * Math.cos(w), this.ringHigh(i, t) * (.55 + .5 * h(3)) + .2, T.z + R * Math.sin(w), v * Math.cos(w), .8 + 2.2 * h(4), v * Math.sin(w), .26 + .22 * h(5), .7 + .4 * h(6), 2.0 + 1.1 * h(7), h(8), .20 + .16 * h(9)); }));
    each(28, 11, h => { const w = TAU * h(0), R = 2 + 11 * Math.sqrt(h(1)); this.puffs.add(4.35 + 2.4 * h(2), T.x + R * Math.cos(w), .35 + .4 * h(3), T.z + R * Math.sin(w) * .85, (3.5 + 3 * h(10)) * Math.cos(w), .35 + .5 * h(4), (3.0 + 3 * h(10)) * Math.sin(w), 1.1 + .7 * h(5), 1.3 + .6 * h(6), 3.2 + 1.8 * h(7), h(8), .10 + .08 * h(9)); });
    // Light and drops into which the sword goes.
    fine(this.rain, 420, 13, h => { const s = h(0), y = LONG * .98 * s * (1 - SUNK); return [FADE - .02 + .34 * (1 - s) + .12 * h(1), T.x + (h(2) - .5) * 1.9, .6 + y * this.up.y, T.z + y * this.up.z, 1.6 * (h(3) - .5), .5 + 1.6 * h(4), 1.2 * (h(5) - .5), .45 + .35 * h(6), .018 + .035 * h(7) ** 2, .8, -1.2, .6 + .35 * h(8), .9, 0]; });
    // ── The glass: the viewer stands so near that the sea hits it. All seconds here are those on the watch ──
    { const g = this.glass, A = h.camera.aspect, dent = this.on(T.x, 1.0, T.z); g.start(seed, A); this.spare(hero);
      later(1, 1, () => { g.handful(MEETS - .02, 26, .24); g.splash(HIT + HOLD, { large: 3, big: 8, small: 84, from: dent }); g.sheet(HIT + HOLD + .055, 1); }, 200); later(1, 1, () => g.suds(HIT + .42, 420), 450);
      later(1, 1, () => { /* the surf breaks over the glass as it leaves */ g.splash(4.44, { large: 2, big: 7, small: 60, from: dent }); g.sheet(4.50, .9); g.mist(4.62, .8, 1.5); g.dry(6.7); }, 200); }
    J.gone.value.set(4.75, 5.1);
  }
  private begin() {
    const h = this.host;
    this.sway.start(h.view?.world); this.active = this.group.visible = true; // What stands on the ground is drawn after it, and so are the solids of the other skills.
    const solid = (o: THREE.Object3D, own: THREE.Object3D | null) => { if (o === own) return; const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && !m.transparent && o.renderOrder < 6) this.orders.push([o, o.renderOrder]); for (const c of o.children) solid(c, own); }; for (const o of h.view?.actors() ?? []) solid(o, null); const fx = h.scene.getObjectByName("fx"); if (h.view && fx) solid(fx, this.group.parent); this.update(0);
  }
  /** A place on the picture, 0…1. */
  private on(x: number, y: number, z: number) { const v = this.a.set(x, y, z).project(this.host.camera); return { x: .5 + v.x * .5, y: .5 + v.y * .5 }; }
  /** What the glass leaves free: him, and the sword. */
  private spare(who: THREE.Vector3) { const { T, glass } = this, A = this.host.camera.aspect, me = this.on(who.x, 1.0, who.z), foot = this.on(T.x, LEVEL, T.z), top = this.on(T.x, LEVEL + .72 * LONG * this.up.y, T.z + .72 * LONG * this.up.z); glass.guard([{ x: me.x * A, y: me.y, r: .085 }]); glass.spare({ x: foot.x * A, y: foot.y - .03 }, { x: top.x * A, y: 1.05 }, .15, { x: me.x * A, y: me.y, r: .11 }); }
  update(dt: number) {
    if (!this.active) return; const h = this.host, was = this.clock, next = this.real + dt, r60 = Math.round(next * 60) / 60, t = this.clock = held(this.real = Math.abs(next - r60) < 1e-9 ? r60 : next), step = t - was; this.plan(450 * Math.max(1, dt * 60)); const passed = (s: number) => was < s && t >= s; if (t >= END) { this.clear(); return; }
    const { now, T, a, frame, flares } = this, still = this.reduced ? .5 : 1; this.tone.time.value = t; frame.pass.enabled = true; frame.still(); flares.begin(); this.hide();
    this.sway.begin(); h.caster(now).setY(0); this.far = this.reach(); { const gone = now.distanceTo(this.hero); this.stand.set(now.x - T.x, now.z - T.z, ease((gone - .5) / 1.1)); if (gone > .2) this.spare(now); } { const v = a.copy(now).setY(1.3).project(h.camera); (frame.pass.material.uniforms.uHero!.value as THREE.Vector3).set(.5 + v.x * .5, .5 + v.y * .5, .045); }
    // The hero stands in a small clear place of his own, with a rim of light, from the first water to the last.
    const own = ease((t - .55) / .3) * (1 - ease((t - LEFT - .2) / .6)); KEEP.value.set(now.x, .85, now.z, own); flares.add(0, a.copy(now).setY(.75), 2.5, .24 * own); flares.add(0, a, 1.15, .22 * own); frame.lamp(5, a.setY(1.6), a, 1.7, 7 * own * (1.15 - .6 * clamp(this.lit)));
    if (!this.taken && h.view && !this.dry) { this.taken = true; h.dim(1); this.print.take(h.view, h.camera, [this.group.parent, ...h.view.actors()], h.daylight()); } if (!this.raised && t > .05) { this.raised = true; for (const [o, n] of this.orders) o.renderOrder = 6 + .01 * Math.max(0, n); } this.sway.disc(t <= HIT || !h.view);
    // While the sword calls, the grain of the sea runs in to it; after the blow it runs away from it.
    const calm = 1 - .94 * ease((t - STILL + .08) / .08); this.run += (t < MEETS ? 0 : t <= HIT ? -(1.2 + 3.4 * this.beat(t)) * ease((t - MEETS) / .3) * calm : t < TURN ? 1 : 3.2) * step; if (t > CALL && t <= HIT) { this.pull += (.5 + 1.9 * this.beat(t)) * calm * step; this.spin += (.05 + .12 * this.beat(t)) * calm * step; } this.wallRun += mixTo(-.55, 5.5, ease((t - 2.95) / .5)) * step; this.wallDown = 0; this.jets.show(t); this.jets.pit.value.w = 0; this.glow.set(this.T.x, 4, this.T.z, t < BLOW ? .10 * ease((t - CALL) / .5) : .9 * Math.exp(-Math.max(0, t - BLOW) * 3) + .16 + .22 * this.beats(t)); this.puffs.show(t); this.chunks.lamp.value.w = 0; this.collars.begin(); this.chunks.begin();
    this.surface(t); this.bodies(t, still); this.blade(t); this.foes(t, still); this.chunks.end();
    { const wet = ease((t - MEETS) / .3) * (1 - ease((t - TURN) / .2)) * (t > BLOW ? .5 : 1); if (wet > .05) this.sway.feet(T, 17, (x, y, z, wide, r) => { if (y > .6 || wide < .65 /* 0.85 m of the world */ || r < this.hole(t) + 1 ) return; this.collars.add(x, (t < BLOW + .5 ? this.bowl(r, t) : LEVEL) + this.swellHigh(t) * swellAt(x, z, t) + .22, z, wide * .95, .8, .5, .15, .62 * wet * fade(r, 13, 4)); }); this.collars.end(); }
    // The hall: down with the light of day as the sea comes, dark while the sword draws up; black round the flash of the blow, then wide open; so again when the column bursts; a storm sky after.
    const age = t - BLOW, late = t - TURN, rel = this.real - HIT, dark = ease((t - STILL + .10) / .10), hall = t < BLOW ? mixTo(1 - .56 * ease(t / .22), .15, ease((t - RAISE + .30) / .40)) - .07 * this.beat(t) + .10 * (bell(t, CALL + .20, .13) + bell(t, 1.62, .11) + bell(t, 1.98, .12)) * (1 - dark) - .05 * dark : (age < .05 ? .08 : mixTo(.08, mixTo(.72, .46, ease((age - .10) / .5)), ease((age - .05) / .05))) + (.08 * ease(late / .5) + .46 * ease((t - 6.2) / 1.7)) * (late > 0 ? 1 : 0); h.dim(hall); this.asked = hall; const K = Math.min(hall, h.daylight()); this.lit = K; this.inks(h.view?.renderer); { const u = frame.pass.material.uniforms; u.uDim!.value = Math.max(.12, Math.min(1, K)); u.uCast!.value = .16 * ease(t / .6) * (1 - ease((t - BLOW) / .15)); }
    const hang = t < BLOW ? .24 * clamp(t / 1.2) : .34 * fade(t, 5.2, 2.0), light = t < BLOW ? .22 : .5, front = t < BLOW ? 0 : 1.1 * (1 - Math.exp(-age * 5)) + .25 * ease(late / .8); this.air.set(t, hang * still, light, a.copy(T).setY(2.5), h.camera, front, 0, this.seed);
    if (passed(STROKE)) h.jolt(5, .25); FRONTS.forEach(f => { if (passed(f.at + .1)) h.jolt(3, .4); }); if (passed(MEETS)) h.jolt(8, .5); for (const q of [CALL + .06, 1.54, 1.86]) if (passed(q)) h.jolt(5, .35); if (passed(HIT + .002)) h.jolt(30, .7); if (passed(BLOW + .3)) h.jolt(6, .6); if (passed(TURN + .24)) h.jolt(22, .6); if (passed(TURN + .46)) h.jolt(12, .7); for (const q of AFTER) if (passed(q)) h.jolt(5, .4);
    if (!this.reduced) { if (t > HIT && age < .8) frame.jolt(Math.max(0, age), 28 * Math.exp(-Math.max(0, age) * 5.5)); if (late > .2 && late < 1.5) frame.jolt(late, 20 * ease((late - .2) / .08) * Math.exp(-(late - .2) * 2.6)); if (t > .35 && t < MEETS) frame.jolt(t, 4 * ease((t - .35) / .6)); if (t >= MEETS && t < CALL + .2) frame.jolt(t, 6 * Math.exp(-(t - MEETS) * 7)); if (t > CALL && t < STILL - .03) frame.jolt(t, (2.2 + 2.0 * ease((t - RAISE) / .2)) * this.beat(t));
      // The blow is let go: the picture is driven down along the blade and comes back.
      if (rel > HOLD + .002 && rel < .55) { const q = rel - HOLD, k = (frame.pass.material.uniforms.uShake as { value: THREE.Vector2 }).value; k.y += 40 / 1080 * Math.exp(-q * 8.5) * Math.cos(q * 40); } }
    { const v = this.c.copy(T).setY(3).project(h.camera), go = this.real - HIT - HOLD; this.glass.light(.5 + v.x * .5, .5 + v.y * .5, t < CALL ? .25 : t < HIT ? .5 : .55 + 1.5 * (go > 0 ? Math.exp(-go * 5) : 1)); this.glass.update(this.real); }
    for (const s of [this.drops, this.spray, this.rain, this.burst, this.edge, this.thrown, this.drip]) s.flush(); flares.end();
  }
  /** The light of the sword beats once with each ring of water that leaves it. */
  private beats(t: number) { return bell(t, TURN + .22, .14) + .85 * bell(t, AFTER[0] + .06, .15) + .75 * bell(t, AFTER[1] + .06, .16); }
  /** Height of the swell (m): it grows, is flattened under the sword as that draws up, is wild after the blow, goes with the water. */
  private swellHigh(t: number) { return t < BLOW ? (.36 + .22 * bell(t, CALL + .15, .25)) * ease((t - .3) / .5) * (1 - .75 * ease((t - RAISE) / .25)) : .16 + .24 * ease((t - BLOW) / .5); }

  // ── One sea ──
  private surface(t: number) {
    if (this.left(t)) return;
    const age = t - BLOW, R = this.hole(t), u = this.up, tip = this.tipAt(t), call = ease((t - CALL) / 1.1), o: Partial<DeepLook> = { fill: 1, level: LEVEL, swell: this.swellHigh(t), run: this.run, gain: 1 };
    if (t < MEETS + .16) { o.walls = 1 - ease((t - MEETS) / .15); FRONTS.forEach((f, i) => { const w = this.sea.walls[i]!; const o1 = this.way(i, t) - f.R; w.set(this.T.x + f.x * o1, this.T.z + f.z * o1, f.R - 3.4 + 8 * ease((t - Math.min(f.there, SHUT) + .19) / .14), t > f.at ? 1 : 0); }); o.edge = 7 + Math.max(...FRONTS.map((f, i) => t > f.at ? Math.min(34, -this.way(i, t)) : 34)) + Math.max(0, this.far - 39) * (1 - ease((t - .2) / .5)) - 22 * ease((t - 1.10) / .16); o.gain = ease((t - .24) / .06); }
    o.rim = 0; o.caps = t < BLOW ? .42 * ease((t - .5) / .4) * (1 - .7 * ease((t - MEETS) / .5)) : .45 * ease((age - .14) / .2) * (1 - ease((age - .4) / .5));
    const s1 = t - HIT; if (t > CALL && t <= HIT) { const k = this.beat(t), still1 = ease((t - RAISE - .04) / .24); o.level = LEVEL + RISE * k; o.dent = DIP * k; o.wide = 2.6 + 4.4 * k; o.gloom = 1.0 * k; o.radial = .92 * ease((t - CALL) / .3); o.drawn = ease((t - CALL) / .28) * (1 - .55 * still1); o.pull = this.pull; o.whirl = this.spin; o.slope = .115; o.reach = 30 - 6 * k - 13 * still1; o.under = (.10 + .50 * k) * ease((t - CALL) / .4); o.underTo = 1.6 + 1.5 * k; o.draw = .30 * ease((t - CALL) / .4) * (1 - .8 * still1); o.come = 3 * this.pull; }
    else if (s1 > 0 && age < .45) o.level = LEVEL + RISE * fade(age, .02, .42);
    // Its shadow: long and soft while the sword is high, short and black as it comes.
    if (t > MEETS - .08 && t < MEETS + .5) { const q = t - MEETS + .08; o.boilTo = 5.5; o.boil = .75 * ease(q / .08) * fade(q, .12, .40); }
    if (t < BLOW) { const far = clamp(tip / (HIGH + 1.0)), s = .45 + .55 * ease((t - .35) / .8); o.sx = 3.6 * s * (.6 + .4 * far); o.sz = 7.6 * s * (.6 + .4 * far); o.shade = (.62 + .26 * call) * ease((t - .25) / .5); o.broad = 1.0 * s; }
    // The blow: the sea is driven down round the blade into a deep dent, lit from below; the white front races off over it to the edges of the court; then it tears open.
    if (s1 > 0 && age < .20) { o.dent = (DIP + .9 * ease(s1 / .045)) * fade(age, .03, .11); o.wide = mixTo(7.0, 4.3, ease(s1 / .04)) + 34 * Math.max(0, s1 - .05); o.ring = s1; o.rings = .5 * fade(s1, .10, .1); o.under = 2.0 * fade(s1, .03, .10); o.underTo = 2.3 + 9 * s1; o.radial = .92; }
    { const g = since(t); if (g > 0 && g < .80) { o.front = this.race(g); o.shock = fade(g, .30, .48); o.blast = 1; o.bank = 1.25 * ease(g / .05) * fade(g, .28, .50); } }
    if (R > .05) { o.hole = t > TURN ? mixTo(R - .15, this.surf(t) - 1.8, ease((t - TURN - .10) / .35)) : R - .15; o.seed = .37; o.lobe = 1.05 - .75 * ease((t - TURN) / .5); o.radial = ease(age / .4); }
    // The surf drives the sea before it: it heaps up at its foot and foams.
    if (t > TURN) { const q = t - TURN; o.front = this.surf(t) + 7; o.shock = .6 * ease(q / .3); o.blast = .55 * ease(q / .3); o.caps = .5 * ease(q / .4); }
    for (let i = 0; i < RIPS; i++) this.sea.rips[i]!.z = 99;
    const glow = t < BLOW ? .34 + .50 * call : .9 + 1.6 * Math.exp(-age * 5); this.sea.lamp.set(this.T.x, Math.max(1.6, (Math.max(0, tip) + 3.0) * u.y), this.T.z + 1.2, glow * ease((t - .1) / .4)); this.sea.show(this.mid, this.T, o);
  }

  // ── The bodies of water that stand on it ──
  private bodies(t: number, still: number) {
    const { T, a, b, frame, flares } = this, age = t - BLOW, late = t - TURN; this.opening(t); if (age < 0) return;
        // The hole: the sea stands round it. It opens, leans out; its throw spent, it goes over its own foot, outward, and breaks forward.
    if (t > HIT && t < TURN + .60) { this.main.mesh.material.depthWrite = late < .16; this.main.show(T, LEVEL, this.crown(t)); }
    // The ring of surf: six arcs that run into one another, none like the next; then the two weaker rings, low, in the same water.
    if (late > .02 && !this.left(t)) { const R = this.surf(t), H = this.surfHigh(t); ARCS.forEach(([to, high, ahead, slow], i) => { const q = late - slow, r1 = R * (1 + (ahead - 1) * ease(late / .6)); this.fronts[i]!.show({ x: T.x, z: T.z, r: r1, to, half: r1 * .84, h: Math.max(.05, H * high), over: ease((q - .06) / .42), tear: .10 + .42 * ease((q - .55) / .6), gain: ease(q / .07), joined: true, seed: FRONTS[i]!.seed, base: .05, lamp: b.copy(T).setY(4), light: .9, now: t }); }); }
    // Behind it the water of the fallen wall is still on its way out, thick over the broken slabs; it thins, tears off the foot of the sword and at last only runs in the cracks.
    if (t > 4.60) this.sheet.show(T, { from: 2.4 + 27 * Math.max(0, (t - 4.72) / 1.40) ** 1.35, to: 3 + 34 * ((t - 4.60) / .52) ** .88, thick: .66 * (1 - .78 * ease((t - 4.84) / 1.15)), left: ease((t - 4.60) / .12) * fade(t, 6.20, .75), light: 1.0 + 1.5 * this.beats(t), gain: ease((t - 4.60) / .14) * fade(t, 6.75, .3) });
    // Two after-waves, each swelling out of the wet ground at the foot of the sword on its beat of light.
    ([0, 1] as const).forEach(k => { const q = t - AFTER[k]; if (q > 0) this.bores[k]!.show(T, { r: this.ring(k, t), h: this.ringHigh(k, t), back: [8.5, 7][k]!, seed: [.31, .77][k]!, light: (1.0 + .9 * this.beats(t)) * (.44 + .56 * ease(q / .6)), torn: ease((q - [.75, .80][k]!) / .85), gain: ease(q / .10) * fade(q, [1.10, 1.00][k]!, .50) }); });
    if (late > .1) this.runoff.show(T, { bare: this.surf(t) - 3.0, dry: t < DRY ? -9 : -4 + 32 * clamp((t - DRY) / 1.25) ** 1.25, runs: ease((t - TURN - .35) / .35) * fade(t, 6.1, 1.1) * (1 + ease((t - 4.62) / .35)), gain: ease((late - .1) / .2) * fade(t, 7.55, .5), light: 1.0 + 1.6 * this.beats(t) });
    // The bared floor breaks round the blade; its slabs lie wet in the light of the sword; when the sea has gone they are still there, broken and wet, and sink back into place from the rim inward.
    const back = ease((t - MEND - .10) / .5), open = ease((age - .10) / .35); this.broken.show(T, { stand: this.stand, dim: Math.min(1, this.lit / this.asked) * (1 - .30 * fade(age, 2, 2) * (1 - back) - .16 * ease(late / .5) * (1 - ease((t - DRY) / 1.0))), heave: .95 * open * (1 - .45 * ease((age - .6) / .6)) * still, loft: (.55 * bell(t, BLOW + .55, .30)) * still, crater: .30 * open, run: .1 + age * 2.6, glow: 0, seam: 0, lamp: b.copy(T).setY(3.4), wet: 0, stain: 0, shine: (1.8 - .85 * ease(late / .6)) + 2.4 * fade(age, .5, 1.0) + 2.3 * this.beats(t), gloss: open * (1 - back), dry: mixTo(99, 9.2, ease((t - TURN - .15) / .3)), pour: .62 * ease((t - TURN - .30) / .3) * fade(t, 5.9, .9), stream: ease((t - 4.66) / .35) * fade(t, 6.05, .95), dryIn: t < DRY ? -9 : -4 + 20 * clamp((t - DRY) / .95) ** 1.2, shore: t < MEND ? 99 : 15.5 - 18.5 * clamp((t - MEND) / .60) ** .9 });
    this.chunks.hurl(T, age - .06, this.seed, 30, 7, 10, 3, 5.5, G, 1.0, 0); this.chunks.ride(T, t, this.near, TURN + .14, LEVEL, this.seed, 26, 90); this.chunks.ride(T, t, w => (5 + 21 * (t - 4.62)) * (.45 + .75 * Math.abs(Math.sin(w * 7.3 + 1))), 4.62, .22, this.seed + 3, 26, 130); this.chunks.lamp.value.set(T.x, 4, T.z, 1.1 * fade(t, LEFT, 1.2) + .35);
    // Light: of the blow, of the blade in the hole, of the column from inside.
    const flash = Math.exp(-age * 9); this.jets.pit.value.set(T.x, 2.5, T.z - 1, .8 * Math.exp(-age * 3)); if (age > .04) flares.add(0, a.copy(T).setY(1.8), 10, .55 * Math.exp(-(age - .04) * 9) * (.30 + .70 * ease((age - .08) / .06)));
    frame.lamp(6, a.copy(T).setY(2.5), a, 13, 34 * flash * ease((age - .045) / .03) + 3 * fade(t, 7.8, .8)); 
    this.bulb.position.set(T.x, 3.6, T.z); this.bulb.intensity = 330 * flash * ease((age - .045) / .03) + (85 + 60 * this.beats(t)) * fade(t, FADE, .5); if (late > 0) { const k = this.beats(t); if (k > .03) { flares.add(0, a.copy(T).setY(1.6), 8.5, .55 * k); flares.add(0, a.copy(T).addScaledVector(this.up, 4.5), 6, .40 * k); } }
  }
  /** The call of the sword and what answers it: a stroke of light over the ground; four breakers from beyond the edges; they clap together under it and leap up round the blade. */
  private opening(t: number) {
    const { T, a, b, frame, flares } = this, q = t - STROKE, up = this.up; if (t > MEETS + .5) return;
    if (q > 0 && q < .75) { this.stroke.show(this.mid, T, 1 + 62 * q, 1.25 * fade(q, .20, .42), .55 * fade(q, .15, .5)); frame.lamp(2, a.copy(T).setY(1), a, 7, 16 * fade(q, .04, .35)); }
    FRONTS.forEach((f, i) => { const s = t - f.at, end = Math.min(f.there, SHUT); if (s <= 0 || t > f.there + .16) return; const o = this.way(i, t) - f.R, k = clamp(s / (f.there - f.at)); this.fronts[i]!.show({ x: T.x + f.x * o, z: T.z + f.z * o, r: f.R, to: Math.atan2(f.z, f.x), half: f.half * (.70 + .30 * Math.min(1, Math.abs(o + f.R) / 20)), h: this.rise(i, t), over: ease((k - .34) / .60), tear: .80 * ease((t - end + .10) / .14), gain: ease(s / .10) * (1 - ease((t - end + .06) / .12)), seed: f.seed, base: 1.25, lamp: b.copy(T).setY(5), light: .55, now: t }); });
  }
  // ── The sword ──
  /** How far its point is from the sea, along the blade (m; below: < 0): it hangs low over the bowl it makes, draws up, and falls once. */
  private tipAt(t: number) { if (t >= HIT) return -SUNK * LONG; const hang = HIGH + .9 * (1 - ease(t / .5)) + .06 * Math.sin(Math.min(t, STILL) * 2.1) + 3.0 * ease((t - RAISE) / (STILL - RAISE)); if (t <= GO) return hang; return hang + (-SUNK * LONG - hang) * (t - GO) / (HIT - GO); }
  private long(t: number) { return LONG * (.90 + .10 * ease(t / .30)); }
  private blade(t: number) {
    const w = this.sword, m = w.material.uniforms, { T, p, d, up, a, b, flares } = this, L = this.long(t), tip = this.tipAt(t), age = t - BLOW, late = t - TURN, gone = t < 1 ? 1 - ease((t - .01) / .12) : ease((t - FADE) / .5), call = ease((t - CALL) / 1.1); d.copy(up).negate(); a.copy(T).setY(LEVEL * .6); p.copy(a).addScaledVector(up, tip + .5 * L); if (!this.reduced) { const q = t <= HIT ? (.010 + .045 * ease((t - RAISE) / .25)) * (1 - ease((t - STILL + .05) / .05)) : .10 * Math.exp(-age * 7) ; p.x += q * Math.sin(t * 71); p.y += q * Math.sin(t * 89); }
    this.drive(t, a, L);
    if (gone >= 1) return; layBlade(w, p, d, L, this.host.camera.position); w.scale.set(L * SLIM, L, L * SLIM); w.visible = true; w.renderOrder = age > 0 && t < TURN + .42 ? 4.9 : 15;
    // Light runs down it from the hilt to the point; after the blow the steel is bright and wet.
    const k = clamp(t / 1.4), run = clamp((t - .02) / .24), hot = t < STILL - .08 ? 0 : t <= HIT ? ease((t - STILL + .08) / .08) : Math.exp(-(t - HIT) * 6), burn = .55 * hot + (age < 0 ? .12 + .55 * bell(t, STROKE, .09) + .20 * bell(t, MEETS + .06, .14) + .62 * this.beat(t) : .20 + .55 * Math.exp(-age * 1.6) + (late > 0 ? .45 * this.beats(t) : 0)), f = [.8, .54, .62, .62, .72]; for (let i = 0; i < 5; i++) { const c = RAMP[i]!; this.own[i]!.set(c[0]!, c[1]!, c[2]!).multiplyScalar(f[i]!).lerp(this.b.copy(this.tone.steel[i]!), 1 - clamp(.15 + .7 * burn)); }
    // The steel itself burns, as in Hồi Kiếm: white along the ridge, blue in the flanks, currents that run to the point, edges like a razor.
    m.uReal!.value = .30; m.uFill!.value = age < 0 ? .20 + .55 * run : .6; m.uVein!.value = 1.0 + .3 * k; m.uHot!.value = .02 + .10 * burn + .30 * hot; m.uWide!.value = 0; m.uMelt!.value = .16 + .36 * burn + .30 * hot; m.uGlow!.value = 1.0 + .25 * burn + .45 * hot; m.uCool!.value = 0; m.uErode!.value = clamp(gone); m.uGripCool!.value = 0; m.uBody!.value = 4; m.uSeed!.value = 1.7; m.uLen!.value = 1.4;
    if (t > CALL && t < STILL) for (const at of [CALL, 1.52, 1.84]) { const q = (t - at) / .34; if (q > 0 && q < 1) { const y = -.47 + .86 * q * (1.4 - .4 * q); flares.add(0, a.copy(p).addScaledVector(up, y * L), 4.6, .80 * Math.sin(Math.PI * q) ** .8); flares.add(0, a.copy(p).addScaledVector(up, (y - .11) * L), 3.0, .50 * Math.sin(Math.PI * q)); } }
    if (t > STILL - .08 && t <= HIT) { flares.add(0, a.copy(p), 9, .34 * hot); flares.add(0, a.copy(p).addScaledVector(up, -.30 * L), 4.2, .55 * hot); flares.add(3, a.copy(p).addScaledVector(up, -.47 * L), 5.5, .80 * hot * (t > GO ? 0 : 1), 1, .37); }
    if (t > RAISE && t < GO) { const q = ease((t - RAISE - .02) / .34); flares.add(0, a.copy(p).addScaledVector(up, (-.48 + .92 * q) * L), 3.8, .75 * Math.sin(Math.PI * clamp(q * .9 + .08))); }
    if (t <= HIT) { for (const q of [run, clamp((t - CALL - .05) / .50), clamp((t - CALL - .42) / .45)]) if (q > 0 && q < 1) { const s = .30 - .78 * ease(q); flares.add(0, a.copy(p).addScaledVector(up, s * L), 3.4, .55 * Math.sin(Math.PI * q) + .15); } flares.add(0, a.copy(p).addScaledVector(up, -.49 * L), 2.6 + 3.0 * call, (.16 + .5 * call) * ease((t - .3) / .4)); flares.add(0, a.copy(p), 11, .13 * ease(t / .6)); this.bulb.position.copy(p).setY(Math.max(3, p.y * .6)); this.bulb.intensity = (30 + 45 * call) * ease(t / .4); this.frame.lamp(0, a.copy(p).addScaledVector(up, -.45 * L), b.copy(p).addScaledVector(up, .4 * L), 3.4, 3.4 * ease((t - .2) / .6)); }
    if (late > .4) { const on = ease((late - .4) / .4) * (1 - ease((t - 6.5) / .6)); this.rills.show(w, SUNK - .5 - .02, .27, .046, .15 + .75 * ease((late - .4) / 2.0), on, this.seed * .21 % 1); flares.add(0, a.copy(T).addScaledVector(up, 3.4), 8.5, .20 * on); }
  }

  /** The way down and the blow. In the air: a shaft of light, the sword's own echoes, a torn bell of air and spray round it. At the sea: it stands dead still, a short flash at the point; then the air it brought with it bursts out over the water. */
  private drive(t: number, foot: THREE.Vector3, L: number) {
    const rel = this.real - HIT, go = rel - HOLD; if (t <= GO || go > .45) return; const { T, up, d, b, c, flares, frame } = this, tip = this.tipAt(t), seed = this.seed * .37 % 1, eye = this.host.camera.position, soft = this.reduced ? .6 : 1;
    this.spear.show(b.copy(foot).addScaledVector(up, tip - .9), c.copy(foot).addScaledVector(up, 27), 1.55 + .5 * ease(go / .1), clamp((go - .01) / .28), (t <= HIT ? 1 : .85) * soft, seed);
    if (go < .10) for (let i = 0; i < 4; i++) { const was1 = this.tipAt(Math.max(GO, Math.min(t, HIT) - (i + .7) / 90)); this.echoes.show(i, b.copy(foot).addScaledVector(up, was1 + .5 * L), d, L, SLIM, eye, (.95 - .20 * i) * (1 - ease(go / .10)) * soft); }
    // The bell: open and torn already as it leaves, wider with every frame; it goes on where the sword stops.
    const x = clamp((Math.min(t, HIT) - GO) / (HIT - GO)), open = go > 0 ? 1 - (1 - clamp(go / .22)) ** 2.4 : 0;
    this.bell.set(b.copy(foot).addScaledVector(up, Math.max(.4, tip + 1.6)), d, { r: 1.9 + 1.7 * x + 4.6 * open, l: 6.5 + 2.5 * x - 3 * open, bow: .60, tear: .34 + .72 * ease((go + .01) / .26), gain: 3.0 * soft * (go > 0 ? fade(go, .04, .22) : 1), heat: 1.05 - .35 * open, shell: 2.6, lobe: .45, bend: .012 * soft * (go > 0 ? fade(go, .02, .10) : 1), seed: seed * 7 });
    if (go > 0) { const w = 1 - (1 - clamp(go / .26)) ** 2.2; this.gust.set(b.copy(foot).setY(LEVEL + .4), d, { r: 2.5 + 9.5 * w, l: 1.6 + 3.4 * w, bow: .72, tear: .30 + .78 * ease(go / .27), gain: 1.3 * soft * fade(go, .05, .16), heat: 1.0 - .4 * w, shell: 3, lobe: .5, bend: .010 * soft * fade(go, .04, .12), seed: seed * 11 + 2 }); }
    if (rel < 0) return; const at = b.copy(T).setY(1.3), k = go <= .001 ? 1 - 9 * rel : .55 * (1 - ease(go / .07)); if (k < .01) return;
    flares.add(1, at, 5.2, 2.1 * k, 1, seed * 5); flares.add(3, at, 15, 2.3 * k, 1, seed * 3); flares.add(3, at, 8.5, 1.8 * k, 1, seed * 3 + 2); flares.add(2, at, 27 * (.5 + .5 * k), 1.35 * k, .016, 1); flares.add(0, at, 10, .75 * k);
    if (!this.reduced && go > 0) frame.blur(at, .045 * fade(go, .01, .06)); this.bulb.intensity += 200 * k;
  }

  // ── What stands in it answers; blows, pulls and pushes are the rules' (content/data/tidebreaker.ts) ──
  private foes(t: number, still: number) {
    const { T, a } = this, age = t - BLOW;
    // What stands there leans to the sword in the current, bows to the front of the blow, is laid flat by the wall and the column; the surge takes it with it, and as the sea goes it comes back.
    const far = t <= HIT ? 0 : t < TURN ? (age < .6 ? this.race(since(t)) : this.hole(t) + 3.5) : this.surf(Math.min(t, LEFT)) + 1.5, kick = t <= HIT ? 0 : t < TURN ? (age < .6 ? .60 : .55) : 1.05 * fade(t, LEFT + .1, 1.3); this.sway.step(T, t, (t < CALL ? .16 * bell(t, STROKE + .12, .10) : t <= HIT ? -.42 * this.beat(t) : t > 5.6 ? .04 * Math.sin(t * 2) * fade(t, 7.4, .6) : 0) * still, 22, far, kick * still, 0, t > TURN ? .55 : 0, 26);
    if (t > .2 && t < MEETS + .6) this.sway.gale(T, FRONTS.map((f, i) => ({ x: f.x, z: f.z, on: this.way(i, t), power: ease((t - f.at) / .2) * (1 - ease((t - f.there - .1) / .4)) })), still);
    if (t > CALL && t < BLOW + .25) this.sway.slide(T, (x, z) => this.bowl(Math.hypot(x - T.x, z - T.z), t), 17, 3.4 * this.beat(Math.min(t, HIT)) * fade(t, BLOW, .25) * still, t);
    if (t > 1.0 && t < BLOW + .3) this.sway.ride((x, z) => this.bowl(Math.hypot(x - T.x, z - T.z), t), t, ease((t - 1.0) / .3) * fade(t, BLOW, .3));
    this.sway.swallow(T, t < BLOW + .1 ? 0 : t < TURN ? this.hole(t) + 1.2 : 11.1 * (1 - ease((t - MEND) / .75))); if (t < 1) this.dark.show(this.sway, a.copy(T).setY(3), .5 * ease(t / .2) * (1 - ease((t - .35) / .4)), 3);
  }
}
