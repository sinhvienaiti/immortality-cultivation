// Source: games/.wt-ic-lab-all/src/lab/taotie-beam.ts sha256 ec1bdc59758f @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** Taotie's beam "Phệ Hồn", lab only (?boss=taotie-beam; Claude, 23/12/2026). The maw draws the embers of the whole court in three gulps and
 * holds; a shaft of molten bronze comes down short of the hero and ploughs a line through him; fire stands up along the line one after
 * another; then the light runs back up the shaft and is swallowed. The boss is the approved rig with its own Attack_Beam clip. */
import * as THREE from "three";
import { beat, bindTone, clamp, ease, fade, framePass, groundCards, hash, retone, TAU, tone, UP, Wakes, warmUp, type CardKey } from "./light-skill-kit";
import type { StarInst } from "./star-ult-cards";
import { Geysers } from "./sword-array-v5-burst";
import { Furrows } from "./sword-command-v6";
import { buildNoise, Flares, Jets, LightBody, NOISE, type RefractPass, ShockFront, Sparks, Spikes } from "./sword-guard-v17-kit";
import { RadialRocks } from "./sword-guard-v17-rocks";
import { TaotieRig } from "./taotie-rig";

export interface TaotieHost {
  camera: THREE.PerspectiveCamera; caster(out: THREE.Vector3): void; struck(fromX: number, fromZ: number): void; dim(k: number): void; mountPass(pass: RefractPass): void;
  jolt(tier: number): void; light(at: THREE.Vector3, gain: number): void; sound?(id: string, at?: { x: number; z: number }, opts?: { gain?: number; rate?: number }): void; upload?(t: THREE.Texture): void;
}
const GATHER = 1.45, QUIET = .15, HUSH = GATHER - QUIET, REACH = .10, PLOUGH = .56, GULP = GATHER + REACH + PLOUGH + .22, SWALLOW = .62, END = 5.4, LINE = 13;
const STEPS = [.30, .58, .84].map(k => k * HUSH), SPOUTS = 9, STRANDS = 10, COILS = 5;
const soot = [.060, .048, .044] as const, ash = [.20, .165, .15] as const;

export class TaotieBeam {
  readonly group = new THREE.Group();
  private readonly tone = tone([[.016, .005, .004], [.26, .030, .014], [1.02, .23, .035], [2.3, 1.12, .28], [4.7, 3.8, 2.3]],
    [[.015, .012, .01], [.10, .08, .06], [.34, .28, .22], [.85, .74, .6], [1.5, 1.4, 1.2]], [1, .60, .30], { value: NOISE.value ?? buildNoise() });
  private readonly frame: ReturnType<typeof framePass>;
  private cards!: Record<CardKey, StarInst>;
  private readonly strands: Wakes;
  private readonly core: LightBody;
  private readonly shaft: LightBody;
  private readonly cloak: LightBody;
  private readonly rift: Furrows;
  private readonly geysers: Geysers;
  private readonly crown: Spikes;
  private readonly jets: Jets;
  private readonly flares: Flares;
  private readonly motes: Sparks;
  private readonly sparks: Sparks;
  private readonly fronts: ShockFront[];
  private readonly head: ShockFront;
  private readonly rocks = new RadialRocks();
  private readonly rubble = { minClearance: Infinity };
  private rig!: TaotieRig;
  private readonly hero = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  private readonly tip = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly x = new THREE.Vector3();
  private readonly y = new THREE.Vector3();
  private readonly z = new THREE.Vector3();
  private readonly pts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  readonly loaded: Promise<void>;
  private seed = 0; private serial = 0; private queued: number | null = null;
  ready = false; error: string | null = null; active = false; clock = 0;

  constructor(parent: THREE.Object3D, private readonly host: TaotieHost, base: string, private readonly reduced: boolean) {
    const g = this.group, T = this.tone; g.name = "taotie-beam"; g.visible = false; parent.add(g);
    this.frame = framePass(host.camera, T); host.mountPass(this.frame.pass); this.frame.pass.material.uniforms.uCap!.value = 5; const warp = this.frame.pass.scene;
    this.rift = new Furrows(g, T.time, T.grain, T.ramp, 1, 3.0);
    // A melted trench, not a clawed one: long swells in its lip instead of even teeth.
    g.traverse(o => { if (o instanceof THREE.Mesh && o.name === "rake-furrow") { const m = o.material as THREE.ShaderMaterial; m.fragmentShader = m.fragmentShader.replace("L * .37 + uSeed, .3 + vUv.y * .10", "L * .16 + uSeed, .3 + vUv.y * .06").replace("(.24 + .20 * k + .10 * q)", "(.33 + .07 * sin(L * .83 + uSeed * 9.) + .045 * sin(L * 2.05 + 1.3) + .05 * (k - .5))").replace("(n - .5) * .5)", "(n - .5) * .16)").replace("wide - .05, wide + .03", "wide - .09, wide + .05").replace("wide + .20 + .12 * q", "wide + .26 + .05 * q"); } });
    this.geysers = new Geysers(g, T.grain, T.time); retone(T, this.geysers, []);
    this.strands = new Wakes(g, T, STRANDS + COILS, 24); this.cloak = new LightBody(g); this.shaft = new LightBody(g); this.core = new LightBody(g);
    this.crown = new Spikes(g); this.jets = new Jets(g); this.flares = new Flares(g); this.motes = new Sparks(g); this.sparks = new Sparks(g);
    this.fronts = [0, 1, 2].map(() => new ShockFront(g, warp)); this.head = new ShockFront(g, warp);
    const model = TaotieRig.load(parent, "Attack_Beam", host.upload).then(v => { this.rig = v; });
    const cards = groundCards(g, base, "taotie", [1.5, .42, .06], [2.6, 1.5, .5], host.upload).then(v => { this.cards = v; });
    this.loaded = Promise.all([model, cards, this.rocks.prepare(g, base.replace(/vfx\/$/, "models/stress-props/"), host.upload)]).then(() => { bindTone(T, [g, warp]); this.stand(); this.ready = true; if (this.queued !== null) this.cast(this.queued); }).catch(e => { this.error = String(e); console.error("[taotie-beam]", e); });
  }
  private stand() { this.host.caster(this.hero); this.rig.stand(this.hero); }
  async prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) { await this.loaded; if (this.error) throw new Error(this.error); warmUp(this.group, this.frame.pass, renderer, scene, this.host.camera, scratch); }
  clear() {
    this.queued = null; this.active = this.group.visible = this.frame.pass.enabled = false; this.frame.still(); this.host.dim(1); this.motes.clear(); this.sparks.clear(); this.geysers.clear(); this.rocks.clear(); this.clock = 0;
    this.rig?.rest();
  }

  cast(seed = ++this.serial) {
    this.clear(); if (!this.ready) { this.queued = seed; return; }
    this.seed = seed; this.stand(); const { hero, from, a } = this, { along, root: boss, mouth: m } = this.rig, n = (k: number) => this.reduced ? k >> 1 : k;
    // The line goes through the hero, a little across his front, so it reads from the play camera.
    from.copy(hero).addScaledVector(along, -LINE * .62);
    this.rig.play(2.75);
    for (let j = 0; j < n(1000); j++) {
      const k = seed * 37 + j * 1.3, w = TAU * hash(k), r = 5 + 13 * hash(k + 1), life = .80 - .34 * hash(k + 2), birth = Math.min((HUSH - life) * hash(k + 3) ** .7, HUSH - life), px = boss.position.x + 5 + r * Math.cos(w), pz = boss.position.z + 6 + r * .8 * Math.sin(w), y = .15 + 1.5 * hash(k + 4) ** 2;
      this.motes.emit(birth, px, y, pz, (m.x - px) / life, (m.y - y) / life, (m.z - pz) / life, life, .030 + .045 * hash(k + 5), .01, 0, .55 + .42 * hash(k + 6), .9, .55);
    }
    this.geysers.clear();
    for (let i = 0; i < SPOUTS; i++) {
      const u = (i + .5) / SPOUTS, at = GATHER + REACH + PLOUGH * u + .16 + .05 * hash(i + seed), big = .55 + .45 * Math.sin(Math.PI * Math.min(1, u * 1.25)); this.line(u, a);
      this.geysers.add(a.x, a.z, at, .55 + .25 * hash(i), (6 + 4.5 * hash(i + 4)) * big, 1.35 + .6 * hash(i + 6), hash(i + seed) * 9, 1);
      for (let j = 0; j < n(70); j++) { const k = seed * 13 + i * 97 + j * 1.7, w = TAU * hash(k), h = hash(k + 1), v = 3 + 12 * hash(k + 2) ** 1.4; this.sparks.emit(at - .05 + .05 * hash(k + 5), a.x + .5 * Math.cos(w), .3, a.z + .5 * Math.sin(w), v * Math.cos(w) + 3 * along.x, 5 + 15 * h * h, v * Math.sin(w) + 3 * along.z, .45 + .7 * hash(k + 3), .028 + .055 * hash(k + 4) ** 1.6, 2.2, 15, .60 + .38 * h, 1.2, .5); }
    }
    // Swallowed: the embers of the line go back to him.
    for (let j = 0; j < n(620); j++) { const k = seed * 71 + j * 1.3, u = hash(k), life = .42 + .24 * hash(k + 1), birth = GULP + (SWALLOW - .1) * hash(k + 2); this.line(u, a); a.x += (hash(k + 3) - .5) * 3; a.z += (hash(k + 4) - .5) * 3; this.motes.emit(birth, a.x, .3 + 2.5 * hash(k + 5), a.z, (m.x - a.x) / life, (m.y - 1) / life, (m.z - a.z) / life, life, .028 + .042 * hash(k + 6), .01, 0, .58 + .40 * hash(k + 7), .8, .6); }
    for (let j = 0; j < n(420); j++) { const k = seed * 91 + j * 1.9, u = hash(k); this.line(u, a); this.motes.emit(GULP + .2 + 1.2 * hash(k + 1), a.x + (hash(k + 2) - .5) * 3, .2, a.z + (hash(k + 3) - .5) * 3, .5 * (hash(k + 4) - .5), .8 + 2.4 * hash(k + 5), .5 * (hash(k + 6) - .5), .9 + 1.1 * hash(k + 7), .022 + .034 * hash(k + 8), .5, -.4, .46 + .44 * hash(k + 9), 1.4, .3); }
    this.crown.plan(); this.jets.plan();
    for (let j = 0; j < 16; j++) { const h = hash(seed + j * 7.1), k = hash(seed + j * 3.3), w = j * 2.4; this.crown.add(a.set(.6 * Math.cos(w) * (.3 + h) + .5 * along.x, 1, .6 * Math.sin(w) * (.3 + h) + .5 * along.z).normalize(), 4 + 7 * k * k, 1.2 * h * Math.cos(w), 1.2 * h * Math.sin(w), .22 + .24 * k, .012 * (j % 5)); }
    for (let j = 0; j < 12; j++) { const w = j * TAU / 12, h = hash(j * 5 + seed); this.jets.add(a.set(Math.cos(w), 0, Math.sin(w)), 4 + 4.5 * h, 2 + 3 * hash(j + 9), 1.1 + .8 * h, .01 * (j % 4), h); }
    this.line(1, a); this.rubble.minClearance = Infinity; this.rocks.reset(0, a, hero, seed, 1.15, this.rubble, Math.atan2(along.z, along.x), 8);
    this.active = this.group.visible = true; this.host.sound?.("ult-preverb-swell", this.rig.root.position, { gain: .8, rate: .72 }); this.host.sound?.("twin-fire-breath", this.rig.root.position, { gain: .7, rate: .62 }); this.update(0);
  }
  /** 0 … 1 down the ploughed line, a slow bend in it. */
  private line(u: number, out: THREE.Vector3) { const s = Math.sin(u * Math.PI * 1.15 + .3) * .75; return out.copy(this.from).addScaledVector(this.rig.along, LINE * u).add(this.z.set(-this.rig.along.z * s, 0, this.rig.along.x * s)); }

  update(dt: number) {
    if (this.ready) this.rig.update(dt);
    if (!this.active) return;
    const was = this.clock, next = was + dt, r60 = Math.round(next * 60) / 60, t = this.clock = Math.abs(next - r60) < 1e-9 ? r60 : next; if (t >= END) { this.clear(); return; }
    this.rig.read(); const { a, b, c, flares, frame, host: h, tip, tone: T, cards: s } = this, { mouth: m, along } = this.rig, gain = this.reduced ? .62 : 1, passed = (v: number) => was < v && t >= v, eye = h.camera.position;
    T.time.value = t; frame.pass.enabled = true; frame.still(); flares.begin(); for (const p of Object.values(s)) p.begin(); for (const o of [this.core, this.shaft, this.cloak, this.crown, this.jets, this.head, ...this.fronts]) o.hide();
    const e = t - GATHER, plough = clamp((e - REACH) / PLOUGH), back = clamp((t - GULP) / SWALLOW), shut = fade(t, GULP + SWALLOW - .10, .16), pulse = beat(t, STEPS[0]! + .02, .06) + beat(t, STEPS[1]! + .02, .065) + 1.3 * beat(t, STEPS[2]! + .02, .075), hot = clamp(t / HUSH), live = 1 - ease((t - HUSH + .04) / .10);
    this.rig.vein.value = (.10 + .75 * hot * hot + .7 * pulse) * ease(t / .3) * (e < 0 ? 1 : .40 + .9 * beat(t, GULP + SWALLOW, .22)) * fade(t, GULP + SWALLOW + .1, 1.2);
    for (let i = 0; i < 3; i++) if (passed(STEPS[i]!)) { h.sound?.("twin-fire-whoosh-a", m, { gain: .5 + .15 * i, rate: .62 + .10 * i }); if (i === 2) h.jolt(1); }

    if (e < 0) {
      // Three gulps: streams spiral up off the stone into the maw, the ball in it swells and whitens, then all goes still.
      const fed = .12 * ease(t / .25) + .26 * ease((t - STEPS[0]! + .04) / .2) + .28 * ease((t - STEPS[1]! + .04) / .2) + .34 * ease((t - STEPS[2]! + .04) / .2), held = 1 - live;
      for (let i = 0; i < STRANDS; i++) {
        const w0 = i * TAU / STRANDS + .7 * hash(i), k = hash(i * 3.1), ph = (t * (.75 + .5 * k) + k) % 1;
        this.strands.set(i, j => { const v = clamp(ph * 1.18 - .18 * (j / 23) + .02), q = 1 - v, w = w0 + 1.7 * v * v + t * .5, r = (7.5 + 4 * k) * q ** 1.25 + .1; return this.pts[j % 3]!.set(m.x + r * Math.cos(w) + 3.4 * q * along.x, .2 + (m.y - .2) * v ** 1.9 + 1.1 * Math.sin(Math.PI * v) * k, m.z + r * .8 * Math.sin(w) + 3.4 * q * along.z); }, eye, .95 + .55 * k, (.42 + .5 * hot) * live * Math.sin(Math.PI * clamp(ph)) ** .6 * ease((ph - .52) / .24) * gain, i * 1.9 + this.seed);
      }
      for (let i = 0; i < COILS; i++) this.strands.set(STRANDS + i, () => this.pts[0]!.copy(m), eye, 0, 0, 0);
      this.z.subVectors(eye, m).normalize(); this.x.crossVectors(UP, this.z).normalize(); this.y.crossVectors(this.z, this.x);
      a.copy(m).addScaledVector(this.z, 1.1); flares.add(0, a, 2.2 + 5.2 * fed + 1.6 * pulse, (.20 + .34 * fed + .24 * pulse) * gain); flares.add(1, a, .7 + 2.3 * fed + 1.4 * pulse - .5 * held, (.5 * fed + .8 * pulse + .5 * held) * gain, 1, this.seed + t); flares.add(2, a, 5 + 12 * pulse + 8 * held, (.2 * fed + .7 * pulse + .6 * held) * gain, .020);
      b.copy(this.rig.root.position).setY(2).addScaledVector(along, 3); frame.lamp(0, b, b, 6 + 3 * fed, (1.0 + 4.5 * fed + 3.5 * pulse) * gain * (1 - .5 * held));
      for (let i = 0; i < 3; i++) { const u = (t - STEPS[i]!) / .40; if (u > 0 && u < 1) this.fronts[i]!.set(c.copy(this.rig.root.position).setY(.12), UP, { r: 11 - 7.5 * u * u, l: 1.7 * Math.sin(Math.PI * u), bow: .7, tear: .28, gain: (.45 + .12 * i) * Math.sin(Math.PI * u) * gain, heat: .46 + .08 * i, shell: 2.6, bend: this.reduced ? 0 : .003, seed: this.seed + i * 2, wild: 2.6 }); }
    } else {
      // The shaft: mouth to the running end; it bites the stone short of him and drives on.
      const out = ease(e / REACH), on = t < GULP + SWALLOW + .06; this.line(plough, tip); tip.y = .25;
      if (passed(GATHER)) { h.jolt(2); h.light(a.copy(m), 16 * gain); h.sound?.("ult-climax-boom", m, { gain: .8, rate: .82 }); h.sound?.("fs-launch", m, { gain: 1, rate: .7 }); h.sound?.("twin-fire-breath", m, { gain: 1, rate: .9 }); }
      if (passed(GATHER + REACH)) { h.jolt(2); h.sound?.("boss-phase-shockwave", tip, { gain: .8, rate: 1.05 }); }
      if (passed(GATHER + REACH + PLOUGH * .62)) h.struck(this.rig.root.position.x, this.rig.root.position.z);
      if (passed(GATHER + REACH + PLOUGH)) { h.jolt(2); h.light(a.copy(tip).setY(2), 18 * gain); h.sound?.("ult-climax-boom", tip); h.sound?.("fs-stake-1", tip, { rate: .8, gain: .8 }); }
      if (passed(GULP)) h.sound?.("ult-preverb-swell", m, { gain: .9, rate: 1.5 }); if (passed(GULP + SWALLOW)) { h.jolt(1); h.sound?.("fs-whoosh-4", m, { gain: .8, rate: .6 }); }
      const thick = (1 - .45 * ease(back * 1.4)) * shut, flick = 1 + .07 * Math.sin(t * 71) + .05 * Math.sin(t * 113), end = c.lerpVectors(m, tip, out);
      if (on) {
        const rev = t >= GULP; if (rev) end.lerpVectors(tip, m, ease((back - .45) / .55));
        // Going back the light runs from the ground to him: the same body with its ends changed over.
        const A = rev ? end : m, B = rev ? m : end;
        this.cloak.set(A, B, 1, 4.6 * thick * flick, .55 * gain * thick, .10 + .30 * back, .55, 0); this.shaft.set(A, B, 1, 2.9 * thick * flick, 1.0 * gain * thick, .04 + .15 * back, .26, 0); this.core.set(A, B, 1, 1.35 * thick * flick, 1.0 * gain * thick, .04, .08, .42 * (1 - .5 * back));
        // Coils wound about it, turning fast: they give it roundness and the pull.
        this.x.subVectors(end, m); const len = this.x.length() || 1; this.x.divideScalar(len); this.y.crossVectors(this.x, UP).normalize(); this.z.crossVectors(this.y, this.x);
        const { x, y, z } = this;
        for (let i = 0; i < COILS; i++) { const w0 = i * TAU / COILS; this.strands.set(i, j => { const v = j / 23, d = len * (1 - v * .96), w = w0 + d * .85 + (rev ? 1 : -1) * t * 15, r = (.75 + .95 * Math.sin(Math.PI * Math.min(1, v * 1.1 + .05))) * (.55 + .45 * thick); return this.pts[j % 3]!.copy(m).addScaledVector(x, d).addScaledVector(y, r * Math.cos(w)).addScaledVector(z, r * Math.sin(w)); }, eye, .30, 1.0 * gain * thick, i * 2.7 + 5); }
        for (let i = COILS; i < STRANDS + COILS; i++) this.strands.set(i, () => this.pts[0]!.copy(m), eye, 0, 0, 0);
        a.copy(m); const flash = fade(e, .02, .16); flares.add(0, a, 5 + 5 * flash, (.34 + .3 * flash) * gain * thick); flares.add(1, a, 2.6 + 3.4 * flash, (.5 + .7 * flash) * gain * thick, 1, this.seed + t); flares.add(2, a, 12 + 55 * flash, (.25 + 1.2 * flash) * gain * thick, .013); flares.add(3, a, 16, .8 * flash * gain, 1, this.seed);
        frame.lamp(0, m, end, 3.4, (3.2 + 3 * flash) * gain * thick); frame.lamp(1, b.copy(end).setY(1.2), b, 5.5, 6.5 * gain * thick * out);
        if (!rev) { b.copy(end).setY(Math.max(.7, end.y)); flares.add(0, b, 6.0, .30 * gain * out); flares.add(1, b, 3.0 + .6 * Math.sin(t * 60), .85 * gain * out, 1, this.seed + t * 2); if (plough > 0 && plough < 1) this.head.set(a.copy(tip).setY(.25), c.copy(along).setY(.25).normalize(), { r: 2.6, l: 4.2, bow: .85, tear: .22 + .10 * Math.sin(t * 40), gain: .95 * gain, heat: .70, shell: 2.8, bend: this.reduced ? 0 : .006, seed: this.seed + Math.floor(t * 20), wild: 2.6 }); }
        if (e < .16 && !this.reduced) frame.blur(m, .08 * fade(e, .02, .13));
      }
      if (e < .5) this.fronts[0]!.set(a.copy(m).addScaledVector(along, -.4), this.z.subVectors(m, tip).normalize(), { r: 1.2 + 6.5 * (1 - (1 - clamp(e / .45)) ** 2.4), l: 1.6 + 2.6 * clamp(e / .45), bow: .8, tear: ease((e - .06) / .38), gain: 1.0 * gain * fade(e, .12, .3), heat: .72, shell: 2.6, bend: this.reduced ? 0 : .006, seed: this.seed, wild: 2.6 });
      // The far end: everything it pushed ahead of it goes up.
      const last = e - REACH - PLOUGH; this.line(1, b);
      if (last >= 0 && last < 1.2) { const f = 1 - ease((last - .03) / .17); this.crown.show(a.copy(b).setY(.05), last, .34, .60 * gain); this.jets.show(a.copy(b).setY(.35), last, .75, .85 * gain); a.copy(b).setY(1.4); flares.add(1, a, 6, (.8 * f + .08) * gain * fade(last, .4, .6), 1, this.seed); flares.add(2, a, 50, 1.2 * f * gain, .012); flares.add(0, a, 12, .28 * gain * fade(last, .1, .8)); frame.lamp(2, a, a, 7, (5 * f + 1.6 * fade(last, .3, .8)) * gain); const u = clamp(last / .55); this.fronts[1]!.set(a.copy(b).setY(.1), UP, { r: 1.2 + 9.5 * (1 - (1 - u) ** 3), l: 4.4 * fade(u, .3, .7), bow: .72, tear: ease((u - .12) / .84), gain: 1.0 * gain * fade(u, .4, .6), heat: .70, shell: 3.2, bend: this.reduced ? 0 : .008, seed: this.seed + 4, wild: 2.8 }); }
      if (!this.reduced) frame.jolt(e, on ? 7 * thick + 14 * Math.exp(-Math.max(0, last) * 7) * (last > 0 ? 1 : 0) + 12 * Math.exp(-e * 9) : 0);
      if (e > REACH) {
        const since = e - REACH, cool = fade(t, GULP + SWALLOW + .7, 1.3); this.rift.set(0, u => this.line(u, this.pts[0]!), plough, since + .1, since - .10, cool, this.seed * .31); this.line(1, a); s.scar.ground(a.setY(.04), 11, .9 * cool * ease((last + .05) / .1), 0, this.seed, soot);
        for (let j = 0; j < (this.reduced ? 26 : 58); j++) { const k = hash(this.seed + j * 3.1), u = (j + k) / 58, dt = since - PLOUGH * u - .05 - .15 * hash(j + 5); if (dt <= 0 || dt > 2.4) continue; this.line(u, a); const side = (j % 2 ? 1 : -1) * (.6 + 2.6 * hash(j + 7)) * (1 - Math.exp(-dt * 2.6)); a.x -= along.z * side; a.z += along.x * side; if (Math.hypot(a.x - this.hero.x, a.z - this.hero.z) < 1.6) continue; s.smoke.billboard(h.camera, a.setY(.5 + (1 + 2.6 * k) * ease(dt / 1.4)), 2.8 + 2.6 * k + 1.8 * dt, .42 * gain * ease(dt / .10) * fade(dt, .4, 1.8), 0, j * 2.4 + dt * .4 * (j % 2 ? 1 : -1), j % 3 ? soot : ash); }
      }
      this.rocks.update([last, -1, -1], [fade(last, 1.8, 1.1), 1, 1], this.reduced, s.smoke, h.camera);
    }
    this.strands.show(t < GULP + SWALLOW + .06, .95); this.geysers.show(e > 0, .85 * gain);
    h.dim(1 - (.52 * ease(t / .8) + .14 * ease((t - HUSH) / .2) * fade(t, GULP, .4)) * fade(t, GULP + SWALLOW + .2, 1.3));
    this.motes.flush(); this.sparks.flush(); flares.end(); for (const p of Object.values(s)) { p.end(); p.mesh.visible = p.count > 0; }
  }
}
