// Source: games/.wt-ic-lab-cloudpalms/src/lab/wind-cloud-palm-stage.ts sha256 c4effa724d3a (26/12/2026, stage of the approved r6).
/** The workshop shared by the wind-cloud palm and the demon-god avatar (Claude, 23/12/2026): one tone, the refraction pass with its lamps and air,
 * flares, two spark pools, shock fronts, stones, painted ground cards. Everything here is in world metres. */
import * as THREE from "three";
import { bindTone, clamp, ease, fade, framePass, groundCards, hash, TAU, tone, type CardKey, type Rgb, type Tone, warmUp } from "../light-skill-kit";
import { makeKit, type Kit } from "../space/element-gather-kit";
import { ElementAir } from "./element-air";
import type { StarInst } from "../star-ult-cards";
import { buildNoise, Flares, NOISE, type RefractPass, ShockFront, Sparks, Streak } from "../sword-guard-v17-kit";
import { RadialRocks } from "../sword-guard-v17-rocks";

export interface SkillHost {
  camera: THREE.PerspectiveCamera; caster(out: THREE.Vector3): THREE.Vector3; hand(out: THREE.Vector3): THREE.Vector3; act(p: number, x: number, z: number): void; release(x: number, z: number): void; glow?(rgb: number, k: number): void;
  targets: { size: number; alive(i: number): boolean; x(i: number): number; z(i: number): number };
  blow(i: number, dx: number, dz: number, power: number, color: number): void; launch(i: number, dx: number, dz: number): void; knock(i: number, dx: number, dz: number, m: number): void;
  jolt(px: number, s: number): void; hush(ms: number): void; dim(k: number): void; mountPass(pass: RefractPass): void; upload?(t: THREE.Texture): void; sound?(file: string, at: THREE.Vector3, lufs: number, delay: number, rate: number, own?: { gain?: number; fade?: readonly [number, number] }): void;
}
/** Where the lab's sun stands. */
export const SUN = new THREE.Vector3(-.45, .78, .44).normalize();
/** Where this skill's own sun stands over the court: high in the far left, so its shafts lean across the picture. */
export const NOON = new THREE.Vector3(-.50, .76, -.42).normalize();
/** The sun of the cloud sea (lab: wind-cloud-palm-staging.ts). */
export const SUN10 = new THREE.Vector3(.10, .80, -.58).normalize();
export interface Palette { ramp: readonly Rgb[]; floor: Rgb; warm: Rgb; hot: Rgb; air: string }

export class Works {
  readonly tone: Tone; readonly kit: Kit; readonly frame: ReturnType<typeof framePass>; readonly warp = new THREE.Group(); readonly air: ElementAir;
  readonly flares: Flares; readonly motes: Sparks; readonly sparks: Sparks; readonly fronts: ShockFront[]; readonly sheath: Streak; readonly wake: Streak; readonly rocks = new RadialRocks(); readonly rubble = { minClearance: Infinity };
  cards!: Record<CardKey, StarInst>; readonly gain: number; readonly loaded: Promise<void>;
  private readonly a = new THREE.Vector3();
  constructor(readonly g: THREE.Group, readonly host: SkillHost, base: string, name: string, look: Palette, readonly reduced: boolean) {
    this.gain = reduced ? .62 : 1; this.tone = tone(look.ramp, look.ramp, look.floor, { value: NOISE.value ?? buildNoise() }); this.kit = makeKit(this.tone);
    this.frame = framePass(host.camera, this.tone); this.frame.pass.material.uniforms.uCap!.value = 5; this.frame.pass.scene.add(this.warp); host.mountPass(this.frame.pass); this.air = new ElementAir(this.frame.pass.material, look.air, this.tone.grain);
    this.flares = new Flares(g); this.motes = new Sparks(g); this.sparks = new Sparks(g); this.fronts = [0, 1, 2].map(() => new ShockFront(g, this.warp)); this.sheath = new Streak(g, null, "sheath", 9); this.wake = new Streak(g, this.warp, "wake", 8);
    this.loaded = Promise.all([groundCards(g, base, name, look.warm, look.hot, host.upload).then(c => { this.cards = c; }), this.rocks.prepare(g, base.replace(/vfx\/$/, "models/stress-props/"), host.upload)]).then(() => undefined);
  }
  bind() { bindTone(this.tone, [this.g, this.warp]); }
  n(k: number) { return this.reduced ? k >> 1 : k; }
  begin(t: number) { this.tone.time.value = t; this.frame.pass.enabled = true; this.frame.still(); this.flares.begin(); for (const c of Object.values(this.cards)) c.begin(); for (const f of [...this.fronts, this.sheath, this.wake]) f.hide(); }
  end() { this.warp.visible = this.warp.children.some(o => o.visible); this.motes.flush(); this.sparks.flush(); this.flares.end(); for (const c of Object.values(this.cards)) { c.end(); c.mesh.visible = c.count > 0; } }
  clear() { this.air.off(); this.frame.pass.enabled = false; this.frame.still(); this.motes.clear(); this.sparks.clear(); this.rocks.clear(); }
  prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) {
    const hidden: THREE.Object3D[] = []; for (const root of [this.g, this.warp]) root.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } }); warmUp(this.g, this.frame.pass, renderer, scene, this.host.camera, scratch); for (const o of hidden) o.visible = false;
  }
  /** Bits thrown out of a point, all round or in a fan. */
  spray(at: THREE.Vector3, birth: number, n: number, seed: number, o: { v: readonly [number, number]; up: readonly [number, number]; life: readonly [number, number]; size: readonly [number, number]; heat: readonly [number, number]; g: number; drag: number; curl?: number; stretch?: number; r?: number; y?: number }) {
    for (let j = 0; j < this.n(n); j++) { const k = seed * 29 + j * 1.3, w = TAU * hash(k), h = hash(k + 1), m = (q: readonly [number, number], x: number) => q[0] + (q[1] - q[0]) * x, v = m(o.v, hash(k + 2) ** 1.3), r = (o.r ?? .8) * Math.sqrt(hash(k + 7));
      this.sparks.emit(birth + .05 * hash(k + 5), at.x + r * Math.cos(w), at.y + (o.y ?? .3) + h * .5, at.z + r * Math.sin(w), v * Math.cos(w), m(o.up, h * h), v * Math.sin(w), m(o.life, hash(k + 3)), m(o.size, hash(k + 4) ** 2), o.drag, o.g, m(o.heat, hash(k + 6)), o.curl ?? 1, o.stretch ?? .45); }
  }
  /** Bits that hang over the court and drift, `span` seconds of them. */
  linger(at: THREE.Vector3, birth: number, span: number, n: number, seed: number, o: { r: number; y: number; rise: readonly [number, number]; life: readonly [number, number]; size: readonly [number, number]; heat: readonly [number, number]; curl?: number; g?: number; spin?: number }) {
    for (let j = 0; j < this.n(n); j++) { const k = seed * 91 + j * 1.9, w = TAU * hash(k), r = 1 + o.r * Math.sqrt(hash(k + 1)), m = (q: readonly [number, number], h: number) => q[0] + (q[1] - q[0]) * h, spin = (o.spin ?? 0) * (.6 + .8 * hash(k + 11));
      this.motes.emit(birth + span * hash(k + 2), at.x + r * Math.cos(w), .2 + o.y * hash(k + 7), at.z + r * Math.sin(w), .5 * (hash(k + 3) - .5) - Math.sin(w) * spin, m(o.rise, hash(k + 4)), .5 * (hash(k + 5) - .5) + Math.cos(w) * spin, m(o.life, hash(k + 6)), m(o.size, hash(k + 8) ** 2), .5, o.g ?? -.3, m(o.heat, hash(k + 9)), o.curl ?? 1.4, .3); }
  }
  /** Light that runs in to a point from all over the court. */
  inflow(to: THREE.Vector3, from: number, till: number, n: number, seed: number, o: { r: readonly [number, number]; life: readonly [number, number]; size: readonly [number, number]; heat: readonly [number, number]; y?: number }) {
    for (let j = 0; j < this.n(n); j++) { const k = seed * 37 + j * 1.3, w = TAU * hash(k), r = o.r[0] + (o.r[1] - o.r[0]) * hash(k + 1), life = o.life[0] + (o.life[1] - o.life[0]) * hash(k + 2), birth = from + (till - from - life) * hash(k + 3) ** .7, w1 = w + .6, r1 = .5 * hash(k + 8), y0 = .1 + (o.y ?? 1.4) * hash(k + 4) ** 2;
      this.motes.emit(birth, to.x + r * Math.cos(w), y0, to.z + r * Math.sin(w), (r1 * Math.cos(w1) - r * Math.cos(w)) / life, (to.y - y0) / life * .5, (r1 * Math.sin(w1) - r * Math.sin(w)) / life, life, o.size[0] + (o.size[1] - o.size[0]) * hash(k + 5) ** 2, .01, -(to.y - y0) / (life * life), o.heat[0] + (o.heat[1] - o.heat[0]) * hash(k + 6), .7, .5); }
  }
  smoke(at: THREE.Vector3, hero: THREE.Vector3, age: number, n: number, seed: number, o: { from: number; r: number; size: number; alpha: number; life: number; tint: readonly number[]; high?: number }) {
    if (age < 0 || age > o.life + .3) return; for (let j = 0; j < this.n(n); j++) { const k = hash(seed + j * 3.1), t = age - .16 * hash(j + 5); if (t <= 0 || t > o.life) continue; const w = j * 2.4 + seed, r = o.from + (.35 + .65 * k) * o.r * (1 - Math.exp(-t * 3)), x = at.x + r * Math.cos(w), z = at.z + r * Math.sin(w); if (Math.hypot(x - hero.x, z - hero.z) < 2.6) continue;
      this.cards.smoke.billboard(this.host.camera, this.a.set(x, .5 + (o.high ?? 1.6) * k * ease(t / 1.1), z), o.size * (.7 + .8 * k + .6 * t), o.alpha * this.gain * ease(t / .1) * fade(t, o.life * .25, o.life * .75), 0, w + t * .4, o.tint as [number, number, number]); }
  }
  crack(at: THREE.Vector3, age: number, size: number, hotFor: number, keep: number, seed: number, both = false) { const s = this.cards, cool = fade(age, keep, 1.0); if (age < 0 || cool <= 0) return; s.fault.ground(this.a.copy(at).setY(.05), size, cool, 0, seed, [.56 * ease(age / .26), .08 + 1.3 * fade(age, .2, hotFor), 0]); if (both) s.branch.ground(this.a.setY(.055), size * .74, .9 * cool, 0, seed * 2.3 + 1.7, [.56 * ease(age / .34), .06 + 1.0 * fade(age, .2, hotFor * .8), 0]); }
}
export { clamp };
