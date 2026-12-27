import { releaseQuad } from "../../../../match-resources";
/** What stands IN FRONT of the light (lessons 2, 3 and 10 of HOC-TU-VIDEO-2026-12-26.md): black stones and long strokes of ink that fly out from the point of contact, and one print of ink at the contact itself. Drawn over the finished picture, so no glow can wash them out; the numbers and the words stay above them. */
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { gameImages, gameModels } from "../../../../game-assets";
import { volumeNoise } from "../../../volume-noise";
import { FORGE } from "../../light-skill-kit";
import type { ForgePage } from "../../view";

const hash = (i: number) => { const n = Math.sin(i * 51.37 + 1.7) * 43758.5453; return n - Math.floor(n); }, clamp = (x: number) => Math.max(0, Math.min(1, x)), ease = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2;
const MODELS = ["rock-boulder", "cliff-rock-a", "cliff-rock-b"], EACH = 16, STROKES = 44; const G = 15;
export interface FrontLook {
  /** Colours as seen on the screen, 0…1: the edge that faces the blow, the body, the paper of the print. */
  readonly edge: THREE.ColorRepresentation; readonly ink: THREE.ColorRepresentation; readonly paper: THREE.ColorRepresentation;
  /** Seconds the stones rise and hang before the blow. */ readonly hang: number;
  /** World metres: where they stand and how far they are thrown. */ readonly from: number; readonly reach: number;
  /** How high the strokes leave the ground: 0 flat, 1 steep. */ readonly lift: number; /** The biggest stone, metres, and how many there are. */ readonly stone: number; readonly count: number;
  /** While they hang, what they leave free: half width and the two ends along the ground as the eye sees it, metres from the contact. */ readonly free?: readonly [number, number, number];
}
interface Stone { a: number; r: number; high: number; size: number; vx: number; vz: number; vy: number; spin: number; axis: THREE.Vector3; turn: THREE.Quaternion; late: number }
const SHOW = 1;

export class InkFront {
  private readonly scene = new THREE.Scene(); private readonly rocks: THREE.InstancedMesh[] = []; private readonly off: () => void;
  private readonly strokes: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly stones: Stone[] = [];
  private readonly sheet = new THREE.WebGLRenderTarget(1, 1, { samples: 4 }); private readonly size = new THREE.Vector2();
  private readonly u = { uAge: { value: -9 }, uAt: { value: new THREE.Vector3() }, uEdge: { value: new THREE.Color() }, uInk: { value: new THREE.Color() }, uHeat: { value: 0 }, uReach: { value: 1 }, uFrom: { value: 1 }, uLift: { value: .5 }, uSmoke: { value: null as THREE.Data3DTexture | null }, uMineral: { value: null as THREE.Texture | null }, uKeep: { value: 1 } };
  private readonly over; private readonly quad; private readonly m = new THREE.Matrix4(); private readonly p = new THREE.Vector3(); private readonly q = new THREE.Quaternion(); private readonly s = new THREE.Vector3(); private readonly c = new THREE.Vector3();
  private age = -9; private seed = 1; ready = false; readonly loaded: Promise<void>; /** 0…1, for a weaker second use. */ power = 1; prints = true;
  constructor(private readonly root: THREE.Object3D, private readonly page: ForgePage, private readonly look: FrontLook, private readonly reduced: boolean) {
    this.u.uEdge.value.set(look.edge).convertLinearToSRGB(); this.u.uInk.value.set(look.ink).convertLinearToSRGB(); this.u.uReach.value = look.reach; this.u.uFrom.value = look.from; this.u.uLift.value = look.lift;
    const g = new THREE.InstancedBufferGeometry(), P: number[] = [], I: number[] = [], N = 12; for (let i = 0; i <= N; i++) { P.push(i / N, -1, 0, i / N, 1, 0); if (i) { const o = i * 2; I.push(o - 2, o - 1, o, o, o - 1, o + 1); } }
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const S: number[] = []; for (let i = 0; i < STROKES; i++) S.push((i + .8 * hash(i * 3.1)) / STROKES, hash(i * 5.3 + 2), hash(i * 7.7 + 4), hash(i * 9.1 + 8)); g.setAttribute("iS", new THREE.InstancedBufferAttribute(new Float32Array(S), 4));
    this.strokes = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: STROKE_V, fragmentShader: STROKE_F })); this.strokes.frustumCulled = false; this.strokes.renderOrder = 1; this.scene.add(this.strokes);
    this.over = new THREE.ShaderMaterial({ uniforms: { uSheet: { value: this.sheet.texture } }, depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: "varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: /* glsl */ `
      uniform sampler2D uSheet; varying vec2 v; void main() { gl_FragColor = texture2D(uSheet, v); }` });
    this.quad = new FullScreenQuad(this.over); this.off = page.overlay({ draw: r => this.draw(r) }); this.loaded = this.load();
  }
  private async load() {
    const files = FORGE + "vfx/", [mineral, brush, ...models] = await Promise.all([gameImages.loadAsync(FORGE + "../third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg"), gameImages.loadAsync(files + "palms/cracked-brush-burst-mask.png"), ...MODELS.map(n => gameModels.loadAsync(files + "../models/stress-props/" + n + ".glb"))] as const);
    mineral.wrapS = mineral.wrapT = THREE.RepeatWrapping; brush.colorSpace = THREE.NoColorSpace; this.page.upload?.(mineral); this.page.upload?.(brush); this.u.uMineral.value = mineral; this.u.uSmoke.value = volumeNoise();
    const material = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: ROCK_V, fragmentShader: ROCK_F });
    models.forEach((gltf, i) => { gltf.scene.updateMatrixWorld(true); const source = gltf.scene.getObjectByProperty("isMesh", true) as THREE.Mesh, geo = source.geometry.clone(), pos = geo.getAttribute("position"), flat = new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3); for (let j = 0; j < pos.count; j++) flat.setXYZ(j, pos.getX(j), pos.getY(j), pos.getZ(j)); geo.setAttribute("position", flat); geo.applyMatrix4(source.matrixWorld); geo.center(); const e = geo.boundingBox!.getSize(new THREE.Vector3()); geo.scale(1 / e.x, 1 / e.y, 1 / e.z);
      const mesh = new THREE.InstancedMesh(geo, material, EACH); mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; this.rocks.push(mesh); this.scene.add(mesh); });
    this.ready = true;
  }
  /** Before the match: every program and picture of it once, unseen. */
  warm(r: THREE.WebGLRenderer) { if (!this.ready) return; const was = this.age; this.cast(1); this.place(-.1); this.age = -.1; this.draw(r, true); this.age = was; this.hide(); }
  cast(seed: number) {
    this.seed = seed; this.age = -9; this.stones.length = 0; const { from, reach, stone } = this.look;
    // In uneven heaps, each a great stone with small ones about it: evenly spread they read as beads on a string.
    const heaps = Math.round(this.look.count / 4.4); for (let i = 0; i < this.look.count; i++) { const k = seed * 17 + i * 6.7, h = i % heaps, q = seed * 5 + h * 9.3, first = i < heaps, a = (h + .75 * hash(q)) / heaps * TAU + (first ? 0 : (hash(k) - .5) * 1.1), back = Math.sin(a) < -.25, big = first ? .5 + .5 * hash(q + 1) : .42 * hash(k + 1) ** 1.8, r = from * (back ? 1.6 : 1) * (.92 + .62 * hash(q + 2)) + (first ? 0 : (hash(k + 2) - .3) * from * .45), out = (reach - r) * (first ? .45 + .4 * hash(k + 3) : .5 + .95 * hash(k + 3)); this.stones.push({ a, r, high: (.4 + 2.6 * hash(k + 4)) * (1 - .3 * big), size: stone * (.12 + .88 * big), vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: 3 + 8 * hash(k + 5) * (1 - .4 * big), spin: (hash(k + 6) - .5) * (9 - 5 * big), axis: new THREE.Vector3(hash(k + 7) - .5, hash(k + 8) - .5, hash(k + 9) - .5).normalize(), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(TAU * hash(k + 10), TAU * hash(k + 11), 0)), late: .05 * hash(k + 12) }); }
  }
  /** Where he stands, in the world: no stone passes before him. */ readonly hero = new THREE.Vector3(0, 0, 1e4);
  /** `age` seconds since the blow (negative before it), `at` its place in the world. */
  update(age: number, at: THREE.Vector3) { this.u.uAt.value.copy(at); this.page.caster?.(this.hero); this.root.localToWorld(this.hero); if (!this.ready || age < -this.look.hang || age > SHOW) { if (this.age > -9) this.hide(); return; } this.place(age); this.age = age; }
  hide() { this.age = -9; for (const m of this.rocks) m.count = 0; }
  private place(t: number) {
    const { u, look, m, p, q, s, stones } = this, at = u.uAt.value, up = clamp((t + look.hang) / Math.min(.28, look.hang)), half = this.reduced ? 2 : 1; u.uAge.value = t; u.uHeat.value = t < 0 ? .34 * up : .25 + 1.15 * Math.exp(-t * 2.6); this.strokes.visible = false /* owner, 26/12: no black thorns round the burst */;
    for (const mesh of this.rocks) mesh.count = 0;
    for (let i = 0; i < stones.length; i += half) {
      const o = stones[i]!, mesh = this.rocks[i % 3]!, e = Math.max(0, t - o.late), run = (1 - Math.exp(-e * 2.3)) * 1.05, sway = Math.sin(t * 2 + i) * .04, rise = ease(up * 1.25 - .25 * hash(i)), y = t < 0 ? -.8 * o.size + (o.high + .8 * o.size + sway) * rise : Math.max(-.12 * o.size, o.high + o.vy * e - .5 * G * e * e), gone = ease((t - .38) / .4); if (rise < .02) continue; const hx = at.x + Math.cos(o.a) * o.r + o.vx * run - this.hero.x, hz = at.z + Math.sin(o.a) * o.r + o.vz * run - .72 * y - this.hero.z; if (hx * hx + hz * hz < (1.7 + o.size) ** 2) continue; const f = look.free; if (f && t < 0 && Math.abs(hx + this.hero.x - at.x) < f[0] + o.size * .4 && hz + this.hero.z - at.z > f[1] && hz + this.hero.z - at.z < f[2]) continue;
      p.set(at.x + Math.cos(o.a) * o.r + o.vx * run, y, at.z + Math.sin(o.a) * o.r + o.vz * run); q.setFromAxisAngle(o.axis, .25 * Math.sin(t * 1.4 + i) + o.spin * Math.min(e, .9)).multiply(o.turn); s.set(o.size, o.size * (.62 + .3 * hash(i + 3)), o.size * (.7 + .3 * hash(i + 5))).multiplyScalar(1 - gone); mesh.setMatrixAt(mesh.count++, m.compose(p, q, s));
    }
    for (const mesh of this.rocks) mesh.instanceMatrix.needsUpdate = true;
  }
  private draw(r: THREE.WebGLRenderer, warm = false) {
    const t = this.age; if (t < -8 || !this.ready) return; const { x: w, y: h } = r.getDrawingBufferSize(this.size), old = r.getRenderTarget(), auto = r.autoClear, alpha = r.getClearAlpha(), was = r.getClearColor(this.clearWas);
    if (this.sheet.width !== w || this.sheet.height !== h) { this.sheet.setSize(w, h); }
    try {
      r.autoClear = true; r.setClearColor(0, 0); r.setRenderTarget(this.sheet); r.render(this.scene, this.page.eye);
      r.setRenderTarget(null); r.autoClear = false; if (warm) { /* unseen, but its program is linked: the sheet is emptied first */ r.setRenderTarget(this.sheet); r.clear(); r.setRenderTarget(null); } this.quad.render(r);
    } finally { r.autoClear = auto; r.setClearColor(was, alpha); r.setRenderTarget(old); }
  }
  private readonly clearWas = new THREE.Color();
  dispose() { this.off(); this.sheet.dispose(); releaseQuad(this.quad); this.over.dispose(); this.strokes.geometry.dispose(); this.strokes.material.dispose(); for (const m of this.rocks) { m.geometry.dispose(); m.dispose(); } (this.rocks[0]?.material as THREE.Material | undefined)?.dispose(); }
}

const ROCK_V = /* glsl */ `
varying vec3 vN, vW, vP; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vP = position + instanceMatrix[3].yxz * .01; gl_Position = projectionMatrix * viewMatrix * w; }`;
const ROCK_F = /* glsl */ `
uniform vec3 uAt, uEdge, uInk; uniform float uHeat; uniform sampler2D uMineral; varying vec3 vN, vW, vP;
void main() { vec3 k = abs(vN); k /= k.x + k.y + k.z; float g = dot(vec3(texture2D(uMineral, vP.zy).g, texture2D(uMineral, vP.xz).g, texture2D(uMineral, vP.xy).g), k);
  vec3 n = normalize(vN + .55 * (g - .35) * vec3(sin(vP.x * 31.), sin(vP.y * 27.), sin(vP.z * 29.))), eye = normalize(cameraPosition - vW), to = normalize(uAt + vec3(0., 1.4, 0.) - vW); float lit = pow(max(dot(n, to), 0.), 1.6), back = pow(1. - max(dot(n, eye), 0.), 3.2) * smoothstep(-.35, .4, dot(n, to));
  vec3 c = uInk * (.55 + 1.5 * g) + uEdge * uHeat * (.42 * lit * (.35 + 1.3 * g) + 1.05 * back); gl_FragColor = vec4(c, 1.); }`;
const STROKE_V = /* glsl */ `
attribute vec4 iS; uniform float uAge, uReach, uFrom, uLift; uniform vec3 uAt; varying vec2 vQ; varying vec4 vS; varying float vLive;
void main() { float a = iS.x * 6.2831853 + .16 * sin(iS.x * 43.98), big = iS.y * iS.y, e = max(0., uAge - .05 * iS.z), life = .42 + .55 * iS.w, k = clamp(e / life, 0., 1.); vec3 o = vec3(cos(a), 0., sin(a)), side = vec3(-o.z, 0., o.x); float tilt = uLift * (.10 + .95 * iS.z * iS.w);
  vec3 dir = normalize(o + vec3(0., tilt, 0.) + side * (iS.z - .5) * .28); float far = uFrom * .8 + (uReach * (.62 + .60 * iS.w) - uFrom * .8) * (1. - exp(-k * 3.6)), len = min(far - uFrom * (.72 + .3 * iS.w), uReach * (.26 + .46 * big) * (.45 + 1.0 * exp(-k * 2.4)));
  float s = position.x; vec3 p = uAt + vec3(0., .35, 0.) + dir * (far - len * (1. - s)); p.y = max(.15, p.y - 2.6 * k * k * s); p += side * sin(s * 2.6 + iS.w * 9.) * len * .06;
  vec3 wide = normalize(cross(dir, cameraPosition - p)); float w = uReach * (.007 + .021 * big) * (.12 + .88 * smoothstep(0., .72, s)) * (1. - smoothstep(.62, 1., s) * .95) * (1.2 - .5 * k) * smoothstep(0., .05, k + .02); p += wide * position.y * w; vQ = vec2(s, position.y); vS = iS; vLive = k; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const STROKE_F = /* glsl */ `
uniform highp sampler3D uSmoke; uniform vec3 uInk, uEdge; uniform float uHeat; varying vec2 vQ; varying vec4 vS; varying float vLive;
void main() { vec4 a = texture(uSmoke, vec3(vQ.x * .55 + vS.y, vQ.y * .42 + vS.z * 3., vS.w)), b = texture(uSmoke, vec3(vQ.x * .9 + vS.w, vQ.y * 1.7 + vS.y, vS.z)); float hair = .55 * a.r + .45 * b.g, r = abs(vQ.y) + .55 * (hair - .5);
  float strand = texture(uSmoke, vec3(vQ.x * .12 + vS.y, vQ.y * 2.6 + vS.z, vS.w)).g, dry = smoothstep(.12, .80, vQ.x + .95 * (strand - .42)), worn = 1. - smoothstep(.45, 1., vLive + .55 * (strand - .5) + .25 * (a.g - .5)), body = (1. - smoothstep(.70, .92, r)) * dry * worn; float rim = smoothstep(.45, .85, r) * (1. - smoothstep(.0, .75, vLive)) * (1. - .75 * vQ.x);
  vec3 c = uInk * (.7 + .5 * hair) + uEdge * uHeat * rim * .55; gl_FragColor = vec4(c * body, body); }`;
