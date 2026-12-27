// Source: games/.wt-ic-lab-all/src/lab/shadow-legion.ts sha256 36cddca9f416 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** Shadow Legion (Vạn Ảnh Trảm), lab only: ?step=legion, key 4 (Claude, 23/12/2026). Built on the shades of light the owner likes in the
 * light step. Fourteen of them slip out of the hero while he gathers, stand in a fan behind him, then go through the herd three times, each
 * leap shorter and quicker than the last. What they cut does not burst: the cuts hang in the air, thick and lit. The shades are gone, half a
 * second of nothing, he closes his hand, and every cut in the court goes off at once. */
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { TargetField } from "../targets";
import { beat, bindTone, type CardKey, clamp, ease, fade, framePass, groundCards, hash, TAU, tone, UP, Wakes, warmUp, type Tone } from "./light-skill-kit";
import type { StarInst } from "./star-ult-cards";
import { buildNoise, Flares, NOISE, type RefractPass, ShockFront, Sparks, Spikes } from "./sword-guard-v17-kit";

export interface LegionHost {
  camera: THREE.PerspectiveCamera; targets: TargetField;
  /** The hero's model and one of his clips, to draw the shades from. */
  body(): { model: THREE.Object3D; root: THREE.Object3D; clip(name: string): { clip: THREE.AnimationClip; at: number } | null };
  caster(out: THREE.Vector3): void; act(slot: "k5" | "guard", progress: number): void; release(slot: "k5" | "guard"): void; glow(rgb: number, k: number): void;
  blow(i: number, dx: number, dz: number, power: number): boolean; launch(i: number, dx: number, dz: number): void;
  dim(k: number): void; mountPass(pass: RefractPass): void; jolt(tier: 0 | 1 | 2): void; light(at: THREE.Vector3, gain: number): void; upload?(t: THREE.Texture): void;
  sound?(id: string, at?: { x: number; z: number } | null, opts?: { gain?: number; rate?: number }): void;
}
const N = 14, LEAPS = 3, CUTS = N * LEAPS, GATHER = 1.55, GO = 1.66, SPREAD = .26, RUN = [.32, .22, .16] as const, REST = [.10, .06] as const, BEATS = [.30, .58, .84] as const;
const LAST = GO + SPREAD + RUN[0] + REST[0] + RUN[1] + REST[1] + RUN[2], SNAP = LAST + .62, END = SNAP + 3.1, THROUGH = .70;
const POSES = ["stand", "ready", "cutA", "cutB"] as const;
type Pose = typeof POSES[number];

/** The hero baked in a few poses, drawn as many times as wanted: one draw per pose. */
class Shades {
  readonly group = new THREE.Group();
  readonly mats: THREE.ShaderMaterial;
  private readonly pools = new Map<Pose, { mesh: THREE.Mesh; g: THREE.InstancedBufferGeometry; a: THREE.InstancedBufferAttribute; b: THREE.InstancedBufferAttribute; n: number }>();
  triangles = 0;
  constructor(parent: THREE.Object3D, t: Tone, private readonly cap: number) {
    parent.add(this.group); this.group.name = "legion-shades";
    this.mats = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, uniforms: { uRamp: { value: t.ramp }, uNoise: t.grain, uTime: t.time },
      vertexShader: /* glsl */`
        attribute vec4 iA, iB; varying vec3 vN, vV, vW; varying vec3 vK; // place and yaw; gain, fray, lean, seed
        void main() {
          float c = cos(iA.w), s = sin(iA.w), up = iB.y * iB.y; vec3 p = position, n = normal;
          p.z += p.y * p.y * iB.z * .22; p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); n = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x);
          vec3 w = p + iA.xyz; w.y += up * (.35 + .5 * fract(sin(dot(floor(w.xz * 9.), vec2(12.9, 78.2)) + iB.w) * 437.5)); w += n * (.02 + .10 * iB.y);
          vW = w; vK = vec3(iB.x, iB.y, iB.w); vec4 v = viewMatrix * vec4(w, 1.); vV = -v.xyz; vN = mat3(viewMatrix) * n; gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uRamp[5]; uniform sampler2D uNoise; uniform float uTime; varying vec3 vN, vV, vW; varying vec3 vK;
        void main() {
          float rim = pow(1. - abs(dot(normalize(vN), normalize(vV))), 1.6), n = texture2D(uNoise, vec2(vW.x * .35 + vW.z * .2 + vK.z, vW.y * .30 - uTime * .55)).g, m = texture2D(uNoise, vec2(vW.x * .9 + vK.z, vW.y * .8 - uTime * .3)).r;
          float cut = smoothstep(vK.y * 1.15 - .12, vK.y * 1.15 + .05, m * .75 + .25 * n);
          vec3 c = mix(uRamp[1], uRamp[2], .25 + .75 * rim) * (.12 + .55 * n + .5 * rim) + uRamp[3] * rim * rim * (.60 + .8 * n);
          gl_FragColor = vec4(c * cut * vK.x, 1.);
        }` });
  }
  bake(src: ReturnType<LegionHost["body"]>) {
    const from: Record<Pose, [string, number]> = { stand: ["idle", 0], ready: ["attack", -.16], cutA: ["attack", .05], cutB: ["skill2", .04] };
    const copy = clone(src.model), mixer = new THREE.AnimationMixer(copy), holder = new THREE.Group(); holder.scale.copy(src.root.scale); holder.add(copy);
    const v = new THREE.Vector3(), w = new THREE.Vector3(), nrm = new THREE.Vector3();
    for (const pose of POSES) {
      const [name, dt] = from[pose], c = src.clip(name) ?? src.clip("attack"); if (!c) continue;
      mixer.stopAllAction(); const act = mixer.clipAction(c.clip); act.reset().play(); mixer.setTime(Math.max(0, Math.min(c.clip.duration - .02, c.at + dt))); holder.updateMatrixWorld(true);
      const pos: number[] = [], nor: number[] = [], index: number[] = [];
      copy.traverse(o => {
        if (!(o instanceof THREE.SkinnedMesh) || !o.visible) return;
        o.skeleton.update(); const base = pos.length / 3, P = o.geometry.getAttribute("position"), M = o.geometry.getAttribute("normal"), I = o.geometry.index!;
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i); w.fromBufferAttribute(M, i).multiplyScalar(.01).add(v); o.applyBoneTransform(i, v); o.applyBoneTransform(i, w); v.applyMatrix4(o.matrixWorld); w.applyMatrix4(o.matrixWorld);
          nrm.subVectors(w, v).normalize(); pos.push(v.x, v.y, v.z); nor.push(nrm.x, nrm.y, nrm.z);
        }
        for (let i = 0; i < I.count; i++) index.push(base + I.getX(i));
      });
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(index); this.triangles = index.length / 3;
      const a = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4).setUsage(THREE.DynamicDrawUsage), b = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("iA", a); g.setAttribute("iB", b); g.instanceCount = 0;
      const mesh = new THREE.Mesh(g, this.mats); mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.visible = false; this.group.add(mesh); this.pools.set(pose, { mesh, g, a, b, n: 0 });
    }
  }
  begin() { for (const p of this.pools.values()) p.n = 0; }
  add(pose: Pose, at: THREE.Vector3, yaw: number, gain: number, fray: number, lean: number, seed: number) {
    const p = this.pools.get(pose); if (!p || gain < .004 || fray >= 1 || p.n >= this.cap) return;
    p.a.setXYZW(p.n, at.x, at.y, at.z, yaw); p.b.setXYZW(p.n++, gain, fray, lean, seed);
  }
  end() { for (const p of this.pools.values()) { p.g.instanceCount = p.n; p.mesh.visible = p.n > 0; if (p.n) p.a.needsUpdate = p.b.needsUpdate = true; } }
}

/** Every cut of the cast in one draw. A cut is a solid crescent with a ridge: it is drawn along by the hand in a few frames, hangs with light
 * running in it, tightens, then splits and drives outwards as it burns away. */
class Cuts {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly g = new THREE.InstancedBufferGeometry();
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(CUTS * 4), 4); // place, size
  private readonly turn = new THREE.InstancedBufferAttribute(new Float32Array(CUTS * 4), 4);
  private readonly when = new THREE.InstancedBufferAttribute(new Float32Array(CUTS * 4), 4); // birth, burst, seed, hand
  constructor(parent: THREE.Object3D, t: Tone) {
    const A = 56, B = 10, v: number[] = [], index: number[] = [];
    for (let side = 0; side < 2; side++) for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) {
      const base = side * (A + 1) * (B + 1); v.push(a / A, b / B, side ? -1 : 1);
      if (a < A && b < B) { const i = base + b * (A + 1) + a; index.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); }
    }
    this.g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); this.g.setIndex(index); this.g.setAttribute("iAt", this.at); this.g.setAttribute("iTurn", this.turn); this.g.setAttribute("iWhen", this.when);
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
      uniforms: { uRamp: { value: t.ramp }, uNoise: t.grain, uTime: t.time, uGain: { value: 1 } },
      vertexShader: /* glsl */`
        attribute vec4 iAt, iTurn, iWhen; uniform float uTime; uniform sampler2D uNoise; varying vec4 vK; varying vec3 vT; varying float vFace; // along, across, side, seed; age, to burst, since burst
        vec3 spin(vec4 q, vec3 p) { return p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
        void main() {
          float age = uTime - iWhen.x, left = iWhen.y - uTime, boom = max(0., -left), u = position.x, v = position.y, w = (u - .5) * 2.5 * iWhen.w, belly = pow(max(0., sin(3.14159 * u)), .72);
          float tight = smoothstep(.16, .0, left) * step(0., left), open = 1. - exp(-boom * 7.), n = texture2D(uNoise, vec2(u * .7 + iWhen.z, iWhen.z * 3. + boom * .6)).r - .5;
          float wide = belly * (.86 - .40 * tight + 1.35 * open), r = 1. + .10 * age * step(0., left) * .4 - .10 * tight - v * wide + open * (.75 + 1.1 * n) * (1. - v * .6);
          vec3 p = vec3(sin(w) * r, position.z * (.16 * belly * sin(3.14159 * pow(v, .62)) * (1. - .6 * tight) + open * belly * (.50 + 1.3 * v) * (.6 + n)), .62 - cos(w) * r);
          vK = vec4(iWhen.w > 0. ? u : 1. - u, v, position.z, iWhen.z); vT = vec3(age, left, boom); vFace = belly;
          gl_Position = age < 0. ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(iAt.xyz + spin(iTurn, p * iAt.w), 1.);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uRamp[5]; uniform sampler2D uNoise; uniform float uTime, uGain; varying vec4 vK; varying vec3 vT; varying float vFace;
        vec3 heat(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.)); c = mix(c, uRamp[2], clamp(h - 1., 0., 1.)); c = mix(c, uRamp[3], clamp(h - 2., 0., 1.)); return mix(c, uRamp[4], clamp(h - 3., 0., 1.)); }
        void main() {
          float drawn = 1. - smoothstep(vT.x / .085 - .16, vT.x / .085, vK.x), v = vK.y;
          float f = texture2D(uNoise, vec2(vK.x * 1.3 - uTime * .9 + vK.w, v * .34 - uTime * .25 + vK.w * 3.)).g * .6 + texture2D(uNoise, vec2(vK.x * 3.1 - uTime * 1.6, v * .8 + vK.w * 7.)).g * .4;
          float lip = exp(-pow((v - .03) / (.022 + .05 * vFace), 2.)), body = pow(1. - v, .85) * smoothstep(0., .06, v), fresh = exp(-vT.x * 7.), tight = smoothstep(.16, 0., vT.y) * step(0., vT.y), k = vT.z / .78;
          // The inner side is torn, never a clean second edge.
          float torn = smoothstep(v * .92 - .20, v * .92 + .16, f * 1.02 + .12 * vFace), ends = smoothstep(.10, .62, vFace);
          float gone = vT.z > 0. ? smoothstep(k * 1.25 - .16, k * 1.25 + .06, f + .22 * (1. - v)) : 1.;
          float hum = .82 + .18 * sin(uTime * 9. + vK.w * 40.), band = pow(f, 2.) * body;
          vec3 c = heat(.40 + .26 * lip + .48 * band + .22 * fresh + .26 * tight - .34 * k * step(.001, vT.z)) * (lip * .85 + body * (.42 + 2.3 * band) + .6 * fresh * body);
          float gain = vT.z > 0. ? 2.1 * exp(-vT.z * 3.4) : hum * (.62 + .9 * fresh + 1.1 * tight);
          gl_FragColor = vec4(c * drawn * torn * ends * gone * gain * uGain * .55, 1.);
        }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 12; this.mesh.visible = false; this.mesh.name = "legion-cuts"; parent.add(this.mesh);
  }
  put(i: number, at: THREE.Vector3, size: number, q: THREE.Quaternion, birth: number, burst: number, seed: number, hand: number) {
    this.at.setXYZW(i, at.x, at.y, at.z, size); this.turn.setXYZW(i, q.x, q.y, q.z, q.w); this.when.setXYZW(i, birth, burst, seed, hand);
    this.g.instanceCount = CUTS; this.at.needsUpdate = this.turn.needsUpdate = this.when.needsUpdate = true;
  }
}

interface Leap { from: THREE.Vector3; to: THREE.Vector3; start: number; run: number; hit: number; foe: number; cut: THREE.Vector3; dx: number; dz: number }

export class ShadowLegion {
  readonly group = new THREE.Group();
  private readonly tone = tone([[.004, .020, .020], [.02, .17, .20], [.13, .62, .60], [1.10, 1.75, 1.62], [4.0, 4.6, 4.2]],
    [[.01, .015, .015], [.07, .10, .10], [.26, .34, .33], [.75, .85, .82], [1.4, 1.5, 1.48]], [.70, 1, .90], { value: NOISE.value ?? buildNoise() });
  private readonly frame: ReturnType<typeof framePass>;
  private readonly shades: Shades;
  private readonly cuts: Cuts;
  private readonly silk: Wakes;
  private readonly flares: Flares;
  private readonly sparks: Sparks;
  private readonly spikes: Spikes;
  private readonly rings: ShockFront[];
  private cards: Record<CardKey, StarInst> | null = null;
  private readonly from = new THREE.Vector3();
  private readonly mid = new THREE.Vector3();
  private readonly post = Array.from({ length: N }, () => ({ at: new THREE.Vector3(), born: 0 }));
  private leaps: Leap[][] = [];
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();
  private readonly pts = Array.from({ length: 3 }, () => new THREE.Vector3());
  private readonly near = new Int32Array(256);
  private readonly seam = [0, 0, 0];
  private seed = 0; private serial = 0; private queued: number | null = null; private baked = false;
  ready = false; error: string | null = null; active = false; clock = 0;
  readonly audit = { hits: [] as number[][], triangles: 0 };

  constructor(parent: THREE.Object3D, private readonly host: LegionHost, base: string, private readonly reduced: boolean) {
    const g = this.group, T = this.tone; g.name = "shadow-legion"; g.visible = false; parent.add(g);
    this.frame = framePass(host.camera, T); host.mountPass(this.frame.pass); this.frame.pass.material.uniforms.uCap!.value = 5; const warp = this.frame.pass.scene;
    this.shades = new Shades(g, T, 64); this.cuts = new Cuts(g, T); this.silk = new Wakes(g, T, N + 5, 20); this.flares = new Flares(g); this.sparks = new Sparks(g); this.spikes = new Spikes(g);
    this.rings = [0, 1, 2, 3, 4].map(() => new ShockFront(g, warp)); bindTone(T, [g, warp]);
    groundCards(g, base, "legion", [.42, 1.35, 1.20], [1.9, 2.3, 2.1], host.upload).then(c => { this.cards = c; this.ready = true; if (this.queued !== null) this.cast(this.queued); }).catch(e => { this.error = String(e); });
  }
  private bake() { if (this.baked) return; this.shades.bake(this.host.body()); bindTone(this.tone, [this.shades.group]); this.baked = true; this.audit.triangles = this.shades.triangles; }
  prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) {
    this.bake(); this.shades.begin(); for (const p of POSES) this.shades.add(p, this.a.set(0, 0, 0), 0, .1, 0, 0, 0); this.shades.end();
    warmUp(this.group, this.frame.pass, renderer, scene, this.host.camera, scratch); this.shades.begin(); this.shades.end();
  }
  clear() {
    this.queued = null; this.active = this.group.visible = this.frame.pass.enabled = false; this.frame.still(); this.host.dim(1); this.host.glow(0xffffff, 0); this.sparks.clear(); this.cuts.mesh.visible = false; this.clock = 0;
  }

  cast(seed = ++this.serial) {
    this.clear(); if (!this.ready) { this.queued = seed; return; }
    this.bake(); this.seed = seed; this.audit.hits.length = 0; const h = this.host, { from } = this, n = (k: number) => this.reduced ? k >> 1 : k; h.caster(from);
    this.choose(seed);
    // A fan of two ranks behind him, filled from the middle out.
    this.post.forEach((s, i) => {
      const rank = i < 6 ? 0 : 1, m = rank ? 8 : 6, j = rank ? i - 6 : i, slot = (j % 2 ? 1 : -1) * (Math.floor(j / 2) + .5) / (m / 2), w = slot * (rank ? 1.25 : 1.15), r = rank ? 4.9 : 2.9;
      s.at.set(from.x + r * Math.sin(w), 0, from.z + .9 + r * Math.cos(w) * .62); s.born = GATHER * (.16 + .66 * i / (N - 1));
    });
    for (let j = 0; j < n(460); j++) { const k = seed * 31 + j * 1.7, w = TAU * hash(k), r = 2.2 + 7 * hash(k + 1), life = .4 + .3 * hash(k + 2), birth = (GATHER - life) * hash(k + 3) ** .8, y = .1 + 1.6 * hash(k + 4); this.sparks.emit(birth, from.x + r * Math.cos(w), .1 + .3 * hash(k + 6), from.z + r * Math.sin(w), -r * Math.cos(w) / life * .9, y / life, -r * Math.sin(w) / life * .9, life, .018 + .024 * hash(k + 5), .01, 0, .62 + .36 * hash(k + 7), .6, .6); }
    this.leaps.forEach((set, s) => set.forEach((l, k) => {
      for (let j = 0; j < n(12); j++) { const e = seed * 47 + s * 97 + k * 31 + j * 1.3, u = hash(e), side = (hash(e + 1) - .5) * 1.2; this.sparks.emit(l.start + l.run * u, l.from.x + (l.to.x - l.from.x) * u - l.dz * side, .2 + 1.8 * hash(e + 2), l.from.z + (l.to.z - l.from.z) * u + l.dx * side, l.dx * 4 * hash(e + 3), .5 + 1.2 * hash(e + 4), l.dz * 4 * hash(e + 3), .4 + .8 * hash(e + 5), .016 + .028 * hash(e + 6) ** 2, 1.8, -.7, .56 + .42 * hash(e + 7), 1.3, .3); }
      const burst = SNAP + .0045 * Math.hypot(l.cut.x - from.x, l.cut.z - from.z);
      for (let j = 0; j < n(40); j++) { const e = seed * 59 + s * 131 + k * 53 + j, w = TAU * hash(e), up = hash(e + 1), v = 6 + 22 * hash(e + 2) ** 1.4; this.sparks.emit(burst + .03 * hash(e + 5), l.cut.x + 1.2 * Math.cos(w) * hash(e + 6), .5 + 1.1 * up, l.cut.z + 1.2 * Math.sin(w) * hash(e + 6), v * Math.cos(w), 2 + 12 * up * up, v * Math.sin(w), .35 + .75 * hash(e + 3), .024 + .044 * hash(e + 4), 2.6, 8, .72 + .28 * up, 1.1, .6); }
    }));
    for (let j = 0; j < n(420); j++) { const e = seed * 71 + j * 1.9, l = this.leaps[j % N]![j % LEAPS]!, w = TAU * hash(e), r = 2.6 * hash(e + 1); this.sparks.emit(SNAP + .25 + .7 * hash(e + 2), l.cut.x + r * Math.cos(w), .1 + .5 * hash(e + 3), l.cut.z + r * Math.sin(w), .5 * Math.cos(w), .8 + 1.4 * hash(e + 4), .5 * Math.sin(w), 1 + 1.1 * hash(e + 5), .018 + .03 * hash(e + 6), .8, -.3, .55 + .35 * hash(e + 7), 1, .1); }
    this.spikes.plan(); this.leaps.forEach((set, s) => { if (s < 12) for (const k of [0, 2]) { const l = set[k]!, w = TAU * hash(seed + s * 3 + k); this.spikes.add(this.a.set(.4 * Math.cos(w), 1, .4 * Math.sin(w)).normalize(), 4.8 + 4.2 * hash(s + k * 7 + seed), (l.cut.x - this.mid.x) / 1.45, (l.cut.z - this.mid.z) / 1.45, .62 + .4 * hash(s * 5 + k), .03 * hash(s + k)); } });
    this.active = this.group.visible = true; h.sound?.("ult-preverb-swell", from, { gain: .7 }); h.sound?.("fs-hum", from, { gain: .5, rate: 1.1 }); this.update(0);
  }

  /** Who goes where: first the foes that lie furthest from one another, then for each shade the next one within reach. */
  private choose(seed: number) {
    const f = this.host.targets, { from } = this, list: number[] = [], used = new Set<number>();
    for (let i = 0; i < f.size; i++) if (f.alive(i)) { const d = from.z - f.z(i), x = Math.abs(f.x(i) - from.x); if (d > 2.5 && d < 21 && x < 17) list.push(i); }
    const far: { x: number; z: number; foe: number }[] = [];
    const spare = (i: number) => ({ x: from.x + (hash(seed * 3 + i * 1.7) - .5) * 26, z: from.z - 5 - 14 * hash(seed * 5 + i * 2.3), foe: -1 });
    for (let s = 0; s < N; s++) {
      let best = -1, score = 1.8;
      for (const i of list) { if (used.has(i)) continue; let d = s ? Infinity : 30 - Math.hypot(f.x(i) - from.x, f.z(i) - from.z - 8); for (const p of far) d = Math.min(d, Math.hypot(f.x(i) - p.x, f.z(i) - p.z)); if (d > score) { score = d; best = i; } }
      if (best >= 0) used.add(best); far.push(best >= 0 ? { x: f.x(best), z: f.z(best), foe: best } : spare(s));
    }
    // Left ones to the left, so their ways do not all cross in front of him.
    far.sort((p, q) => Math.atan2(p.x - from.x, from.z - p.z) - Math.atan2(q.x - from.x, from.z - q.z));
    const order = Array.from({ length: N }, (_, i) => i).sort((i, j) => this.side(i) - this.side(j)); this.leaps = Array.from({ length: N }, () => []); this.mid.set(0, 0, 0);
    let c = 0;
    order.forEach((s, rank) => {
      let at = far[rank]!, start = GO + SPREAD * hash(seed + s * 2.9); const here = this.b.copy(from).add(this.a.set(Math.sin(this.side(s)) * 3.5, 0, 2.4)).clone();
      for (let k = 0; k < LEAPS; k++) {
        if (k) { // the next foe two to seven metres on, else open ground
          let best = -1, score = -Infinity;
          for (const i of list) { const d = Math.hypot(f.x(i) - at.x, f.z(i) - at.z); if (used.has(i) || d < 2 || d > 7.5) continue; const v = -Math.abs(d - 4.2) + hash(i + seed); if (v > score) { score = v; best = i; } }
          const w = TAU * hash(seed * 7 + s * 5 + k * 3), x = clamp((at.x + 4.4 * Math.cos(w) - from.x + 16) / 32) * 32 - 16 + from.x, z = from.z - 4 - 16 * clamp((from.z - at.z - 4.4 * Math.sin(w) - 4) / 16);
          if (best >= 0) used.add(best); at = best >= 0 ? { x: f.x(best), z: f.z(best), foe: best } : { x, z, foe: -1 };
        }
        const d = Math.max(.01, Math.hypot(at.x - here.x, at.z - here.z)), dx = (at.x - here.x) / d, dz = (at.z - here.z) / d, to = new THREE.Vector3(at.x + dx * 1.5, 0, at.z + dz * 1.5), run = RUN[k]!, hit = start + run * (1 - (1 - d / (d + 1.5)) ** (1 / 2.2));
        const y = 1.15 + .25 * hash(c + seed), l: Leap = { from: here.clone(), to, start, run, hit, foe: at.foe, cut: new THREE.Vector3(at.x, y, at.z), dx, dz }; this.leaps[s]!.push(l); this.mid.add(l.cut);
        // Laid nearly flat to the camera, the open side back along the way he came, each hand's slant its own.
        const hand = (k + s) % 2 ? 1 : -1; this.q.setFromAxisAngle(UP, Math.atan2(-dx, -dz)); this.q2.setFromAxisAngle(this.a.set(0, 0, 1), hand * (.30 + .45 * hash(c * 3 + seed))); this.q.multiply(this.q2); this.q2.setFromAxisAngle(this.a.set(1, 0, 0), .15 + .3 * hash(c * 5 + seed)); this.q.multiply(this.q2);
        this.cuts.put(c, l.cut, (k === 2 ? 2.7 : 2.25) * (.88 + .28 * hash(c * 7 + seed)), this.q, hit - .02, SNAP + .0045 * Math.hypot(at.x - from.x, at.z - from.z), hash(c * 11 + seed), hand); c++;
        here.copy(to); start += run + (REST[k as 0 | 1] ?? 0);
      }
    });
    this.mid.multiplyScalar(1 / CUTS).setY(0);
  }
  private side(i: number) { const rank = i < 6 ? 0 : 1, m = rank ? 8 : 6, j = rank ? i - 6 : i; return (j % 2 ? 1 : -1) * (Math.floor(j / 2) + .5) / (m / 2) * 1.2; }

  update(dt: number) {
    if (!this.active) return;
    const was = this.clock, next = was + dt, r60 = Math.round(next * 60) / 60, t = this.clock = Math.abs(next - r60) < 1e-9 ? r60 : next, passed = (s: number) => was < s && t >= s; if (t >= END) { this.clear(); return; }
    const { from, mid, a, b, p, pts, flares, frame, shades, host: h, seed } = this, gain = this.reduced ? .6 : 1, eye = h.camera.position, f = h.targets, cards = this.cards!;
    this.tone.time.value = t; frame.pass.enabled = true; frame.still(); flares.begin(); shades.begin(); for (const r of this.rings) r.hide(); for (const c of Object.values(cards)) c.begin();
    const g = clamp(t / GATHER), hush = fade(t, GATHER, GO - GATHER), swell = BEATS.reduce((s, x) => s + beat(t, x * GATHER, .09), 0), age = t - SNAP, still = ease((t - LAST) / .25) * fade(t, SNAP - .02, .02);

    if (t < GATHER) h.act("k5", g); if (passed(GO)) { h.release("k5"); h.jolt(0); h.sound?.("fs-whoosh-4", from, { gain: 1, rate: 1.05 }); h.sound?.("fs-flyby-2", from, { gain: .6, rate: 1.2 }); }
    for (const x of BEATS) if (passed(x * GATHER)) { h.sound?.("fs-whoosh-1", from, { gain: .2 + .3 * x, rate: 1.1 + .3 * x }); h.sound?.("twin-glint-shimmer", from, { gain: .14 + .2 * x, rate: 1 + .3 * x }); }
    if (t > LAST + .1 && t < SNAP) h.act("guard", clamp((t - LAST - .1) / (SNAP - LAST - .12))); if (passed(LAST + .08)) h.sound?.("ult-preverb-swell", mid, { gain: .5, rate: 1.7 });
    h.glow(0xbff5e4, t < GO ? .2 + .45 * ease(g) + .5 * swell : t < SNAP ? .2 + .6 * still : 1.2 * fade(age, .05, .7));

    // The shades: out of him one by one, then through the herd.
    let c = 0;
    for (let s = 0; s < N; s++) {
      const post = this.post[s]!, set = this.leaps[s]!, way = this.side(s), first = set[0]!, look = (dx: number, dz: number) => Math.atan2(dx, dz); let shown = false;
      if (t >= post.born && t < first.start) {
        const u = clamp((t - post.born) / .30), k = 1 - (1 - u) ** 2.6, w = t - post.born; p.lerpVectors(from, post.at, k).setY(.04 + .03 * Math.sin(t * 2 + s)); const near = ease((t - first.start + .16) / .16);
        shades.add(near > .3 ? "ready" : "stand", p, look(first.dx, first.dz) * near + Math.PI * (1 - near) * 1 + (1 - near) * -way * .25, (.62 + .5 * swell + .4 * near) * ease(w / .06) * gain, 0, -.3 * near, s * .37);
        if (w < .5) for (let e = 1; e < 3; e++) shades.add("stand", a.lerpVectors(from, post.at, k * (1 - .3 * e)).setY(.03), Math.PI - way * .25, .30 / e * fade(w, .1, .4) * gain, clamp(w / .6), 0, s + e);
        const pull = fade(w, .1, .45); this.silk.set(s, j => { const v = j / 19; return pts[j % 3]!.lerpVectors(p, from, v * (1 - .5 * u)).setY(1.1 + .5 * Math.sin(v * 5 + t * 7 + s) * v); }, eye, .22, .7 * pull * ease(w / .05) * gain, s * 1.9); shown = true;
      }
      for (let k = 0; k < LEAPS; k++, c++) {
        const l = set[k]!, e = t - l.start, u = clamp(e / l.run), run = 1 - (1 - u) ** 2.2, over = t - l.start - l.run, next = set[k + 1], hit = t - l.hit, d = Math.hypot(l.to.x - l.from.x, l.to.z - l.from.z);
        if (passed(l.hit)) {
          if (l.foe >= 0 && f.alive(l.foe)) h.blow(l.foe, l.dx, l.dz, .25);
          if (s % 2 === 0 || k === 2) h.sound?.("fs-flyby-" + (2 + (s + k) % 3), l.cut, { gain: .30 + .08 * k, rate: 1.15 + .16 * k + .05 * (s % 3) });
        }
        if (e < 0) continue;
        if (!next || t < next.start) {
          const slip = next ? 0 : ease(over / .5); p.lerpVectors(l.from, l.to, run).add(a.set(l.dx, 0, l.dz).multiplyScalar(1.2 * slip)).setY(.04 + .35 * Math.sin(Math.PI * u));
          const pose: Pose = t < l.hit - .03 ? "ready" : (k + s) % 2 ? "cutA" : "cutB"; shades.add(pose, p, look(l.dx, l.dz), (1.45 - .3 * u) * gain * (next ? 1 : fade(over, .05, .40)), next ? 0 : clamp(over / .45), .9 * (1 - u), s * .37); shown = true;
          const live = next ? 1 : fade(over, 0, .45), back = Math.min(d * run + .4, 4.6) * (1 - .5 * clamp(over / .3)); this.silk.set(s, j => { const v = j / 19, w = (.05 + .5 * v) * Math.sin(v * 6 - t * 13 + s); return pts[j % 3]!.set(p.x - l.dx * back * v - l.dz * w, 1.1 + .35 * Math.sin(v * 5 + s) * v, p.z - l.dz * back * v + l.dx * w); }, eye, .26, .95 * live * ease(e / .04) * gain, s * 1.9 + k);
        }
        for (let q = 0; q < 2; q++) { const at = .30 + .36 * q, born = l.start + l.run * (1 - (1 - at) ** (1 / 2.2)), w = t - born; if (w >= 0 && w < .55) shades.add("ready", a.lerpVectors(l.from, l.to, at).setY(.04 + .3 * Math.sin(Math.PI * at)), look(l.dx, l.dz), .62 * fade(w, .12, .42) * gain, clamp((w - .06) / .55), .6, s + q * 3.3 + k); }
        if (hit >= 0 && hit < .16) { flares.add(1, l.cut, 1.15, .55 * fade(hit, .02, .13) * gain, 1, c); }
        // The cut's burst.
        const far = Math.hypot(l.cut.x - from.x, l.cut.z - from.z), boom = age - .0045 * far;
        if (boom >= 0) {
          if (was - SNAP - .0045 * far < 0) this.strike(l, seed + c);
          const hot = fade(boom, .02, .16); if (boom < .5) { flares.add(c % 2 ? 1 : 3, l.cut, 3.4 + 1.8 * hash(c), .72 * hot * gain, 1, c); }
          const cool = fade(boom, 1.0, 1.4); this.seam[0] = .56 * ease(boom / .16); this.seam[1] = .1 + .95 * fade(boom, .15, 1.0);
          if (c < 40) { this.q.setFromAxisAngle(UP, Math.atan2(-l.dx, -l.dz) + (hash(c * 3 + seed) - .5) * .9).multiply(FLAT); cards.fault.plane(b.copy(l.cut).setY(.205), this.q, 8.5 + 3 * hash(c + seed), cool, 0, this.seam, .30); cards.scar.plane(b.setY(.04), this.q, 6.4, .8 * cool, 0, soot, .42); }
          for (let j = 0; j < (this.reduced ? 1 : 3); j++) { const k2 = hash(seed + c * 5 + j * 3.1), w = TAU * k2, dt1 = boom - .03 - .08 * j; if (dt1 <= 0 || dt1 > 1.8) continue; const r = .5 + (1.4 + 1.6 * k2) * (1 - Math.exp(-dt1 * 3)); cards.smoke.billboard(h.camera, b.set(l.cut.x + r * Math.cos(w), .5 + 1.3 * ease(dt1), l.cut.z + r * Math.sin(w)), 1.9 + 1.6 * k2 + 1.4 * dt1, .38 * gain * ease(dt1 / .09) * fade(dt1, .25, 1.4), 0, w, haze); }
        }
      }
      if (!shown) this.silk.set(s, () => pts[0]!.copy(from), eye, 0, 0, 0);
    }
    shades.end();

    // Silk round him while he calls them.
    const wound = ease(t / .2) * fade(t, GO, .12); for (let i = 0; i < 5; i++) this.silk.set(N + i, j => { const v = j / 19, w = i * TAU / 5 + t * (4 + 5 * g) - v * 4.2, r = (2.2 - 1.5 * ease(g)) * (1 - .35 * v) + .15; return pts[j % 3]!.set(from.x + r * Math.cos(w), Math.max(.08, .1 + 2.3 * g * (1 - v) * (.6 + .11 * i)), from.z + r * Math.sin(w)); }, eye, .17 + .12 * g, (.75 + .45 * swell) * wound * gain, i * 1.7);
    this.silk.show(t < LAST + .6, .9); this.cuts.mesh.visible = t > GO; this.cuts.mesh.material.uniforms.uGain!.value = gain * (1 + .25 * still);

    if (t < GO + .7) {
      const e = t - GO, hot = e < 0 ? 0 : fade(e, .01, .15); a.copy(from).setY(e < 0 ? .12 : 1.05); flares.add(0, a, 2.2 + 2.4 * g, (.22 * g + .20 * swell) * (e < 0 ? hush : fade(e, 0, .4)) * gain); frame.lamp(0, b.copy(from).setY(.9), b, 3 + 2.4 * g, (2.2 * g + 1.8 * swell) * (e < 0 ? hush : fade(e, .05, .5)) * gain);
      for (const x of BEATS) { const v = (t - x * GATHER) / .32; if (v > -.4 && v < 1) this.rings[0]!.set(b.copy(from).setY(.06), UP, { r: 4.6 - 3.7 * ease((v + .4) / 1.4), l: .6, bow: .7, tear: .3, gain: .55 * Math.sin(Math.PI * (v + .4) / 1.4) * gain, heat: .5, shell: 2.4, bend: 0, seed: seed + x, wild: 2.4 }); }
      if (e >= 0) { const v = clamp(e / .55); this.rings[1]!.set(b.copy(from).setY(.06), UP, { r: .5 + 5.2 * (1 - (1 - v) ** 2.6), l: 1.2, bow: .8, tear: ease((e - .04) / .45), gain: .95 * gain * fade(e, .10, .38), heat: .62, shell: 2.6, bend: this.reduced ? 0 : .004, seed: seed + 9, wild: 2.6 }); flares.add(1, a, 1.8 + 1.2 * hot, .9 * hot * gain, 1, seed); flares.add(2, a, 18, .8 * hot * gain, .015); }
    }
    if (still > 0) { a.copy(from).setY(1.15); const k = ease((t - LAST) / (SNAP - LAST)); flares.add(0, a, 2.6 - 1.2 * k, .34 * k * gain); flares.add(1, a, .5 + .6 * k, .55 * k * gain, 1, 3); frame.lamp(1, a, a, 2.6, 2.6 * k * gain); }
    if (passed(SNAP)) { h.release("guard"); h.jolt(2); h.light(a.copy(mid).setY(3), 22 * gain); h.sound?.("ult-climax-boom", mid); h.sound?.("boss-phase-shockwave", mid, { gain: .9, rate: 1.05 }); h.sound?.("fs-stake-1", mid, { gain: .9, rate: .8 }); }
    if (passed(SNAP + .5)) h.sound?.("ult-close-tail", mid, { gain: .6 }); if (passed(SNAP + .3)) h.sound?.("twin-glint-shimmer", mid, { gain: .4, rate: .8 });
    if (age >= 0) {
      const k = 1 - ease((age - .03) / .17), peak = age < 1.9 / 60 ? 1 : .25 * k; a.copy(mid).setY(1.4); if (age < .16 && !this.reduced) frame.blur(a, .075 * fade(age, .02, .13));
      flares.add(2, a, 60, (1.2 * peak + .5 * k) * gain, .010); flares.add(0, a, 17, .20 * gain * fade(age, .1, .7)); frame.lamp(1, a, a, 12, (5 * k + 1.6 * fade(age, .3, 1.1)) * gain); this.spikes.show(b.copy(mid).setY(.1), age, .46, .85 * gain);
      const v = clamp(age / .85); if (v < 1) for (let i = 0; i < 2; i++) this.rings[2 + i]!.set(b.copy(mid).setY(.1), UP, { r: 3 + (17 - 5 * i) * (1 - (1 - v) ** 3), l: (3.6 - 1.2 * i) * fade(v, .3, .7), bow: .72, tear: ease((v - .10) / .84), gain: (.95 - .35 * i) * gain * fade(v, .35, .65), heat: .66, shell: 2.6, bend: this.reduced ? 0 : .010 * fade(v, 0, .7), seed: seed + i * 4, wild: 2.6 });
      if (!this.reduced && age < .9) frame.jolt(age, 20 * Math.exp(-age * 5.2));
    }
    h.dim(t < SNAP ? 1 - .56 * ease(t / .45) - .24 * still : .20 + .80 * ease((age - .35) / 1.6));
    for (const s of Object.values(cards)) s.end(); this.sparks.flush(); flares.end();
  }
  private strike(l: Leap, k: number) {
    const f = this.host.targets, n = f.inCircle(l.cut.x, l.cut.z, 2.9, this.near);
    for (let j = 0; j < n; j++) {
      const i = this.near[j]!; if (!f.alive(i)) continue; const dx = f.x(i) - l.cut.x, dz = f.z(i) - l.cut.z, d = Math.hypot(dx, dz) || 1, w = TAU * hash(k), x = d < .4 ? Math.cos(w) : dx / d, z = d < .4 ? Math.sin(w) : dz / d;
      const dead = this.host.blow(i, x, z, 1); this.audit.hits.push([i, +this.clock.toFixed(3)]); if (!dead) this.host.launch(i, x * .9, z * .9);
    }
  }
}
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const soot = [.05, .055, .055], haze = [.30, .36, .35];
