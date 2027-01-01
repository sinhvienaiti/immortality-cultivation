// Source: captures/tu-tien/sword-storm/r6-src/sword-storm.ts sha256 014514707190 (25/12/2026).
/** Sword Rain made anew, ported from the lab ( Claude, 25/12/2026, r1; brief docs/work/tasks/mua-kiem-moi-r1.md). One event: a storm breaks over the court; every raindrop stops in the air and
 * is a sword; the wind drives them down slantwise in three gusts; then lightning finds the field of steel. Because he lifts a hand the light goes and it rains; because he closes it the drops stand
 * still and harden; because he lets it fall the wind takes them; because the court is full of steel the sky answers; because the bolt has struck it
 * the steel is red-hot; the heat runs through the wet earth from grave to grave; because all of it is hot the swords go down at one stroke and the water in the ground explodes (r5: storm-heat.ts). */
import { disposeTree } from "../../../dispose-tree";
import { gameImages } from "../../../game-assets";
import * as THREE from "three";
import { bindTone, clamp, ease, fade, framePass, hash, tone, UP } from "../light-skill-kit";
import { makeKit, Volume, type Kit } from "../meteor/element-gather-kit";
import { ElementAir } from "../meteor/element-air";
import { ERUPT_ARMS, ERUPT, ERUPT_SHADE, soften, TRAIL, TRAIL_SHADE } from "../meteor/meteor-fall-fire";
import { HalfFire } from "../meteor/meteor-fall-half";
import { Debris, type Mineral } from "../meteor/meteor-fall-stone";
import { PageLamp } from "../lab/lamp";
import type { LabHost } from "../lab/host";
import { decreeRim } from "../decree/rim";
import { closeThought, openThought, type Gesture } from "../thought/actors";
import { END as endTick, HOME as homeTick, JETS } from "../../../../content/data/sword-rain-clock";
import { StormFrame } from "./storm-frame";
import { LensWater } from "../water/lens-water";

import { Chain, Mist } from "./storm-gust";
import { WetCourt } from "./storm-ground";
import { Surge } from "./storm-film";
import { Held } from "./storm-held";
import { Skylight } from "./storm-sky";
import { Grave } from "./storm-grave";
import { BOLT, type Down, GUSTS, LAST, STOP, StormSwords, SWEEP, THIN, WAYS } from "./storm-swords";
import { arrives, Blast, Rolling, CLOSE, KINGFALL, PLUNGE, STANDS, STROKE } from "./storm-heat";
import { Palm } from "./storm-hand";
import { Bolts, buildNoise, Flares, NOISE, ShockFront, Sparks } from "../sword-guard-v17-kit";

const END = endTick / 60, HOME = homeTick / 60, TEAR = CLOSE - .50, MEND = CLOSE;
/** The three ways of the wind as they lie on the picture. */
const PICTURE = [[.953, -.30], [-.953, -.30], [.10, .995]] as const;

export class SwordStorm {
  readonly group = new THREE.Group(); readonly audit = { hits: [] as number[][], swords: 0, edges: 0, jets: 0 }; ready = false; error: string | null = null; active = false; clock = 0;
  private readonly tone = tone([[.004, .006, .014], [.060, .075, .20], [.34, .38, .92], [1.25, 1.28, 2.1], [3.0, 2.95, 4.0]], [[.010, .014, .018], [.05, .07, .09], [.20, .27, .34], [.60, .72, .82], [1.2, 1.35, 1.5]], [.80, .92, 1.1], { value: NOISE.value ?? buildNoise() });
  private readonly kit: Kit = makeKit(this.tone); private readonly frame: ReturnType<typeof framePass>; private readonly air: ElementAir; private readonly glass: LensWater; private readonly light: Skylight; private readonly wet: WetCourt; private readonly picture: StormFrame; private readonly swords: StormSwords; private readonly grave: Grave; readonly held: Held; private readonly mist: Mist; private readonly chain: Chain; private readonly bolts: Bolts;
  private readonly half: HalfFire; private readonly front: Surge; private readonly spout: Volume; private readonly steam: Volume[]; private readonly flares: Flares; private readonly drops: Sparks; private readonly embers: Sparks; private readonly chips: Debris; private readonly shocks: ShockFront[]; private readonly lamp = new PageLamp(0xdce2ff, 0, 60, 2);
  private readonly rock: Mineral = { value: null as THREE.Texture | null } as Mineral; readonly loaded: Promise<void>; private queued: number | null = null;  private seed = 1; private rained = 0;
  private readonly hero = new THREE.Vector3(); private readonly at = new THREE.Vector3(); private readonly top = new THREE.Vector3(); private readonly source = new THREE.Vector3(); private readonly a = new THREE.Vector3(); private readonly b = new THREE.Vector3(); private readonly c = new THREE.Vector3(); private readonly side = new THREE.Vector3(); 
  /** Where the great one stands (the sky finds it, everything goes out from there) · what goes down when · where fire comes up. */
  private readonly foot = new THREE.Vector3(); private down: Down[] = []; private readonly blast: Blast; private readonly roll: Rolling; private readonly palm: Palm; private readonly jets: { x: number; y: number; z: number; up: THREE.Vector3; high: number; lag: number }[] = [];
  constructor(parent: THREE.Object3D, private readonly host: LabHost & { low(): boolean }, base: string, private readonly reduced: boolean) {
    const g = this.group, { kit } = this, t = this.tone; g.name = "sword-storm"; g.visible = false; parent.add(g); this.frame = framePass(host.camera, t); this.frame.pass.material.uniforms.uCap!.value = 5; const m = this.frame.pass.material; this.air = new ElementAir(m, "fire", t.grain); m.uniforms.uAirHow!.value.x = 0; m.uniforms.uAirDark!.value.set(.0060, .0095, .0150); m.uniforms.uAirBody!.value.set(.070, .092, .120); m.uniforms.uAirHot!.value.set(.30, .34, .62); this.glass = new LensWater(this.frame.pass as unknown as ConstructorParameters<typeof LensWater>[0], t.grain, { reduced, dropsOnly: true });
    this.light = new Skylight(g, kit, -2, [.81, .58]); this.wet = new WetCourt(g, kit, 1.9); this.held = new Held(host.camera, kit, host.low()); const air = this.held.scene;
    this.picture = new StormFrame(host, this.held, this.frame.pass);
    this.grave = new Grave(kit, this.held); this.swords = new StormSwords(kit, this.held, this.grave); this.mist = new Mist(g, kit, 14.6); this.chain = new Chain(air, kit, 14.2); this.bolts = new Bolts(air, host.camera);
    this.front = new Surge(air, this.held.u, 7.05); this.spout = new Volume(g, kit, ERUPT, ERUPT_SHADE, 13, 56, ERUPT_ARMS); this.spout.u.uMode = { value: 0 }; this.steam = [0, 1, 2, 3].map(() => new Volume(g, kit, TRAIL, TRAIL_SHADE, 10, 36)); for (const v of this.steam) { v.u.uLoose = { value: 1 }; v.u.uBend = { value: new THREE.Vector3() }; } this.half = new HalfFire(air, host.camera, [10, 13]); this.half.coarse = host.low() ? 3.5 : 2.6; this.half.adopt(0, ...this.steam); this.half.adopt(1, this.spout); this.blast = new Blast(this.half.scenes[1], kit); this.roll = new Rolling(air, this.held.u, 7.06); this.palm = new Palm(air, 9); for (const v of [this.spout, ...this.steam]) soften(v, 2);
    this.flares = new Flares(air); this.drops = new Sparks(air); this.embers = new Sparks(air); this.chips = new Debris(air, kit, this.rock); for (const m of this.chips.meshes) { const q = m.material as THREE.ShaderMaterial; if (q.fragmentShader) q.fragmentShader = q.fragmentShader.replace(/gl_FragColor = vec4\(c, 1\.\); \}/, "float y1 = dot(c, vec3(.3, .55, .15)); c = vec3(.80, 1., 1.20) * y1 / (1. + 3.5 * y1); gl_FragColor = vec4(c, 1.); }"); } /* the same wet slate as the court */ this.shocks = [0, 1].map(() => new ShockFront(air, this.frame.pass.scene)); this.lamp.position.set(0, 6, -5); g.add(this.lamp);
    const mineral = gameImages.loadAsync(base + "../../third-party/ambientcg/Rock030/Rock030_2K-JPG_Color.jpg").then(x => { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; host.upload?.(x); this.rock.value = x; });
    this.loaded = Promise.all([mineral, this.grave.load(base, host.upload).then(() => this.grave.chartVeins(host.upload)).then(() => this.swords.load(host.upload))]).then(() => { bindTone(t, [g, air, this.frame.pass.scene, ...this.half.scenes]); const w = (r: number, gg: number, b: number) => new THREE.Vector3(r, gg, b); (this.drops.mesh.material as THREE.ShaderMaterial).uniforms.uRamp = { value: [w(.010, .014, .018), w(.06, .085, .11), w(.24, .33, .41), w(.66, .83, .95), w(1.25, 1.45, 1.6)] }; (this.embers.mesh.material as THREE.ShaderMaterial).uniforms.uRamp = { value: [w(.05, .006, .001), w(.42, .07, .010), w(1.35, .36, .05), w(1.9, .95, .28), w(2.4, 1.9, 1.1)] }; });
    this.loaded.then(() => { this.ready = true; if (this.queued !== null) this.cast(this.queued); }).catch(e => { this.error = String(e); console.error("[sword-storm]", e); });
  }
  async linkFilm(renderer: THREE.WebGLRenderer) {
    await this.held.link(renderer);
  }
  *prepareWater(renderer: THREE.WebGLRenderer) {
    if (renderer instanceof THREE.WebGLRenderer) yield* this.held.prime(renderer);
    this.glass.prepare(renderer);
    yield;
    this.half.hook(this.held.scene);
    this.half.warm(renderer);
    yield;
    // Prime the camera-dependent instance buffers with a real layout. plan()
    // resets all row counts before each cast, including the other seed.
    this.swords.prepareRain(this.host.camera.aspect);
    yield;
    this.swords.plan(this.host.camera, this.at.set(0,0,-4.2), this.hero.set(0,0,3), 38, this.reduced);
    try { this.picture.prepare(renderer, this.group); }
    finally { this.grave.hide(); }
  }
  dispose() {
    this.glass.dispose();
    // These volumes use the local camera, outside both the world and Held.
    disposeTree(this.half.scenes, [], this.host.view?.renderer.properties);
    this.half.dispose();
    this.picture.dispose();
  }
  private readonly gesture: Gesture = (body, f, previous, x, z) => {
    Palm.command(f/60, previous/60, {
      act: (p,tx,tz,slot = "rain") => body.charge(slot,p,tx,tz,1,slot === "k4" ? "thrust" : "ult"),
      release: (tx,tz,slot = "rain") => body.release(slot,tx,tz,slot === "k4" ? "thrust" : "ult"),
    }, {x,z});
  };
  private hideAll() { for (const x of [this.mist, this.light, this.wet, this.front, this.spout, ...this.steam, ...this.shocks, this.blast, this.roll, this.palm]) x.hide(); this.chain.show(false); this.half.hide(); }
  clear() { this.queued = null; this.active = this.group.visible = false; this.host.dim(1); this.air.off(); this.glass.clear(); this.frame.pass.enabled = this.held.enabled = false; this.frame.still(); this.drops.clear(); this.embers.clear(); this.chips.clear(); if (this.host.scene) {
      this.host.court.clear();
      if (this.ownsActors) { closeThought(this.host.scene); decreeRim(this.host.scene).value.setHex(0); this.ownsActors = false; }
    } this.held.u.uRed!.value = 0; this.lamp.intensity = 0; this.lamp.color.setHex(0xdce2ff); this.hideAll(); this.grave.hide(); this.clock = 0; }

  private ownsActors = false;
  cast(seed = 38) {
    this.clear(); if (!this.ready) { this.queued = seed; return; } const h = this.host, hero = this.hero.set(0,0,3), at = this.at.set(0,0,-4.2);
    this.seed = seed; this.rained = 0; this.audit.hits.length = 0;
    const n = (k: number) => this.reduced ? k >> 1 : k, cam = h.camera;
    openThought(h.scene, this.gesture); this.ownsActors = true;
    h.court.open(at, hero, true);
    this.swords.plan(cam, at, hero, seed, this.reduced); const F = this.swords.fallen; this.top.copy(F[0]!.top); this.foot.set(F[0]!.x, 0, F[0]!.z); const foot = this.foot; this.audit.swords = F.length;
    // The heat goes out from the great one under the earth, and comes to the near ones first: one wave.
    this.chain.begin(); this.chain.end(); F.forEach((f, i) => this.swords.burn(i, i ? BOLT + arrives(Math.hypot(f.x - foot.x, f.z - foot.z)) : BOLT)); this.down = this.swords.finish(); this.swords.sync(); this.audit.edges = F.length;
    // Fire comes up where the greatest go down: the great one, then the largest with room between them, away from him.
    this.jets.length = 0;
    for (const index of JETS[seed % 2]!) {
      const d = this.down[index]!;
      this.jets.push({ x: d.x, y: d.y, z: d.z, up: d.up,
        high: index ? Math.min(12.5, 5.4 + 1.05 * d.seen + 1.9 * hash(d.x * 3.1 + seed)) : 18,
        lag: index ? 0 : KINGFALL - PLUNGE });
    }
    this.blast.plan(this.jets, hero, seed); this.grave.tear(this.jets.slice(0, 6).map((j, i) => ({ x: j.x, z: j.z, r: i ? 1.0 + .125 * j.high : 4.4 })));
    // Water and chips from every strike, along the way of the sword.
    F.forEach((f, i) => { const d = f.dir, l = Math.hypot(d.x, d.z) || 1, ux = d.x / l, uz = d.z / l; for (let j = 0; j < n(3); j++) { const k = i * 7.3 + j * 1.9 + seed, w = Math.atan2(uz, ux) + 2.4 * (hash(k) - .5), v = 1.5 + 5 * hash(k + 1); this.drops.emit(f.land + .01, f.x, .15, f.z, v * Math.cos(w), 3 + 5.5 * hash(k + 2), v * Math.sin(w), .35 + .35 * hash(k + 3), .035 + .06 * hash(k + 4) ** 3, 1.2, 16, .66 + .22 * hash(k + 5), .1, .9); } if (i % 4 === 0) this.chips.throw(f.x, f.z, f.land, 2, { r: .25, v: [1.5, 5], up: [3, 7], size: [.06, .20], lean: [ux * 1.2, uz * 1.2], hot: 0, seed: seed + i, bare: true });
    });
    // The great one: the heaviest blow. Water stands up round it, earth and stone go outwards.
    for (let j = 0; j < n(120); j++) { const k = seed * 2.3 + j * 1.9, w = hash(k) * Math.PI * 2, v = 4 + 13 * hash(k + 1) ** 1.3, r = .5 + 1.2 * hash(k + 5); this.drops.emit(LAST + .01 + .05 * hash(k + 2), foot.x + r * Math.cos(w), .8, foot.z + r * Math.sin(w), v * Math.cos(w), 5 + 13 * hash(k + 3), v * Math.sin(w), .5 + .6 * hash(k + 4), .05 + .12 * hash(k + 6) ** 3, 1.0, 16, .60 + .3 * hash(k + 7), .2, .32); }
    this.chips.throw(foot.x, foot.z, LAST + .01, n(44), { r: 1.6, v: [3, 11], up: [1.5, 3.6], size: [.10, .46], lean: [0, 0], hot: 0, seed: seed + 15, big: 5, bare: true });
    // Scale springs off the steel while it gets hot. Then every slot throws out sparks, mud and stones, along the way its sword went in and outwards.
    F.forEach((f, i) => { const d = this.down[i]!, hot = i ? BOLT + arrives(Math.hypot(f.x - foot.x, f.z - foot.z)) : BOLT; if (d.kind === 2) return; for (let j = 0, m = n(i ? Math.min(5, 1 + Math.round(d.seen * .8)) : 34); j < m; j++) { const k = i * 5.3 + j * 2.1 + seed + 70, u = hash(k), w = 6.2832 * hash(k + 1), v = .8 + 2.2 * hash(k + 2); this.embers.emit(hot + (i ? .10 + .75 * hash(k + 3) : .02 + .5 * hash(k + 3) ** 2), d.x + d.up.x * d.seen * u, d.y + d.up.y * d.seen * u, d.z + d.up.z * d.seen * u, v * Math.cos(w), 1.2 + 2.4 * hash(k + 4), v * Math.sin(w), .35 + .4 * hash(k + 5), .030 + .045 * hash(k + 6) ** 3, 1.1, 8, .92, .15, .55); } });
    for (const d of this.down) { if (d.kind === 2 || d.seen < .7) continue; const big = Math.min(1, d.seen / 5), t0 = d.t + STROKE - .01; for (let j = 0, m = n(2 + Math.round(9 * big)); j < m; j++) { const k = d.x * 7.1 + d.z * 3.3 + j * 1.9 + seed, w = 6.2832 * hash(k), v = 1.5 + 6 * hash(k + 1) * (.4 + big), r = .3 + .5 * hash(k + 5); this.embers.emit(t0 + .05 * hash(k + 2), d.x + r * Math.cos(w), d.y + .2, d.z + r * Math.sin(w), v * Math.cos(w) + d.up.x * 5, (4 + 10 * hash(k + 3)) * (.5 + .7 * big), v * Math.sin(w) + d.up.z * 5, .5 + .7 * hash(k + 4), .045 + .08 * hash(k + 6) ** 3, 1.0, 13, 1, .3, .30); } if (d.seen > 2.2) this.chips.throw(d.x, d.z, t0, n(d === this.down[0] ? 40 : 2 + Math.round(6 * big)), { r: .5 + .6 * big, v: [2, 5 + 9 * big], up: [4 + 4 * big, 8 + 8 * big], size: [.07, .16 + .34 * big], lean: [d.up.x * 3, d.up.z * 3], hot: 0, seed: seed + d.x * 13 + 200, big: d.great ? 2 : 0, bare: true }); }
    // While the columns stand, embers climb slowly out of the slots and drift; the last of them outlive the fire.
    this.jets.forEach((j, i) => { for (let e = 0, m = n(i ? 15 : 46); e < m; e++) { const k = i * 9.7 + e * 2.3 + seed + 500, w = 6.2832 * hash(k), r = (i ? .5 : 1.4) + (i ? .8 : 2.0) * hash(k + 1), v = .3 + 1.1 * hash(k + 2); this.embers.emit(HOME + .30 + 2.9 * hash(k + 3), j.x + r * Math.cos(w), .3 + j.high * .4 * hash(k + 7) ** 2, j.z + r * Math.sin(w), v * Math.cos(w) - v * .8 * Math.sin(w), 1.6 + 3.2 * hash(k + 4), v * Math.sin(w) + v * .8 * Math.cos(w), .9 + 1.1 * hash(k + 5), .035 + .06 * hash(k + 6) ** 3, .5, -.8, .95, .5, .20); } }); this.audit.jets = this.jets.length;
    // The strike: water, stones and drops go outwards and stay out.
    for (let j = 0; j < n(230); j++) { const k = seed * 3.1 + j * 1.7, w = hash(k) * Math.PI * 2, v = 6 + 24 * hash(k + 1) ** 1.4, r = 1 + 5 * hash(k + 5); this.drops.emit(BOLT + .02 + .08 * hash(k + 2), foot.x + r * Math.cos(w), .3, foot.z + r * Math.sin(w), v * Math.cos(w), 5 + 17 * hash(k + 3), v * Math.sin(w), .6 + .8 * hash(k + 4), .06 + .14 * hash(k + 6) ** 3, .9, 15, .50 + .32 * hash(k + 7), .2, .32); }
    this.chips.throw(foot.x, foot.z, BOLT + .02, n(120), { r: 3.2, v: [7, 27], up: [6, 17], size: [.09, .55], lean: [0, 0], hot: 0, seed: seed + 5, big: 10, bare: true });
    // Water on the glass: the first drops of the storm, spray of the last gust, and the wave.
    const aspect = cam.aspect; this.glass.start(seed, aspect); const v = this.a.copy(hero).setY(1.2).project(cam); this.glass.guard([{ x: (.5 + v.x * .5) * aspect, y: .5 + v.y * .5, r: .11 }]); if (!this.reduced) { this.glass.handful(.62, 7); this.glass.handful(1.02, 10); }
    this.active = this.group.visible = true; this.update(0);
  }

  update(dt: number) {
    if (!this.active) return; const h = this.host, was = this.clock, next = was + dt, r60 = Math.round(next * 60) / 60, t = this.clock = Math.abs(next - r60) < 1e-9 ? r60 : next, q = t - BOLT; if (t >= END) { this.clear(); return; } const passed = (v: number) => was < v && t >= v, G = this.reduced ? .6 : 1, { a, b, c, at } = this, cam = h.camera;
    h.caster(this.hero);
    this.tone.time.value = t; this.frame.pass.enabled = true; this.frame.still(); this.flares.begin(); this.bolts.begin(); this.hideAll();
    const over = ease((t - (END - .45)) / .4), gone = ease((t - MEND - .72) / .65), back = ease((t - MEND) / 2.15), roll = ease((t + .02) / 1.0), storm = ease(t / 1.05) * (1 - back), tear = ease((t - TEAR) / 1.3), raining = t < STOP ? ease((t - .10) / .5) : 0, thin = ease((t - THIN) / .3) * fade(t, CLOSE - .4, 1.0); this.rained += dt * (raining + thin);
    // The bolt flickers: the stroke itself, then twice again, weaker.
    const flash = q < 0 ? 0 : Math.max(Math.exp(-q * 9), .72 * (q > .10 ? Math.exp(-(q - .10) * 11) : 0), .50 * (q > .22 ? Math.exp(-(q - .22) * 9) : 0)) * fade(q, .5, .3), day = 1 - .42 * storm; h.dim(day); this.held.hold(1, this.hero); (this.held.u.uStorm!.value as THREE.Vector4).set(roll, 1.0 * flash * G, tear, back); const wet = ease((t - .35) / .8) * (1 - ease((t - MEND - .4) / 1.0)); { const s = a.copy(this.top).setY(2).project(cam); (this.held.u.uStrike!.value as THREE.Vector4).set(this.top.x, 0, this.top.z, .5 + .5 * s.x); }
    this.palm.give(t, { hand: h.hand, glow: (rgb,k) => decreeRim(h.scene).value.setHex(rgb).multiplyScalar(k) }, this.reduced);
    if (passed(LAST)) h.court.blast(this.foot, 40, 1.9, 32);
    // r6 raises the paving briefly at the bolt. A blast bends the trees and
    // lifts the real field without applying a second impulse to the crowd.
    if (passed(BOLT)) {
      h.court.clear();
      h.court.open(at, this.hero);
      h.court.crack(at, 14, "water");
      h.court.blast(at, 14, 1.9, 32);
    }
    if (passed(BOLT + .55)) h.court.clear(.52);
    if (passed(HOME)) {
      h.court.clear();
      h.court.open(this.foot, this.hero, true);
      h.court.blast(this.foot, 40, 2.1, 32);
    }
    for (const gust of GUSTS) if (passed(gust)) h.court.blast(at, 30, 1.7, 72);
    this.light.show(storm * .92 * (1 - .5 * tear)); this.light.pool(0, at.x, at.z, 5 + 13 * ease(q / .16), .95 * flash * G); { const g = q < 0 || q > 1 ? Palm.run(t, this.hero) : null; if (g) this.light.pool(0, g[0], g[1], g[2], g[3] * G); } this.wet.show({ wet, rings: Math.max(raining, thin), clock: this.rained, flash: flash * .26, x: at.x, z: at.z, run: q > .3 ? ease((q - .3) / .6) * fade(t, CLOSE - .3, 1.0) : 0, dry: t > CLOSE - .3 ? 26 * ease((t - CLOSE + .3) / 1.8) : 0, lamp: b.copy(this.top).setY(5), power: 1.05 * flash, pale: .35 * tear * (1 - back), calm: roll });
    const red = clamp((this.held.u.uRed!.value as number) / .9); if (red < .97) this.mist.show(.2 * storm * (1 - tear) * (1 - red), .5 * flash); // cold air and mist are gone while the steel is hot
    this.air.set(t, .40 * storm * (1 - .8 * tear) * (1 - red) * G, .10 + .6 * flash, a.copy(at).setY(3), cam, q > 0 ? 1.1 * (1 - Math.exp(-q * 2.4)) : 0, q > 0 ? fade(q, .2, 1.0) * ease(q / .04) : 0, this.seed);
    this.gusts(t, G); if (t > THIN - .1) this.strike(t, q, flash, G); this.world(t, q); this.grave.close(clamp((t - CLOSE) / .95)); { const o = t - HOME, full = ease((t - PLUNGE + .55) / .4); const og = o < .22 ? o : .22 + .24 * Math.min(2.2, o - .22) + .55 * Math.max(0, o - 2.42); /* the ground cools four times slower than time goes: its glow is what stays longest */ this.grave.heat(q, full, o > 0 ? og : -1); this.held.u.uRed!.value = ease((q - .22) / .75) * (o > 0 ? fade(og, .55, 1.0) : 1) * .92; if (o > 0) this.plunged(o, G); } { const e = t - LAST, w = this.grave.u.uHit!.value as THREE.Vector4; if (t > HOME) w.set(this.foot.x, this.foot.z, HOME, .75 * fade(t, HOME + .8, .4)); else if (q < 0) w.set(this.foot.x, this.foot.z, LAST, 1.05); else w.set(this.foot.x, this.foot.z, BOLT, .55); if (e > 0 && e < .5) { this.flares.add(0, a.copy(this.foot).setY(1.2), 4.6, .34 * Math.exp(-e * 9) * G); if (passed(LAST)) h.jolt(16, .40); } }
    this.swords.stage(t); this.held.dry = t > LAST + .60 && t < MEND; (this.held.u.uOver!.value as THREE.Vector4).set(at.x, at.z, t > LAST + .9 && t < MEND - .05 ? 1 : 0, 0); if (passed(HOME)) h.jolt(22, .60);
    let jolt = 0; GUSTS.forEach((g, k) => { const e = t - g - .16; if (e > 0 && e < .6) jolt = Math.max(jolt, [5, 6, 10][k]! * Math.exp(-e * 5)); if (passed(g + .18)) h.jolt([5, 6, 11][k]!, .28); }); { const e = t - LAST; if (e > 0 && e < .6) jolt = Math.max(jolt, 15 * Math.exp(-e * 5)); const e2 = t - HOME; if (e2 > 0 && e2 < .9) jolt = Math.max(jolt, 26 * Math.exp(-e2 * 4.4)); const e3 = PLUNGE - t; if (e3 > 0 && e3 < .30) jolt = Math.max(jolt, 1.6 * (1 - e3 / .30)); } if (q >= 0) jolt = Math.max(jolt, 24 * Math.exp(-q * 4.6)); if (passed(BOLT)) h.jolt(20, .55); if (!this.reduced && jolt > .3) this.frame.jolt(t, jolt);
    this.chips.show(this.hero, .34 + .3 * back, back, a.copy(at).setY(1.5), 5, 0); this.glass.update(t); this.drops.flush(); this.embers.flush(); this.flares.end(); this.bolts.end(); this.half.frame(13);
  }
  /** The three gusts: sheets of rain sweep the court, the air in front of them bends. */
  private gusts(t: number, G: number) {
    let front = -9, k1 = 0, way: readonly [number, number] = PICTURE[0]; for (let k = 0; k < 3; k++) { const e = (t - GUSTS[k]! + .06) / (SWEEP[k]! + .34); if (e > 0 && e < 1.1) { front = -1.05 + 2.5 * e; way = PICTURE[k]!; k1 = [.80, .80, 1.0][k]! * ease(e / .15) * (1 - ease((e - .8) / .3)) * G; } }
    this.swords.show({ rain: .50 * ease((t - THIN) / .3) * fade(t, CLOSE - .4, 1.0), way, front, k: k1 });
  }
  /** The still beat, the stroke, and what it does. */
  private strike(t: number, q: number, flash: number, G: number) {
    const { a, b, c, at, top } = this, cam = this.host.camera, sky = (x: number, y: number, deep: number, out: THREE.Vector3) => { out.set(x, y, .5).unproject(cam).sub(cam.position).normalize(); return out.multiplyScalar(deep).add(cam.position); }; this.source.copy(sky(.50, 1.30, 40, a)); this.side.set(cam.matrixWorld.elements[0]!, 0, cam.matrixWorld.elements[2]!);
    if (q < 0) { const k = ease((t - BOLT + .12) / .12); if (k > 0) for (let i = 0; i < 4; i++) { const w = i * 1.7 + 2 * Math.sin(t * 3 + i), l = (.7 + 2.2 * k) * (.6 + .5 * hash(i + Math.floor(t * 20))); this.bolts.arc(a.copy(top), b.copy(top).add(c.set(.5 * Math.cos(w), l, .4 * Math.sin(w))), this.side, .1, .22, .13, .75 * k, .95, 7 + i * 3 + this.seed, Math.floor(t * 60), 1, .9); } this.flares.add(0, top, 1.2 + 1.2 * k, .22 * k * G); return; }
    if (q > .62) { this.lamp.intensity = 0; } else {
      const strokes = [0, .10, .22], n = q < .10 ? 0 : q < .22 ? 1 : 2, e = q - strokes[n]!, gain = ([1.25, .95, .70][n]!) * Math.exp(-e * [7, 9, 6][n]!) * fade(q, .42, .2), f = Math.floor(q * 60), S = this.seed + n * 17;
      if (gain > .02) {
        // One dense bundle: thick channels that cross and join in one glow, on a strong slant.
        for (let i = 0; i < 9; i++) { const o = 3.4 * (hash(i * 2.1 + S) - .5), w = [2.30, 1.75, 1.50, 1.25, 1.10, .95, .85, .75, .70][i]!; a.copy(this.source).addScaledVector(this.side, o * 1.2); b.copy(this.foot).setY(1.2).addScaledVector(this.side, .5 * (hash(i * 3.3 + S) - .5)); this.bolts.arc(a, b, this.side, (hash(i * 5.7 + S) - .5) * 3.4, i ? 1.7 : 1.3, w, gain * (i < 3 ? 1.05 : .72), i < 4 ? 1 : .90, i * 11.3 + S, f, i < 3 ? 1 : 0, i ? .30 : .05); }
        this.flares.add(0, sky(.36, .97, 44, a), 9, .22 * gain * G);
        for (let i = 0; i < 7; i++) { a.copy(this.foot).setY(1).lerp(this.source, .5 * (i + .3) / 7); this.flares.add(0, a, 4.2, .17 * gain * G); }
      }
      this.flares.add(0, a.copy(top).setY(1.6), 5.2, .95 * flash * G); this.flares.add(0, a.copy(this.foot).setY(1), 17, .10 * flash * G); this.lamp.position.copy(top).setY(6.5); this.lamp.intensity = 950 * flash * G; this.frame.lamp(0, a.copy(top), b.copy(this.source), 5, 5 * flash * G); if (!this.reduced && q < .12) this.frame.blur(a.copy(top).setY(1), .007 * fade(q, .02, .1));
    }
    // The ground lifts and a torn wall of water runs out over the rim, once, and does not come back.
    if (q < .82) { const v = this.spout, g = 1 - Math.exp(-q * 11), R = 5.6; (v.u.uC!.value as THREE.Vector3).copy(this.foot); (v.u.uA!.value as THREE.Vector3).copy(UP); (v.u.uHero!.value as THREE.Vector3).copy(this.hero); v.box([this.foot.x - R * 1.6, .04, this.foot.z - R * 1.6], [this.foot.x + R * 1.6, R * 2.1, this.foot.z + R * 1.6]); v.u.uMode!.value = 3; v.set({ uR: R, uH: R * 1.25, uAge: q, uGrow: .2 + .8 * g, uErode: ease((q - .16) / .6) * 1.4, uHot: .30 + .75 * fade(q, .02, .3), uGain: 1, uDense: 3.4, uAmp: 1.35, uFreq: .19, uStep: .22, uSeed: this.seed * .17 }); v.u.uRise!.value = 0; v.u.uTall!.value = 1 - .5 * ease((q - .3) / .8); }
    const e = q - .05, life = 1.05; if (e > 0 && e < life) this.front.show(this.foot.x, this.foot.z, 2 + 30 * (1 - (1 - e / life) ** 1.7), 3.6 * ease(e / .20) * (1 - .40 * ease(e / life)), .30 + .62 * ease((e - .25) / (life - .3)), 1.2 * Math.exp(-e * 4.5), this.seed * .19 + 5);
    [.0, .09].forEach((d, i) => { const u = (q - d) / .62; if (u > 0 && u < 1) this.shocks[i]!.set(a.copy(this.foot).setY(.1), UP, { r: 1 + (24 - 7 * i) * (1 - (1 - u) ** 3), l: (6 - 2 * i) * fade(u, .3, .7), bow: .74, tear: ease((u - .1) / .84), gain: .42 * fade(u, .35, .65) * G, heat: .60, shell: 3.2, bend: this.reduced ? 0 : .016, seed: this.seed + i * 1.7, wild: 2.6 }); });
  }
  /** The blow of the end: fire, steam and mud out of every slot at once, `o` seconds after they are home. */
  private plunged(o: number, G: number) {
    const { a, b } = this, stay = .30 * ease(o / .25) * fade(o, 1.9, 1.5) * (.86 + .14 * Math.sin(o * 13) * Math.sin(o * 7.3 + 1)), k = Math.exp(-o * 6.5) + stay; this.blast.show(o); this.roll.show(this.foot, o - .02, this.seed * .19);
    if (o < STANDS) { this.lamp.color.setHex(0xff7a34); this.lamp.position.copy(this.foot).setY(5.5); this.lamp.intensity = 900 * k * G; this.frame.lamp(0, a.copy(this.foot).setY(3), b.copy(this.foot).setY(12), 7, 3.2 * k * G); if (!this.reduced && o < .12) this.frame.blur(a.copy(this.foot).setY(2), .008 * fade(o, .02, .1)); }
    const u = o / .60; if (u < 1) this.shocks[0]!.set(a.copy(this.foot).setY(.1), UP, { r: 1 + 27 * (1 - (1 - u) ** 3), l: 6.5 * fade(u, .3, .7), bow: .74, tear: ease((u - .1) / .84), gain: .05 * fade(u, .35, .65) * G, heat: .30, shell: 3.2, bend: this.reduced ? 0 : .020, seed: this.seed + 9.1, wild: 2.6 });
  }
  private world(t: number, q: number) {
    this.grave.breathe(ease((t - GUSTS[2] - .15) / .6) * (1 - ease((t - MEND) / .8)) * (1 - ease((q - .30) / .5) * (t > HOME ? fade(t, HOME + 2.7, .7) : 1))); // its cold mist burns off in the heat
  }
}
