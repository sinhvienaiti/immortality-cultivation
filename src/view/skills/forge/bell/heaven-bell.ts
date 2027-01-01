// Source: captures/tu-tien/heaven-bell/r14-final-src/heaven-bell.ts sha256 caca1af645b0 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise; in the game: see below).
/** Thiên Quan Hộ Thể, round 14, as the owner approved it (Claude, 24/12/2026; docs/work/tasks/chuong-r14.md, ghep-chuong.md). In the game since 25/12/2026: the page goes with him
 * while the bell stands (`Skill.carried` in ../bell-look.ts), so all that stands round him needs no care; what lies on the ground is brought back by `lie`. One event and what
 * follows from it: a bright pearl leaves his breast and takes fire over him; because it burns, gold runs down from it and is a great bell, closed all round, that
 * floats and turns; foes try to break it; a claw stops its turning, so it wrenches itself round and shears the claw off; the pearl is struck, all light runs back
 * into it, the bell turns faster and faster and bursts along its turn: a low wave of gold runs to the edges of the court, thick pieces of the wall tumble over the
 * stones; because the pearl still lives it calls its gold home, every piece runs into it as a stream, its characters fly with them, and it sinks into him. */
import * as THREE from "three";
import { gameImages } from "../../../game-assets";
import type { PageLamp } from "../lab/lamp";
import type { LocalCourt } from "../local-court";
import { ElementAir } from "./element-air";
import { makeKit, type Kit } from "../meteor/element-gather-kit";
import { BellBlast } from "./heaven-bell-blast";
import { Cracks } from "./heaven-bell-cracks";
import { BREATH, BURST, CALL, CLAW, END, GONE, HOLD, HOME, HOVER, LANCE, LAND, LIT, MASS, MET, POUR, RISE, SINK, SIZE, STAND, STAY, STILL, TOLLS, TURN } from "./heaven-bell-clock";
import { BellCourt } from "./heaven-bell-court";
import { deep, LEAN, TALL } from "./heaven-bell-forms-shape";
import { MARKS } from "./heaven-bell-kit";
import { Pearl, PEARL_R, PEARL_UP } from "./heaven-bell-pearl";
import { Guard, ROW_Y } from "./heaven-bell-guard";
import { Rubble } from "./heaven-bell-rubble";
import { Runes } from "./heaven-bell-runes";
import { Shards, type Wall } from "./heaven-bell-shards";
import { cast, BLOWS, Veil } from "./heaven-bell-veil";
import { BellWave } from "./heaven-bell-wave";
import type { LabHerd } from "../lab/herd";
import { beat, bindTone, type CardKey, clamp, ease, fade, framePass, groundCards, hash, TAU, tone, Wakes } from "../light-skill-kit";
import type { StarInst } from "../star-ult-cards";
import { buildNoise, Flares, NOISE, type RefractPass, Sparks } from "../sword-guard-v17-kit";

export interface BellHost {
  readonly camera: THREE.PerspectiveCamera;
  readonly herd: LabHerd;
  /** The camera that draws the page, its scene, the shared court, one of the shared lamps. */
  readonly eye: THREE.PerspectiveCamera; readonly scene: THREE.Scene; readonly court: LocalCourt; lamp(colour: number, power: number, reach: number, decay?: number): PageLamp;
  readonly targets: { readonly size: number; alive(i: number): boolean; x(i: number): number; z(i: number): number };
  caster(out: THREE.Vector3): void; glow(rgb: number, k: number): void; act(p: number): void; release(): void;
  blow(i: number, dx: number, dz: number, power: number): void; knock(i: number, dx: number, dz: number, metres: number): void; launch(i: number, dx: number, dz: number): void;
  /** Metres of the world in one of the skill's: he is as tall as ever. */ readonly scale: number;
  dim(k: number): void; mountPass(pass: RefractPass): void; jolt(px: number, s: number): void; /** The whole world stands still for so long. */ still?(ms: number): void; light(at: THREE.Vector3, gain: number): void; upload(t: THREE.Texture): void;
  sound?(id: string, at: THREE.Vector3 | null, o?: { gain?: number; rate?: number; delay?: number }): void;
}
/** How much faster it turns as it drinks the last blow (radians a second); chosen so that it stands at the burst as in round 11 and its pieces fall as they did. */
const SPIN = 9.624;
/** Radius of the last ring over the court, 0…1. */
const RING = (q: number) => 1.2 + 20.5 * (1 - (1 - q) ** 1.7);
/** The three beats of the charge and how far each stirs the court (m): the pearl takes fire, the crown stands, the gold is halfway down. */
const BEATS = [LIT, 1.32, 1.95] as const, PY = TALL + PEARL_UP;
const GOLD = [[.020, .007, .002], [.30, .095, .014], [1.05, .47, .075], [2.5, 1.55, .46], [4.9, 4.1, 2.5]] as const, STEEL = [[.012, .010, .008], [.10, .08, .05], [.34, .28, .18], [.85, .74, .55], [1.5, 1.4, 1.2]] as const;
const soot = [.040, .050, .088] as const, sand = [.27, .245, .25] as const;

/** The final grade keeps gold gold; here deep ember orange, violet and jade must stay what they are too. */
function grade(m: THREE.ShaderMaterial) {
  const swap = (a: string, b: string) => { if (!m.fragmentShader.includes(a)) throw new Error("heaven-bell: the grade moved: " + a); m.fragmentShader = m.fragmentShader.replace(a, b); };
  swap("vec2 hd = (vUv - uHero.xy)", "float violet = smoothstep(1.35, 1.95, c.b / max(c.g, .001)) * smoothstep(.14, .32, peak), jade = smoothstep(1.35, 1.9, c.g / max(c.r, .001)) * smoothstep(.36, .60, peak); own = max(own, max(violet, jade));\n          vec2 hd = (vUv - uHero.xy)");
  swap("max(.75 * set, step(.0005, uBlur)));", "max(.75 * set, step(.0005, uBlur)) * (1. - violet) * (1. - jade));");
  swap("smoothstep(.7, 1.2, c.r) * step(c.b, c.r) * uLemon);", "smoothstep(.7, 1.2, c.r) * step(c.b, c.r) * uLemon * smoothstep(.26, .36, c.g / max(c.r, .001)));");
  // The court is dimmed for the night, what is warm is spared. A breath of gold over blue stone counted as warm too, so the stone behind the clear skin jumped
  // to its full light and the whole bell looked filled. Now only what is truly warm (foes, fire, gold itself) is spared the dimming; a tint keeps its hue only.
  swap("(1. - .56 * set * smoothstep(.02, .12, peak));", "(1. - .56 * uCast * (1. - max(max(smoothstep(.20, .52, (c.r - max(c.g * 1.04, c.b)) / max(peak, .02)) * smoothstep(.03, .10, peak), smoothstep(.45, 1., c.r)), max(violet, jade))) * smoothstep(uHero.z * .55, uHero.z, length(hd)) * smoothstep(.02, .12, peak));"); m.needsUpdate = true;
}
const EULER = new THREE.Euler(), V = () => new THREE.Vector3(), mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** What is left while it only guards, parts of its light at the call: the gold of the wall, how much it covers, the rows of characters, the ring at its edge. */
const STAND_LIGHT = { body: .42, cover: .32, rows: .32, floor: .15 };

export class HeavenBell {
  readonly group = new THREE.Group();
  private readonly tone = tone(GOLD, STEEL, [1, .70, .32], { value: NOISE.value ?? buildNoise() }); private readonly kit: Kit = makeKit(this.tone); private readonly marks: { value: THREE.Texture | null } = { value: null };
  private readonly frame: ReturnType<typeof framePass>; private readonly air: ElementAir;
  /** Gold light of the bell on foes and stones: one of the lamps the skills share. */
  private readonly sun: PageLamp;
  /** For measuring: 1 without the bell and its light, 2 only its light, 3 only its body. */
  bare = 0; private get dark() { return this.bare === 1 || this.bare === 3; }
  readonly veil: Veil; readonly pearl: Pearl; private readonly blast: BellBlast; private readonly court: BellCourt; private readonly rubble: Rubble; private readonly guard: Guard; private readonly runes: Runes; private readonly shards: Shards; private readonly wave: BellWave; private readonly wakes: Wakes; private readonly flares: Flares; private readonly motes: Sparks; private readonly sparks: Sparks;
  private cards!: Record<CardKey, StarInst>; private pools: StarInst[] = [];
  private readonly hero = V(); /** Where he is after the bell has burst; before that the page goes with him. */ private readonly man = V(); /** The place of the cast and the place of the breaks: in the world, and in the metres of the skill now. */ private readonly began = V(); private readonly broke = V(); private readonly stay = V(); private readonly bed = V(); private readonly dust = [V(), V(), V(), V(), V()]; readonly foot = V(); private readonly gem = V(); private readonly top = V(); private readonly rest = V(); private readonly a = V(); private readonly b = V(); private readonly c = V(); private readonly pts = [V(), V(), V()];
  /** How far the bell has turned, how fast; the pearl's own turning, the other way; whether a claw has stopped it and how far it had turned when it broke loose. */
  private turn = 0; private pace = 0; private spin = 0; private caught = false; private loose = 0; private last = 0; private readonly hot = [-99, -99, -99];
  private readonly q0 = new THREE.Quaternion(); private readonly q1 = new THREE.Quaternion(); private readonly m4 = new THREE.Matrix4(); private bearers: number[] = []; private knocks = 0; private thud = 0; private stopped = 0; private readonly tip = new THREE.Vector2(); private rung = 0; private readonly touched = new Set<number>(); private readonly shoved = new Set<number>(); private seed = 0; private serial = 0; private queued: number | null = null; private slam = -99; private next = 0; private grip = 0; private flow = 0; private push = 0;
  readonly audit: { hits: [number, number, number][]; blows: [number, number, number][]; triangles: number } = { hits: [], blows: [], triangles: 0 };
  readonly loaded: Promise<void>; ready = false; error: string | null = null; active = false; clock = 0;

  constructor(parent: THREE.Object3D, readonly host: BellHost, base: string, private readonly reduced: boolean, wall?: Wall, slabs?: THREE.BufferGeometry, veil?: THREE.BufferGeometry) {
    const g = this.group, T = this.tone, K = this.kit; g.name = "heaven-bell-skill"; g.visible = false; parent.add(g); this.sun = host.lamp(0xffc36a, 0, 34, 1.15);
    this.frame = framePass(host.camera, T); host.mountPass(this.frame.pass); this.frame.pass.material.uniforms.uCap!.value = 4.4; this.frame.pass.material.uniforms.uLemon!.value = 1; grade(this.frame.pass.material); this.air = new ElementAir(this.frame.pass.material, "bell", T.grain); const warp = this.frame.pass.scene;
    this.veil = new Veil(g, K, this.marks, ROW_Y, veil); this.pearl = new Pearl(g, K); this.court = new BellCourt(g, K, host.herd, { at: BEATS, reach: [5.4, 8.2, 11.4], land: LAND, last: BURST - .12, end: END }, host.court, slabs); this.rubble = new Rubble(g); this.guard = new Guard(g, K, this.marks, this.veil.side, SIZE, reduced); this.runes = new Runes(g, K, this.marks); this.shards = new Shards(g, K, this.veil.side, SIZE, this.veil.u, wall); this.cracks = new Cracks(this.veil.side, this.shards.seams, cast); this.veil.u.uSeam!.value = this.cracks.seam; this.veil.u.uWhen!.value = this.cracks.when; host.upload(this.cracks.seam); host.upload(this.cracks.when); this.wave = new BellWave(g, K); this.blast = new BellBlast(g, K, host.eye); this.wakes = new Wakes(g, T, 16, 20); this.flares = new Flares(g); this.motes = new Sparks(g); this.sparks = new Sparks(g); this.audit.triangles = this.veil.triangles + this.pearl.triangles; { const L = this.shards.lumps; this.bearers = L.map((_, i) => i).sort((i, j) => (L[j]!.great >= 0 ? 9 : L[j]!.reach) - (L[i]!.great >= 0 ? 9 : L[i]!.reach)); }
    for (const kind of [this.motes, this.sparks]) { const own = kind.emit.bind(kind) as (birth: number, ...rest: number[]) => void; (kind as unknown as { emit: typeof own }).emit = (birth, ...rest) => own(birth + (this.planning ? birth > HOLD ? STAY : 0 : this.held), ...rest); }
    const marks = gameImages.loadAsync(base + MARKS).then(t => { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; host.upload(t); this.marks.value = t; }), cards = groundCards(g, base, "heaven-bell", [1.75, .40, .035], [2.7, .92, .11], host.upload).then(c => { this.cards = c; this.pools = Object.values(c); });
    this.loaded = Promise.all([this.cracks.ready, marks, cards, this.court.load(), this.veil.load(base, host.upload), this.rubble.load(base)]).then(() => { bindTone(T, [g, warp, this.blast.scene]); this.blast.dress(); this.ready = true; if (this.queued !== null) this.cast(this.queued); }).catch(e => { this.error = String(e); console.error("[heaven-bell]", e); });
  }
  get apart(): THREE.Object3D { return this.blast.scene; }
  prepareWater(renderer: THREE.WebGLRenderer) { this.blast.hook(this.host.scene); this.blast.warm(renderer); }
  dispose() { this.blast.dispose(); this.cracks.dispose(); }
  clear() {
    this.queued = null; this.active = this.group.visible = this.frame.pass.enabled = false; this.frame.still(); const P = this.frame.pass.material.uniforms; P.uCast!.value = 0; (P.uWave!.value as THREE.Vector4).w = 0; this.air.off(); this.air.night.value = 0; this.air.keep.set(0, 0, 0, 0); this.sun.intensity = 0; this.host.dim(1); this.host.glow(0, 0);
    this.blast.hide(); this.shards.hide(); this.guard.hide(); this.rubble.clear(); this.wave.hide(); this.motes.clear(); this.sparks.clear(); this.veil.hide(); this.pearl.group.visible = false; this.court.stop(); this.wakes.show(false, 1); for (const h of this.veil.hits) h.w = 99; for (const w of this.veil.wounds) w.w = 0; for (const d of this.veil.dents) d.w = 0; this.hot.fill(-99); this.grip = this.push = this.turn = this.pace = this.spin = this.loose = 0; this.caught = false; this.clock = this.stopped = 0; this.slam = -99; this.strain = this.shed = 0; this.leak = 1; this.cracks.reset(); this.veil.u.uRift!.value = 0;
  }

  /** Round 15: the minute it stands. `held`: how long the film has waited at HOLD; `calm`: 1 while it only guards, thin as gold glass, over a court as bright as in play; `failing`: its last four seconds. */
  private held = 0; private calmed = 0; private failing = 0; private planning = false; private fine = false; private closed = false; private fading = false; private reopened = false;
  /** Seconds of the rules' clock. The film's `clock` waits, this goes on: what turns, breathes, drifts and dies away reads it. */
  get age() { return this.clock + this.held; }
  /** The siege's own film time: nothing of it before the light has faltered, then its gathering in the last breath of the waiting. */
  /** Round 15b. How worn it is, 0…1, as the rules say (sim/bell-wall.ts bellStrain); its cracks; how strongly the light leaks from them now. */
  strain = 0; private readonly cracks: Cracks; private leak = 1; private shed = 0;
  /** A foe struck the wall there: the cracks will start where it was struck most. */
  worn(bearing: number, hard: number) { this.cracks.hit(bearing - this.turn, hard); }
  /** Seconds cut from its minute when its armour gave way (rules: forge-siege): the marks of the standing come so much sooner, its own motion does not jump. */
  cut = 0;
  private get ruled() { return this.age + this.cut; }
  get siegeClock() { const s = this.ruled; return s >= STAND.go ? this.clock : s < STAND.to ? Math.min(this.clock, LANCE.begin - .01) : s - STAY; }

  // ── what the foes of the lab ask and do ──
  /** A place on the wall, world metres; `y` over its lip. */
  spot(bearing: number, y: number, out: THREE.Vector3) { this.veil.spot(bearing, y / SIZE, out); out.x += this.tip.x * out.y; out.z += this.tip.y * out.y; return out.multiplyScalar(SIZE).add(this.foot); }
  /** Where bodies are drawn that bend the picture. */
  get warp(): THREE.Object3D { return this.frame.pass.scene; }
  /** Half the width of the bell at a height. */
  wide(y: number) { return this.veil.radius(y, SIZE); }
  gemAt(out: THREE.Vector3) { return out.copy(this.gem); }
  /** How hard a claw squeezes it. */
  seize(k: number) { this.grip = k; }
  /** A blow comes along `dir` and will land at `to` in `inS` seconds: the rows of characters near it draw together, `wide` metres round. */
  brace(to: THREE.Vector3, dir: THREE.Vector3, inS: number, wide: number) { if (!this.standing) return; this.guard.brace(to, dir, this.age, inS, wide); this.host.sound?.("bell-glint", to, { gain: .30, rate: .84 }); this.host.sound?.("bell-small", to, { gain: .22, rate: 1.06, delay: inS }); }
  /** Nail `i` of the hand presses the wall at `at`, `k` deep; what it scrapes off flies the way the wall wants to go. */
  dent(i: number, at: THREE.Vector3, k: number) { this.guard.pin(i, at, k); this.veil.dents[i]!.set((at.x - this.foot.x) / SIZE, (at.y - this.foot.y) / SIZE, (at.z - this.foot.z) / SIZE, k * (this.reduced ? .5 : 1)); }
  grind(at: THREE.Vector3, k: number, n: number) { const t = this.clock, w = Math.atan2(at.z - this.foot.z + LEAN * (at.y - this.foot.y), at.x - this.foot.x), nx = Math.cos(w), nz = Math.sin(w); for (let j = 0; j < (this.reduced ? n >> 1 : n); j++) { const q = t * 137 + j * 2.7 + at.x * 3, v = (3 + 11 * hash(q) ** 1.5) * k; this.sparks.emit(t, at.x, at.y, at.z, (nx * (.5 + hash(q + 1)) - nz * (.3 + 1.1 * hash(q + 2))) * v, (hash(q + 3) - .25) * v, (nz * (.5 + hash(q + 1)) + nx * (.3 + 1.1 * hash(q + 2))) * v, .18 + .35 * hash(q + 4), .020 + .038 * hash(q + 5) ** 1.6, 2.2, 12, .62 + .36 * hash(q + 6), .7, .5); } }
  /** How far it has turned since it broke loose from the claw. */
  slipped() { return this.turn - this.loose; }
  lamp(i: number, at: THREE.Vector3, width: number, power: number) { this.frame.lamp(i, at, at, width, power); }
  get standing() { return this.active && this.clock >= LAND && this.clock < CALL; }
  /** A blow of rank 0 (from the side), 1 (squeezed), 2 (from above, on the pearl). False: there is no wall to meet it. */
  struck(rank: number, bearing: number, y: number, power: number): boolean {
    if (!this.standing) return false; const { veil, host: h, hero, a, clock: t } = this, i = this.next = (this.next + 1) % BLOWS, hit = veil.hits[i]!, k = clamp(power); if (rank === 2) { hit.set(0, TALL, 0, 0); a.copy(this.gem); } else { veil.body(bearing, y / SIZE, this.turn, hit); hit.w = 0; this.spot(bearing, y, a); } if (rank === 0) this.pace += .9; veil.power[i] = rank === 2 ? .22 : rank === 1 ? .30 : .55; this.audit.blows.push([+t.toFixed(3), +bearing.toFixed(2), k]); this.slam = rank === 1 ? this.slam : t;
    // The veil keeps the wound: a crack of light where it was struck; the last one joins them all.
    const w = veil.wounds[rank]!; if (w.w <= 0 || (rank === 2 && this.fine)) { if (rank === 2) this.fine = false; w.set(hit.x, hit.y, hit.z, .01); this.hot[rank] = t + (rank === 1 ? .35 : 0); } this.court.shake(rank, t + .02); if (rank !== 1) this.court.gust(rank === 2 ? 12 : 9, rank === 2 ? 1.2 : .6); if (rank !== 1) { this.push = .35 + .5 * k; }
    const nx = Math.cos(bearing), nz = Math.sin(bearing); if (rank !== 1) for (let j = 0; j < (rank === 2 ? 36 : this.reduced ? 40 : 150); j++) { const q = this.seed * 19 + rank * 311 + j * 1.7, w1 = rank === 2 ? TAU * hash(q) : bearing + 1.9 * (hash(q) - .5), v = (3 + 13 * hash(q + 2) ** 1.6) * (.7 + .6 * k); this.sparks.emit(t, a.x, a.y, a.z, Math.cos(w1) * v * .8, (hash(q + 1) - .3) * v, Math.sin(w1) * v * .8, .25 + .5 * hash(q + 3), .024 + .045 * hash(q + 4) ** 1.6, 2.4, 11, .64 + .34 * hash(q + 5), .8, .5); }
    if (rank === 0) { this.near(bearing, 8.5, .8); h.sound?.("bell-answer", a, { gain: .62, rate: .5625 }); h.sound?.("bell-gong", a, { gain: .45, rate: .92 }); h.sound?.("bell-crack", a, { gain: .4, rate: 1.25 }); h.jolt(8, .24); h.light(a, 16); }
    else if (rank === 1) { if (nx > 0) { h.sound?.("bell-under", a, { gain: .6, rate: .70 }); h.sound?.("twin-roar-rumble", a, { gain: .7, rate: 1.0 }); h.jolt(6, .22); } }
    else { h.sound?.("bell-great", hero, { gain: .85, rate: .44 }); h.sound?.("bell-weight", a, { gain: .6, rate: .9 }); h.sound?.("bell-crack", a, { gain: .9, rate: .92 }); h.sound?.("twin-roar-rumble", a, { gain: 1.0, rate: .8 });  h.light(a, 16); h.sound?.("bell-under", hero, { gain: .9, rate: .56 }); h.sound?.("boss-phase-shockwave", hero, { gain: .7, rate: .82 }); h.sound?.("ult-climax-boom", hero, { gain: .45, rate: .9 }); this.guard.shatter(t);
      // It is driven down on the court: stones and dust start out from under the lip, whoever stands near is thrown.
      for (let j = 0; j < (this.reduced ? 12 : 30); j++) { const q = this.seed * 3 + j * 2.3, w1 = TAU * hash(q), v = 5 + 7 * hash(q + 1), s = Math.sin(w1), k1 = s > 0 ? .4 : 1; this.rubble.throw(t + .02 * hash(q + 2), hero.x + 4.4 * Math.cos(w1), .1, hero.z + 4.0 * s * (s > 0 ? .8 : 1), Math.cos(w1) * v, 4 + 6 * hash(q + 3), s * k1 * v, .22 + .34 * hash(q + 4) ** 1.6, q); }
      for (let j = 0; j < (this.reduced ? 90 : 260); j++) { const q = this.seed * 23 + j * 1.9, w1 = TAU * hash(q), v = 6 + 15 * hash(q + 1) ** 1.4; this.sparks.emit(t + .03, hero.x + 4.2 * Math.cos(w1), .2, hero.z + 3.9 * Math.sin(w1), Math.cos(w1) * v, 1 + 5 * hash(q + 2) ** 1.5, Math.sin(w1) * v * .7, .3 + .5 * hash(q + 3), .026 + .046 * hash(q + 4) ** 1.6, 2.2, 12, .60 + .36 * hash(q + 5), .9, .5); }
      this.near(0, 9.5, 1.0); this.near(Math.PI, 9.5, 1.0); this.near(-Math.PI / 2, 9.5, 1.0); } void nz;
    return true;
  }
  /** It wears: cracks run, light leaks from them unevenly, flakes of its gold and dust from its lip fall; the paving under it flickers with it. */
  private wear(t: number, age: number, dt: number, e: number) {
    const { strain, veil: { u }, a, b, shards, seed, cracks } = this, rift = e < 0 && t >= LAND ? cracks.update(strain, dt, seed) : 0, late = clamp((strain - .83) / .04), end = clamp((strain - .93) / .03), calm = this.reduced ? .35 : 1;
    this.leak = 1 - calm * (late * .20 * Math.max(0, Math.sin(age * 5.3) * Math.sin(age * 1.7 + 1)) + end * .42 * Math.max(0, Math.sin(age * 23) * Math.sin(age * 7.1 + .6))); u.uRift!.value = rift; u.uLeak!.value = this.leak; u.uGlow!.value = (u.uGlow!.value as number) * (1 + late * (1.7 * (this.leak - .82))); if (e >= 0) return;
    if (rift > .3 && t < CALL) { const gap = strain < .85 ? 2.4 : strain < .95 ? 1.1 : .45; if (age - this.shed > gap) { this.shed = age; const k = Math.floor(age * 60) + seed * 7, at = cracks.place(hash(k)); if (at) { const w = at[0] + this.turn; this.spot(w, at[1] * SIZE, a); const v = .5 + .8 * hash(k + 1); shards.flake(a, b.set(Math.cos(w) * v, .5 * hash(k + 2), Math.sin(w) * v), hash(k + 3)); } } }
    if (late > 0 && t < CALL && Math.floor(age * 14) !== Math.floor((age - dt) * 14)) for (let j = 0; j < (this.reduced ? 1 : 1 + Math.round(2 * end)); j++) { const k = age * 41 + j * 5.1, w = TAU * hash(k); this.spot(w, .12, a); this.motes.emit(t, a.x, a.y, a.z, .3 * Math.cos(w), -.3, .3 * Math.sin(w), .7 + .5 * hash(k + 1), .026 + .034 * hash(k + 2) ** 2, .8, 3.2, .52 + .2 * hash(k + 3), .8, .2); }
    shards.flakes(dt, (this.reduced ? .62 : 1) * .8);
  }
  private calm = 0; private rolling = false; private lastMote = 0; private readonly tap = { bearing: 0, y: 0, t: -9, k: 1 };
  /** A foe of the match struck at him and the rules stopped it at the bell: a small ring in the wall, a few sparks, the characters beside it light up. It leaves no wound,
   * shakes nothing, and keeps quiet round the three great blows. */
  answer(bearing: number, y = 1.5, heavy = false): boolean {
    const t = this.clock, age = this.age; if (!this.standing || (age < this.calm && !heavy) || this.ruled >= STAND.to || this.held === 0 && t < LAND + .2) return false; const { veil, a, tap } = this; let i = veil.hits.findIndex(h => h.w > 2); if (i < 0) { if (!heavy) return false; i = 0; } this.calm = age + .25;
    veil.body(bearing, y / SIZE, this.turn, veil.hits[i]!); veil.hits[i]!.w = 0; veil.power[i] = (heavy ? 1.5 : .85) * mix(.3, 1, this.calmed); this.spot(bearing, y, a); this.guard.glint(a, age); tap.bearing = bearing; tap.y = y; tap.t = age; tap.k = heavy ? 1.7 : 1;
    // Whoever struck reels from it (in the picture; the rules move nobody).
    this.near(bearing, heavy ? 8 : 5.6, heavy ? .5 : .22);
    for (let j = 0; j < (this.reduced ? 5 : heavy ? 30 : 14); j++) { const q = age * 53 + j * 1.7, w = bearing + 1.7 * (hash(q) - .5), v = (2 + 6 * hash(q + 2) ** 1.6) * tap.k; this.sparks.emit(t, a.x, a.y, a.z, Math.cos(w) * v, (hash(q + 1) - .2) * v, Math.sin(w) * v, .18 + .28 * hash(q + 3), .020 + .030 * hash(q + 4) ** 1.6, 2.4, 11, .64 + .30 * hash(q + 5), .8, .5); }
    return true;
  }
  /** Foes near the bell on the side it was struck from are thrown back by its answer. */
  /** The breaks of the call close while it stands; then the court is given back whole (its disc, its plants, its own floor), so the minute is played on the stones of play.
   * The first blow of the siege breaks it again, round him where he is then. */
  private settle(t: number, age: number) {
    if (this.held <= 0 || t >= BURST) return; const { court } = this;
    if (!this.closed) { court.heal(1 + RING(clamp((this.held - .3) / 1.6))); if (this.held > 2.1) { this.closed = true; court.stop(); } else if (this.held > .4 && !this.fading) { this.fading = true; court.still(1.4); } }
    else if (!this.reopened && t >= LANCE.hit) { this.reopened = true; this.open(); court.start(this.bed.set(0, 0, 0)); court.heal(0); }
  }
  /** The court is in the hands of play: nothing of the bell's is drawn on it. */
  private get resting() { return this.closed && !this.reopened; }
  private open() { this.group.parent!.localToWorld(this.began.set(0, 0, 0)); this.broke.copy(this.began); }
  private near(bearing: number, reach: number, power: number) { const f = this.host.targets, { hero } = this; for (let i = 0; i < f.size; i++) { if (!f.alive(i)) continue; const dx = f.x(i) - hero.x, dz = f.z(i) - hero.z, r = Math.hypot(dx, dz) || 1; if (r > reach || Math.cos(Math.atan2(dz, dx) - bearing) < .45) continue; const p = power * (1 - .5 * r / reach); this.host.blow(i, dx / r, dz / r, .35 * p); this.host.knock(i, dx / r, dz / r, 1.2 + 2.6 * p); this.audit.hits.push([i, +this.clock.toFixed(3), +r.toFixed(2)]); } }
  /** What the wrench throws off: foes round the bell are knocked the way it turns. */
  private near2(q: number) { const f = this.host.targets, { hero, shoved } = this, front = 4 + 9 * (1 - Math.exp(-3 * q)); for (let i = 0; i < f.size; i++) { if (shoved.has(i) || !f.alive(i)) continue; const dx = f.x(i) - hero.x, dz = f.z(i) - hero.z, r = Math.hypot(dx, dz) || 1; if (r > front || r > 11) continue; shoved.add(i); const nx = dx / r * .6 - dz / r * .8, nz = dz / r * .6 + dx / r * .8; this.host.blow(i, nx, nz, .3); this.host.knock(i, nx, nz, 1.8); this.audit.hits.push([i, +this.clock.toFixed(3), +r.toFixed(2)]); } }
  /** The wave of the burst has come `front` metres far: whoever it reaches is thrown off his feet the way it goes, outwards and along the turn. */
  private sweep(front: number) { const f = this.host.targets, { hero, touched } = this; for (let i = 0; i < f.size; i++) { if (touched.has(i) || !f.alive(i)) continue; const dx = f.x(i) - hero.x, dz = f.z(i) - hero.z, r = Math.hypot(dx, dz * (dz < 0 ? .72 : 1)); if (r > front) continue; touched.add(i); const l = Math.hypot(dx, dz) || 1, p = 1 - .4 * Math.min(1, r / 22), nx = (dx * .82 - dz * .57) / l, nz = (dz * .82 + dx * .57) / l; this.host.blow(i, nx, nz, p); this.host.launch(i, nx, nz); this.host.knock(i, nx, nz, 2.4 * p); this.audit.hits.push([i, +this.clock.toFixed(3), +l.toFixed(2)]); } }

  /** q0: turned to the eye, then about its own height by `yaw` and nodding by `nod`. */
  private face(at: THREE.Vector3, eye: THREE.Vector3, yaw: number, nod: number) { const { q0, q1, m4 } = this; q0.setFromRotationMatrix(m4.lookAt(eye, at, THREE.Object3D.DEFAULT_UP)); q1.setFromEuler(EULER.set(nod, yaw, 0)); q0.multiply(q1); return q0; }

  /** The page has moved with him: what lies on the ground is brought back to its place. When the bell bursts the stones break round him, under its flash. */
  private lie(t: number, burst: boolean) {
    if (this.resting) return;
    const root = this.group.parent!, { began, broke, stay, bed } = this; root.worldToLocal(stay.copy(began)); if (burst && root.worldToLocal(bed.copy(broke)).length() > .25) { root.localToWorld(broke.set(0, 0, 0)); this.court.lie(bed.set(0, 0, 0), true); } root.worldToLocal(bed.copy(broke)); stay.y = bed.y = 0; this.court.lie(bed); this.rubble.lie(stay); if (t > BURST) { this.host.caster(this.man); this.man.y = 0; } else this.man.set(0, 0, 0);
  }
  /** Dust that was thrown up at mark `i` hangs where it was thrown up. */
  private left(i: number, p: THREE.Vector3) { const m = this.dust[i]!; p.x += this.stay.x - m.x; p.z += this.stay.z - m.z; return p; }

  cast(seed = ++this.serial) {
    this.clear(); if (!this.ready) { this.queued = seed; return; } this.seed = seed; this.held = this.calmed = this.failing = 0; this.fine = this.closed = this.fading = this.reopened = false; this.planning = true; const { hero, host: h, rest } = this, n = (k: number) => this.reduced ? k >> 1 : k; hero.set(0, 0, 0); this.man.set(0, 0, 0); this.group.parent!.localToWorld(this.began.set(0, 0, 0)); this.broke.copy(this.began); this.stay.set(0, 0, 0); this.bed.set(0, 0, 0); this.calm = 0; this.tap.t = -9; this.foot.copy(hero).setY(HOVER); this.turn = seed * 1.37 % TAU; this.court.start(hero); this.rubble.lie(hero); this.touched.clear(); this.shoved.clear(); this.knocks = this.thud = this.rung = 0; this.guard.start(y => POUR + (LAND - POUR) * (clamp((11.4 - this.veil.side.at(Math.min(6.9, y))) / 11.6)) ** (1 / 1.18), seed); this.audit.hits.length = this.audit.blows.length = 0; this.flow = seed * 3.7 % 11;
    rest.set(hero.x, HOVER + PY * SIZE, hero.z - LEAN * PY * SIZE); this.top.set(hero.x, 4.1, hero.z - .9);
    const E = (s: Sparks, birth: number, w: number, r: number, y: number, vr: number, vy: number, vt: number, life: number, size: number, drag: number, grav: number, heat: number, curl: number, stretch: number, dz = 0) => s.emit(birth, hero.x + r * Math.cos(w), y, hero.z + dz + r * Math.sin(w), vr * Math.cos(w) - vt * Math.sin(w), vy, vr * Math.sin(w) + vt * Math.cos(w), life, size, drag, grav, heat, curl, stretch), S = SIZE, lz = -LEAN * PY * S;
    // Light goes up with the pearl, out of his breast.
    for (let j = 0; j < n(240); j++) { const k = seed * 37 + j * 1.3, life = .35 + .45 * hash(k + 2); this.motes.emit(RISE + .55 * hash(k + 3), hero.x + .5 * (hash(k) - .5), 1 + 1.2 * hash(k + 1), hero.z + .4 * (hash(k + 4) - .5), .8 * (hash(k + 5) - .5), (4 + 8 * hash(k + 6)) * .9, lz * .8 * hash(k + 6) / life * .6, life, .020 + .036 * hash(k + 7), .4, 0, .56 + .4 * hash(k + 8), 1.0, .4); }
    // It takes fire.
    for (let j = 0; j < n(150); j++) { const k = seed * 97 + j * 1.9, w = TAU * hash(k), u = 2 * hash(k + 1) - 1, v = 2 + 9 * hash(k + 2) ** 1.5, q = Math.sqrt(1 - u * u); this.sparks.emit(LIT + .02 * hash(k + 6), rest.x, rest.y, rest.z, v * q * Math.cos(w), v * u + 1, v * q * Math.sin(w), .3 + .5 * hash(k + 3), .022 + .036 * hash(k + 4) ** 1.5, 2.6, 6, .60 + .34 * hash(k + 5), 1.0, .42); }
    // Dust of gold off the stones, drawn up to the burning pearl: the court feels it.
    for (let j = 0; j < n(420); j++) { const k = seed * 41 + j * 1.7, r = 2 + 8 * hash(k + 1) ** .8, w = TAU * hash(k), life = .7 + .6 * hash(k + 2); E(this.motes, LIT + 1.5 * hash(k + 3), w, r, .1, -r * .7 / life, (5 + 5 * hash(k + 4)) / life, 2.2, life, .020 + .036 * hash(k + 5), .3, 0, .52 + .4 * hash(k + 6), 1.2, .35); }
    // It tolls: sparks fall from the lip to the court.
    for (let j = 0; j < n(420); j++) { const k = seed * 43 + j * 1.7, h1 = hash(k + 1); E(this.sparks, LAND - .05 + .12 * hash(k + 6), TAU * hash(k), 3.75 * S, HOVER, 1 + 4 * hash(k + 2) ** 1.5, -1.5 - 3 * h1 * h1, 2 * (hash(k + 7) - .5), .35 + .55 * hash(k + 3), .024 + .040 * hash(k + 4) ** 1.5, 2.2, 13, .60 + .36 * h1, 1.0, .45); }
    // While it stands, fine dust of gold sinks from the lip.
    for (let j = 0; j < n(320); j++) { const k = seed * 53 + j * 1.9, life = 1.4 + 1.4 * hash(k + 2); E(this.motes, LAND + (CALL - LAND - .6) * hash(k + 3), TAU * hash(k), (3.3 + .7 * hash(k + 1)) * S, HOVER + .15, .15, -.10 - .35 * hash(k + 4), 2.2 * (.5 + hash(k + 6)), life, .018 + .034 * hash(k + 7) ** 2, .25, .05, .50 + .44 * hash(k + 8), 1.3, .25, -.9); }
    // All light runs back into the pearl.
    for (let j = 0; j < n(520); j++) { const k = seed * 67 + j * 2.3, w = TAU * hash(k), r = 2.5 + 8 * hash(k + 1), life = .20 + .24 * hash(k + 2), y = .2 + 7 * hash(k + 3) ** 1.5, x = Math.cos(w) * r, z = Math.sin(w) * r * .8 - 1; this.motes.emit(CALL + (BREATH - CALL - life) * hash(k + 4), hero.x + x, y, hero.z + z, (rest.x - hero.x - x) / life, (rest.y - y) / life, (lz - z) / life, life, .020 + .034 * hash(k + 5), .01, 0, .60 + .30 * hash(k + 6), .3, .09); }
    // It bursts: sparks the way of the blast, low and wide.
    for (let j = 0; j < n(620); j++) { const k = seed * 71 + j * 1.3, h1 = hash(k + 1), y = 7 * hash(k + 6), w = TAU * hash(k), v = (9 + 25 * hash(k + 2) ** 1.4) * (1 - .5 * Math.max(0, Math.sin(w))); E(this.sparks, BURST + .02 * hash(k + 5), w, 1.8, y + HOVER, v * .85, .5 + 9 * h1 * h1, v * .55, .45 + .8 * hash(k + 3), .030 + .055 * hash(k + 4) ** 1.5, 2.0, 11, .46 + .34 * h1, 1.3, .45, -LEAN * y); }
    // Where pieces melt, dust of gold hangs low over the stones.
    for (let j = 0; j < n(800); j++) { const k = seed * 83 + j * 1.7, w = TAU * hash(k), front = Math.max(0, Math.sin(w)), r = (3.6 + 12 * hash(k + 1)) * (1 - .45 * front), life = .8 + .8 * hash(k + 2); E(this.motes, BURST + .30 + 1.0 * hash(k + 3), w, r, .10 + .3 * hash(k + 4), .3 * (hash(k + 9) - .5), .25 + .9 * hash(k + 5), .5 + .8 * hash(k + 6), life, .020 + .042 * hash(k + 7) ** 2, .5, 0, .50 + .42 * hash(k + 8), 1.4, .22); }
    this.slots = [this.pen(), 0]; this.homeward(seed); this.slots[1] = this.pen(); this.lastly(seed); this.planning = false;
    this.active = this.group.visible = true; h.sound?.("ult-preverb-swell", hero, { gain: 1.2, rate: 1.0 }); h.sound?.("twin-glint-shimmer", hero, { gain: .4, rate: .85 }); this.update(0);
  }

  /** Where in the ring of motes the next grain is written. */
  private pen(to?: number) { const m = this.motes as unknown as { at: number }, was = m.at; if (to !== undefined) m.at = to; return was; }
  private slots: [number, number] = [0, 0];
  /** He has walked since the bell burst: grains planned at the cast are planned anew in their own places, for where he is now. */
  private replan(which: 0 | 1, seed: number) { if (this.man.length() < .05) return; const back = this.pen(this.slots[which]); if (which) this.lastly(seed); else this.homeward(seed); this.pen(back); }
  /** Dust of gold, `n` grains fewer when little may move. It flows home: low over the court first, then up to the pearl over him, wherever he is now. */
  private homeward(seed: number) {
    const { hero, man } = this, n = (k: number) => this.reduced ? k >> 1 : k, E = (birth: number, w: number, r: number, y: number, vr: number, vy: number, vt: number, life: number, size: number, drag: number, grav: number, heat: number, curl: number, stretch: number, dz = 0) => this.motes.emit(birth, hero.x + r * Math.cos(w), y, hero.z + dz + r * Math.sin(w), vr * Math.cos(w) - vt * Math.sin(w) + man.x / life, vy, vr * Math.sin(w) + vt * Math.cos(w) + man.z / life, life, size, drag, grav, heat, curl, stretch);
    for (let j = 0; j < n(1900); j++) { const k = seed * 87 + j * 1.7, w = TAU * hash(k), front = Math.max(0, Math.sin(w)), r = (4.5 + 10.5 * hash(k + 1)) * (1 - .60 * front), life = .60 + .50 * hash(k + 2), y = .15 + .6 * hash(k + 4); E(HOME + .05 + (MET - HOME - .55) * hash(k + 3) ** .9, w, r, y, -r / life, (4.1 - y) / life, 3.6 + 2.2 * hash(k + 6), life, .026 + .060 * hash(k + 7) ** 2, .05, 0, .56 + .40 * hash(k + 8), .8, .26, -.9); }
  }
  /** The last of it, when it has sunk into him. */
  private lastly(seed: number) {
    const { man } = this, n = (k: number) => this.reduced ? k >> 1 : k, E = (birth: number, w: number, r: number, y: number, vr: number, vy: number, vt: number, life: number, size: number, drag: number, grav: number, heat: number, curl: number, stretch: number) => this.motes.emit(birth, man.x + r * Math.cos(w), y, man.z + r * Math.sin(w), vr * Math.cos(w) - vt * Math.sin(w), vy, vr * Math.sin(w) + vt * Math.cos(w), life, size, drag, grav, heat, curl, stretch);
    for (let j = 0; j < n(110); j++) { const k = seed * 101 + j * 2.3; E(GONE - .06 + .4 * hash(k), TAU * hash(k + 1), .3 + .5 * hash(k + 2), .3 + 1.4 * hash(k + 3), .3 + .5 * hash(k + 4), .5 + 1.2 * hash(k + 5), .6, .4 + .4 * hash(k + 6), .020 + .030 * hash(k + 7) ** 2, .6, -.2, .60 + .34 * hash(k + 8), 1.2, .2); }
  }

  /** `waits`: the part of the rules' time in which the film stands still. */
  update(dt: number, waits = 0) {
    if (!this.active) return; if (this.clock >= STILL.at - 1e-6 && this.clock < CALL) { /* the blow lands: nothing moves, then the skill catches up */ if (this.stopped < STILL.long - 1e-6) { if (this.stopped === 0) this.host.still?.(STILL.long * 1000); this.stopped += dt; dt = 0; if (this.stopped >= STILL.long - 1e-6) this.host.jolt(26, .55); /* the picture shakes only after it has stood still */ } else dt = Math.min(dt * (CALL - STILL.at) / (CALL - STILL.at - STILL.long), CALL - this.clock + 1e-9); } const was = this.clock, next = was + dt, r60 = Math.round(next * 60) / 60, t = this.clock = Math.abs(next - r60) < 1e-9 ? r60 : next; if (t >= END) { this.clear(); return; } this.held += waits; dt += waits;
    // ── the minute it stands: the night lifts, the gold thins to glass; it comes back with the gathering of the lance ──
    const age = t + this.held, wait = this.held > 0 && t <= HOLD + 1e-6, stand = this.calmed = wait ? ease(this.held / 1.3) * (1 - ease((this.ruled - STAND.to) / (STAND.go - STAND.to))) : 0, failing = this.failing = this.held > 0 && t < BURST ? Math.min(this.cut ? this.failing + dt / .3 : 1, clamp((this.ruled - STAND.warn) / (STAND.to - STAND.warn))) : 0;
    // As its hold ends the light falters: short dips, deeper and closer together. It never blinks with less motion.
    const dip = failing <= 0 || !wait ? 0 : (this.reduced ? .25 : 1) * failing * Math.max(0, Math.sin(age * (6 + 5 * failing)) * Math.sin(age * 2.3 + 1)) ** 1.5, thin = (full: number, least: number) => mix(full, least, stand);
    const { hero, a, b, c, host: h, flares, frame, runes, shards, veil, gem, rest, tone: T, cards: s, seed } = this, u = veil.u, G = this.reduced ? .62 : 1, passed = (v: number) => was < v && t >= v, eye = h.camera.position, tick = Math.floor(t * 60) !== Math.floor(was * 60), e = t - BURST, man = this.man, seen = this.bare !== 1 && this.bare !== 2, GB = this.dark ? 0 : G;
    this.lie(t, passed(BURST)); [...BEATS, LAND, MASS.hit].forEach((v, i) => { if (passed(v)) this.dust[i]!.copy(this.stay); });
    T.time.value = age; frame.pass.enabled = true; frame.still(); flares.begin(); runes.begin(); for (const p of this.pools) p.begin(); let shake = 0;

    if (passed(HOME)) this.replan(0, seed); if (passed(GONE - .08)) this.replan(1, seed);

    // ── the pearl: out of his breast, up, over him; at the end down again and into him. One way, never broken ──
    const rise = ease((t - RISE) / (LIT - RISE)), down = ease((t - BURST - .12) / (HOME - BURST - .10)), sink = clamp((t - SINK) / (GONE - SINK)); gem.set(hero.x, 1.35 / h.scale, hero.z - .1).lerp(rest, rise); gem.y += .8 * Math.sin(Math.PI * rise) * .4; if (e > 0) gem.lerpVectors(rest, this.top, down).add(man); if (t > SINK) gem.lerp(a.set(man.x, 1.25 / h.scale, man.z), sink * sink); gem.y += .05 * Math.sin(age * 1.9) * (1 - sink); // The third blow drives all of it down almost to the stones and holds it there; it rises again only as it drinks the force.
    const sunk = e >= 0 || t < MASS.hit ? 0 : ease((t - MASS.hit) / .055) * (1 - ease((t - CALL - .06) / (BREATH - CALL - .10))), spring = t < MASS.hit || e >= 0 ? 0 : Math.exp(-(t - MASS.hit) * 7) * Math.sin((t - MASS.hit) * 46) * .10; gem.y -= (.74 + .64 * SIZE) * sunk + spring; { /* the blow comes from the right: it is thrown over a little, and rights itself as it drinks */ const q = t - MASS.hit, k = q < 0 || e >= 0 ? 0 : (this.reduced ? .4 : 1) * ease(q / .05) * Math.exp(-q * 3.4) * (.72 + .28 * Math.cos(q * 15)); this.tip.set(-.118 * k, -.016 * k); if (e < 0 && this.strain >= .95 && t < MASS.hit) { /* near its end it trembles */ const s1 = this.reduced ? .0015 : .0045; this.tip.x += s1 * Math.sin(age * 71) * (.6 + .4 * Math.sin(age * 9)); this.tip.y += .6 * s1 * Math.sin(age * 83 + 1); } gem.x += this.tip.x * PY * SIZE; gem.z += this.tip.y * PY * SIZE; }
    const drain = t < CALL ? 0 : clamp((t - CALL) / (BREATH - CALL)) ** 1.5, hurt = t < MASS.hit ? 0 : Math.exp(-(t - MASS.hit) * 5), flash = beat(t, LIT, .07), met = ease((t - HOME - .45) / (MET - HOME - .45)), last = t < MET - .03 ? 0 : ease((t - MET + .03) / .05) * Math.exp(-Math.max(0, t - MET - .02) * 5.5), calls = t < HOME - .16 ? 0 : ease((t - HOME + .16) / .16) * Math.exp(-Math.max(0, t - HOME) * 3.4), size = (.50 + .50 * ease((t - RISE) / (LIT - RISE + .1))) * (1 + .30 * flash + .25 * drain * (e < 0 ? 1 : 0)) * (e > 0 ? mix(.72, .95, met) * (1 - .80 * sink) : 1);
    // ── the turning: it has weight; it is stopped, strains, tears loose, and quickens before the end ──
    { const held = this.grip > .25 && t >= CLAW.hit && t < CLAW.shear, pinned = t >= MASS.hit && t < CALL, free = this.caught && t >= CLAW.shear; if (held) this.caught = true; let goal = TURN, k = 2.0; if (t < POUR) goal = 0; else if (t < LAND) { goal = TURN * 1.25 * ease((t - POUR) / .9); k = 5; } if (wait) { goal = mix(TURN, .46, stand) * (1 - .85 * failing * (.5 + .5 * Math.sin(age * 5.1)) * stand); k = 3; } if (held) { goal = t < CLAW.wind ? .10 * Math.sin(t * 38) : -2.6; k = t < CLAW.wind ? 15 : 20; } else if (free && t < CLAW.shear + .19) { goal = 14; k = 20; } else if (free && t < CALL) k = 4.4; if (pinned) { goal = .06 * Math.sin(t * 41); k = 22; } if (t >= CALL) { goal = TURN + SPIN * drain; k = 8; } if (free && was < CLAW.shear) this.loose = this.turn; this.pace += (goal - this.pace) * (1 - Math.exp(-dt * k)); if (e < 0) this.turn += this.pace * dt; this.spin += dt * (.42 + .10 * Math.abs(this.pace) + 2.2 * drain * (e < 0 ? 1 : 0)); u.uTurn!.value = this.turn; }
    const flare = this.caught ? Math.exp(-Math.max(0, t - CLAW.shear) * 5) * ease((t - CLAW.wind) / (CLAW.shear - CLAW.wind)) : 0;
    this.foot.y = HOVER + (.045 + .05 * stand) * Math.sin(age * 1.7) * ease((t - LAND) / .6) - .74 * sunk + .5 * spring;
    { const P = this.pearl.u, live = e < 0 ? 1 + .06 * Math.sin(age * 2.7) + .35 * flare : mix(.86, 1.06, met), heat = e < 0 ? .30 * (1 - ease((t - LIT) / .4)) * rise + .7 * flash + .26 * flare - .40 * hurt * (.5 + .5 * Math.sin(t * 61)) + .46 * drain * drain : .10 + .7 * Math.exp(-e * 5) + .62 * calls + .95 * last + .7 * sink; P.uHeat!.value = Math.max(-.3, heat); P.uLive!.value = live; P.uHalo!.value = (e < 0 ? ease((t - LIT + .1) / .4) * (1 + .7 * flare + .8 * drain) : .25 + .75 * Math.max(met, calls)) * (1 - sink); P.uFeed!.value = e >= 0 ? 0 : clamp((t - POUR + .06) / .50) * (1 - .0 * drain); P.uGrow!.value = e >= 1 / 60 ? 0 : clamp((t - POUR - .20) / .62); P.uGain!.value = G; this.pearl.group.visible = this.bare !== 1 && this.bare !== 2 && t > RISE && t < GONE + .02; this.pearl.update(gem, PEARL_R * SIZE * size, this.foot, SIZE, this.turn, this.spin); }

    // ── because it burns, gold runs down from it and is the bell ──
    const pour = clamp((t - POUR) / (LAND - POUR)), front = t < LAND ? 11.4 - 11.6 * pour ** 1.18 : -.2 - (t - LAND) * 13; u.uBuild!.value = Math.max(-9, front); this.flow += dt * (t < LAND ? 2.4 - 1.2 * pour : t < CALL ? 1.05 + .5 * hurt : -4.2 * ease(drain * 2.5)); u.uFlow!.value = this.flow;
    const stood = t - LAND + this.held, slow = stood < 0 ? 0 : Math.exp(-stood * 5.5); u.uLit!.value = .50 * slow * ease(stood / .06) - (.10 * Math.sin(t * 43) + .14) * hurt; u.uDrain!.value = drain; u.uGrip!.value = this.grip * (this.reduced ? .5 : 1); { u.uPress!.value = (.62 * sunk + 1.4 * spring) * (this.reduced ? .5 : 1); this.pearl.u.uPress!.value = u.uPress!.value; (u.uTip!.value as THREE.Vector2).copy(this.tip); (this.pearl.u.uTip!.value as THREE.Vector2).copy(this.tip); } u.uGain!.value = .88 * G * thin(1, STAND_LIGHT.body) * (1 - .55 * dip); u.uShow!.value = thin(1, STAND_LIGHT.cover); u.uCalm!.value = stand; u.uEdge!.value = .82 * G * (1 - .6 * dip);
    for (const w of veil.hits) if (w.w < 90) w.w += dt; veil.wounds.forEach((w, i) => { if (i === 2 && this.fine) return; const q = t - this.hot[i]!; if (q >= 0 && w.w > 0) w.w = [3.6, 3.2, 22][i]! * (1 - Math.exp(-q * [7, 7, 4.2][i]!)) + .25 * q; }); u.uCrack!.value = t < LAND ? 0 : (e >= 0 ? Math.exp(-e * 3) : .62 + .55 * Math.max(...this.hot.map(q => t < q ? 0 : Math.exp(-(t - q) * 3))) + .55 * drain + .45 * sunk) * (1 + .10 * Math.sin(t * 13));
    { const up = ease((t - LAND + .55) / .6), q = clamp(stood / .85), wake0 = Math.max(0, ...veil.hits.map((w, i) => w.w > 90 ? 0 : veil.power[i]! * Math.exp(-w.w * 6))); u.uHem!.value = e < 0 ? up * (1 - .85 * drain) : 0; u.uGlow!.value = (e < 0 ? up * (1 + .8 * wake0 + .5 * flare) * (1 - .85 * drain) : 0) * GB; { const last = TOLLS.reduce((a1, v) => age >= v ? v : a1, -9), w1 = clamp((age - last) / 1.7), on = wait && last > 0 && w1 < 1; if (on) { u.uRing!.value = 3.6 + 13 * (1 - (1 - w1) ** 1.6); u.uRingK!.value = .55 * ease(w1 / .08) * (1 - w1) ** 1.2 * GB / STAND_LIGHT.floor; } else u.uRing!.value = 3.6 + 11.5 * (1 - (1 - q) ** 1.8); this.rolling = on; u.uReach!.value = stand < .999 ? 1 : on ? .72 : .27; }
      // A few motes leave the skin and rise; the sparks are drawn only when a blow has struck some.
      const beat8 = Math.floor(age * 7); if (stand > .5 && beat8 !== this.lastMote) { this.lastMote = beat8; const k = age * 31, w = TAU * hash(k), y = .5 + 6 * hash(k + 1); this.spot(w, y, a); this.motes.emit(t, a.x, a.y, a.z, .25 * Math.cos(w), .30 + .45 * hash(k + 2), .25 * Math.sin(w), 1.6 + 1.2 * hash(k + 3), .030 + .035 * hash(k + 4) ** 2, .25, 0, .62 + .3 * hash(k + 5), .8, .05); }
      this.sparks.mesh.visible = stand < .999 || this.held < 2.4 || age - this.tap.t < 1; if (!this.rolling) u.uRingK!.value = stood > 0 && q < 1 ? .62 * ease(stood / .10) * fade(q, .30, .70) * GB : 0; { const q2 = clamp((t - MET) / .62); if (t > MET && q2 < 1) { u.uRing!.value = RING(q2); u.uRingK!.value = .60 * ease(q2 / .10) * fade(q2, .45, .55) * GB; u.uSoft!.value = 1; } else u.uSoft!.value = 0; } u.uWarm!.value = (e < 0 ? .17 * rise * fade(t, POUR + .5, 1.0) + .26 * flash : (.14 * calls + .22 * met) * (1 - sink)) * GB; (u.uWarmAt!.value as THREE.Vector2).set(gem.x - hero.x, gem.z - hero.z + 2); }
    // The first fine cracks start under the pearl, where the last blow will fall; the great one opens out of them.
    if (failing > 0 && t < MASS.hit) { const w = veil.wounds[2]!; if (!this.fine) { this.fine = true; w.set(0, TALL, 0, .01); } w.w = 7.5 * ease(failing * 1.1); }
    this.wear(t, age, dt, e);
    veil.show(seen && t > RISE && t < GONE + .05, e < 0, this.foot, SIZE);

    if (seen && t > POUR) this.guard.update(age, dt, { eye, foot: this.foot, gem, pace: this.pace, drain: e < 0 ? drain : 0, burst: BURST + this.held, home: HOME + this.held, gain: G * thin(1, STAND_LIGHT.rows) * (1 - .5 * dip), press: u.uPress!.value as number, tip: this.tip, grip: e < 0 ? this.grip : 0 }); u.uBand!.value = seen && t > POUR && e < 0 ? (1 - .8 * drain) * ease((t - LAND + .4) / .6) : 0;

    // ── the charge: what the light does to him and to the court ──
    if (t < LAND + .8) {
      for (let i = 0; i < 3; i++) { if (passed(BEATS[i]!)) { h.sound?.("bell-clear", hero, { gain: .22 + .10 * i, rate: [.3715, .4645, .5575][i]! }); h.sound?.("bell-small", hero, { gain: .34 + .10 * i, rate: [.425, .531, .6375][i]! }); h.jolt(2.5 + 2 * i, .14 + .03 * i); if (i) h.sound?.("bell-crack", hero, { gain: .28 + .16 * i, rate: 1.06 - .13 * i }); this.court.strike(i); } const q = t - BEATS[i]!; if (q >= 0 && q < .9) { shake += (3 + 2.5 * i) * Math.exp(-q * 11); for (let j = 0; j < (this.reduced ? 5 : 10 + 2 * i); j++) { const k = hash(seed + j * 3.7 + i * 19), w = j * 2.39996 + i, out = 1 - Math.exp(-q * 5.5), bk = ease((q - .30) / .45), R0 = 2.6 + (2.6 + 2.0 * i) * (.6 + .7 * k) * out, rr = R0 * (1 - .42 * bk); this.left(i, b.set(hero.x + rr * Math.cos(w), .35 + 1.0 * k * out + 1.6 * bk * k, hero.z + rr * Math.sin(w))); s.smoke.billboard(h.camera, b, 1.8 + 1.4 * k + 1.6 * q, (.24 + .06 * i) * G * ease(q / .06) * fade(q, .30, .58), 0, w + q, j % 3 ? sand : soot); } } }
      if (t < LIT) h.act(Math.min(1, t / LIT)); if (passed(LIT)) { h.release(); h.sound?.("fs-launch", rest, { gain: .5, rate: .9 }); h.light(rest, 12 * G); } if (passed(POUR + .05)) { h.sound?.("fs-hum", hero, { gain: .8, rate: 1.1 }); h.sound?.("bell-air", hero, { gain: .5, rate: 1.3 }); }
      // Drops of gold leave the running edge.
      if (tick && t > POUR + .1 && t < LAND) for (let j = 0; j < 9; j++) { const q = t * 91 + j * 7.3, w = TAU * hash(q), up = Math.max(0, Math.min(TALL, veil.side.Y(Math.max(0, front + .4 * hash(q + 2))))); this.spot(w, up * SIZE, a); this.sparks.emit(t, a.x, a.y, a.z, Math.cos(w) * 1.4, -1 - 3 * hash(q + 3), Math.sin(w) * 1.4, .25 + .35 * hash(q + 4), .022 + .036 * hash(q + 5), .8, 12, .62 + .34 * hash(q + 6), .6, .5); }
    }
    { const w0 = t < LIT ? rise * .6 : e < 0 ? 1 : Math.max(.25 * Math.exp(-e * 2), .7 * met, .9 * calls) * (1 - .6 * sink) * thin(1, .38) + 1.5 * last; flares.add(0, gem, 3.4 + 1.6 * flash + (e > 0 ? 2.4 * calls + 3.4 * last : 0) + 2.2 * drain * (e < 0 ? 1 : 0), (.06 + .30 * flash + .10 * flare + .14 * drain * (e < 0 ? 1 : 0)) * w0 * GB); flares.add(2, gem, 1.8 + 2.2 * flash + (e > 0 ? 1.4 * calls + 3.6 * last : 0) + 2.6 * drain * drain * (e < 0 ? 1 : 0), (.05 + .55 * flash + .22 * flare + .24 * drain * (e < 0 ? 1 : 0)) * w0 * GB, .07); }

    // ── it is whole and at rest, floating: one toll, and a ring of light goes down to the court and out over the stones ──
    if (passed(LAND)) { this.court.gust(14, 1.5); h.jolt(8, .32); h.light(a.copy(hero).setY(3), 6 * G); h.sound?.("bell-great", hero, { gain: .85, rate: .5 }); h.sound?.("bell-under", hero, { gain: .7, rate: .955 }); h.sound?.("bell-weight", hero, { gain: .4, rate: .784 }); h.sound?.("bell-air", hero, { gain: .7, rate: .8, delay: .1 }); this.slam = age; }
    if (stood >= 0 && stood < 1.6) { shake += 7 * Math.exp(-stood * 8); for (let j = 0; j < (this.reduced ? 8 : 20); j++) { const k = hash(seed + j * 3.1), q = stood - .10 * hash(j + 5), life = 1.0 + .5 * k; if (q <= 0 || q > life) continue; const w = j * 2.39996, r = (3.9 + (1.8 + 2.4 * k) * (1 - Math.exp(-q * 2.6))) * SIZE; this.left(3, b.set(hero.x + r * Math.cos(w), .40 + .9 * k * ease(q / 1.2), hero.z + r * Math.sin(w))); s.smoke.billboard(h.camera, b, 2.2 + 1.6 * k + 1.3 * q, .22 * GB * ease(q / .09) * fade(q, .25, life - .25), 0, w + q * .4, j % 3 ? sand : soot); } }
    const wake = Math.max(slow * (stood > 0 ? 1 : 0) * .5, ...veil.hits.map((w, i) => w.w > 90 ? 0 : veil.power[i]! * Math.exp(-w.w * 8)));
    a.copy(hero).setY(1.6); if (stood >= 0 && e < 0) { frame.lamp(1, b.copy(hero).add(a.set(-3.6, .9, 2.6)), c.copy(hero).add(a.set(3.6, .9, 2.6)), 3.4, (.45 * slow + .22 * wake) * GB * (1 - drain)); frame.lamp(2, b.copy(hero).add(a.set(-3.8, .9, -3)), c.copy(hero).add(a.set(3.8, .9, -3)), 3.4, (.45 * slow + .22 * wake) * GB * (1 - drain)); }
    if (t < POUR + .9 && t > RISE) frame.lamp(0, a.copy(gem).setY(.6), a, 5.0, (1.4 * rise + 2.0 * flash) * G * fade(t, POUR + .1, .8));

    { const q = age - this.tap.t, k = this.tap.k; if (q >= 0 && q < .5 && e < 0) { this.spot(this.tap.bearing, this.tap.y, a); flares.add(0, a, 2.2 * k + 5 * q, .22 * Math.exp(-q * 9) * GB); flares.add(1, a, 1.0 * k, .46 * Math.exp(-q * 14) * GB, 1, 5); } }

    // ── the claw has stopped it: it strains back, the pearl flares, it tears itself round ──
    if (this.caught) { const q = t - CLAW.shear; if (passed(CLAW.wind)) { h.sound?.("ult-preverb-swell", gem, { gain: .6, rate: 1.7 }); h.sound?.("twin-roar-rumble", hero, { gain: .5, rate: 1.3 }); } if (passed(CLAW.shear)) { h.sound?.("fs-whoosh-4", hero, { gain: 1.0, rate: .95 }); h.sound?.("fs-launch", hero, { gain: .7, rate: .8 }); h.sound?.("bell-gong", hero, { gain: .6, rate: 1.1 }); h.jolt(13, .26); this.slam = age; veil.hits[this.next = (this.next + 1) % BLOWS]!.set(0, TALL, 0, 0); veil.power[this.next] = .5; }
      // Its characters leave the wall on the side they are flung from, each with its sheath, trail and light.
      if (q > 0 && q < .95) { for (let j = 0; j < 10; j++) { const k = seed * 5 + j * 3.1, w0 = j / 10 * TAU + .5 * hash(k), go = Math.max(0, q - .03 - .09 * hash(k + 1)), life = .40 + .18 * hash(k + 2); if (go <= 0 || go > life) { this.wakes.set(j, v => this.pts[v % 3]!.copy(gem), eye, .1, 0, j); continue; } const y0 = 3.2 + 3.6 * hash(k + 3), at = (s: number, out: THREE.Vector3) => { const x = Math.max(0, s), d = 15.5 * (1 - Math.exp(-3.4 * x)); this.spot(w0 + .20, y0, out); const nx = -Math.sin(w0) + .45 * Math.cos(w0), nz = Math.cos(w0) * .8 + .36 * Math.sin(w0), l = Math.hypot(nx, nz) || 1; out.x += nx / l * d; out.z += nz / l * d * (nz > 0 ? .45 : .9); out.y = Math.max(.6, out.y - 3.4 * x * x - 1.5 * x); return out; }; at(go, a); const out = fade(go, life - .24, .24); this.face(a, eye, .85 * Math.sin(go * 9 + j * 2.1), .35 * Math.sin(go * 7 + j)); runes.add(a, this.q0, 1.35, [13, 14, 15, 11, 7][j % 5]!, .12, ease(go / .06) * out * G); this.wakes.set(j, v => at(go - v / 19 * .20, this.pts[v % 3]!), eye, 1.05, 1.1 * out * G, j * 1.7); flares.add(0, a, 1.5, .018 * out * G); if (j < 2) frame.lamp(3 + j, b.copy(a).setY(.5), b, 2.6, 2.2 * out * G); if (tick) for (let i = 0; i < 2; i++) { const x = t * 57 + j * 13 + i * 3.1; this.motes.emit(t, a.x + .5 * (hash(x) - .5), a.y + .5 * (hash(x + 1) - .5), a.z, 1.2 * (hash(x + 2) - .5), .3 * hash(x + 3), 1.2 * (hash(x + 4) - .5), .35 + .35 * hash(x + 5), .024 + .034 * hash(x + 6), .6, .4, .62 + .34 * hash(x + 7), 1, .3); } } this.wakes.show(true, 1); this.near2(q); } }

    // ── driven down: dust rolls out from under the lip, the violet that sank into it shows through ──
    { const q = t - MASS.hit; if (q > 0 && q < 1.1 && e < .1) { shake += 26 * Math.exp(-q * 7) + (t < CALL ? 5 : 0); for (let j = 0; j < (this.reduced ? 9 : 24); j++) { const k = hash(seed + j * 4.7), life = .7 + .4 * k, w = j * 2.39996 + .5; if (q > life) continue; const r = (4.2 + (3.2 + 3.2 * k) * (1 - Math.exp(-q * 3.8))) * 1.05, sn = Math.sin(w); this.left(4, b.set(hero.x + r * Math.cos(w), .35 + 1.0 * k * ease(q / .8), hero.z + r * sn * (sn > 0 ? .62 : 1))); s.smoke.billboard(h.camera, b, 2.0 + 1.6 * k + 2.0 * q, .30 * GB * ease(q / .05) * fade(q, .12, life - .12), 0, w + q * .5, j % 3 ? sand : soot); } } }

    // ── all light runs back into the pearl; one dark breath ──
    if (passed(CALL)) { h.sound?.("ult-preverb-swell", rest, { gain: .9, rate: 1.35 }); h.sound?.("twin-glint-shimmer", rest, { gain: .4, rate: .9 }); } if (t > CALL && e < 0) h.act(ease((t - CALL) / .4));

    // ── so it bursts ──
    if (passed(BURST)) { this.court.gust(14.4, 2.1); h.release(); h.jolt(24, .7); h.light(a.copy(hero).setY(4), 18 * G); this.slam = age; h.sound?.("bell-great", hero, { gain: 1.15, rate: .375 }); h.sound?.("bell-under", hero, { gain: 1.2, rate: .74 }); h.sound?.("bell-weight", hero, { gain: .65, rate: .70 }); h.sound?.("bell-gong", hero, { gain: .7, rate: .62 }); h.sound?.("ult-climax-boom", hero, { gain: .9 }); h.sound?.("boss-phase-shockwave", hero, { gain: 1.0, rate: .70 }); h.sound?.("fs-whoosh-4", hero, { gain: .9, rate: .55 }); h.sound?.("bell-air", hero, { gain: 1.0, rate: .7, delay: .25 }); }
    if (e >= 0) {
      if (passed(BURST)) shards.burst(this.foot, this.turn, 6.87, HOME - BURST, seed);
      a.copy(hero); a.z -= 2.4; if (e < .16 && !this.reduced) frame.blur(b.copy(a).setY(5), .055 * fade(e, .02, .13)); if (e < .5) { flares.add(1, rest, 3.4, .55 * Math.exp(-e * 13) * G, 1, seed); } shake += 24 * Math.exp(-e * 4.4) + this.thud; this.thud *= Math.exp(-dt * 11);
      // One thick low wave of gold, the way the bell turned, to the edges of the court: whoever it reaches loses his feet.
      this.blast.update(e, a, seed, G); this.wave.update(e - .03, hero, seed, G);
      if (passed(BURST)) for (let j = 0; j < (this.reduced ? 24 : 64); j++) { const q = seed * 5 + j * 2.9, w = TAU * hash(q), s1 = Math.sin(w), k1 = s1 > 0 ? .34 : 1, v = 8 + 13 * hash(q + 1), r = 1.8 + 3.2 * hash(q + 6); this.rubble.throw(t + .05 * hash(q + 2), hero.x + r * Math.cos(w), .1, hero.z + r * s1 * (s1 > 0 ? .7 : 1), (Math.cos(w) - s1 * .5) * v, 5 + 9 * hash(q + 3), (s1 + Math.cos(w) * .5) * k1 * v, .24 + .46 * hash(q + 4) ** 1.8, q); }
      // A white heart for three frames, long rays out of it; dust of the court rolls behind the wave.
      { const core = e < .05 ? 1 : Math.exp(-(e - .05) * 26); b.copy(hero).setY(4.2); b.z -= 1.4; flares.add(1, b, 8.2, 1.25 * core * G, 1, seed + 3); flares.add(4, b, 10.5, .70 * core * G, 1, .4); const ray = Math.exp(-e * 6.5) * ease(e / .02); flares.add(3, b, 13 + 16 * e, .85 * ray * G, 1, seed * .13); flares.add(3, b, 9 + 22 * e, .60 * ray * G, 1, seed * .13 + .41); }
      if (e > .04 && e < 1.25) for (let j = 0; j < (this.reduced ? 14 : 40); j++) { const k = hash(seed + j * 6.1), k2 = hash(seed + j * 2.7 + 9), w = j * 2.39996 + .9 * BellWave.swirl(e), sn = Math.sin(w), r = BellWave.front(Math.max(0, e - .05 - .10 * k)) * (.62 + .30 * k2), al = .27 * GB * ease((e - .04) / .10) * fade(e, .42 + .25 * k, .52); b.set(hero.x + r * Math.cos(w), .5 + (.6 + 1.6 * k) * ease(e / .9), hero.z + r * sn * (sn > 0 ? .44 : 1)); if (b.z > hero.z + 5.2) continue; s.smoke.billboard(h.camera, b, 2.4 + 2.2 * k + 2.6 * e, al, 0, w * 1.7 + e * (k - .5), j % 3 === 0 ? [.11, .085, .070] : j % 3 === 1 ? [.40, .30, .175] : [.22, .17, .115]); }
      // Spray torn off its crest, thrown on ahead of it.
      if (tick && e > .10 && e < 1.0) for (let j = 0; j < (this.reduced ? 14 : 44); j++) { const q = t * 83 + j * 5.1, w = TAU * hash(q), s = Math.sin(w), sq = s > 0 ? .46 : 1, r = BellWave.front(e) * (.84 + .16 * hash(q + 1)), v = (7 + 13 * hash(q + 2)) * (1 - .45 * e), x = Math.cos(w), z = s * sq; if (z * r > 5.2) continue; this.sparks.emit(t, hero.x + x * r, .5 + 1.7 * hash(q + 3) * (1 - .4 * e), hero.z + z * r, (x - z * .5) * v, 1.5 + 4 * hash(q + 4), (z + x * .5) * v * sq, .22 + .42 * hash(q + 5), .022 + .046 * hash(q + 6) ** 1.6, 1.6, 12, .50 + .40 * hash(q + 7), 1.2, .5); } if (e < 1.3) this.sweep(BellWave.front(Math.max(0, e - .05)));
      // The pieces of the wall: thrown, tumbling, striking; called, they run home. The pearl is where their way ends.
      if (seen) shards.update(e, HOME - BURST, gem, G, eye); else shards.hide();
      for (const k of shards.strikes.splice(0)) { const big = clamp((k.reach - .4) / 1.2), hard = clamp((k.v - 2.5) / 9); a.set(k.x, .2, k.z); if (big * hard > .10) { const n = Math.round((this.reduced ? 10 : 34) * (.3 + big) * (.4 + hard)); for (let j = 0; j < n; j++) { const q = seed * 7 + k.i * 31 + j * 1.7 + e * 13, w1 = TAU * hash(q), v = (1.5 + 8 * hash(q + 1) ** 1.5) * (.6 + .6 * hard); this.sparks.emit(t, a.x + .5 * k.reach * Math.cos(w1), a.y, a.z + .5 * k.reach * Math.sin(w1), v * Math.cos(w1), 1.2 + 6 * hash(q + 2) ** 1.4 * (.5 + hard), v * Math.sin(w1), .28 + .45 * hash(q + 3), .022 + .042 * hash(q + 4) ** 1.6, 1.8, 13, .58 + .36 * hash(q + 5), .8, .5); } } if (big > .45 && hard > .35) { this.thud = Math.max(this.thud, 5 * big * hard * fade(e, .55, .55)); if (t > this.rung + .05 && this.knocks++ < 15) { this.rung = t; if (this.knocks < 6) h.light(a, 5 * hard); h.sound?.("bell-crack", a, { gain: .40 * hard * big, rate: .86 + .34 * hash(k.i * 3.1) }); h.sound?.(this.knocks % 2 ? "bell-small" : "bell-clear", a, { gain: .26 * hard, rate: .62 + .42 * hash(k.i * 5.3) }); } } }
      // In flight each large piece draws a sheath and a torn trail behind it, and sheds motes of gold.
      if (e < 1.25) { const T0 = 16 / 60; for (let i = 0; i < 16; i++) { const k = this.bearers[i]!, o = k * 3, v = Math.hypot(shards.at[o]! - shards.past(k, 3, a).x, shards.at[o + 1]! - a.y, shards.at[o + 2]! - a.z) * 20, g0 = clamp((v - 3) / 6) * ease((e - .04) / .12) * fade(e, .85, .35); this.wakes.set(i, x => shards.past(k, x / 19 * T0 * 60, this.pts[x % 3]!), eye, .75 + .55 * shards.lumps[k]!.reach, .80 * g0 * G, i * 1.7); } }
      if (tick && t < HOME + .1) for (let j = 0; j < (this.reduced ? 6 : 16); j++) { const x = t * 57 + j * 3.1, k = Math.floor(hash(x) * shards.count), o = k * 3; if (shards.lumps[k]!.reach < .1) continue; shards.past(k, 2, b); a.set(shards.at[o]!, shards.at[o + 1]!, shards.at[o + 2]!); this.motes.emit(t, a.x + .7 * (hash(x + 1) - .5), a.y + .7 * (hash(x + 2) - .5), a.z + .7 * (hash(x + 3) - .5), (a.x - b.x) * 9 + 1.2 * (hash(x + 4) - .5), .4 + .8 * hash(x + 5), (a.z - b.z) * 9 + 1.2 * (hash(x + 6) - .5), .35 + .45 * hash(x + 7), .022 + .040 * hash(x + 8) ** 1.5, 1.4, .8, .58 + .38 * hash(x + 9), 1.2, .3); }
      a.copy(hero).setY(2.4); frame.lamp(0, a, a, 11, (4.2 * Math.exp(-e * 1.75) + .4 * fade(e, 1.3, 1.0)) * G); { const far = Math.min(15, BellWave.front(e) * .8), k1 = 3.0 * fade(e, .75, .5) * ease(e / .1) * G; frame.lamp(3, b.set(hero.x - far, 1.2, hero.z - 5), b, 6, k1); frame.lamp(4, b.set(hero.x + far, 1.2, hero.z - 5), b, 6, k1); frame.lamp(5, b.set(hero.x, 1.2, hero.z - far), b, 7, k1); }
      const go = t - HOME;
      // Each character comes up off its melting piece, turns to the eye, and flies with the same gold along the same way into the pearl.
      let trail = 0; for (let j = 0; j < (this.reduced ? 9 : 16); j++) { const k = this.bearers[j]!, L = shards.lumps[k]!, t0 = shards.when[k]! + BURST - .20, span = shards.span[k]! + .16, q = (t - t0) / span; if (go < -.2 || q <= 0 || q >= 1) { if (go > -.2) this.wakes.set(j, v => this.pts[v % 3]!.copy(gem), eye, .1, 0, j); continue; }
        const at = (x: number, out: THREE.Vector3) => { const y = clamp((x - .16) / .84), m = y * y * (1.75 - .75 * y); shards.way(k, m, gem, out); out.y += (.30 + 2.3 * ease(x / .36)) * (1 - m); return out; }; at(q, a); const up = ease(q / .34), near = clamp((q - .70) / .30); this.face(a, eye, .75 * Math.sin(q * 6 + j * 2.1) * (1 - .4 * near), .30 * Math.sin(q * 5 + j)); this.q1.set(shards.lie[k * 4]!, shards.lie[k * 4 + 1]!, shards.lie[k * 4 + 2]!, shards.lie[k * 4 + 3]!); this.q0.slerp(this.q1, (1 - up) * .85);
        const big = L.great >= 0 ? 1.95 : 1.30 + .25 * hash(j * 3.3), k1 = ease(q / .14); runes.add(a, this.q0, big * (.62 + .38 * up) * (1 - .72 * near * near), L.great >= 0 ? L.great : [13, 14, 15, 11, 7][j % 5]!, .10 + .25 * near, k1 * G); flares.add(0, a, big * 1.25, .030 * k1 * (1 - .5 * near) * G); this.wakes.set(j, v => at(Math.max(0, q - v / 19 * .30), this.pts[v % 3]!), eye, .85, .95 * k1 * ease((q - .22) / .2) * G, j * 1.7); trail++; }
      this.wakes.show(e < 1.25 || trail > 0, 1);
      // The breaks close behind the ring.
      this.court.heal(t < MET + .02 ? 0 : 1.0 + RING(clamp((t - MET - .02) / .62)));
      if (passed(HOME - .16)) { h.sound?.("ult-preverb-swell", hero, { gain: .8, rate: 1.25 }); h.sound?.("bell-air", hero, { gain: .6, rate: 1.15 }); h.sound?.("bell-clear", gem, { gain: .38, rate: .74 }); } if (passed(HOME + .30)) { h.sound?.("twin-glint-shimmer", hero, { gain: .5, rate: 1.0 }); h.sound?.("fs-whoosh-4", hero, { gain: .4, rate: 1.25 }); } if (passed(MET)) { h.sound?.("bell-clear", hero, { gain: .5, rate: .62 }); h.sound?.("bell-under", hero, { gain: .5, rate: .74 }); h.sound?.("twin-glint-shimmer", hero, { gain: .5, rate: .75 }); } if (passed(GONE)) { h.sound?.("bell-glint", hero, { gain: .45, rate: .55 }); h.jolt(4, .18); }
      if (go > 0) frame.lamp(1, a.copy(man).setY(1.0), a, 4, (.7 * met + .9 * sink) * fade(t, GONE, .7) * G); { const q = t - GONE; if (q > -.12 && q < .9) { /* he glows for a breath */ a.copy(man).setY(1.1 / h.scale); const k1 = Math.exp(-Math.max(0, q - .10) * 6.5) * ease((q + .12) / .12); flares.add(0, a, 5.0, .75 * k1 * G); flares.add(1, a, 1.9, .46 * k1 * G, 1, 7); flares.add(2, a, 2.4, .60 * k1 * G, .08); } }
    } else if (!(this.caught && t < CLAW.shear + .95)) this.wakes.show(false, 1);

    // ── the court, the air over the whole picture, his own light ──
    this.push *= Math.exp(-dt * 3.2); this.settle(t, age); if (!this.resting) this.court.update(t, a.copy(hero).setY(e < 0 ? Math.max(3.4, gem.y * .62) : 3.2), 9, t < LAND ? .14 * rise + .30 * flash + .42 * pour : e < 0 ? (.30 + .6 * slow + .25 * this.push - .16 * drain) * thin(1, .45) : .34 + .66 * Math.exp(-e * 1.1));
    const thick = t < LAND ? .10 * rise + .26 * pour + .12 * flash : e < 0 ? (.16 + .20 * wake + .20 * slow - .08 * drain) * (1 - stand) : .46 * fade(t, MET - .3, 1.05), light = t < LAND ? .30 * pour + .4 * flash : e < 0 ? (this.dark ? 0 : .08 * wake + .25 * slow) : .55 * Math.exp(-e * 1.2) + .18 * met * fade(t, GONE - .1, .7), since = age - this.slam, frontA = since > 3 ? 0 : 1.15 * (1 - Math.exp(-since * 2.4)), pushA = since > 3 ? 0 : fade(since, .2, 1.0) * ease(since / .04) * (e >= 0 ? .40 : .04);
    { const wv = frame.pass.material.uniforms.uWave!.value as THREE.Vector4; (frame.pass.material.uniforms.uWaveDir!.value as THREE.Vector2).set(0, -1); /* only as it lands: at the burst this wide front ran ahead of the golden wave and left strips of dust with straight edges at the borders of the court */ const q0 = stood, S = 1.5, k1 = 6, q = clamp(q0 / S), on = e < 0 && q0 >= 0 && q < 1; wv.set(hero.x, hero.z + 34, 21.5 + 20 * (1 - (1 - q) ** 1.5), on ? k1 * ease(q0 / .12) * fade(q, .45, .55) * G : 0); }
    { /* the same part of the bell as in the film, wherever the camera shows it */ a.copy(man).setY(HOVER).project(h.camera); b.copy(rest).add(man).project(h.camera); const tall = (b.y - a.y) * .5; this.air.keep.set(.5 + .5 * mix(a.x, b.x, .385), .5 + .5 * mix(a.y, b.y, .385), .375 * tall, .872 * tall); } this.air.set(t, thick * (this.reduced ? .5 : 1), light, a.copy(hero).setY(2.5), h.camera, frontA, pushA, seed);
    const low = t < LAND ? .40 * ease(t / .8) : e < 0 ? (.40 + .16 * drain) * (1 - stand) : .46 * fade(t, MET + .22, .62), P = frame.pass.material.uniforms; this.air.night.value = clamp(low * 2.2) * .66; h.dim(1 - low); /* nothing of the grade while it stands: the court is as in play, and a full-screen pass is saved */ frame.pass.enabled = stand < .999; P.uDim!.value = 1 - low; P.uCast!.value = 1.22 * low; P.uLemon!.value = Math.min(1, low * 6); /* the night leaves him his own colours */ a.copy(man).setY(.9 / h.scale).project(h.camera); (P.uHero!.value as THREE.Vector3).set(.5 + .5 * a.x, .5 + .5 * a.y, .036);
    this.sun.position.copy(gem).setY(Math.max(5, gem.y * .8)); if (e > 0) this.sun.position.set(hero.x, 7.5, hero.z - 3).addScaledVector(man, met); this.sun.intensity = (this.dark && stood > 0 && e < 0 ? 0 : G) * (t < LAND ? 14 * rise + 22 * flash + 16 * pour : e < 0 ? 26 * wake + 8 * slow : 250 * Math.exp(-e * 2.1) + 24 * met * fade(t, GONE, .4) + 60 * last);
    h.glow(0xffd890, (t < LAND ? .35 * (1 - rise) * ease(t / .1) + .25 * pour : e < 0 ? (this.dark ? 0 : .14 * wake) : .5 * fade(e, .3, 1.4) + (.45 * met + 1.5 * sink) * fade(t, GONE + .06, .32)) * G);
    if (!this.reduced && shake > .2 && !(t >= MASS.hit && this.stopped < STILL.long - 1e-6)) frame.jolt(t, Math.min(24, shake)); this.rubble.update(t); this.motes.flush(); this.sparks.flush(); flares.end(); runes.end(); for (const p of this.pools) { p.end(); p.mesh.visible = p.count > 0; }
  }
}

