// Source: games/.wt-ic-lab-all/src/lab/taotie-maw.ts sha256 9db26bd5a397 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** Taotie's "Vạn Phệ", lab only (?boss=taotie-maw; Claude, 23/12/2026). The stone under the hero turns into his mouth: it opens in three gulps,
 * two rows of bronze fangs come up round it, the court runs down into it; a held breath; the fangs slam shut. What was bitten off goes up an
 * arc of light into the real maw. */
import * as THREE from "three";
import { beat, bindTone, clamp, ease, fade, framePass, groundCards, hash, retone, TAU, tone, UP, Wakes, warmUp, type CardKey } from "./light-skill-kit";
import type { StarInst } from "./star-ult-cards";
import { Geysers } from "./sword-array-v5-burst";
import { buildNoise, Flares, Jets, LightBody, NOISE, ShockFront, Sparks, Spikes } from "./sword-guard-v17-kit";
import { RadialRocks } from "./sword-guard-v17-rocks";
import type { TaotieHost } from "./taotie-beam";
import { TaotieRig } from "./taotie-rig";

const GATHER = 1.55, QUIET = .15, HUSH = GATHER - QUIET, SNAP = GATHER + .09, FEED = SNAP + .42, FED = .62, END = 5.0, R = 6.4, OUTER = 13, INNER = 9;
const STEPS = [.24, .54, .84].map(k => k * HUSH);
const soot = [.060, .048, .044] as const, ash = [.20, .165, .15] as const;

/** The gullet: a real drop drawn by parallax, its walls turning down into the dark, a molten uneven lip. */
class Gullet {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(parent: THREE.Object3D, ramp: THREE.Vector3[], grain: { value: THREE.Texture }, time: { value: number }) {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uRamp: { value: ramp }, uNoise: grain, uTime: time, uR: { value: 1 }, uHot: { value: 0 }, uShut: { value: 0 }, uFade: { value: 1 }, uTurn: { value: 0 } },
      vertexShader: "uniform float uR; varying vec3 vP, vE; void main() { vec3 p = position * vec3(uR * 1.5, 1., uR * 1.5); vP = p; vec4 w = modelMatrix * vec4(p, 1.); vE = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: /* glsl */ `
        uniform vec3 uRamp[5]; uniform sampler2D uNoise; uniform float uTime, uR, uHot, uShut, uFade, uTurn; varying vec3 vP, vE;
        vec3 fire(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.)); c = mix(c, uRamp[2], clamp(h - 1., 0., 1.)); c = mix(c, uRamp[3], clamp(h - 2., 0., 1.)); return mix(c, uRamp[4], clamp(h - 3., 0., 1.)); }
        void main() {
          float r = length(vP.xz), a = atan(vP.z, vP.x), n = texture2D(uNoise, vec2(a * .3183 + .2, .3)).r - .5, m = texture2D(uNoise, vec2(a * .9549, .7)).g - .5, R = uR * (1. + .16 * n + .09 * m);
          float in0 = 1. - smoothstep(R - .10, R + .04, r); vec3 ray = normalize(vE); vec3 c = vec3(0.);
          // Five rings of wall at growing depth, each seen past the one above it: slid along the view, so the hole has a far side.
          for (int i = 0; i < 6; i++) {
            float d = float(i) * .62 + .15; vec2 q = vP.xz + ray.xz / max(-ray.y, .25) * d; float rr = length(q), aa = atan(q.y, q.x) + uTurn * (1. + .22 * float(i)) + 1.5 * log(rr + .5), rim = R * (1. - .085 * float(i));
            float f = texture2D(uNoise, vec2(aa * .4775, rr * .10 + uTime * .55 + float(i) * .17)).g, g = texture2D(uNoise, vec2(aa * 1.4324, rr * .22 + uTime * .9)).r, k = float(i) / 6.;
            float wall = smoothstep(rim * .52, rim, rr) * (1. - smoothstep(rim, rim + .5, rr)); c += fire(.12 + .52 * f * g * 2. * (1. - .5 * k) + .22 * uHot) * wall * pow(f, 2.2) * (1.5 - 1.2 * k) * (.35 + uHot);
          }
          float eye = exp(-r * r / (R * R) * 14.); c += fire(.35 + .4 * uHot) * eye * uHot * uHot * .38;
          float q = texture2D(uNoise, vec2(a * 2.2282, r * .35 - uTime * .12)).b, lip = exp(-pow((r - R) / (.16 + .16 * q), 2.)); c += fire(.44 + .42 * q + .20 * uHot) * lip * (.55 + .9 * q) * (.5 + .8 * uHot);
          float burnt = (1. - smoothstep(R, R + 1.5 + 1.2 * n, r)) * (1. - in0); float al = max(in0, max(lip * .9, burnt * .72)) * uFade * smoothstep(1.5, 1.32, r / uR);
          gl_FragColor = vec4(c, al);
        }` }));
    this.mesh.renderOrder = 2; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "taotie-gullet"; parent.add(this.mesh);
  }
}

/** Curved teeth with real sides: cast bronze, engraved by the grain, hot at the root and along the edge. */
class Fangs {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly q2 = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly ax = new THREE.Vector3();
  constructor(parent: THREE.Object3D, ramp: THREE.Vector3[], grain: { value: THREE.Texture }, time: { value: number }) {
    const g = new THREE.ConeGeometry(1, 1, 18, 22, true), pos = g.getAttribute("position") as THREE.BufferAttribute; g.translate(0, .5, 0);
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), k = (1 - y) ** .72 / Math.max(.001, 1 - y), ridge = 1 + .10 * Math.cos(5 * Math.atan2(pos.getZ(i), pos.getX(i))); pos.setXYZ(i, pos.getX(i) * k * ridge * .92 + .62 * y * y, y * (1 - .10 * y), pos.getZ(i) * k * ridge * .72); }
    g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { uRamp: { value: ramp }, uNoise: grain, uTime: time, uHeat: { value: 0 }, uErode: { value: 0 } },
      vertexShader: "varying vec3 vN, vW, vL; varying float vI; void main() { vL = position; vI = float(gl_InstanceID); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)))); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: /* glsl */ `
        uniform vec3 uRamp[5]; uniform sampler2D uNoise; uniform float uTime, uHeat, uErode; varying vec3 vN, vW, vL; varying float vI;
        vec3 fire(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.)); c = mix(c, uRamp[2], clamp(h - 1., 0., 1.)); c = mix(c, uRamp[3], clamp(h - 2., 0., 1.)); return mix(c, uRamp[4], clamp(h - 3., 0., 1.)); }
        void main() {
          if (vW.y < .02) discard; float a = atan(vL.z, vL.x) * .1591549, y = vL.y; vec2 uv = vec2(a * 2. + vI * .37, y * 1.1 + vI * .13);
          vec3 t = texture2D(uNoise, uv).rgb, u = texture2D(uNoise, uv * 3.1).rgb; float cut = t.b * .6 + u.r * .4; if (cut < uErode * 1.1 - .05) discard;
          // Horn: long grain from root to point, umber going to ivory, polished on the ridges, soot in the grooves; only the root is hot.
          float lon = texture2D(uNoise, vec2(a * 9. + vI * .31, y * .22 + vI * .17)).g, fine = texture2D(uNoise, vec2(a * 21. + vI, y * .5)).r, ringed = texture2D(uNoise, vec2(vI * .21, y * 1.7)).b;
          vec3 n = normalize(vN + .34 * vec3(lon - .5, 0., fine - .5)), v = normalize(cameraPosition - vW), l = normalize(vec3(-.35, .85, .45)), h = normalize(l + v);
          float dif = max(0., dot(n, l)), spec = pow(max(0., dot(n, h)), 54.), rim = pow(1. - max(0., dot(n, v)), 2.6), k = smoothstep(.05, .92, y + .22 * (lon - .5));
          vec3 base = mix(vec3(.030, .016, .010), vec3(.26, .165, .090), smoothstep(0., .5, k)); base = mix(base, vec3(.80, .70, .53), smoothstep(.42, 1., k)); base *= (.42 + .85 * smoothstep(.25, .75, lon * .6 + fine * .4)) * (.80 + .35 * ringed);
          vec3 c = base * (.13 + 1.15 * dif) + vec3(1., .86, .62) * spec * (.35 + .6 * k) + vec3(1., .36, .08) * rim * (.10 + .34 * uHeat) * (1. - .5 * k);
          float root = exp(-max(0., vW.y) * 1.5); c += fire(.20 + .46 * root + .12 * uHeat) * root * (.18 + .9 * lon) * (.25 + .75 * uHeat); c += fire(.75) * smoothstep(.10, .0, cut - uErode * 1.1) * step(.01, uErode) * 1.3;
          gl_FragColor = vec4(c, 1.);
        }` }), OUTER + INNER);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = "taotie-fangs"; parent.add(this.mesh);
  }
  /** `up`: how far tooth i has come out; `shut`: 0 leaning out, 1 closed over the middle. */
  set(at: THREE.Vector3, radius: number, up: (i: number) => number, shut: number, seed: number, heat: number, erode: number) {
    for (let i = 0; i < OUTER + INNER; i++) {
      const row = i < OUTER ? 0 : 1, n = row ? INNER : OUTER, j = row ? i - OUTER : i, k = hash(seed + i * 3.7), w = (j + .5 * row + .22 * (k - .5)) * TAU / n, u = up(i), rr = radius * (row ? .78 : 1.02), tall = (row ? 3.5 : 5.3) * (.82 + .36 * k), lean = (-.46 + .12 * k) * (1 - shut) + (row ? .80 : .92) * shut;
      this.p.set(at.x + rr * Math.cos(w), at.y - tall * 1.05 * (1 - u) - .15 - .95 * clamp(shut), at.z + rr * Math.sin(w)); this.q.setFromAxisAngle(UP, Math.PI - w); this.ax.set(Math.sin(w), 0, -Math.cos(w)); this.q2.setFromAxisAngle(this.ax, -lean); this.q.premultiply(this.q2);
      this.s.set((row ? .62 : .86) * (.9 + .3 * k), tall, (row ? .62 : .86) * (.9 + .3 * k)); this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
    }
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.visible = erode < 1; const u = this.mesh.material.uniforms; u.uHeat!.value = heat; u.uErode!.value = erode;
  }
}

export class TaotieMaw {
  readonly group = new THREE.Group();
  private readonly tone = tone([[.014, .004, .006], [.24, .024, .020], [.98, .21, .040], [2.3, 1.08, .28], [4.7, 3.8, 2.3]],
    [[.015, .012, .01], [.10, .08, .06], [.34, .28, .22], [.85, .74, .6], [1.5, 1.4, 1.2]], [1, .56, .28], { value: NOISE.value ?? buildNoise() });
  private readonly frame: ReturnType<typeof framePass>;
  private cards!: Record<CardKey, StarInst>;
  private rig!: TaotieRig;
  private readonly gullet: Gullet;
  private readonly fangs: Fangs;
  private readonly strands: Wakes;
  private readonly arc: LightBody;
  private readonly veil: LightBody;
  private readonly geysers: Geysers;
  private readonly crown: Spikes;
  private readonly jets: Jets;
  private readonly flares: Flares;
  private readonly motes: Sparks;
  private readonly sparks: Sparks;
  private readonly fronts: ShockFront[];
  private readonly rocks = new RadialRocks();
  private readonly rubble = { minClearance: Infinity };
  private readonly at = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly pts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly seam = [0, 0, 0];
  readonly loaded: Promise<void>;
  private seed = 0; private serial = 0; private queued: number | null = null; private turn = 0;
  ready = false; error: string | null = null; active = false; clock = 0;

  constructor(parent: THREE.Object3D, private readonly host: TaotieHost, base: string, private readonly reduced: boolean) {
    const g = this.group, T = this.tone; g.name = "taotie-maw"; g.visible = false; parent.add(g);
    this.frame = framePass(host.camera, T); host.mountPass(this.frame.pass); this.frame.pass.material.uniforms.uCap!.value = 5; const warp = this.frame.pass.scene;
    this.gullet = new Gullet(g, T.ramp, T.grain, T.time); this.fangs = new Fangs(g, T.ramp, T.grain, T.time); this.strands = new Wakes(g, T, 22, 22); this.veil = new LightBody(g); this.arc = new LightBody(g);
    this.geysers = new Geysers(g, T.grain, T.time); retone(T, this.geysers, []); this.crown = new Spikes(g); this.jets = new Jets(g); this.flares = new Flares(g); this.motes = new Sparks(g); this.sparks = new Sparks(g); this.fronts = [0, 1, 2].map(() => new ShockFront(g, warp));
    const model = TaotieRig.load(parent, "Attack_Pull", host.upload).then(v => { this.rig = v; }), cards = groundCards(g, base, "taotie-maw", [1.5, .42, .06], [2.6, 1.5, .5], host.upload).then(v => { this.cards = v; });
    this.loaded = Promise.all([model, cards, this.rocks.prepare(g, base.replace(/vfx\/$/, "models/stress-props/"), host.upload)]).then(() => { bindTone(T, [g, warp]); host.caster(this.at); this.rig.stand(this.at); this.ready = true; if (this.queued !== null) this.cast(this.queued); }).catch(e => { this.error = String(e); console.error("[taotie-maw]", e); });
  }
  async prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) { await this.loaded; if (this.error) throw new Error(this.error); warmUp(this.group, this.frame.pass, renderer, scene, this.host.camera, scratch); this.fangs.mesh.visible = this.gullet.mesh.visible = false; }
  clear() { this.queued = null; this.active = this.group.visible = this.frame.pass.enabled = false; this.frame.still(); this.host.dim(1); this.motes.clear(); this.sparks.clear(); this.geysers.clear(); this.rocks.clear(); this.fangs.mesh.visible = this.gullet.mesh.visible = false; this.rig?.rest(); this.clock = this.turn = 0; }

  cast(seed = ++this.serial) {
    this.clear(); if (!this.ready) { this.queued = seed; return; }
    this.seed = seed; const { at, a, rig } = this, n = (k: number) => this.reduced ? k >> 1 : k; this.host.caster(at); rig.stand(at); rig.play(2.7); at.y = 0; at.z -= .6;
    // The court runs down the hole: low, turning, faster near the lip, then down.
    for (let j = 0; j < n(1300); j++) { const k = seed * 37 + j * 1.3, w = TAU * hash(k), r = 7.5 + 9 * hash(k + 1), life = .75 - .28 * hash(k + 2), birth = Math.min((HUSH - life) * hash(k + 3) ** .7, HUSH - life), spin = .55, w1 = w + spin, r1 = 1.6 * hash(k + 8); this.motes.emit(birth, at.x + r * Math.cos(w), .2 + 1.7 * hash(k + 4) ** 2, at.z + r * Math.sin(w), (r1 * Math.cos(w1) - r * Math.cos(w)) / life, -.4 / life, (r1 * Math.sin(w1) - r * Math.sin(w)) / life, life, .028 + .045 * hash(k + 5), .01, 0, .52 + .42 * hash(k + 6), .8, .6); }
    for (let j = 0; j < n(900); j++) { const k = seed * 29 + j, w = TAU * hash(k), h = hash(k + 1), v = 5 + 24 * hash(k + 2) ** 1.4; this.sparks.emit(SNAP + .04 * hash(k + 5), at.x + 1.2 * Math.cos(w), 2.4 + h, at.z + 1.2 * Math.sin(w), v * Math.cos(w), 3 + 18 * h * h, v * Math.sin(w), .4 + .7 * hash(k + 3), .028 + .055 * hash(k + 4) ** 1.5, 2.3, 16, .62 + .36 * h, 1.2, .5); }
    const m = rig.mouth; for (let j = 0; j < n(520); j++) { const k = seed * 71 + j * 1.3, w = TAU * hash(k), r = 3.4 * hash(k + 1), life = .44 + .26 * hash(k + 2), birth = FEED + (FED - .1) * hash(k + 3), px = at.x + r * Math.cos(w), pz = at.z + r * Math.sin(w), py = .6 + 3 * hash(k + 4); this.motes.emit(birth, px, py, pz, (m.x - px) / life, (m.y - py) / life + 5, (m.z - pz) / life, life, .028 + .042 * hash(k + 5), .01, 10 / life, .58 + .40 * hash(k + 6), .8, .6); }
    for (let j = 0; j < n(420); j++) { const k = seed * 91 + j * 1.9, w = TAU * hash(k), r = 1 + 6 * hash(k + 1); this.motes.emit(FEED + .5 + 1.1 * hash(k + 2), at.x + r * Math.cos(w), .2 + 2.5 * hash(k + 7), at.z + r * Math.sin(w), .5 * (hash(k + 3) - .5), .8 + 2.2 * hash(k + 4), .5 * (hash(k + 5) - .5), .9 + 1.0 * hash(k + 6), .024 + .034 * hash(k + 8), .5, -.4, .46 + .44 * hash(k + 9), 1.4, .3); }
    this.geysers.clear(); this.crown.plan(); this.jets.plan();
    for (let j = 0; j < 22; j++) { const h = hash(seed + j * 7.1), k = hash(seed + j * 3.3), w = j * 2.4, r = .4 + 2.2 * h; this.crown.add(a.set(.75 * Math.cos(w) * (.3 + h), 1, .75 * Math.sin(w) * (.3 + h)).normalize(), 5 + 8 * k * k, r * Math.cos(w), r * Math.sin(w), .24 + .24 * k, .012 * (j % 5)); }
    for (let j = 0; j < 12; j++) { const w = j * TAU / 12, h = hash(j * 5 + seed); this.jets.add(a.set(Math.cos(w), 0, Math.sin(w)), 5 + 4.5 * h, 2 + 3 * hash(j + 9), 1.2 + .8 * h, .01 * (j % 4), h); }
    this.rubble.minClearance = Infinity; this.rocks.reset(0, at, rig.root.position, seed, 1.2, this.rubble, 1, 8); this.rocks.gather(at, seed);
    this.active = this.group.visible = true; this.host.sound?.("twin-fire-breath", rig.root.position, { gain: .9, rate: .55 }); this.host.sound?.("ult-preverb-swell", at, { gain: .8, rate: .70 }); this.update(0);
  }

  update(dt: number) {
    if (this.ready) this.rig.update(dt); if (!this.active) return;
    const was = this.clock, next = was + dt, r60 = Math.round(next * 60) / 60, t = this.clock = Math.abs(next - r60) < 1e-9 ? r60 : next; if (t >= END) { this.clear(); return; }
    this.rig.read(); const { a, b, flares, frame, host: h, tone: T, cards: s, at, rig } = this, gain = this.reduced ? .62 : 1, passed = (v: number) => was < v && t >= v, eye = h.camera.position, age = t - SNAP, feed = clamp((t - FEED) / FED), m = rig.mouth;
    T.time.value = t; frame.pass.enabled = true; frame.still(); flares.begin(); for (const p of Object.values(s)) p.begin(); for (const o of [this.arc, this.veil, this.crown, this.jets, ...this.fronts]) o.hide();
    const step = STEPS.map(v => 1 - Math.exp(-Math.max(0, t - v + .03) * 9) * Math.cos(Math.max(0, t - v + .03) * 15)), wide = R * (.10 * ease(t / .2) + .28 * step[0]! + .30 * step[1]! + .32 * step[2]!), pulse = beat(t, STEPS[0]! + .02, .07) + beat(t, STEPS[1]! + .02, .07) + 1.3 * beat(t, STEPS[2]! + .02, .08), hot = clamp(t / HUSH), live = 1 - ease((t - HUSH + .04) / .10), gone = ease((t - FEED - FED - .10) / .9);
    this.turn += dt * (1.2 + 5 * hot * hot) * (t < SNAP ? 1 : .3); rig.vein.value = ((.10 + .55 * hot * hot + .5 * pulse) * ease(t / .3) + 1.3 * beat(t, FEED + FED, .2)) * fade(t, FEED + FED + .1, 1.1);
    for (let i = 0; i < 3; i++) if (passed(STEPS[i]!)) { h.jolt(1); h.sound?.("twin-fire-whoosh-a", at, { gain: .6 + .15 * i, rate: .58 + .09 * i }); h.sound?.("fs-stake-" + [1, 2, 4][i]!, at, { gain: .5 + .1 * i, rate: .62 }); }
    // The hole.
    const g = this.gullet.mesh, u = g.material.uniforms, close = age > 0 ? 1 - .62 * ease(age / .10) : 1; g.visible = gone < 1; g.position.copy(at).setY(.215); u.uR!.value = Math.max(.05, wide * close * (1 - .8 * gone)); u.uHot!.value = (.20 + .45 * hot + .5 * pulse) * (age < 0 ? 1 - .35 * (1 - live) : .5 + 1.0 * fade(age, .05, .6) * (1 - feed)); u.uFade!.value = 1 - gone; u.uTurn!.value = this.turn;
    // The teeth come up in turn on each gulp, lean back on the held breath, and shut in five frames.
    const back = ease((t - HUSH + .02) / .12), shut = age < 0 ? clamp((t - GATHER) / .09) ** 1.7 : 1 + (this.reduced ? 0 : .05 * Math.exp(-age * 9) * Math.sin(age * 80));
    this.fangs.set(at, age < 0 ? wide * (1 + .05 * back * (1 - shut)) : wide * (1 - .10 * ease(age / .1)), i => { const w = i < OUTER ? STEPS[0]! + .06 + .60 * ((i * 5) % OUTER) / OUTER : STEPS[1]! + .10 + .42 * ((i * 4) % INNER) / INNER, k = t - w; return k <= 0 ? 0 : 1 - Math.exp(-k * 11) * Math.cos(k * 14); }, -.22 * back * (1 - shut) + shut, this.seed, .25 + .55 * hot * hot + .5 * pulse + (age > 0 ? .9 * fade(age, .05, .7) * (1 - .6 * feed) : 0), ease((t - FEED - .15) / 1.25));
    if (t < GATHER) {
      for (let i = 0; i < 16; i++) { const k = hash(i * 3.1 + this.seed), ph = (t * (.85 + .6 * k) + k) % 1, w0 = i * TAU / 16 + .6 * k; this.strands.set(i, j => { const v = clamp(ph * 1.35 - .35 * (j / 21) + .02), q = 1 - v, w = w0 + 3.0 * v * v + this.turn * .12, r = (6.5 + 5 * k) * q ** 1.1 + .3; return this.pts[j % 3]!.set(at.x + r * Math.cos(w), .35 + .9 * k * Math.sin(Math.PI * v) - 1.2 * Math.max(0, v - .8) * 5 * .2, at.z + r * Math.sin(w)); }, eye, .62 + .5 * k, (.35 + .55 * hot) * live * Math.sin(Math.PI * ph) ** .7 * ease((ph - .18) / .3) * gain, i * 1.9 + this.seed); }
      for (let i = 16; i < 22; i++) this.strands.set(i, () => this.pts[0]!.copy(at), eye, 0, 0, 0);
      a.copy(at).setY(.4); flares.add(0, a, wide * 1.15, (.08 + .10 * hot + .16 * pulse) * gain); frame.lamp(0, a, a, wide * .9, (1.0 + 2.6 * hot + 3.4 * pulse) * gain * (.4 + .6 * live)); a.copy(m); flares.add(0, a, 2 + 1.6 * pulse, (.16 + .2 * pulse) * gain); flares.add(1, a, .8 + 1.4 * pulse, (.2 * hot + .6 * pulse) * gain, 1, t);
      for (let i = 0; i < 3; i++) { const v = (t - STEPS[i]!) / .44; if (v > 0 && v < 1) this.fronts[i]!.set(b.copy(at).setY(.1), UP, { r: 12 - (12 - wide) * v * v, l: 1.6 * Math.sin(Math.PI * v), bow: .7, tear: .26, gain: (.5 + .14 * i) * Math.sin(Math.PI * v) * gain, heat: .50 + .06 * i, shell: 2.6, bend: this.reduced ? 0 : -.004, seed: this.seed + i * 2, wild: 2.6 }); }
      if (!this.reduced && pulse > .05) frame.jolt(t, 5 * pulse);
    }
    if (passed(GATHER)) h.sound?.("fs-whoosh-4", at, { gain: 1, rate: .8 });
    if (passed(SNAP)) { h.jolt(2); h.light(a.copy(at).setY(3), 20 * gain); h.struck(rig.root.position.x, rig.root.position.z); h.sound?.("ult-climax-boom", at); h.sound?.("fs-stake-1", at, { gain: 1, rate: .7 }); h.sound?.("boss-phase-shockwave", at, { gain: .9, rate: .9 }); }
    if (passed(FEED)) h.sound?.("ult-preverb-swell", m, { gain: .9, rate: 1.5 }); if (passed(FEED + FED)) { h.jolt(1); h.sound?.("twin-fire-breath", m, { gain: .9, rate: .7 }); }
    if (age >= 0) {
      const f = 1 - ease((age - .03) / .17), peak = age < 1.9 / 60 ? 1 : .25 * f; a.copy(at).setY(3.2); if (age < .16 && !this.reduced) frame.blur(a, .09 * fade(age, .02, .13));
      flares.add(2, a, 64, (1.5 * peak + .6 * f) * gain, .011); flares.add(3, a, 20, (1.0 * peak + .3 * f) * gain, .9, this.seed); flares.add(1, a, 6.5, (.85 * peak + .14 * f + .14 * fade(age, .3, .5)) * gain, 1, this.seed); flares.add(0, a, 13, .24 * gain * fade(age, .2, .7)); frame.lamp(1, a, a, 8, (5.5 * f + 2 * fade(age, .5, .9)) * gain);
      if (age < 1.3) { this.crown.show(b.copy(at).setY(1.6), age, .32, .58 * gain); this.jets.show(b.copy(at).setY(.35), age, .7, .85 * gain); const v = clamp(age / .6); if (v < 1) for (let i = 0; i < 2; i++) this.fronts[i]!.set(b.copy(at).setY(.1), UP, { r: 2 + (12 - 3 * i) * (1 - (1 - v) ** 3), l: (4.6 - 1.6 * i) * fade(v, .3, .7), bow: .72, tear: ease((v - .12) / .84), gain: (1.05 - .4 * i) * gain * fade(v, .4, .6), heat: .72 - .1 * i, shell: 3.2, bend: this.reduced ? 0 : .009, seed: this.seed + 7 + i, wild: 2.8 }); }
      if (!this.reduced && age < .9) frame.jolt(age, 22 * Math.exp(-age * 5.2));
      const cool = fade(t, FEED + FED + .7, 1.3); this.seam[0] = .56 * ease(age / .28); this.seam[1] = .08 + 1.4 * fade(age, .25, 1.6); s.fault.ground(b.copy(at).setY(.205), 24, cool, 0, this.seed, this.seam); s.scar.ground(b.setY(.04), 15, .9 * cool, 0, 1, soot);
      for (let j = 0; j < (this.reduced ? 20 : 44); j++) { const k = hash(this.seed + j * 3.1), dt1 = age - .02 - .15 * hash(j + 5); if (dt1 <= 0 || dt1 > 2.4) continue; const w = j * 2.4, r = 3 + (2 + 6 * k) * (1 - Math.exp(-dt1 * 3.2)); s.smoke.billboard(h.camera, b.set(at.x + r * Math.cos(w), .5 + 2 * k * ease(dt1 / 1.2), at.z + r * Math.sin(w)), 3.4 + 3 * k + 2 * dt1, .42 * gain * ease(dt1 / .09) * fade(dt1, .35, 1.7), 0, w + dt1 * .4, j % 3 ? soot : ash); }
    }
    // Up the arc into the real mouth.
    const on = t >= FEED && feed < 1; for (let i = 0; i < 22 && t >= GATHER; i++) if (!on) this.strands.set(i, () => this.pts[0]!.copy(at), eye, 0, 0, 0);
    if (on) {
      const bow = (v: number, out: THREE.Vector3) => out.lerpVectors(a.copy(at).setY(1.2), m, v).add(b.set(0, 3.4 * Math.sin(Math.PI * v), 0)), head = ease(feed * 1.7), tail = ease((feed - .45) / .55), k = Math.sin(Math.PI * clamp(feed * 1.02));
      for (let i = 0; i < 22; i++) { const q = hash(i * 2.7), w0 = i * 2.4; this.strands.set(i, j => { const v = tail + (head - tail) * (1 - j / 21) * (.7 + .3 * q), p = bow(clamp(v), this.pts[j % 3]!), r = (1.9 * (1 - v) ** .8 + .12) * (.4 + .8 * q), w = w0 + v * 7 - t * 9; p.x += r * Math.cos(w); p.y += r * .6 * Math.sin(w * 1.3); p.z += r * Math.sin(w); return p; }, eye, .42 + .4 * q, (.7 + .5 * q) * gain * k, i * 1.3); }
      const p = bow(head, this.pts[0]!); flares.add(0, p, 4.5, .4 * k * gain); flares.add(1, p, 2.2, .8 * k * gain, 1, t * 3); flares.add(1, m, 2.4 * feed, .9 * feed * gain, 1, t); frame.lamp(2, at, m, 3.5, 4 * k * gain);
    }
    this.strands.show(t < GATHER || on, .95); this.geysers.show(false, 0); this.rocks.update([age, -1, -1], [fade(age, 2.0, 1.1), 1, 1], this.reduced, s.smoke, h.camera); if (t < SNAP) this.rocks.hold(clamp((t - STEPS[0]!) / .9), back, a.copy(at).setY(.4), t);
    h.dim(1 - (.52 * ease(t / .8) + .14 * back * fade(age, .2, .5)) * fade(t, FEED + FED + .1, 1.3));
    this.motes.flush(); this.sparks.flush(); flares.end(); for (const p of Object.values(s)) { p.end(); p.mesh.visible = p.count > 0; }
  }
}
