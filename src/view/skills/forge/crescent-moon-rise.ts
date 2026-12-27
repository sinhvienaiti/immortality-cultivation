// Source: games/.wt-ic-lab-all/src/lab/crescent-moon-rise.ts sha256 be683ba853d5 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** Strike 6 of Nguyệt Nhận, lab only (?crescent=v7&cv=x1; Claude, 23/12/2026): the blue swirl feeds a moon that grows on the hand in three
 * swells, everything is swallowed, one held breath, then the blade leaves with a torn cone of air behind the hero. The flying blade, its
 * flame and the burning ground stay those of the approved w1. Time here is the age of the strike: negative while it gathers. */
import * as THREE from "three";
import { beat, bindTone, clamp, ease, fade, framePass, hash, TAU, tone, UP, warmUp } from "./light-skill-kit";
import { buildNoise, Flares, Jets, NOISE, type RefractPass, ShockFront, Sparks } from "./sword-guard-v17-kit";

export const WINDUP = 1.35, QUIET = 8 / 60, START = 11;
const HUSH = WINDUP - QUIET;
export const STEPS = [.30, .58, .84].map(k => k * HUSH);
export interface MoonHost { camera: THREE.PerspectiveCamera; dim?(k: number): void; mountPass?(pass: RefractPass): void }
type Part = { mesh: THREE.Mesh; uniforms: Record<string, { value: number }> };
export interface MoonBlade { group: THREE.Group; body: Part; shell: Part; fire?: { ribbon: Part; cards: Part }; fan?: Record<string, Part>; hero: THREE.Vector2 }
type Edge = (age: number, f: number, out: THREE.Vector3) => THREE.Vector3;

export class MoonRise {
  readonly group = new THREE.Group();
  private readonly tone = tone([[.004, .010, .030], [.008, .15, .42], [.03, .55, .98], [.80, 1.75, 2.1], [3.7, 4.5, 4.8]],
    [[.01, .013, .02], [.06, .09, .12], [.25, .33, .38], [.7, .82, .9], [1.4, 1.5, 1.55]], [.42, .80, 1], { value: NOISE.value ?? buildNoise() });
  private readonly frame: ReturnType<typeof framePass>;
  private readonly flares: Flares;
  private readonly motes: Sparks;
  private readonly embers: Sparks;
  private readonly jets: Jets;
  private readonly rings: ShockFront[];
  private readonly cone: ShockFront;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly back = new THREE.Vector3();
  private seed = 0;

  constructor(parent: THREE.Object3D, private readonly host: MoonHost, private readonly reduced: boolean) {
    const g = this.group, T = this.tone; g.name = "moon-rise"; g.visible = false; parent.add(g);
    this.frame = framePass(host.camera, T); host.mountPass?.(this.frame.pass);
    this.frame.pass.material.uniforms.uCap!.value = 5;
    const warp = this.frame.pass.scene;
    this.flares = new Flares(g); this.motes = new Sparks(g); this.embers = new Sparks(g); this.jets = new Jets(g);
    this.rings = [0, 1, 2].map(() => new ShockFront(g, warp)); this.cone = new ShockFront(g, warp);
    bindTone(T, [g, warp]);
  }
  prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) { warmUp(this.group, this.frame.pass, renderer, scene, this.host.camera, scratch); }

  clear() { this.group.visible = this.frame.pass.enabled = false; this.frame.still(); this.host.dim?.(1); this.motes.clear(); this.embers.clear(); }

  /** `edge`: where the flying blade's lip is at an age, −1…1 along it, measured from the hand. */
  plan(from: THREE.Vector3, seed: number, edge: Edge) {
    this.clear(); this.seed = seed;
    const n = (k: number) => this.reduced ? k >> 1 : k, { a } = this;
    // Light off the whole court comes in to the growing blade, turning with the swirl.
    for (let j = 0; j < n(620); j++) {
      const k = seed * 37 + j * 1.3, w = TAU * hash(k), life = .62 - .26 * hash(k + 1), birth = Math.min((HUSH - life) * hash(k + 2) ** .6, HUSH - life) - WINDUP;
      const r = 4.5 + 10 * hash(k + 3), f = (hash(k + 4) - .5) * 1.2, y = .2 + 2.6 * hash(k + 5) ** 2, tx = f * 4, tz = -1 + 1.5 * f * f, ox = r * Math.cos(w), oz = r * .8 * Math.sin(w);
      this.motes.emit(birth, from.x + ox, y, from.z + oz, (tx - ox) / life, (1.7 - y) / life, (tz - oz) / life, life, .024 + .034 * hash(k + 6), .01, 0, .66 + .32 * hash(k + 7), .5, .75);
    }
    // The release: a fan of sparks forward, then embers shed by the lip all the way over the court.
    for (let j = 0; j < n(420); j++) {
      const k = seed * 29 + j, w = (hash(k) - .5) * 2.5, h = hash(k + 1), v = 10 + 34 * hash(k + 2) ** 1.5;
      this.embers.emit(.03 * hash(k + 5), from.x + Math.sin(w) * 1.6, 1 + .4 * h, from.z - .8 - Math.cos(w), v * Math.sin(w), 1 + 8 * h * h, -v * Math.cos(w), .28 + .5 * hash(k + 3), .026 + .046 * hash(k + 4), 2.6, 9, .74 + .26 * h, 1, .6);
    }
    for (let j = 0; j < n(900); j++) {
      const k = seed * 53 + j * 1.7, birth = .04 + 1.05 * hash(k), f = (hash(k + 1) - .5) * 1.9, h = hash(k + 2); edge(birth, f, a);
      this.embers.emit(birth, from.x + a.x, .2 + .7 * h, from.z + a.z, f * (2 + 5 * hash(k + 6)) + (hash(k + 7) - .5) * 3, 2.5 + 8 * h * h, -(6 + 12 * hash(k + 3)), .45 + .75 * hash(k + 4), .026 + .050 * hash(k + 5) ** 2, 2.1, 8, .62 + .36 * h, 1.4, .5);
    }
    // Tongues of the same blue fire kicked out behind him.
    this.jets.plan();
    for (let j = 0; j < 9; j++) { const w = (j - 4) * .27 + .12 * (hash(seed + j) - .5), h = hash(j * 5 + seed); this.jets.add(a.set(Math.sin(w), 0, Math.cos(w)).normalize(), 4.2 + 3.4 * h, 1.1 + 1.2 * hash(j + 9), 1.1 + .7 * h, .008 * (j % 3), h); }
  }

  /** 1 while it gathers, 0 through the held breath: every other layer of the wind-up goes with it. */
  live(s: number) { return 1 - ease((s + QUIET + .05) / .10); }
  private swell(c: number) { let k = .10 * ease(c / .24); for (let i = 0; i < 3; i++) { const e = c - STEPS[i]!; if (e > 0) k += .30 * (1 - Math.exp(-e * 10) * Math.cos(e * 17)); } return k; }
  private pulse(c: number) { return beat(c, STEPS[0]! + .02, .06) + beat(c, STEPS[1]! + .02, .065) + 1.3 * beat(c, STEPS[2]! + .02, .075); }

  /** The moon on the hand: the skill's own blade, not a stand-in, so the first flying frame is the last held one. */
  hold(blade: MoonBlade, hand: THREE.Vector3, s: number, sag: (x: number) => number, clock: number) {
    const c = s + WINDUP, held = 1 - this.live(s), k = this.swell(c), pulse = this.pulse(c), hot = clamp(c / HUSH), { a, b, flares, frame } = this, gain = this.reduced ? .62 : 1;
    const W = 2.6 + (START - 2.6) * k, tremble = this.reduced ? 0 : (.01 + .05 * hot * hot + .05 * held), at = blade.group.position;
    // Drawn back and down on the held breath, like a bow.
    at.set(hand.x + tremble * Math.sin(c * 83), hand.y + 1.0 * ease(c / .5) + .10 * Math.sin(c * 5) * (1 - held) - 1.0 * held, hand.z - 1.5 + 1.0 * ease((s + QUIET + .02) / .11) + tremble * Math.sin(c * 67));
    blade.group.visible = true;
    for (const [part, extra] of [[blade.body, 0], [blade.shell, .86]] as const) { part.mesh.visible = true; part.mesh.scale.setScalar(W + extra); part.uniforms.time!.value = clock; part.uniforms.fade!.value = ease(c / .2) * (part === blade.shell ? .5 + .5 * hot : 1); }
    blade.body.uniforms.amp!.value = 1.1 + 2.0 * hot + 1.6 * pulse + 1.4 * held; blade.shell.uniforms.amp!.value = .20 + .16 * pulse + .10 * held;
    if (blade.fire) for (const part of [blade.fire.ribbon, blade.fire.cards]) { part.mesh.visible = true; part.uniforms.amp!.value = W; part.uniforms.time!.value = clock; part.uniforms.fade!.value = (.10 + .30 * hot + .2 * pulse) * ease(c / .3) * gain * (1 - .75 * held); }
    // Its belly fills with the skill's own flame, so what leaves is a full moon and not a bare bow.
    if (blade.fan) for (const { mesh, uniforms } of Object.values(blade.fan)) { const g = (.25 + .75 * hot) * ease((c - .15) / .4) * (this.reduced ? .5 : .95); mesh.visible = g > .01; uniforms.time!.value = c; uniforms.mode!.value = 2.2 + 3.0 * k; uniforms.amp!.value = W; uniforms.fade!.value = g; }
    blade.hero.set(0, 2.2 + 3 * k);
    const lip = (f: number, out: THREE.Vector3) => out.set(at.x + f * W * .5, at.y, at.z + W * sag(f));
    // A glint runs from the heart to both horns on every swell; the heart itself burns hotter each time.
    lip(0, a); flares.add(0, a, 1.6 + 3.6 * hot + 1.6 * pulse, (.14 + .20 * hot + .22 * pulse) * gain); flares.add(1, a, .5 + .9 * hot + 1.5 * pulse + 1.1 * held, (.5 * hot + .8 * pulse + .5 * held) * gain, 1, this.seed + c); flares.add(2, a, (4 + 9 * pulse + 5 * held) * (.4 + .6 * hot), (.22 * hot + .7 * pulse + .5 * held) * gain, .018);
    for (let i = 0; i < 3; i++) {
      const u = (c - STEPS[i]!) / .30; if (u <= 0 || u >= 1) continue;
      for (const side of [-1, 1]) { lip(side * (1 - (1 - u) ** 2) * .97, b); flares.add(1, b, 1.1 + .5 * i, (1 - u) * 1.1 * gain, 1, i + side); flares.add(2, b, 3.6 + 1.4 * i, .7 * (1 - u) * gain, .03); }
      this.rings[i]!.set(b.set(hand.x, .1, hand.z), UP, { r: 1.2 + (4.6 + 1.9 * i) * (1 - (1 - u) ** 2.6), l: 1.0 + .45 * i, bow: .7, tear: .10 + .86 * ease(u), gain: (.5 + .2 * i) * gain * fade(u, .25, .75), heat: .5 + .08 * i, shell: 2.6, bend: this.reduced ? 0 : .0022 + .001 * i, seed: this.seed + i * 3, wild: 2.4 });
    }
    lip(-.8, a); lip(.8, b); frame.lamp(0, a.setY(1.2), b.setY(1.2), 2.6 + 3.2 * hot + 1.4 * pulse, (1.2 + 4.6 * hot + 4 * pulse) * gain * (1 - .4 * held));
  }

  private away(s: number, hand: THREE.Vector3, edge: Edge) {
    const { a, b, flares, frame, back } = this, gain = this.reduced ? .6 : 1, hot = fade(s, .02, .16);
    if (s < .5) {
      flares.add(1, hand, 4.4 + 5 * s, 1.1 * hot * gain, 1, this.seed); flares.add(2, hand, 58, 1.15 * hot * gain, .012); flares.add(3, hand, 13, .8 * hot * gain, 1, this.seed); flares.add(0, hand, 8, .42 * hot * gain);
      const u = clamp(s / .42);
      // Torn air thrown out behind him, and a ring that bends the paving around his feet.
      this.cone.set(a.copy(hand).setY(hand.y + .1), back.set(0, .16, 1).normalize(), { r: .8 + 4.6 * (1 - (1 - u) ** 2.4), l: 2.2 + 4.2 * (1 - (1 - u) ** 2), bow: .8, tear: ease((s - .07) / .36), gain: 1.15 * gain * fade(s, .06, .15), heat: .78, shell: 2.6, bend: this.reduced ? 0 : .006, seed: this.seed, wild: 2.6 });
      this.rings[0]!.set(b.set(hand.x, .12, hand.z), UP, { r: 1.5 + 12 * (1 - (1 - u) ** 2.6), l: 1.9, bow: .7, tear: .12 + .86 * ease(u), gain: .8 * gain * fade(s, .10, .30), heat: .6, shell: 2.6, bend: this.reduced ? 0 : .0055, seed: this.seed + 5, wild: 2.2 });
      this.jets.show(a.set(hand.x, .3, hand.z + .7), s, .34, .8 * gain * fade(s, .10, .14));
      if (!this.reduced && s < .16) frame.blur(hand, .085 * fade(s, .03, .12));
    }
    if (s < 1.6) { edge(Math.min(s, 1.4), -.7, a); edge(Math.min(s, 1.4), .7, b); a.add(hand).setY(1.6); b.add(hand).setY(1.6); frame.lamp(0, a, b, 5.5, 5.2 * gain * fade(s, .9, .6)); }
    frame.jolt(s, this.reduced ? 0 : 16 * fade(s, .02, .30));
  }

  begin(s: number, clock: number) {
    this.group.visible = true; this.tone.time.value = s; this.frame.pass.enabled = true; this.frame.still(); this.flares.begin();
    for (const o of [...this.rings, this.cone, this.jets]) o.hide(); void clock;
  }
  finish(s: number, hand: THREE.Vector3, edge: Edge) {
    if (s >= 0) this.away(s, hand, edge);
    const dark = ease((s + WINDUP) / .7) * fade(s, 1.0, 1.1);
    this.host.dim?.(1 - (.60 + .12 * ease((s + .45) / .3) * fade(s, .1, .5)) * dark);
    if (s > 2.6) { this.clear(); return; }
    this.motes.mesh.visible = s < .1; this.embers.mesh.visible = s >= 0; this.motes.flush(); this.embers.flush(); this.flares.end();
  }
}
