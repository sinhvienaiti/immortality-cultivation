// Source: games/.wt-ic-lab-all/src/lab/mirror-selves.ts sha256 96ae1c23bc25 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** Mirror Selves (Phân Thân), lab only: ?step=mirror (Claude, 23/12/2026). The owner's idea on the light step he liked the look of: the hero
 * splits, three selves of light glide out of him and stay, and until they fade every skill he casts they cast too, each on its own ground.
 * A copy is a second instance of the very same skill standing where the self stands. What belongs to the whole screen (the dark, the flash,
 * the refraction, the hit-stop) stays the hero's alone, so four casts never add up to four white screens.
 * ?show=cmd,crescent makes the cast play those skills by itself, for the film. */
import * as THREE from "three";
import { MIRROR } from "../../../content/data/forge";
import { beat, bindTone, clamp, ease, fade, framePass, hash, TAU, tone, UP, Wakes, warmUp } from "./light-skill-kit";
import { buildNoise, Flares, NOISE, type RefractPass, ShockFront, Sparks } from "./sword-guard-v17-kit";

export interface MirrorSkill { active: boolean; ready: boolean; error: string | null; cast(seed?: number): void; update(dt: number): void; clear(): void; prewarm?(r: THREE.WebGLRenderer, s: THREE.Scene, t: THREE.WebGLRenderTarget): unknown }
export interface MirrorHost {
  camera: THREE.PerspectiveCamera; body: THREE.Object3D;
  caster(out: THREE.Vector3): void; act(progress: number): void; release(): void; glow(rgb: number, k: number): void;
  dim(k: number): void; mountPass(pass: RefractPass): void; jolt(px: number, s: number): void;
  sound?(id: string, at?: { x: number; z: number }, opts?: { gain?: number; rate?: number }): void;
  /** The hero's own cast, for the film. */
  play(name: string, seed: number): void;
}
/** Makes the same skill again on a host that stands `off` away from the hero. */
export type MirrorMake = (off: THREE.Vector3, i: number) => MirrorSkill;

export const SELVES = 3;
const GATHER = 1.30, GO = 1.40, FLY = .42, ARRIVE = GO + FLY, LIFE = 12, HOME = .62, GHOSTS = 3, BEATS = [.30, .58, .84] as const;
/** Where they stand: left, right, and ahead of him. */
const SPOTS = MIRROR.effect.selves.map(self => [self.xMm / 1000, self.zMm / 1000] as const);
/** They answer one after the other, near before far. */
const DELAY = [.12, .22, .32] as const;
const FLIGHT = 4, COIL = 2, WIND = 5, BANDS = SELVES * (FLIGHT + COIL + 1) + WIND, STEPS = 22, KEEP = 48;

/** Copies of the hero's skinned mesh: the selves follow his bones a few frames late, the ghosts keep one moment. */
class Bodies {
  readonly group = new THREE.Group();
  private from: THREE.SkinnedMesh[] = [];
  private readonly sets: THREE.SkinnedMesh[][] = [];
  private readonly mats: THREE.ShaderMaterial[] = [];
  private readonly past: { bones: Float32Array[]; world: THREE.Matrix4[]; x: number; z: number }[] = [];
  private at = -1;
  private readonly m = new THREE.Matrix4();
  constructor(parent: THREE.Object3D, private readonly body: THREE.Object3D, private readonly n: number, ramp: THREE.Vector3[], grain: { value: THREE.Texture }, time: { value: number }) {
    parent.add(this.group); this.group.name = "mirror-bodies";
    for (let i = 0; i < n; i++) this.mats.push(new THREE.ShaderMaterial({ transparent: true, depthWrite: i < SELVES, side: THREE.FrontSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uRamp: { value: ramp }, uNoise: grain, uTime: time, uMap: { value: null }, uGain: { value: 0 }, uFray: { value: 0 }, uForm: { value: 1 }, uSolid: { value: 0 }, uPulse: { value: 0 }, uSeed: { value: i * .37 } },
      vertexShader: /* glsl */`
        #include <common>
        #include <skinning_pars_vertex>
        uniform float uFray, uSeed; varying vec3 vN, vV, vW; varying vec2 vUv;
        void main() {
          #include <beginnormal_vertex>
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          vec4 w = modelMatrix * vec4(transformed, 1.); float up = uFray * uFray;
          w.y += up * (.35 + .5 * fract(sin(dot(floor(w.xz * 9.), vec2(12.9, 78.2)) + uSeed) * 437.5)); w.xyz += normalize(mat3(modelMatrix) * objectNormal) * (.02 + .10 * uFray);
          vW = w.xyz; vUv = uv; vec4 v = viewMatrix * w; vV = -v.xyz; vN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * objectNormal); gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uRamp[5]; uniform sampler2D uNoise, uMap; uniform float uGain, uFray, uForm, uSolid, uPulse, uSeed, uTime; varying vec3 vN, vV, vW; varying vec2 vUv;
        void main() {
          vec3 N = normalize(vN); float rim = pow(1. - abs(dot(N, normalize(vV))), 1.6);
          float n = texture2D(uNoise, vec2(vW.x * .35 + vW.z * .2 + uSeed, vW.y * .30 - uTime * .55)).g, m = texture2D(uNoise, vec2(vW.x * .9 + uSeed, vW.y * .8 - uTime * .3)).r;
          float cut = smoothstep(uFray * 1.15 - .12, uFray * 1.15 + .05, m * .75 + .25 * n);
          // He fills with light from the feet up, a bright hem running ahead.
          float h = vW.y / 2.3 + .16 * (m - .5), full = 1. - smoothstep(uForm * 1.25 - .10, uForm * 1.25, h), hem = full * smoothstep(uForm * 1.25 - .28, uForm * 1.25 - .06, h) * step(uForm, .995);
          vec3 light = mix(uRamp[1], uRamp[2], .25 + .75 * rim) * (.12 + .55 * n + .5 * rim) + uRamp[3] * rim * rim * (.60 + .8 * n);
          // A self is him in jade: his own robe and face, read through the light.
          vec3 paint = texture2D(uMap, vUv).rgb; float grey = dot(paint, vec3(.3, .55, .15)), lit = .45 + .55 * max(0., dot(N, normalize(vec3(-.3, .8, .5))));
          vec3 robe = mix(uRamp[1] * .55, uRamp[2] * .95, smoothstep(.02, .62, grey)) * lit + paint * .16 * lit;
          float a = uSolid * cut * full; vec3 c = light * mix(1., .72, uSolid) * (1. + 1.1 * uPulse) + uRamp[3] * (hem * 1.1 + .22 * uPulse * n);
          gl_FragColor = vec4((c * full * cut + robe * a) * uGain, a * min(1., uGain * 1.2));
        }` }));
  }
  private build() {
    this.body.traverse(o => { if (o instanceof THREE.SkinnedMesh && o.visible) this.from.push(o); });
    if (!this.from.length) return;
    // Its first draw swaps the bone array for a padded one: do that now, so the kept poses have the final size.
    for (const src of this.from) if (!src.skeleton.boneTexture) src.skeleton.computeBoneTexture();
    const map = this.from.map(s => (Array.isArray(s.material) ? s.material[0] : s.material) as THREE.MeshStandardMaterial).find(m => m?.map)?.map ?? null;
    for (let i = 0; i < this.n; i++) {
      this.mats[i]!.uniforms.uMap!.value = map;
      this.sets.push(this.from.map(src => {
        const mesh = new THREE.SkinnedMesh(src.geometry, this.mats[i]!), bones = new THREE.Skeleton(src.skeleton.bones, src.skeleton.boneInverses);
        bones.computeBoneTexture(); bones.update = () => {};
        mesh.skeleton = bones; mesh.bindMatrix.copy(src.bindMatrix); mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false; mesh.updateMatrixWorld = () => {};
        // Three still asks for a local sort centre with frustum culling disabled.
        // The copies use this same body and move by matrixWorld. Reuse its bound
        // instead of CPU-skinning every vertex of each ghost on first appearance.
        if (!src.boundingSphere && !src.geometry.boundingSphere) src.geometry.computeBoundingSphere();
        mesh.boundingSphere = (src.boundingSphere ?? src.geometry.boundingSphere)!.clone();
        mesh.frustumCulled = false; mesh.renderOrder = i < SELVES ? 5 : 7; mesh.visible = false; this.group.add(mesh); return mesh;
      }));
    }
    for (let k = 0; k < KEEP; k++) this.past.push({ bones: this.from.map(s => new Float32Array(s.skeleton.boneMatrices!.length)), world: this.from.map(() => new THREE.Matrix4()), x: 0, z: 0 });
  }
  get ready() { if (!this.sets.length) this.build(); return this.sets.length > 0; }
  /** Remember the pose drawn last. */
  remember(x: number, z: number) {
    if (!this.ready) return;
    const first = this.at < 0, one = this.past[this.at = (this.at + 1) % KEEP]!;
    this.from.forEach((s, j) => { s.skeleton.update(); one.bones[j]!.set(s.skeleton.boneMatrices!); one.world[j]!.copy(s.matrixWorld); }); one.x = x; one.z = z;
    if (first) for (const p of this.past) if (p !== one) { one.bones.forEach((b, j) => p.bones[j]!.set(b)); one.world.forEach((w, j) => p.world[j]!.copy(w)); p.x = x; p.z = z; }
  }
  forget() { this.at = -1; }
  /** Body i stands at (x, y, z) in the pose of `late` frames ago. */
  pose(i: number, late: number, x: number, y: number, z: number) {
    if (this.at < 0 || !this.ready) return;
    const p = this.past[(this.at - Math.min(KEEP - 1, late) + KEEP) % KEEP]!;
    this.sets[i]!.forEach((mesh, j) => {
      mesh.skeleton.boneMatrices!.set(p.bones[j]!); mesh.skeleton.boneTexture!.needsUpdate = true;
      mesh.bindMatrixInverse.copy(p.world[j]!).invert(); mesh.matrixWorld.copy(p.world[j]!).premultiply(this.m.makeTranslation(x - p.x, y, z - p.z));
    });
  }
  set(i: number, o: { gain: number; fray?: number; form?: number; solid?: number; pulse?: number }) {
    const u = this.mats[i]!.uniforms; u.uGain!.value = o.gain; u.uFray!.value = o.fray ?? 0; u.uForm!.value = o.form ?? 1; u.uSolid!.value = o.solid ?? 0; u.uPulse!.value = o.pulse ?? 0;
    for (const mesh of this.sets[i] ?? []) mesh.visible = o.gain > .004 && (o.fray ?? 0) < 1;
  }
  hide() { for (const s of this.sets) for (const m of s) m.visible = false; }
}

export class MirrorSelves {
  readonly group = new THREE.Group();
  private readonly tone = tone([[.004, .020, .020], [.02, .17, .20], [.13, .62, .60], [1.10, 1.75, 1.62], [4.0, 4.6, 4.2]],
    [[.01, .015, .015], [.07, .10, .10], [.26, .34, .33], [.75, .85, .82], [1.4, 1.5, 1.48]], [.70, 1, .90], { value: NOISE.value ?? buildNoise() });
  private readonly frame: ReturnType<typeof framePass>;
  private readonly bands: Wakes;
  private readonly bodies: Bodies;
  private readonly flares: Flares;
  private readonly motes: Sparks;
  private readonly rings: ShockFront[];
  private readonly gust: ShockFront;
  private readonly from = new THREE.Vector3();
  private readonly off = SPOTS.map(([x, z]) => new THREE.Vector3(x, 0, z));
  private readonly at = SPOTS.map(() => new THREE.Vector3());
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly pts = Array.from({ length: 3 }, () => new THREE.Vector3());
  private readonly copies = new Map<string, MirrorSkill[]>();
  private queue: { at: number; i: number; name: string; seed: number }[] = [];
  private readonly called = [-9, -9, -9];
  private plan: { at: number; name: string }[] = [];
  private leave = Infinity; private seed = 0; private serial = 0; private taken = 0;
  active = false; clock = 0;
  /** Game: set by the rules' `mirror-close` (sim/mirror.ts); the lab's own clock otherwise. */
  told = false;
  readonly audit = { echoes: [] as { t: number; i: number; name: string }[] };

  constructor(parent: THREE.Object3D, private readonly host: MirrorHost, makes: Record<string, MirrorMake>, private readonly show: readonly string[], private readonly reduced: boolean) {
    const g = this.group, T = this.tone; g.name = "mirror-selves"; g.visible = false; parent.add(g);
    this.frame = framePass(host.camera, T); host.mountPass(this.frame.pass); this.frame.pass.material.uniforms.uCap!.value = 5; const warp = this.frame.pass.scene;
    this.bands = new Wakes(g, T, BANDS, STEPS); this.bodies = new Bodies(g, host.body, SELVES * (1 + GHOSTS), T.ramp, T.grain, T.time);
    this.flares = new Flares(g); this.motes = new Sparks(g); this.rings = SPOTS.map(() => new ShockFront(g, warp)); this.gust = new ShockFront(g, warp);
    bindTone(T, [g, warp]);
    for (const [name, make] of Object.entries(makes)) this.copies.set(name, this.off.map((o, i) => make(o, i)));
  }
  /** The selves' own light: the skill's colours leaning to jade, a little lower, so his cast stays the brightest and four bursts read as four. */
  private jade(s: MirrorSkill) {
    const tree = (s as unknown as { group?: THREE.Group }).group, seen = new Map<unknown, THREE.Vector3[]>(), lean = this.tone.ramp;
    tree?.traverse(o => {
      const u = o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial ? o.material.uniforms.uRamp : null; if (!u) return;
      const own = u.value as THREE.Vector3[]; if (!seen.has(own)) seen.set(own, own.map((c, i) => c.clone().lerp(lean[i] ?? c, [.8, .8, .72, .55, .35][i] ?? .5).multiplyScalar(i > 2 ? .55 : .85)));
      (o as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>).material.uniforms.uRamp = { value: seen.get(own)! };
    });
  }
  private all(f: (s: MirrorSkill) => void) { for (const set of this.copies.values()) set.forEach(f); }
  get ready() { let ok = this.bodies.ready; this.all(s => { ok &&= s.ready; }); return ok; }
  get error() { let e: string | null = null; this.all(s => { e ??= s.error; }); return e; }
  /** The selves answer from the moment they stand until they are called home. */
  get standing() { return this.active && this.clock >= ARRIVE && this.clock < this.leave; }

  /** Prime every bone texture with the hero's pose for the loading draw, including the hidden ghosts. */
  prepareBodies() {
    if (!this.bodies.ready) return;
    this.bodies.remember(0, 0);
    for (let i = 0; i < SELVES * (1 + GHOSTS); i++) this.bodies.pose(i, 0, 0, 0, 0);
    this.bodies.forget();
  }
  async prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) {
    this.prepareBodies();
    warmUp(this.group, this.frame.pass, renderer, scene, this.host.camera, scratch); this.bodies.hide(); this.bodies.forget();
    for (const set of this.copies.values()) for (const s of set) { this.jade(s); await s.prewarm?.(renderer, scene, scratch); }
  }
  clear() {
    this.active = this.group.visible = this.frame.pass.enabled = false; this.frame.still(); this.host.dim(1); this.host.glow(0xffffff, 0); this.motes.clear(); this.bodies.hide(); this.bodies.forget();
    this.all(s => s.clear()); this.queue = []; this.called.fill(-9); this.clock = 0; this.leave = Infinity; this.taken = 0;
  }

  cast(seed = ++this.serial) {
    this.clear(); this.seed = seed; this.audit.echoes.length = 0; this.host.caster(this.from);
    this.plan = this.show.map((name, i) => ({ name, at: ARRIVE + .55 + 5.1 * i }));
    const { from } = this, n = (k: number) => this.reduced ? k >> 1 : k;
    for (let j = 0; j < n(420); j++) { const k = seed * 31 + j * 1.7, w = TAU * hash(k), r = 1.6 + 4.4 * hash(k + 1), life = .34 + .30 * hash(k + 2), birth = (GATHER - life) * hash(k + 3) ** .8, y = .1 + 1.9 * hash(k + 4); this.motes.emit(birth, from.x + r * Math.cos(w), .1 + .3 * hash(k + 6), from.z + r * Math.sin(w), -r * Math.cos(w) / life * .92, y / life, -r * Math.sin(w) / life * .92, life, .018 + .024 * hash(k + 5), .01, 0, .62 + .36 * hash(k + 7), .6, .6); }
    this.off.forEach((o, i) => {
      const len = o.length(), dx = o.x / len, dz = o.z / len;
      for (let j = 0; j < n(230); j++) { const k = seed * 47 + i * 911 + j * 1.3, u = hash(k), side = (hash(k + 1) - .5) * 1.4; this.motes.emit(GO + FLY * u * .95, from.x + o.x * u - dz * side, .2 + 1.9 * hash(k + 2), from.z + o.z * u + dx * side, dx * 3.4 * hash(k + 3), .5 + 1.4 * hash(k + 4), dz * 3.4 * hash(k + 3), .5 + 1.0 * hash(k + 5), .016 + .030 * hash(k + 6) ** 2, 1.8, -.7, .56 + .42 * hash(k + 7), 1.3, .3); }
      for (let j = 0; j < n(90); j++) { const k = seed * 59 + i * 733 + j, w = TAU * hash(k), v = 2 + 6 * hash(k + 2) ** 1.3; this.motes.emit(ARRIVE - .02 + .03 * hash(k + 5), from.x + o.x, .15 + .8 * hash(k + 1), from.z + o.z, v * Math.cos(w), 1 + 4 * hash(k + 1), v * Math.sin(w), .35 + .6 * hash(k + 3), .018 + .030 * hash(k + 4), 3, 3, .7 + .28 * hash(k + 6), 1.2, .5); }
    });
    this.active = this.group.visible = true; const h = this.host; h.sound?.("ult-preverb-swell", from, { gain: .55, rate: 1.25 }); h.sound?.("fs-hum", from, { gain: .45, rate: 1.3 }); this.update(0);
  }

  /** Game: the hero cast something; self `i` answers `delays[i]` seconds later (its picture is the skill's own view). */
  call(delays: readonly number[]) { if (!this.standing) return; delays.forEach((d, i) => { this.queue.push({ at: this.clock + d, i, name: "", seed: 0 }); }); }
  home() { if (this.active && this.leave === Infinity) this.leave = Math.max(this.clock, ARRIVE + .1); }

  /** The hero cast `name`: the selves follow, one after the other. */
  echo(name: string, seed: number) {
    if (!this.standing || !this.copies.has(name)) return;
    for (let i = 0; i < SELVES; i++) this.queue.push({ at: this.clock + DELAY[i]!, i, name, seed: seed + 17 * (i + 1) });
  }

  update(dt: number) {
    if (!this.active) return;
    const was = this.clock, next = was + dt, r60 = Math.round(next * 60) / 60, t = this.clock = Math.abs(next - r60) < 1e-9 ? r60 : next, passed = (s: number) => was < s && t >= s;
    const { from, a, b, flares, frame, host: h, pts, seed } = this, gain = this.reduced ? .6 : 1;
    this.all(s => s.update(dt));
    for (const p of this.plan) if (passed(p.at)) { h.play(p.name, seed); this.echo(p.name, seed); }
    this.queue = this.queue.filter(q => { if (t < q.at) return true; this.copies.get(q.name)?.[q.i]?.cast(q.seed); this.called[q.i] = t; this.audit.echoes.push({ t, i: q.i, name: q.name }); return false; });
    if (t > ARRIVE && this.leave === Infinity && !this.told) {
      // In the film they go home as the last skill's embers die; in play after LIFE, once nothing they cast is still running.
      const last = this.plan.at(-1); let busy = this.queue.length > 0; this.all(s => { busy ||= s.active; });
      if (last ? t >= last.at + (last.name === "cmd" ? 5 : 7.25) : !busy && t >= ARRIVE + LIFE) this.leave = t;
    }
    if (t >= this.leave + 2.1) { this.clear(); return; }
    h.caster(from); if (dt > 0) this.bodies.remember(from.x, from.z);

    this.tone.time.value = t; frame.pass.enabled = t < ARRIVE + 1.2 || t > this.leave; frame.still(); flares.begin(); for (const o of [this.gust, ...this.rings]) o.hide();
    const g = clamp(t / GATHER), hush = fade(t, GATHER, GO - GATHER), swell = BEATS.reduce((s, x) => s + beat(t, x * GATHER, .085), 0), u = clamp((t - GO) / FLY), run = t < GO ? 0 : 1 - (1 - u) ** 2.4, age = t - ARRIVE, gone = t - this.leave, back = gone > 0 ? ease(gone / HOME) : 0;
    const eye = h.camera.position;
    if (t < GATHER) h.act(g);
    if (passed(GO)) { h.release(); h.jolt(7, .2); for (const [i, o] of this.off.entries()) h.sound?.("fs-whoosh-" + (i + 1), o, { gain: .6, rate: 1.15 + .12 * i }); h.sound?.("fs-flyby-2", from, { gain: .5, rate: 1.2 }); }
    for (const x of BEATS) if (passed(x * GATHER)) h.sound?.("twin-glint-shimmer", from, { gain: .16 + .22 * x, rate: 1 + .3 * x });
    if (passed(ARRIVE)) h.sound?.("twin-glint-shimmer", from, { gain: .5 });
    if (passed(this.leave)) h.sound?.("fs-whoosh-1", from, { gain: .5, rate: .8 });
    if (passed(this.leave + HOME)) { h.sound?.("twin-glint-shimmer", from, { gain: .5, rate: .85 }); h.jolt(4, .14); }
    h.glow(0xbff5e4, t < GO ? .2 + .5 * ease(g) + .5 * swell : age < .8 ? 1.2 * fade(t, GO + .05, .8) : gone > 0 ? 1.1 * ease((gone - .3) / .3) * fade(gone, HOME, .8) : 0);
    this.off.forEach((o, i) => this.at[i]!.copy(from).addScaledVector(o, t < GO ? .055 * g * (1 + .5 * swell) * hush : run * (1 - back)));

    // The selves: first a tremor in his own outline, then loose from him, then standing.
    for (let i = 0; i < SELVES; i++) {
      const p = this.at[i]!, o = this.off[i]!, y = age > 0 && gone <= 0 ? .05 + .05 * Math.sin(t * 1.7 + i * 2.1) : .05, pulse = Math.exp(-(((t - this.called[i]! - .1) / .22) ** 2));
      this.bodies.pose(i, t < GO ? 2 + 3 * i : Math.round(60 * DELAY[i]!), p.x, y, p.z);
      if (t < GO) this.bodies.set(i, { gain: (.10 + .34 * swell) * ease(g * 2) * gain });
      else if (gone <= 0) this.bodies.set(i, { gain: gain * (1.25 + .08 * Math.sin(t * 2.3 + i)), solid: .85 * ease((age + .12) / .35), pulse });
      else this.bodies.set(i, { gain: gain * fade(gone, .30, .32), solid: .85 * fade(gone, 0, .25), fray: clamp(gone / .9) });
      // Ghosts left along the way.
      for (let k = 0; k < GHOSTS; k++) {
        const j = SELVES + i * GHOSTS + k, s = (k + .35) / (GHOSTS + .2), born = GO + FLY * (1 - (1 - s) ** (1 / 2.4)), e = t - born;
        if (t >= GO && !(this.taken & (1 << j))) { this.taken |= 1 << j; this.bodies.pose(j, 0, from.x + o.x * s, .02, from.z + o.z * s); }
        if (e < 1.6) this.bodies.set(j, { gain: e < 0 ? 0 : (.34 + .06 * k) * gain * ease(e / .03) * fade(e, .40 + .08 * k, .60), fray: clamp((e - .20 - .06 * k) / .85) });
      }
    }

    // Silk.
    let n = 0;
    const wound = ease(t / .2) * fade(t, GO, .12);
    for (let i = 0; i < WIND; i++) this.bands.set(n++, j => { const v = j / (STEPS - 1), w = i * TAU / WIND + t * (4 + 5 * g) - v * 4.2, r = (2.0 - 1.35 * ease(g)) * (1 - .35 * v) + .15; return pts[j % 3]!.set(from.x + r * Math.cos(w), Math.max(.08, .1 + 2.3 * g * (1 - v) * (.6 + .11 * i)), from.z + r * Math.sin(w)); }, eye, .17 + .12 * g, (.75 + .45 * swell) * wound * gain, i * 1.7);
    for (let i = 0; i < SELVES; i++) {
      const o = this.off[i]!, p = this.at[i]!, len = o.length(), dx = o.x / len, dz = o.z / len, tail = ease(age / .9), drawn = ease((t - GO) / .06) * fade(age, .15, .95), reach = len * run + .8 * drawn;
      for (let q = 0; q < FLIGHT; q++) {
        const k = hash(seed + i * 9 + q * 3.7), y0 = .3 + 2.0 * (q + .5) / FLIGHT, lane = (hash(seed + i + q * 5.9) - .5) * 2.2;
        if (gone > 0) { // called home: the same silk, drawn back into his chest
          const live = ease(gone / .12) * fade(gone, HOME - .05, .30), far = len * (1 - ease(gone / HOME));
          this.bands.set(n++, j => { const v = j / (STEPS - 1), s = far + (len - far) * v * .55 + .2, w = .55 * Math.sin(v * 5 - t * 9 + q * 1.7) * Math.sin(Math.PI * Math.min(1, v * 1.2)); return pts[j % 3]!.set(from.x + dx * s - dz * (w + lane * .5 * v), 1.1 + (y0 - .7) * v + .2 * w, from.z + dz * s + dx * (w + lane * .5 * v)); }, eye, .20 + .16 * k, .95 * live * gain, q * 2.3 + i);
        } else this.bands.set(n++, j => { const v = j / (STEPS - 1), s = reach * v * (.75 + .3 * k) * (1 - .3 * tail) + .1, open = ease(v * 1.6), w = lane * open + (.02 + .6 * open) * Math.sin(v * 6.5 - t * 11 + q * 2.1); return pts[j % 3]!.set(p.x - dx * s - dz * w, Math.max(.08, 1.05 + (y0 - 1.05) * ease(v * 2.6) + tail * (.8 + 1.6 * k) * v), p.z - dz * s + dx * w); }, eye, .17 + .18 * k, .72 * drawn * gain, q * 2.3 + i * 5);
      }
      const here = ease((age - .1) / .5) * fade(gone, 0, .25), hot = Math.exp(-(((t - this.called[i]! - .12) / .3) ** 2));
      for (let q = 0; q < COIL; q++) this.bands.set(n++, j => { const v = j / (STEPS - 1), w = q * Math.PI + t * (1.5 + .25 * i) - v * 3.6, r = .85 + .25 * Math.sin(v * 3 + t * .9 + i); return pts[j % 3]!.set(p.x + r * Math.cos(w), .18 + 1.75 * (.5 + .5 * Math.sin(t * .8 + q * 2.4 + i - v * 2.1)), p.z + r * Math.sin(w)); }, eye, .18 + .07 * hot, (.62 + .85 * hot) * here * gain, q * 3.1 + i);
      // His word runs to them along the ground.
      const run1 = clamp((t - (this.called[i]! - DELAY[i]!)) / (DELAY[i]! + .06)), bond = this.called[i]! > 0 ? fade(t, this.called[i]!, .34) : 0, due = this.queue.find(x => x.i === i), s1 = due ? clamp(1 - (due.at - t) / DELAY[i]!) : run1, lit = due ? 1 : bond;
      this.bands.set(n++, j => { const v = j / (STEPS - 1), s = len * Math.max(0, s1 - v * .75); return pts[j % 3]!.set(from.x + dx * s - dz * .25 * Math.sin(v * 7 + t * 12), .75 + .35 * Math.sin(Math.PI * s / len), from.z + dz * s + dx * .25 * Math.sin(v * 7 + t * 12)); }, eye, .26, .95 * lit * gain, i * 4.4 + 2);
      if (age > 0) {
        const lift = fade(gone, 0, .3); a.copy(p).setY(.10); flares.add(0, a, 3.2 + .2 * Math.sin(t * 1.9 + i), .24 * ease(age / .4) * lift * gain); if (hot > .02) flares.add(0, b.copy(p).setY(1.2), 2.6, .22 * hot * gain);
        if (gone <= 0 && Math.floor(t * 15) !== Math.floor(was * 15)) { const k = t * 97 + i * 13, w = TAU * hash(k), r = .3 + .7 * hash(k + 1); this.motes.emit(t, p.x + r * Math.cos(w), .1 + 1.2 * hash(k + 2), p.z + r * Math.sin(w), .2 * Math.cos(w), .5 + .6 * hash(k + 3), .2 * Math.sin(w), .9 + .8 * hash(k + 4), .016 + .02 * hash(k + 5), .6, -.2, .6 + .3 * hash(k + 6), .8, .1); }
      }
      if (age >= 0 && age < .6) { const v = age / .6; this.rings[i]!.set(b.copy(p).setY(.06), UP, { r: .4 + 2.3 * (1 - (1 - v) ** 2.4), l: .7 * (1 - .5 * v), bow: .7, tear: .1 + .85 * ease(v), gain: .85 * gain * fade(v, .15, .8), heat: .58, shell: 2.4, bend: this.reduced ? 0 : .002, seed: seed + i * 2.3, wild: 2.6 }); }
    }
    this.bands.show(true, .9);

    const chest = 1.05;
    if (t < GO) {
      a.copy(from).setY(.12); flares.add(0, a, 1.8 + 2.0 * g, (.24 * g + .20 * swell) * hush * gain); frame.lamp(0, b.copy(from).setY(.9), b, 2.6 + 1.8 * g, (2.0 * g + 1.6 * swell) * hush * gain);
      for (const x of BEATS) { const v = (t - x * GATHER) / .30; if (v > -.4 && v < 1) this.gust.set(b.copy(from).setY(.06), UP, { r: 3.4 - 2.6 * ease((v + .4) / 1.4), l: .5, bow: .7, tear: .3, gain: .55 * Math.sin(Math.PI * (v + .4) / 1.4) * gain, heat: .5, shell: 2.4, bend: 0, seed: seed + x, wild: 2.4 }); }
    } else if (t < GO + .8) {
      const e = t - GO, hot = fade(e, .01, .15), v = clamp(e / .5); a.copy(from).setY(chest);
      this.gust.set(b.copy(from).setY(.06), UP, { r: .5 + 3.8 * (1 - (1 - v) ** 2.6), l: 1.0, bow: .8, tear: ease((e - .04) / .42), gain: .95 * gain * fade(e, .10, .34), heat: .62, shell: 2.6, bend: this.reduced ? 0 : .004, seed: seed + 9, wild: 2.6 });
      flares.add(1, a, 1.6 + 1.2 * hot, .9 * hot * gain, 1, seed); flares.add(2, a, 15, .8 * hot * gain, .016); flares.add(0, a, 3.0, .22 * fade(e, .02, .4) * gain); frame.lamp(1, a, a, 3.6, 5 * fade(e, .02, .5) * gain);
    }
    if (gone > 0) {
      const e = gone - HOME; a.copy(from).setY(chest); flares.add(0, a, 2.4, .30 * ease(gone / HOME) * fade(e, .05, .5) * gain); frame.lamp(1, a, a, 3.2, 3.6 * ease(gone / HOME) * fade(e, .02, .5) * gain);
      if (e >= 0 && e < .6) { const v = e / .6; flares.add(1, a, 2.0, .6 * fade(e, .01, .14) * gain, 1, seed + 2); this.gust.set(b.copy(from).setY(.06), UP, { r: .4 + 2.6 * (1 - (1 - v) ** 2.4), l: .8, bow: .8, tear: ease(v), gain: .8 * gain * fade(v, .15, .8), heat: .58, shell: 2.4, bend: 0, seed: seed + 5, wild: 2.6 }); }
    }
    const shade = t < ARRIVE + 1 ? 1 - .46 * ease(t / .4) * fade(age, .1, .8) : gone > 0 ? 1 - .22 * Math.sin(Math.PI * clamp(gone / 1.2)) : null;
    if (shade !== null) h.dim(shade);
    this.motes.flush(); flares.end();
  }
}
