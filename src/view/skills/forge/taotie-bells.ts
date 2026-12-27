// Source: games/.wt-ic-lab-all/src/lab/taotie-bells.ts sha256 de7344806d92 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** Taotie's "Đồng Đỉnh Trận", lab only (?boss=taotie-bells; Claude, 23/12/2026). Three cauldrons, the very one he carries, rise white-hot out
 * of his back, are hurled tumbling down round the hero and toll like bells: a standing curtain of sound at every blow. With the third in
 * the ground fire runs from one to the next, the triangle closes, all three toll together and the middle goes up. */
import * as THREE from "three";
import { beat, bindTone, clamp, ease, fade, framePass, groundCards, hash, retone, TAU, tone, UP, Wakes, warmUp, type CardKey } from "./light-skill-kit";
import type { StarInst } from "./star-ult-cards";
import { Geysers } from "./sword-array-v5-burst";
import { Furrows } from "./sword-command-v6";
import { buildNoise, Flares, Jets, NOISE, ShockFront, Sparks, Spikes, Streak } from "./sword-guard-v17-kit";
import { RadialRocks } from "./sword-guard-v17-rocks";
import type { TaotieHost } from "./taotie-beam";
import { heat, TaotieRig } from "./taotie-rig";

const RISE = [.12, .52, .92], HOLD = 1.62, THROW = [1.80, 2.10, 2.40], FLIGHT = .60, LAND = THROW.map(v => v + FLIGHT), CLOSE = .46, TOLL = LAND[2]! + CLOSE, END = TOLL + 2.9, SIZE = 4.6, REACH = 5.4;
const soot = [.060, .048, .044] as const, ash = [.20, .165, .15] as const;

/** The sound itself: a round curtain standing on the stone, fluted like bronze, torn along its top, thinning as it goes out. */
class Curtain {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(parent: THREE.Object3D, ramp: THREE.Vector3[], grain: { value: THREE.Texture }, time: { value: number }) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 160, 14, true); g.translate(0, .5, 0);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
      uniforms: { uRamp: { value: ramp }, uNoise: grain, uTime: time, uR: { value: 1 }, uH: { value: 1 }, uGain: { value: 0 }, uTear: { value: 0 }, uSeed: { value: 0 } },
      vertexShader: `uniform float uR, uH, uSeed, uTime; uniform sampler2D uNoise; varying vec3 vK; varying vec3 vN, vV;
        void main() { float a = atan(position.z, position.x) * .1591549, v = position.y, n = texture2D(uNoise, vec2(a * 3. + uSeed, uSeed)).r - .5, m = texture2D(uNoise, vec2(a * 9. + uSeed, .4 + v * .2)).g - .5;
          float r = uR * (1. + .10 * n) + (.20 * v * v + .10 * sin(v * 9. - uTime * 30.) * v) * min(uR, 3.) * .5; vec3 p = vec3(position.x * r, v * uH * (1. + .7 * n + .4 * m), position.z * r);
          vK = vec3(a, v, r); vec4 w = modelMatrix * vec4(p, 1.); vN = normalize(vec3(position.x, .15, position.z)); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uRamp[5]; uniform sampler2D uNoise; uniform float uTime, uGain, uTear, uSeed; varying vec3 vK, vN, vV;
        vec3 fire(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.)); c = mix(c, uRamp[2], clamp(h - 1., 0., 1.)); c = mix(c, uRamp[3], clamp(h - 2., 0., 1.)); return mix(c, uRamp[4], clamp(h - 3., 0., 1.)); }
        void main() { float a = vK.x, v = vK.y, rim = pow(1. - abs(dot(normalize(vN), normalize(vV))), 1.5);
          float f = texture2D(uNoise, vec2(a * 14. + uSeed, v * .22 - uTime * .9)).g, g = texture2D(uNoise, vec2(a * 34. - uSeed, v * .5 - uTime * 1.6)).r, k = texture2D(uNoise, vec2(a * 5. + uSeed, v * .4 - uTime * .5)).b;
          float foot = exp(-v * 4.2), body = (.25 + .75 * rim) * smoothstep(.30, .85, f * .65 + g * .45) * (1. - smoothstep(.25, 1., v + .35 * (k - .5))), ring = .5 + .5 * sin(v * 26. - uTime * 38.);
          float cut = smoothstep(uTear * 1.1 - .10, uTear * 1.1 + .08, k * .7 + f * .3 + .25 * foot);
          gl_FragColor = vec4(fire(.30 + .45 * body + .35 * foot * f + .12 * ring * (1. - v)) * (body * (.45 + .45 * ring) + foot * (.35 + .85 * f)) * cut * uGain, 1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.visible = false; this.mesh.name = "taotie-curtain"; parent.add(this.mesh);
  }
  set(at: THREE.Vector3, r: number, h: number, gain: number, tear: number, seed: number) { this.mesh.visible = gain > .004 && tear < 1; this.mesh.position.copy(at); const u = this.mesh.material.uniforms; u.uR!.value = r; u.uH!.value = h; u.uGain!.value = gain; u.uTear!.value = tear; u.uSeed!.value = seed; }
  hide() { this.mesh.visible = false; }
}

export class TaotieBells {
  readonly group = new THREE.Group();
  private readonly tone = tone([[.016, .005, .004], [.26, .034, .012], [1.0, .26, .035], [2.3, 1.18, .30], [4.7, 3.8, 2.3]],
    [[.015, .012, .01], [.10, .08, .06], [.34, .28, .22], [.85, .74, .6], [1.5, 1.4, 1.2]], [1, .62, .30], { value: NOISE.value ?? buildNoise() });
  private readonly frame: ReturnType<typeof framePass>;
  private cards!: Record<CardKey, StarInst>;
  private rig!: TaotieRig;
  private readonly pots: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  private readonly glow = [{ value: 0 }, { value: 0 }, { value: 0 }];
  private readonly curtains: Curtain[];
  private readonly coils: Wakes;
  private readonly tails: Streak[];
  private readonly wakes: Streak[];
  private readonly runs: Furrows;
  private readonly geysers: Geysers;
  private readonly crown: Spikes;
  private readonly jets: Jets;
  private readonly flares: Flares;
  private readonly motes: Sparks;
  private readonly sparks: Sparks;
  private readonly fronts: ShockFront[];
  private readonly rocks = new RadialRocks();
  private readonly rubble = { minClearance: Infinity };
  private readonly hero = new THREE.Vector3();
  private readonly mid = new THREE.Vector3();
  private readonly at = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly pos = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly past = new THREE.Vector3();
  private readonly pts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly seam = [0, 0, 0];
  readonly loaded: Promise<void>;
  private seed = 0; private serial = 0; private queued: number | null = null;
  ready = false; error: string | null = null; active = false; clock = 0;

  constructor(parent: THREE.Object3D, private readonly host: TaotieHost, base: string, private readonly reduced: boolean) {
    const g = this.group, T = this.tone; g.name = "taotie-bells"; g.visible = false; parent.add(g);
    this.frame = framePass(host.camera, T); host.mountPass(this.frame.pass); this.frame.pass.material.uniforms.uCap!.value = 5; const warp = this.frame.pass.scene;
    this.curtains = Array.from({ length: 9 }, () => new Curtain(g, T.ramp, T.grain, T.time)); this.coils = new Wakes(g, T, 12, 20);
    this.tails = [0, 1, 2].map(() => new Streak(g, null, "sheath", 9)); this.wakes = [0, 1, 2].map(() => new Streak(g, warp, "wake", 8));
    this.runs = new Furrows(g, T.time, T.grain, T.ramp, 3, 1.7);
    g.traverse(o => { if (o instanceof THREE.Mesh && o.name === "rake-furrow") { const m = o.material as THREE.ShaderMaterial; m.fragmentShader = m.fragmentShader.replace("L * .37 + uSeed, .3 + vUv.y * .10", "L * .16 + uSeed, .3 + vUv.y * .06").replace("(.24 + .20 * k + .10 * q)", "(.33 + .07 * sin(L * .83 + uSeed * 9.) + .045 * sin(L * 2.05 + 1.3) + .05 * (k - .5))").replace("(n - .5) * .5)", "(n - .5) * .16)").replace("wide - .05, wide + .03", "wide - .09, wide + .05").replace("wide + .20 + .12 * q", "wide + .26 + .05 * q"); } });
    this.geysers = new Geysers(g, T.grain, T.time); retone(T, this.geysers, []); this.crown = new Spikes(g); this.jets = new Jets(g); this.flares = new Flares(g); this.motes = new Sparks(g); this.sparks = new Sparks(g);
    this.fronts = [0, 1, 2, 3].map(() => new ShockFront(g, warp));
    const model = TaotieRig.load(parent, "Attack_Lob", host.upload).then(rig => {
      this.rig = rig; const geo = rig.cauldron();
      for (let i = 0; i < 3; i++) { const m = rig.bronze.clone(); m.side = THREE.DoubleSide; m.emissive.setRGB(.34, .30, .24); m.emissiveMap = m.map; heat(m, this.glow[i]!); const pot = new THREE.Mesh(geo, m); pot.castShadow = true; pot.visible = false; pot.name = "taotie-bell"; this.pots.push(pot); g.add(pot); }
    });
    const cards = groundCards(g, base, "taotie-bells", [1.5, .42, .06], [2.6, 1.5, .5], host.upload).then(v => { this.cards = v; });
    this.loaded = Promise.all([model, cards, this.rocks.prepare(g, base.replace(/vfx\/$/, "models/stress-props/"), host.upload)]).then(() => { bindTone(T, [g, warp]); host.caster(this.hero); this.rig.stand(this.hero); this.ready = true; if (this.queued !== null) this.cast(this.queued); }).catch(e => { this.error = String(e); console.error("[taotie-bells]", e); });
  }
  async prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) { await this.loaded; if (this.error) throw new Error(this.error); warmUp(this.group, this.frame.pass, renderer, scene, this.host.camera, scratch); for (const p of this.pots) p.visible = false; }
  clear() { this.queued = null; this.active = this.group.visible = this.frame.pass.enabled = false; this.frame.still(); this.host.dim(1); this.motes.clear(); this.sparks.clear(); this.geysers.clear(); this.rocks.clear(); for (const p of this.pots) p.visible = false; this.rig?.rest(); this.clock = 0; }

  cast(seed = ++this.serial) {
    this.clear(); if (!this.ready) { this.queued = seed; return; }
    this.seed = seed; const { hero, at, mid, a, rig } = this, n = (k: number) => this.reduced ? k >> 1 : k; this.host.caster(hero); rig.stand(hero); rig.play(2.6);
    // Two behind and beside him, one before: he stands inside the triangle.
    at[0]!.set(hero.x - 5.4, 0, hero.z - 3.0); at[1]!.set(hero.x + 5.2, 0, hero.z - 3.8); at[2]!.set(hero.x + .4, 0, hero.z + 4.2); mid.set(hero.x, 0, hero.z - 1.0);
    for (let i = 0; i < 3; i++) for (let j = 0; j < n(230); j++) { const m = a.set(rig.root.position.x - 3.4 + 5.6 * i, 5.4, rig.root.position.z + 6.4); const k = seed * 37 + i * 311 + j * 1.3, w = TAU * hash(k), r = 4 + 10 * hash(k + 1), life = .62 - .24 * hash(k + 2), birth = RISE[i]! + .05 + .50 * hash(k + 3), px = rig.root.position.x + 2 + r * Math.cos(w), pz = rig.root.position.z + 3 + r * .8 * Math.sin(w), y = .2 + 5 * hash(k + 4) ** 2; this.motes.emit(birth, px, y, pz, (m.x - px) / life, (m.y + 2 - y) / life, (m.z - pz) / life, life, .028 + .042 * hash(k + 5), .01, 0, .55 + .42 * hash(k + 6), .9, .5); }
    this.geysers.clear();
    for (let i = 0; i < 3; i++) { const p = at[i]!; for (let j = 0; j < n(250); j++) { const k = seed * 29 + i * 577 + j, w = TAU * hash(k), h = hash(k + 1), v = 5 + 17 * hash(k + 2) ** 1.4; this.sparks.emit(LAND[i]! + .03 * hash(k + 5), p.x + 1.8 * Math.cos(w), .3, p.z + 1.8 * Math.sin(w), v * Math.cos(w), 3 + 13 * h * h, v * Math.sin(w), .35 + .6 * hash(k + 3), .026 + .05 * hash(k + 4) ** 1.5, 2.4, 16, .62 + .36 * h, 1.2, .5); } }
    for (let i = 0; i < 3; i++) { const p = at[i]!, o = at[(i + 1) % 3]!; for (let j = 1; j < 4; j++) this.geysers.add(p.x + (o.x - p.x) * j / 4, p.z + (o.z - p.z) * j / 4, TOLL + .05 * j + .02 * i, .5 + .2 * hash(i * 3 + j), 4 + 2.5 * hash(i + j * 5), 1.0 + .4 * hash(i + j), hash(i * 7 + j) * 9, .9); }
    this.geysers.add(mid.x, mid.z, TOLL, .9, 12, 2.6, 4.4, 1.1);
    for (let j = 0; j < n(560); j++) { const k = seed * 61 + j, w = TAU * hash(k), h = hash(k + 1), v = 5 + 22 * hash(k + 2) ** 1.4; this.sparks.emit(TOLL + .04 * hash(k + 5), mid.x + .7 * Math.cos(w), .3, mid.z + .7 * Math.sin(w), v * Math.cos(w), 6 + 18 * h * h, v * Math.sin(w), .45 + .7 * hash(k + 3), .028 + .055 * hash(k + 4) ** 1.5, 2.3, 15, .62 + .36 * h, 1.2, .5); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < n(240); j++) { const k = seed * 83 + i * 401 + j * 1.7, w = TAU * hash(k), y = SIZE * .75 * hash(k + 1), p = at[i]!; this.motes.emit(TOLL + 1.05 + .9 * hash(k + 2) + .25 * y / SIZE, p.x + SIZE * .42 * Math.cos(w), y, p.z + SIZE * .42 * Math.sin(w), .9 * Math.cos(w), 1 + 2.6 * hash(k + 3), .9 * Math.sin(w), .8 + 1.0 * hash(k + 4), .026 + .042 * hash(k + 5), .6, -.5, .50 + .44 * hash(k + 6), 1.4, .3); }
    this.crown.plan(); this.jets.plan();
    for (let j = 0; j < 18; j++) { const h = hash(seed + j * 7.1), k = hash(seed + j * 3.3), w = j * 2.4, r = .4 + 1.8 * h; this.crown.add(a.set(.55 * Math.cos(w) * (.3 + h), 1, .55 * Math.sin(w) * (.3 + h)).normalize(), 4 + 7 * k * k, r * Math.cos(w), r * Math.sin(w), .22 + .22 * k, .012 * (j % 5)); }
    for (let j = 0; j < 12; j++) { const w = j * TAU / 12, h = hash(j * 5 + seed); this.jets.add(a.set(Math.cos(w), 0, Math.sin(w)), 3.4 + 3 * h, 1.8 + 2.6 * hash(j + 9), 1.1 + .7 * h, .01 * (j % 4), h); }
    this.rubble.minClearance = Infinity; for (let i = 0; i < 3; i++) this.rocks.reset(i, at[i]!, hero, seed + i * 7, .95, this.rubble, i * 2, 5);
    this.active = this.group.visible = true; this.host.sound?.("twin-fire-breath", rig.root.position, { gain: .8, rate: .6 }); this.host.sound?.("ult-preverb-swell", rig.root.position, { gain: .7, rate: .68 }); this.update(0);
  }

  /** Where a cauldron is, how large, how it is turned. Mouth down in the ground, mouth up over his back. */
  private pot(i: number, t: number) {
    const { rig, pos, at } = this, p = pos[i]!, pot = this.pots[i]!, up = clamp((t - RISE[i]!) / .55), grown = 1 - Math.exp(-up * 5) * Math.cos(up * 7), held = ease((t - HOLD) / .14), foot = -pot.geometry.boundingBox!.min.y * SIZE;
    let size = SIZE * (.18 + .66 * grown), tilt = 0, yaw = t * (1.4 + .3 * i) + i * 2; // Out of his back and down before his chest, side by side, where the play camera sees them grow.
    this.b.set(rig.root.position.x - 3.4 + 5.6 * i, 6.6 + .9 * (i % 2), rig.root.position.z + 6.4 - .9 * i); this.a.lerpVectors(rig.back, this.b, ease(up * 1.15)); this.a.y += 3.2 * Math.sin(Math.PI * up) + .22 * Math.sin(t * 2.6 + i * 2) * (1 - held) + .9 * held;
    if (t < THROW[i]!) { p.copy(this.a); if (!this.reduced && held > 0) p.x += .05 * Math.sin(t * 90 + i); }
    else if (t < LAND[i]!) { const u = (t - THROW[i]!) / FLIGHT, k = u * u * (1.55 - .55 * u); p.lerpVectors(this.a, this.b.copy(at[i]!).setY(foot), k); p.y += 4.2 * Math.sin(Math.PI * Math.min(1, u * 1.02)) * (1 - u * .4); size *= 1 + (1 / .84 - 1) * u; tilt = TAU * ease(u * 1.12); yaw += u * 5; p.y = Math.max(p.y, foot); }
    else {
      const e = t - LAND[i]!, r = t - TOLL, shake = this.reduced ? 0 : .055 * Math.exp(-e * 5) * Math.sin(e * 74) + (r > 0 ? .075 * Math.exp(-r * 3.4) * Math.sin(r * 74) : 0); size = SIZE; tilt = shake; yaw = LAND[i]! * (1.4 + .3 * i) + i * 2 + 5;
      p.copy(at[i]!).setY(foot - .42 * ease(e / .05));
    }
    this.e.set(tilt, yaw, 0, "XZY"); pot.quaternion.setFromEuler(this.e); pot.position.copy(p); const sink = ease((t - TOLL - 1.35) / 1.0); pot.position.y -= sink * SIZE * .9; pot.scale.setScalar(size); pot.visible = t > RISE[i]! && sink < 1;
  }

  update(dt: number) {
    if (this.ready) this.rig.update(dt); if (!this.active) return;
    const was = this.clock, next = was + dt, r60 = Math.round(next * 60) / 60, t = this.clock = Math.abs(next - r60) < 1e-9 ? r60 : next; if (t >= END) { this.clear(); return; }
    this.rig.read(); const { a, b, c, flares, frame, host: h, tone: T, cards: s, at, pos, mid, rig } = this, gain = this.reduced ? .62 : 1, passed = (v: number) => was < v && t >= v, eye = h.camera.position, last = t - TOLL;
    T.time.value = t; frame.pass.enabled = true; frame.still(); flares.begin(); for (const p of Object.values(s)) p.begin(); for (const o of [...this.curtains, ...this.tails, ...this.wakes, ...this.fronts, this.crown, this.jets]) o.hide();
    rig.vein.value = (.15 + .5 * ease(t / 1.2) + .5 * RISE.reduce((v, r) => v + beat(t, r + .12, .10), 0)) * fade(t, LAND[2]!, .8);
    let shake = 0;
    for (let i = 0; i < 3; i++) {
      this.pot(i, t); const p = pos[i]!, e = t - LAND[i]!, fly = t >= THROW[i]! && e < 0, up = clamp((t - RISE[i]!) / .55), out = beat(t, RISE[i]! + .10, .09), held = ease((t - HOLD) / .14) * fade(t, THROW[i]!, .1);
      this.glow[i]!.value = t < LAND[i]! ? .25 + 1.15 * up * up + .8 * out + .5 * held : .22 + 1.5 * fade(e, .05, .9) + (last > -.4 ? 1.8 * ease((last + .4) / .35) * fade(last, .1, 1.2) : 0);
      if (passed(RISE[i]!)) { h.sound?.("twin-fire-whoosh-a", p, { gain: .55 + .1 * i, rate: .66 + .10 * i }); h.jolt(1); }
      if (passed(THROW[i]!)) { h.sound?.("fs-launch", p, { gain: .8, rate: .72 }); h.sound?.("fs-whoosh-" + (2 + i), p, { gain: .9, rate: .66 }); }
      if (passed(LAND[i]!)) { h.jolt(2); h.light(a.copy(at[i]!).setY(2), 14 * gain); h.sound?.("boss-phase-shockwave", at[i]!, { gain: .85, rate: .92 + .07 * i }); h.sound?.("fs-stake-" + [1, 2, 4][i]!, at[i]!, { gain: .9, rate: .74 }); h.sound?.("ult-close-tail", at[i]!, { gain: .6, rate: .8 + .1 * i }); }
      if (t >= RISE[i]! && t < THROW[i]!) {
        // Drawn up out of him: bands of heat round it, tightening on every breath, a flash as it clears his back.
        const k = ease((t - RISE[i]!) / 1.1), live = 1 - held;
        for (let j = 0; j < 4; j++) this.coils.set(i * 4 + j, v => { const u = v / 19, w = j * TAU / 4 + t * (5 + 3 * k) - u * 3.6, r = (2.9 - .8 * k) * (1 - .25 * u); return this.pts[v % 3]!.set(p.x + r * Math.cos(w), p.y - 2.0 + 4.2 * ((j * .25 + u * .55 + t * .35) % 1), p.z + r * Math.sin(w)); }, eye, .42, (.55 + .5 * k) * live * up * gain * (1 - .0 * j), i * 5 + j * 1.7);
        flares.add(0, p, 4.2 + 2.2 * out, (.14 + .16 * k + .28 * out + .2 * held) * gain); flares.add(1, b.copy(p).setY(p.y + 1.2), 1.2 + 2.4 * out + 1.2 * held, (.25 * k + .8 * out + .6 * held) * gain, 1, i + t); if (out > .02) flares.add(2, b, 16 * out, .7 * out * gain, .016);
      } else if (!fly) for (let j = 0; j < 4; j++) this.coils.set(i * 4 + j, () => this.pts[0]!.copy(p), eye, 0, 0, 0);
      if (fly) {
        const u = (t - THROW[i]!) / FLIGHT; const now = this.clock; this.pot(i, Math.max(THROW[i]!, now - .10)); this.past.copy(p); this.pot(i, now); c.subVectors(p, this.past); const v = c.length(); if (v > .05) { c.divideScalar(v); a.copy(p).addScaledVector(c, SIZE * .30); b.copy(p).addScaledVector(c, -Math.min(v * 2.4, 13)); this.tails[i]!.set(a, b, SIZE * .62, 1.05 * gain * ease(u * 5), .10, .35, this.seed + i * 3, 0, 1.2); this.wakes[i]!.set(b, a, SIZE * .7, .4 * gain * ease(u * 5), .3, .5, this.seed + i, this.reduced ? 0 : 1.4); }
        // Fire torn off its rim: four broad tongues dragged down the way it came, turning with it.
        const long = Math.min(v * 3.2, 11) * ease(u * 4); for (let j = 0; j < 4; j++) this.coils.set(i * 4 + j, n => { const w = n / 19, q = j * TAU / 4 + t * 9 - w * 1.8, rr = SIZE * .46 * (1 - .55 * w) + .25 * Math.sin(w * 9 - t * 30 + j); return this.pts[n % 3]!.copy(p).addScaledVector(c, -.4 - long * w).add(a.set(rr * Math.cos(q), rr * .7 * Math.sin(q), rr * .5 * Math.sin(q + 1))); }, eye, 1.25, 1.35 * gain * ease(u * 5), i * 5 + j * 1.7);
        flares.add(0, p, 6.5, .30 * gain); frame.lamp(i, a.copy(at[i]!).setY(1.5), a, 3 + 3 * u, 6 * u * u * gain);
      }
      if (e >= 0) {
        const hot = 1 - ease((e - .03) / .17), peak = e < 1.9 / 60 ? 1 : .25 * hot; a.copy(at[i]!).setY(.9);
        flares.add(2, a, 40, (1.3 * peak + .4 * hot) * gain, .012); flares.add(1, a, 6, (.8 * peak + .15 * hot) * gain, 1, this.seed + i); flares.add(0, a, 10, (.34 * hot + .12 * fade(e, .2, .8)) * gain); frame.lamp(i, a, a, 5.5, (5.5 * hot + 1.5 * fade(e, .4, 1.6) + 3.5 * (last > -.4 ? ease((last + .4) / .35) * fade(last, .2, 1.3) : 0)) * gain);
        // The toll: three curtains, one inside the other, the first tall and quick.
        for (let j = 0; j < 3; j++) { const d = e - .085 * j, u = clamp(d / (.58 + .12 * j)); if (d < 0 || u >= 1 || last > 0) continue; this.curtains[i * 3 + j]!.set(b.copy(at[i]!).setY(.06), 1.9 + (REACH - .7 * j) * (1 - (1 - u) ** 2.2), (3.4 - .8 * j) * (1 - .55 * u), (1.0 - .22 * j) * gain * fade(u, .45, .55), ease((u - .22) / .80), this.seed * .3 + i + j * .37); }
        const u = clamp(e / .5); if (u < 1) this.fronts[i]!.set(b.copy(at[i]!).setY(.1), UP, { r: 1.6 + 5.8 * (1 - (1 - u) ** 3), l: 2.6 * fade(u, .3, .7), bow: .72, tear: ease((u - .1) / .84), gain: .8 * gain * fade(u, .3, .6), heat: .66, shell: 3, bend: this.reduced ? 0 : .008, seed: this.seed + i * 1.9, wild: 2.8 });
        this.seam[0] = .52 * ease(e / .26); this.seam[1] = .10 + 1.4 * fade(e, .2, 1.4) + 1.3 * (last > -.3 ? ease((last + .3) / .3) * fade(last, .2, 1.2) : 0); const cool = fade(t, TOLL + 1.4, 1.3);
        s.fault.ground(b.copy(at[i]!).setY(.205), 11.5, cool, 0, i * 2.1 + this.seed, this.seam); s.scar.ground(b.setY(.04), 8.5, .9 * cool, 0, i, soot);
        for (let j = 0; j < (this.reduced ? 7 : 15); j++) { const k = hash(this.seed + i * 31 + j * 3.1), dt = e - .02 - .12 * hash(j + 5); if (dt <= 0 || dt > 2) continue; const w = j * 2.4 + i, r = 1.6 + (1.4 + 3 * k) * (1 - Math.exp(-dt * 3.2)); b.set(at[i]!.x + r * Math.cos(w), .5 + 1.8 * k * ease(dt / 1.2), at[i]!.z + r * Math.sin(w)); if (Math.hypot(b.x - this.hero.x, b.z - this.hero.z) < 1.8) continue; s.smoke.billboard(h.camera, b, 2.8 + 2.2 * k + 1.6 * dt, .42 * gain * ease(dt / .09) * fade(dt, .35, 1.5), 0, w + dt * .4, j % 3 ? soot : ash); }
        shake += 15 * Math.exp(-e * 8);
      }
    }
    // Fire runs from the last one round; when it closes, all three answer and the middle goes up.
    const lead = t - LAND[2]! - .06;
    if (lead > 0) for (let i = 0; i < 3; i++) { const p = at[(i + 2) % 3]!, o = at[(i + 3) % 3]!, run = clamp((lead - i * .115) / .15); if (run <= 0) continue; this.runs.set(i, v => { const w = .55 * Math.sin(v * 7 + i * 2) * Math.sin(Math.PI * v); return this.pts[0]!.set(p.x + (o.x - p.x) * v + w, 0, p.z + (o.z - p.z) * v + w * .6); }, run, lead - i * .115, last, fade(t, TOLL + 1.2, 1.3), this.seed * .3 + i); if (run < 1) { b.set(p.x + (o.x - p.x) * run, .5, p.z + (o.z - p.z) * run); flares.add(1, b, 2.4, .9 * gain, 1, t); flares.add(0, b, 3.4, .35 * gain); } }
    if (passed(LAND[2]! + .06)) h.sound?.("twin-fire-whoosh-a", mid, { gain: .9, rate: 1.1 }); if (passed(TOLL - .30)) h.sound?.("ult-preverb-swell", mid, { gain: .8, rate: 2.1 });
    if (passed(TOLL)) { h.jolt(2); h.light(a.copy(mid).setY(2), 20 * gain); h.struck(rig.root.position.x, rig.root.position.z); h.sound?.("ult-climax-boom", mid); h.sound?.("boss-phase-shockwave", mid, { gain: 1, rate: .78 }); h.sound?.("ult-close-tail", mid, { gain: .9, rate: .72 }); }
    if (last >= 0) {
      const hot = 1 - ease((last - .03) / .17), peak = last < 1.9 / 60 ? 1 : .25 * hot; a.copy(mid).setY(1.4);
      if (last < .16 && !this.reduced) frame.blur(a, .08 * fade(last, .02, .13));
      flares.add(2, a, 66, (1.6 * peak + .6 * hot) * gain, .011); flares.add(3, a, 20, (1.0 * peak + .3 * hot) * gain, .9, this.seed); flares.add(1, a, 7, (.8 * peak + .14 * hot) * gain, 1, this.seed); flares.add(0, a, 15, .26 * gain * fade(last, .2, .9)); frame.lamp(4, a, a, 9, (5 * hot + 1.8 * fade(last, .5, 1)) * gain);
      for (let i = 0; i < 3; i++) { for (let j = 0; j < 2; j++) { const d = last - .10 * j, u = clamp(d / .85); if (d < 0 || u >= 1) continue; this.curtains[i * 3 + j]!.set(b.copy(at[i]!).setY(.06), 1.9 + (REACH + 2.6 - j) * (1 - (1 - u) ** 2.2), (4.6 - 1.1 * j) * (1 - .55 * u), (1.0 - .3 * j) * gain * fade(u, .4, .6), ease((u - .25) / .78), this.seed * .3 + i + j * .5 + 3); } }
      if (last < 1.4) { this.crown.show(b.copy(mid).setY(.05), last, .32, .6 * gain); this.jets.show(b.copy(mid).setY(.35), last, .7, .85 * gain); const u = clamp(last / .6); if (u < 1) this.fronts[3]!.set(b.copy(mid).setY(.1), UP, { r: 1.2 + 12 * (1 - (1 - u) ** 3), l: 4 * fade(u, .3, .7), bow: .72, tear: ease((u - .12) / .84), gain: 1.0 * gain * fade(u, .4, .6), heat: .72, shell: 3.2, bend: this.reduced ? 0 : .010, seed: this.seed + 7, wild: 2.8 }); }
      shake += 20 * Math.exp(-last * 5);
    }
    if (!this.reduced && shake > .2) frame.jolt(t, Math.min(22, shake));
    this.rocks.update(LAND.map(v => t - v), [0, 1, 2].map(() => fade(t, TOLL + 1.2, 1.1)), this.reduced, s.smoke, h.camera);
    this.coils.show(t < LAND[2]!, .95); this.geysers.show(last >= -.1, .85 * gain);
    h.dim(1 - (.50 * ease(t / .9) + .14 * ease((last + .4) / .3) * fade(last, .3, .6)) * fade(last, 1.0, 1.4));
    this.motes.flush(); this.sparks.flush(); flares.end(); for (const p of Object.values(s)) { p.end(); p.mesh.visible = p.count > 0; }
  }
}
