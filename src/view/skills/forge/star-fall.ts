// Source: games/.wt-ic-lab-all/src/lab/star-fall.ts sha256 021aaabefb10 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** The last blow of the Celestial Sword Rain, lab only (?galaxy=v6&gx6=star; Claude, 23/12/2026). The rain of r29b stays as it is. When it
 * ends the starlight goes back up off the court into one great sword that comes out of the sky in three steps, holds its breath and falls;
 * out of the place it stands in, a galaxy unfolds over the paving, turns, and lifts away. Time here is the age of the blow. */
import * as THREE from "three";
import { beat, bindTone, clamp, ease, fade, framePass, hash, layBlade, pickedSwords, SwordCharge, type Sword, TAU, tone, UP, warmUp } from "./light-skill-kit";
import { buildNoise, Flares, Jets, LightBody, NOISE, type RefractPass, ShockFront, Sparks, Spikes, Streak } from "./sword-guard-v17-kit";

export const STAR_GATHER = 1.70, STAR_FALL = .18, STAR_LAST = 3.4;
const QUIET = .17, LENGTH = 14.5, REACH = 11.5, STARS = 5600;
export interface StarHost { camera: THREE.PerspectiveCamera; dim?(k: number): void; mountPass?(pass: RefractPass): void; upload?(t: THREE.Texture): void }

const SPIRAL = /* glsl */`
  float opened(float r01, float t) { float e = clamp((t - .02 - r01 * .34) / .55, 0., 1.); return 1. - pow(1. - e, 3.); }
  float turned(float r, float t) { return -t * 2.6 / (.9 + .20 * r) - 1.5 * (1. - exp(-t * 3.)); }`;

/** Stars in three arms, a thick heart and thin edges, each on its own orbit; at the end they leave the floor and go up. */
class StarDisc {
  readonly group = new THREE.Group();
  private readonly u = { uT: { value: 0 }, uGain: { value: 0 }, uR: { value: REACH }, uNoise: { value: null as THREE.Texture | null } };
  constructor(parent: THREE.Object3D, grain: THREE.Texture) {
    this.u.uNoise.value = grain; this.group.visible = false; parent.add(this.group);
    const quad = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute("position", quad.getAttribute("position"));
    const a = new Float32Array(STARS * 4), b = new Float32Array(STARS * 4);
    for (let i = 0; i < STARS; i++) {
      const r = hash(i * 1.7) ** .72, spread = (hash(i + 9) + hash(i * 2.3 + 4) - 1) * (.30 + .75 * (1 - r)), loose = hash(i * 3.1) < .22;
      a.set([r, (i % 3) * TAU / 3 + (loose ? TAU * hash(i * 5.3) : spread * 1.15), (hash(i + 31) + hash(i * 1.3 + 2) - 1), hash(i * 7.7)], i * 4);
      const big = hash(i * 9.1) ** 14; b.set([.024 + .038 * hash(i + 60) + .10 * big, .60 + .6 * hash(i + 71) + 1.2 * big, hash(i * 4.9), big > .25 ? 1 : 0], i * 4);
    }
    g.setAttribute("iA", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("iB", new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = STARS;
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true } as const;
    const stars = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...add, uniforms: this.u, vertexShader: /* glsl */`
      attribute vec4 iA, iB; uniform float uT, uR, uGain; varying vec2 vP; varying vec4 vC; ${SPIRAL}
      void main() {
        float o = opened(iA.x, uT), r = (.5 + (uR - .5) * iA.x) * o, a = iA.y + 1.9 * log(1. + r) + turned(r, uT);
        float up = max(0., uT - 1.55 - .7 * iA.w), y = .30 + iA.z * (.25 + 2.3 * exp(-r * .30)) * o + 1.4 * (1. - o) * o * 4. * iA.w + up * up * (1.6 + 2.6 * iA.w);
        vec3 p = vec3(cos(a) * r, max(.08, y), sin(a) * r);
        vec4 v = modelViewMatrix * vec4(p, 1.); float s = iB.x * (1. + 1.4 * (1. - o)); v.xy += position.xy * s * (iB.w > .5 ? 2.4 : 1.35);
        float tw = .55 + .45 * sin(uT * (5. + 9. * iB.z) + iB.z * 40.);
        vP = position.xy; float k = iB.y * tw * smoothstep(0., .10, o) * uGain * (1. - smoothstep(.5, 1.5, up));
        vec3 cool = mix(vec3(.30, .34, 1.35), vec3(.75, 1.15, 1.75), iB.z), core = vec3(1.25, 1.3, 1.45);
        vC = vec4(mix(core, cool, smoothstep(.06, .42, iA.x)) * k, iB.w); gl_Position = projectionMatrix * v;
      }`, fragmentShader: /* glsl */`
      varying vec2 vP; varying vec4 vC;
      void main() { float r = length(vP), c = exp(-r * r * 9.) * 1.5 + .22 * exp(-r * r * 2.6); c += vC.w * .55 * (exp(-abs(vP.y) * 26.) + exp(-abs(vP.x) * 26.)) * pow(max(0., 1. - r), 2.); gl_FragColor = vec4(vC.rgb * c * smoothstep(1., .8, r), 1.); }` }));
    stars.frustumCulled = false; stars.renderOrder = 9; this.group.add(stars);
    // Clouds of the arms at three heights: the low one lies on the stone, the upper two are thin and slide over it.
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    for (const [y, k, seed] of [[.10, 1, 0], [.75, .55, .37], [1.5, .34, .71]] as const) {
      const m = new THREE.Mesh(flat, new THREE.ShaderMaterial({ ...add, uniforms: { ...this.u, uK: { value: k }, uSeed: { value: seed } }, vertexShader: /* glsl */`
        varying vec2 vP; uniform float uR; void main() { vP = position.xz * 1.15; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * uR * 1.15, position.y, position.z * uR * 1.15, 1.); }`, fragmentShader: /* glsl */`
        varying vec2 vP; uniform sampler2D uNoise; uniform float uT, uR, uGain, uK, uSeed; ${SPIRAL}
        void main() {
          float r01 = length(vP), r = r01 * uR, o = opened(r01, uT); if (r01 > 1.) discard;
          float a = atan(vP.y, vP.x) - 1.9 * log(1. + r) - turned(r, uT), w = a * .1591549;
          float n = texture2D(uNoise, vec2(w * 2. + uSeed, r * .055 + uSeed - uT * .02)).r, m = texture2D(uNoise, vec2(w * 5. - uSeed, r * .16 + uT * .05)).g, f = texture2D(uNoise, vec2(w * 11. + .3, r * .30 + uSeed)).r;
          float arm = .5 + .5 * cos(a * 3. + 2.2 * (n - .5)); arm = pow(arm, 1.7);
          float body = arm * smoothstep(.22, .85, n * .7 + m * .55) * (.45 + .9 * f), lane = smoothstep(.55, .8, m) * .5;
          float edge = smoothstep(1., .55, r01 + .28 * (n - .5)), heart = exp(-r * r * .10);
          vec3 c = mix(vec3(.13, .08, .52), vec3(.20, .46, 1.05), body) * body * 1.9 * (1. - lane) + vec3(.55, .80, 1.05) * pow(body, 2.2) * 1.1 + vec3(.62, .70, .95) * heart * (.18 + .45 * n);
          float front = exp(-pow((r01 - clamp(uT * 1.5 - .05, 0., 1.4)) * 7., 2.)) * (.3 + f) * smoothstep(.9, .2, uT);
          c += vec3(.35, .62, 1.1) * front;
          gl_FragColor = vec4(min(c, vec3(1.1)) * edge * o * uK * uGain * (1. - smoothstep(1.5, 2.6, uT)), 1.);
        }` }));
      m.position.y = y; m.frustumCulled = false; m.renderOrder = 5; this.group.add(m);
    }
  }
  show(at: THREE.Vector3, t: number, gain: number) { this.group.visible = t >= 0 && t < 3.3 && gain > 0; this.group.position.copy(at); this.u.uT.value = t; this.u.uGain.value = gain; }
}

export class StarFall {
  readonly group = new THREE.Group();
  private readonly tone = tone([[.008, .008, .030], [.10, .09, .42], [.30, .46, 1.12], [1.25, 1.60, 2.3], [4.2, 4.5, 4.9]],
    [[.010, .012, .022], [.07, .08, .13], [.27, .31, .40], [.74, .80, .94], [1.4, 1.48, 1.6]], [.66, .76, 1], { value: NOISE.value ?? buildNoise() });
  private readonly frame: ReturnType<typeof framePass>;
  private readonly gathering: SwordCharge;
  private readonly disc: StarDisc;
  private readonly flares: Flares;
  private readonly motes: Sparks;
  private readonly sparks: Sparks;
  private readonly crown: Spikes;
  private readonly jets: Jets;
  private readonly heart: LightBody;
  private readonly sheath: Streak;
  private readonly wake: Streak;
  private readonly fronts: ShockFront[];
  private sword: Sword | null = null;
  private readonly p = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private seed = 0;
  readonly loaded: Promise<void>;

  constructor(parent: THREE.Object3D, private readonly host: StarHost, private readonly reduced: boolean) {
    const g = this.group, T = this.tone; g.name = "star-fall"; g.visible = false; parent.add(g);
    this.frame = framePass(host.camera, T); host.mountPass?.(this.frame.pass); this.frame.pass.material.uniforms.uCap!.value = 5;
    const warp = this.frame.pass.scene;
    this.gathering = new SwordCharge(g, warp, T, host.camera, STAR_GATHER, QUIET);
    this.disc = new StarDisc(g, T.grain.value); this.flares = new Flares(g); this.motes = new Sparks(g); this.sparks = new Sparks(g); this.crown = new Spikes(g); this.jets = new Jets(g);
    this.heart = new LightBody(g); this.sheath = new Streak(g, null, "sheath", 9); this.wake = new Streak(g, warp, "wake", 8); this.fronts = [0, 1].map(() => new ShockFront(g, warp));
    this.loaded = pickedSwords(["c017"], host.upload).then(({ swords }) => { this.sword = swords[0]!; g.add(this.sword); bindTone(T, [g, warp]); });
  }
  async prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) { await this.loaded; warmUp(this.group, this.frame.pass, renderer, scene, this.host.camera, scratch); }
  clear() { this.group.visible = this.frame.pass.enabled = false; this.frame.still(); this.host.dim?.(1); this.motes.clear(); this.sparks.clear(); }

  /** `lean`: up the flight line, the same for every sword of the rain. */
  plan(at: THREE.Vector3, lean: THREE.Vector3, hero: THREE.Vector3, seed: number) {
    this.clear(); this.seed = seed; const n = (k: number) => this.reduced ? k >> 1 : k, { a } = this, from = -STAR_FALL - STAR_GATHER, hush = -STAR_FALL - QUIET;
    this.d.copy(lean); this.gathering.plan(seed, LENGTH);
    // The light the rain left on the court goes back up, slowly at first, then all at once, into the sword.
    for (let j = 0; j < n(1100); j++) {
      const k = seed * 41 + j * 1.3, w = TAU * hash(k), r = 14 * Math.sqrt(hash(k + 1)), life = .85 - .35 * hash(k + 2), birth = Math.min(from + (hush - from - life) * hash(k + 3) ** .75, hush - life);
      const x = at.x + r * Math.cos(w), z = at.z + r * .75 * Math.sin(w); if (Math.hypot(x - hero.x, z - hero.z) < 2) continue;
      a.copy(at).addScaledVector(lean, 11 + 8 * hash(k + 4)); this.motes.emit(birth, x, .15, z, (a.x - x) / life, a.y / life, (a.z - z) / life, life, .022 + .036 * hash(k + 5), .01, 0, .62 + .36 * hash(k + 6), .7, .65);
    }
    for (let j = 0; j < n(760); j++) {
      const k = seed * 29 + j, w = TAU * hash(k), h = hash(k + 1), v = 7 + 27 * hash(k + 2) ** 1.4;
      this.sparks.emit(.04 * hash(k + 5), at.x + .7 * Math.cos(w), .3, at.z + .7 * Math.sin(w), v * Math.cos(w), 5 + 21 * h * h, v * Math.sin(w), .4 + .65 * hash(k + 3), .026 + .05 * hash(k + 4), 2.4, 15, .74 + .26 * h, 1.2, .5);
    }
    this.crown.plan(); this.jets.plan();
    for (let j = 0; j < 22; j++) { const h = hash(seed + j * 7.1), k = hash(seed + j * 3.3), w = seed + j * 2.4, r = .4 + 2.2 * h; this.crown.add(a.set(.55 * Math.cos(w) * (.3 + h), 1, .55 * Math.sin(w) * (.3 + h)).normalize(), 5 + 9 * k * k, r * Math.cos(w), r * Math.sin(w), .20 + .24 * k, .012 * (j % 5)); }
    for (let j = 0; j < 12; j++) { const w = seed + j * TAU / 12, h = hash(j * 5 + seed); this.jets.add(a.set(Math.cos(w), 0, Math.sin(w)), 5 + 6 * h, 2.2 + 3.6 * hash(j + 9), 1.1 + .8 * h, .01 * (j % 4), h); }
  }

  private blade(s: number, at: THREE.Vector3, up: THREE.Vector3, gain: number) {
    const { sword, p, d, a, b } = this; if (!sword) return;
    const u = sword.material.uniforms, c = s + STAR_FALL + STAR_GATHER, L = LENGTH; d.copy(up).negate();
    if (s < -STAR_FALL) {
      // Out of the sky point first, a length more on every swell, then drawn back up on the held breath.
      const k = Math.min(1.04, this.gathering.swell(c)), held = ease((c - this.gathering.hush) / QUIET), shiver = this.reduced ? 0 : .01 + .05 * ease(c / STAR_GATHER) ** 2;
      p.copy(at).addScaledVector(up, 29 - 17 * k + 2.0 * held); p.x += shiver * Math.sin(c * 71); p.y += shiver * Math.sin(c * 89);
    } else {
      const k = clamp(1 + s / STAR_FALL), after = Math.max(0, s); if (s > 0 && !this.reduced) d.x += .02 * Math.exp(-s * 8) * Math.sin(s * 92);
      p.copy(at).addScaledVector(d, -.5 * L + L * .17 * (s < 0 ? 0 : ease(s / .05)) - 9.2 * (1 - k * k));
      if (s < .16) { a.copy(p).addScaledVector(d, .36 * L); b.copy(a).addScaledVector(d, -24 * (.35 + .65 * k) * (1 - .3 * ease(after / .16))); this.sheath.set(a, b, 3.3, 1.3 * gain * fade(after, .01, .14), .06 + .7 * ease(after / .16), .16, 7); this.wake.set(b, a.addScaledVector(d, -L), 3.6, .5 * gain * fade(after, 0, .15), .2 + .7 * ease(after / .16), .5, 11, this.reduced ? 0 : 1.7); }
    }
    const gone = ease((s - 1.75) / 1.1); layBlade(sword, p, d, L, this.host.camera.position); sword.visible = gone < 1 && c > .02;
    u.uBody!.value = L; u.uLen!.value = 1.8; u.uSeed!.value = 1.3; u.uWide!.value = .5; u.uReal!.value = s >= 0 ? .9 : .8; u.uCool!.value = .35 * ease((s - .9) / 1); u.uErode!.value = gone; u.uGripCool!.value = 0; u.uGlow!.value = 1 - .5 * ease(gone * 2);
    if (s >= -STAR_FALL) { u.uFill!.value = s < 0 ? 1 : .35 + .65 * fade(s, .4, 1.3); u.uVein!.value = 1.2; u.uHot!.value = .10; u.uMelt!.value = s < 0 ? .6 : Math.max(.60 * fade(s, .12, .7), .08); }
    if (c >= 0 && s < -STAR_FALL) this.gathering.drive(sword, { p, d, length: L }, c, gain, this.flares, this.frame.lamp, null, c, this.seed, this.reduced);
  }

  update(s: number, at: THREE.Vector3, up: THREE.Vector3) {
    if (s < -STAR_FALL - STAR_GATHER || s > STAR_LAST) { if (this.group.visible) this.clear(); return; }
    const { a, b, flares, frame } = this, gain = this.reduced ? .62 : 1, c = s + STAR_FALL + STAR_GATHER;
    this.group.visible = true; this.tone.time.value = s; frame.pass.enabled = true; frame.still(); flares.begin();
    for (const o of [this.gathering, this.sheath, this.wake, this.heart, this.crown, this.jets, ...this.fronts]) o.hide();
    this.blade(s, at, up, gain);
    if (s < 0) {
      const k = ease(c / STAR_GATHER), h = this.gathering.hush, hold = 1 - ease((c - h) / .1), pulse = beat(c, h * .30, .07) + beat(c, h * .58, .07) + beat(c, h * .84, .08);
      // Where it will fall: soft light on the stone that swells with every step, and a pale column leaning with the sword.
      for (let i = 0; i < 6; i++) flares.add(0, a.copy(at).addScaledVector(up, 1.5 + 2.6 * i), 3.0 + .7 * i, (.05 + .13 * k + .10 * pulse) * gain * hold, 1.6);
      frame.lamp(1, b.copy(at).setY(1), b, 5.5 + 3 * k, (.6 + 3.0 * k + 3 * pulse) * gain * (.3 + .7 * hold));
      for (let i = 0; i < 2; i++) { const e = (c - h * [.58, .84][i]!) / .45; if (e > 0 && e < 1) this.fronts[i]!.set(b.copy(at).setY(.1), UP, { r: 11 - 9.6 * e * e, l: 1.6 * Math.sin(Math.PI * e), bow: .7, tear: .32 - .2 * e, gain: .6 * Math.sin(Math.PI * e) * gain, heat: .5 + .2 * e, shell: 2.4, bend: this.reduced ? 0 : .003, seed: this.seed + i, wild: 2.4 }); }
      if (s > -STAR_FALL) { const f = 1 + s / STAR_FALL; frame.lamp(2, b.copy(at).setY(2), b, 9, 5 * f * gain); flares.add(0, b.copy(this.p), 10, .4 * f * gain); }
    } else {
      const hot = 1 - ease((s - .03) / .17), peak = s < 1.9 / 60 ? 1 : .22 * hot;
      if (!this.reduced && s < .16) frame.blur(a.copy(at).setY(1.2), .10 * fade(s, .02, .13));
      a.copy(at).setY(1.3); flares.add(2, a, 72, (1.6 * peak + .6 * hot) * gain, .011); flares.add(3, a, 24, (1.1 * peak + .4 * hot) * gain, .88, this.seed); flares.add(1, a, 6.5, (.8 * peak + .14 * hot + .10 * fade(s, .9, .9)) * gain, .9, this.seed); flares.add(0, b.copy(at).setY(4), 17, .22 * gain * fade(s, .3, 1.3));
      frame.lamp(6, a, a, 5.5, (3.6 * hot + 1.3) * gain * fade(s, 1.2, 1.4)); frame.lamp(7, b.copy(at).setY(5), b, 14 + 5 * ease(s / .3), (2.2 * hot + 1.3 * fade(s, .9, 1.5)) * gain);
      for (let i = 0; i < 2; i++) { const dt = s - [0, .08][i]!, u = dt / [.46, .7][i]!; if (dt < 0 || u > 1) continue; this.fronts[i]!.set(b.copy(at).setY(.1), UP, { r: 1.2 + [13, 11][i]! * (1 - (1 - u) ** 3), l: [5.5, 3][i]! * fade(u, .3, .7), bow: .72, tear: ease((u - .12) / .84), gain: [1.05, .55][i]! * gain * fade(u, .4, .6), heat: [.78, .6][i]!, shell: 3.3, bend: this.reduced ? 0 : [.009, .006][i]!, seed: this.seed + i * 1.9, wild: 2.3 + i }); }
      if (s < 2.2) { this.crown.show(b.copy(at).setY(.05), s, .32, .60 * gain); this.jets.show(b.copy(at).setY(.35), s, .7, .8 * gain); this.heart.set(b.copy(at).setY(-.3), a.copy(at).addScaledVector(up, 26), 1, 2.0 + 1.6 * hot, (.50 + .42 * hot) * gain * fade(s, .7, .8), .02 + .9 * ease((s - .12) / 1.2), .06 + .4 * ease((s - .4) / 1), .6 * hot); }
      frame.jolt(s, this.reduced ? 0 : s < .9 ? 20 * Math.exp(-s * 5.2) : 0);
    }
    this.disc.show(b.copy(at).setY(0), s, gain);
    const dark = ease(c / .8) * fade(s, 1.9, 1.3); this.host.dim?.(1 - (.62 + .14 * ease((s + .5) / .3) * fade(s, .3, .8)) * dark);
    this.motes.mesh.visible = s < .05; this.sparks.mesh.visible = s >= 0; this.motes.flush(); this.sparks.flush(); flares.end();
  }
  /** Light on the clouds: down with the court, a flash from the blow, then the galaxy's own glow. */
  dusk(s: number) { return 1 - 1.05 * this.dark(s) + (s > 0 ? .9 * fade(s, .03, .35) + .16 * fade(s, 1.4, 1) : 0); }
  /** How far the court lamps are down: the rain's own fill light follows it. */
  dark(s: number) { return .62 * ease((s + STAR_FALL + STAR_GATHER) / .8) * fade(s, 1.9, 1.3); }
}
