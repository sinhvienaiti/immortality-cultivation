// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-space-sword.ts sha256 732d00b93fa5 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Space, the sword that gathers (Claude, 23/12/2026, round 2; owner: "phần kiếm tụ lực không gian… cần được làm dạng thiết kế của hồi kiếm, dạng năng lượng,
 * sấm chớp xung quanh"). As the third sword of Hoi Kiem v17: the steel itself is the light, the lamps are down, a few arcs jump from guard to point,
 * trails and small shards of space are drawn into the guard, it grows in stages, holds its breath, and breaks loose as one great body of light.
 * What makes it space: a night-dark blade with a violet-white core and indigo rims, shards with night in them, and a court that bends toward the steel.
 * World metres throughout. */
import * as THREE from "three";
import { STANDS } from "./element-space-shatter";
import { bindTone, clamp, ease, fade, hash, TAU, UP, type Sword } from "../light-skill-kit";
import { ADD, WARP } from "./element-gather-kit";
import { GATHER, HUSH, STEPS, type Moment, type Stage } from "./element-gather";
import { Bolts, Inflow, Jets, LightBody, ShockFront } from "../sword-guard-v17-kit";
import { v3, type HoleFrame, type U } from "./element-space-hole";
import type { PageLamp } from "../lab/lamp";

/** Night steel: the picked sword's own shape and carving, a streaming white-violet core down the blade, violet body, deep indigo rim.
 * Keeps every uniform of the molten steel, so the shared stage drives it as before; `uSurge` 0…1 widens the core, `uStill` calms it. */
export function nightSteel(sword: Sword) {
  const old = sword.material, m = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...old.uniforms, uSurge: { value: 0 }, uStill: { value: 0 }, uWhite: { value: 0 }, uPass: { value: -9 }, uSlitAt: { value: new THREE.Vector4(0, 0, 0, 0) }, uSlitN: { value: new THREE.Vector3(1, 0, 0) }, uSink: { value: 0 }, /** From the world into the module's own metres, in which the slit is given. */ uOwn: { value: new THREE.Matrix4() } }, vertexShader: old.vertexShader, fragmentShader: /* glsl */ `
    uniform sampler2D uMap, uNoise, uProfile; uniform vec2 uLum; uniform float uTime, uErode, uGlow, uGuard, uBody, uFill, uMelt, uSurge, uStill, uWhite, uSeed, uPass; uniform vec4 uSlitAt; uniform vec3 uSlitN; uniform float uSink; uniform mat4 uOwn;
    varying vec3 vN, vV, vP, vW, vAX, vAY, vAZ; varying vec2 vUv; varying float vY, vK, vS, vPre;
    void main() {
      if (vY < .012) discard; vec3 own = (uOwn * vec4(vW, 1.)).xyz; float outside = uSlitAt.w > .5 ? dot(own - uSlitAt.xyz, uSlitN) : 9.; if (outside < 0. || uSink > .5 && outside < 1.1 * texture2D(uNoise, own.xz * .35).r) discard; // still behind the slit; or gone into the dark it stands in
      float L = vP.y + .5, t = uTime, half1 = max(texture2D(uProfile, vec2(L, .5)).r, .004), e = min(abs(vP.z) / half1, 1.);
      float blade = 1. - smoothstep(uGuard - .035, uGuard - .005, L), along = clamp((uGuard - L) / uGuard, 0., 1.); vec2 p = vec2(vP.z, L) * uBody;
      float lip = 0.; if (uErode > .001) { float g = texture2D(uNoise, p * vec2(2.9, 1.5)).r * .55 + texture2D(uNoise, p * vec2(5., 2.6) + .4).g * .45, cut = g + min(vS * 5., .1) - .16 - .74 * vK; if (cut < 0.) discard; lip = (1. - smoothstep(0., .07, cut)) * smoothstep(0., .1, vK) + vPre * .45; }
      // Light runs from the guard to the point inside the steel.
      float w = texture2D(uNoise, vec2(p.x * 1.1 + uSeed, p.y * .35 + t * .55)).r - .5, f1 = texture2D(uNoise, vec2(p.x * .9 + w * .5, p.y * .26 + t * 1.1)).g, f2 = texture2D(uNoise, vec2(p.x * 2.4 - w * .7 + .3, p.y * .7 + t * 2.1)).g, flow = f1 * .6 + f2 * .4;
      float run = uFill * 1.2, lit = .55 + .45 * (1. - smoothstep(run - .22, run, along)), front = exp(-pow((along - run + .08) / .08, 2.)) * (1. - smoothstep(1.02, 1.18, run));
      float wide = mix(.38, .66, clamp(uSurge + uMelt, 0., 1.)) * (1. - .30 * along * along), q = e + w * .36 * (1. - .6 * uStill) - (flow - .4) * .20;
      float core = 1. - smoothstep(wide * .42, wide, q), body = 1. - smoothstep(wide * .8, wide + .34, q), vein = smoothstep(.50, .82, f2 * .7 + f1 * .4) * (1. - core), rim = smoothstep(.76, .94, e);
      vec3 c = vec3(.010, .005, .036) + vec3(.030, .012, .14) * f1;
      c += (vec3(.20, .050, 1.10) * body * (.20 + 1.0 * flow * flow * 1.7) + vec3(1.05, .50, 3.0) * vein * .8) * lit;
      c += mix(vec3(1.25, .72, 3.3), vec3(3.6, 3.2, 4.1), core * core) * core * core * (.45 + 1.05 * flow) * (lit + .9 * front);
      c = mix(c, vec3(.012, .006, .10) + vec3(.07, .04, .78) * flow * flow, rim * .92);
      // Guard and grip keep their carving: night in the hollows, light on every raised line.
      vec3 v = normalize(vV), n = normalize(vN); if (dot(n, v) < 0.) n = -n; vec3 r = reflect(-v, n); float carve = smoothstep(uLum.x, uLum.y, dot(texture2D(uMap, vUv, -.4).rgb, vec3(.3333))), fres = pow(1. - max(dot(n, v), 0.), 2.2);
      float spec = pow(max(dot(r, normalize(vec3(-.45, .8, .35))), 0.), 7.) + .6 * pow(max(dot(r, normalize(vec3(.7, .35, -.5))), 0.), 12.);
      vec3 hilt = mix(vec3(.010, .005, .050), vec3(.30, .13, 1.20), clamp(.04 + .55 * carve * carve + .45 * spec, 0., 1.)) + vec3(2.2, 1.9, 3.8) * (pow(carve, 5.5) * (.25 + .9 * flow) * (.40 + .60 * uFill) + .60 * spec * spec) + vec3(.30, .14, 1.35) * fres;
      hilt += vec3(1.5, 1.1, 3.4) * exp(-pow((L - uGuard) / .045, 2.)) * (.25 + .75 * uFill) * (.4 + flow);
      // One wave of light runs through it as it comes: from the guard to the point, over core and edges. Where it leaves the slit it is lit by it.
      { float pass = exp(-pow((along - uPass) / .13, 2.)) + .35 * exp(-max(0., uPass - along) / .30) * step(along, uPass); c += (vec3(1.5, 1.15, 3.2) * core + vec3(.9, .8, 2.0) * rim + vec3(.35, .15, 1.3) * body) * pass * blade; float lit1 = exp(-outside * 2.6) * (1. - uSink); c += vec3(1.5, 1.2, 2.7) * lit1; hilt += vec3(1.2, .9, 2.3) * lit1; }
      gl_FragColor = vec4(mix(mix(hilt, c, blade) * uGlow, vec3(3.6, 3.2, 4.9), uWhite) * mix(1., smoothstep(.2, 3.0, outside), uSink) + vec3(2.4, 1.9, 4.6) * lip, 1.);
    }` });
  sword.material = m; return m.uniforms;
}

/** Soft fire of light that peels off both edges and runs with the blade: never a shell, only what the core gives off. */
class Aura {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, f: HoleFrame) {
    const S = 48, v: number[] = [], ix: number[] = []; for (let j = 0; j <= S; j++) { v.push(j / S, -1, 0, j / S, 1, 0); if (j < S) { const i = j * 2; ix.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    this.u = { uTime: f.time, uNoise: f.noise, uA: { value: v3() }, uB: { value: v3() }, uW: { value: 1 }, uGain: { value: 1 }, uTight: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: this.u,
      vertexShader: "uniform vec3 uA, uB; uniform float uW; varying vec2 vP; varying float vL; void main() { vec3 p = mix(uA, uB, position.x), d = normalize(uB - uA), s = normalize(cross(d, cameraPosition - p)); vP = position.xy; vL = length(uB - uA); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * position.y * uW, 1.); }",
      fragmentShader: /* glsl */ `uniform sampler2D uNoise; uniform float uTime, uGain, uTight; varying vec2 vP; varying float vL;
      void main() { float x = vP.x * vL, y = abs(vP.y), sd = sign(vP.y) * .37; float w = texture2D(uNoise, vec2(x * .10 - uTime * 1.2, vP.y * .30 + sd)).r - .5, f = texture2D(uNoise, vec2(x * .16 - uTime * 2.1 + w * .3, vP.y * .55 + sd)).g * .6 + texture2D(uNoise, vec2(x * .38 - uTime * 3.4, vP.y * 1.1 + sd)).g * .4;
        float ends = smoothstep(0., .10, vP.x) * smoothstep(1., .86, vP.x), r = y / (.34 + .66 * f * (1. - .6 * uTight)), glow = exp(-y * y * 9.) * .42, tongue = exp(-r * r * 3.2) * pow(f, 1.7) * smoothstep(1., .6, y); gl_FragColor = vec4((vec3(.20, .075, 1.0) * glow + mix(vec3(.28, .10, 1.4), vec3(1.4, 1.1, 2.9), tongue * tongue) * tongue * 1.25) * ends * uGain, 1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 19; this.mesh.name = "space-aura"; parent.add(this.mesh);
  }
  set(a: THREE.Vector3, b: THREE.Vector3, w: number, gain: number, tight: number) { const u = this.u; (u.uA!.value as THREE.Vector3).copy(a); (u.uB!.value as THREE.Vector3).copy(b); u.uW!.value = w; u.uGain!.value = gain; u.uTight!.value = tight; this.mesh.visible = gain > .004; }
}

/** The picture bends toward the whole length of the steel, in waves that run inward. */
class BladeLens {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U; private readonly p = v3();
  constructor(scene: THREE.Object3D, f: HoleFrame) {
    this.u = { uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uK: { value: 0 }, uR: { value: .1 }, uTime: f.time, uNoise: f.noise };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...WARP, uniforms: this.u,
      vertexShader: "uniform vec2 uA, uB; uniform float uAspect, uR; varying vec2 vP; void main() { vec2 a = uA * vec2(uAspect, 1.) * .5, b = uB * vec2(uAspect, 1.) * .5, d = normalize(b - a + 1e-5), n = vec2(-d.y, d.x); vP = mix(a - d * uR, b + d * uR, position.x * .5 + .5) + n * position.y * uR; gl_Position = vec4(vP * vec2(1. / uAspect, 1.) * 2., 0., 1.); }",
      fragmentShader: /* glsl */ `uniform vec2 uA, uB; uniform float uAspect, uK, uR, uTime; uniform sampler2D uNoise; varying vec2 vP;
      void main() { vec2 a = uA * vec2(uAspect, 1.) * .5, b = uB * vec2(uAspect, 1.) * .5, ab = b - a; float s = clamp(dot(vP - a, ab) / max(dot(ab, ab), 1e-5), 0., 1.); vec2 o = vP - a - ab * s; float r = length(o), x = r / uR; vec2 d = o / max(r, 1e-4);
        float n = texture2D(uNoise, vec2(s * .7 + x * .15, x * .3 + uTime * .5)).r - .5, g = x * x / (.05 + x * x) * pow(max(0., 1. - x), 1.6) * (1. + .55 * sin(x * 17. + uTime * 13. + n * 5.) + 1.1 * n); gl_FragColor = vec4(d * uK * g, 0., 1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
  }
  set(a: THREE.Vector3, b: THREE.Vector3, camera: THREE.PerspectiveCamera, k: number, r: number) { this.p.copy(a).project(camera); (this.u.uA!.value as THREE.Vector2).set(this.p.x, this.p.y); this.p.copy(b).project(camera); (this.u.uB!.value as THREE.Vector2).set(this.p.x, this.p.y); this.u.uAspect!.value = camera.aspect; this.u.uK!.value = k; this.u.uR!.value = r; this.mesh.visible = Math.abs(k) > .0002; }
}

const SHARD_FRAG = /* glsl */ `
uniform sampler2D uNoise; varying vec3 vW, vL; varying float vE, vHot, vSeed;
float h12(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(cameraPosition - vW); if (dot(n, v) < 0.) n = -n;
  // A window with night behind it: it slides as the piece turns. Its cut edge is where the light is.
  vec2 q = vL.xz * .55 + n.xz * .6 + vSeed * 7.; float cloud = texture2D(uNoise, q * .35).g; vec2 g = floor(q * 5.), o = fract(q * 5.) - .5; float st = step(.70, h12(g)) * exp(-dot(o, o) * 26.);
  float sheen = pow(max(dot(reflect(-v, n), normalize(vec3(-.45, .78, .44))), 0.), 14.) + .5 * pow(max(dot(reflect(-v, n), normalize(vec3(.6, .7, -.4))), 0.), 18.), lip = pow(vE, 9.);
  gl_FragColor = vec4(vec3(.012, .006, .040) + vec3(.16, .06, .72) * cloud * cloud + vec3(1.2, 1.1, 1.9) * st + vec3(2.0, 1.65, 3.5) * lip * (.35 + vHot) + vec3(1.2, 1.05, 2.0) * sheen + vec3(.50, .26, 1.6) * vHot * .14, 1.);
}`;
const TURN = "vec3 turn(vec3 p, vec3 a, float t) { return p * cos(t) + cross(a, p) * sin(t) + a * dot(a, p) * (1. - cos(t)); }";
/** One thick splinter: an uneven five-sided plate, `aE` 1 on its cut edge and 0 in the middle of its faces. */
function splinter() {
  const P = [[-.56, -.10], [-.10, -.33], [.44, -.19], [.66, .10], [.02, .31]] as const, h = .075, pos: number[] = [], rim: number[] = [], put = (x: number, y: number, z: number, e: number) => { pos.push(x, y, z); rim.push(e); };
  for (let i = 0; i < 5; i++) { const a = P[i]!, b = P[(i + 1) % 5]!; for (const s of [1, -1]) { put(.06, s * h * 1.5, 0, 0); put(a[0], s * h, a[1], 1); put(b[0], s * h, b[1], 1); } put(a[0], h, a[1], 1); put(b[0], h, b[1], 1); put(b[0], -h, b[1], 1); put(a[0], h, a[1], 1); put(b[0], -h, b[1], 1); put(a[0], -h, a[1], 1); }
  return { pos: new THREE.Float32BufferAttribute(pos, 3), rim: new THREE.Float32BufferAttribute(rim, 1) };
}
/** Splinters of space in one draw. `path` is GLSL that sets c (centre), size, spin, hot and pull (a direction it is drawn out along) from iA, iB. */
export class Splinters {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly u: U; readonly a: THREE.InstancedBufferAttribute; readonly b: THREE.InstancedBufferAttribute;
  constructor(parent: THREE.Object3D, f: HoleFrame, readonly n: number, uniforms: U, head: string, path: string, order: number) {
    const g = new THREE.InstancedBufferGeometry(), s = splinter(); g.setAttribute("position", s.pos); g.setAttribute("aE", s.rim); g.instanceCount = n; this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute("iA", this.a); g.setAttribute("iB", this.b);
    this.u = { uTime: f.time, uNoise: f.noise, ...uniforms };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: "attribute vec4 iA, iB; attribute float aE; uniform float uTime; varying vec3 vW, vL; varying float vE, vHot, vSeed;\n" + head + TURN + /* glsl */ `
      void main() { vec3 c = vec3(0.), pull = vec3(0., 1., 0.); float size = 0., spin = 0., hot = 0., out1 = 0.;
        ${path}
        if (size < .002) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float s1 = fract(iB.w * 7.13), s2 = fract(iB.w * 13.7); vec3 l = position * vec3(.75 + .7 * s1, .8 + .7 * s2, .65 + .8 * s2); l = turn(l, normalize(vec3(s1 - .5, s2 - .4, fract(iB.w * 29.3) - .5) + .01), spin) * size; l += pull * dot(l, pull) * out1;
        vL = position * 2. + iB.w; vE = aE; vHot = hot; vSeed = iB.w; vW = c + l; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: SHARD_FRAG }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "space-splinters"; parent.add(this.mesh);
  }
  put(i: number, a: readonly [number, number, number, number], b: readonly [number, number, number, number]) { this.a.setXYZW(i, ...a); this.b.setXYZW(i, ...b); }
  done() { this.a.needsUpdate = this.b.needsUpdate = true; }
}

/** What the eye keeps of a sword too fast for it: three images of it on the way it has come, each fainter. */
class Ghosts {
  private readonly all: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  constructor(sword: Sword) {
    this.all = [0, 1, 2].map(i => { const m = new THREE.Mesh(sword.geometry, new THREE.ShaderMaterial({ ...ADD, depthTest: false, side: THREE.FrontSide, uniforms: { uGain: { value: 0 } },
      vertexShader: "varying float vF, vL; void main() { vec4 w = modelMatrix * vec4(position, 1.); vec3 n = normalize(mat3(modelMatrix) * normal); vF = 1. - abs(dot(n, normalize(cameraPosition - w.xyz))); vL = position.y; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: "uniform float uGain; varying float vF, vL; void main() { gl_FragColor = vec4((vec3(.55, .30, 1.9) * (.22 + .9 * vF) + vec3(1.3, 1.1, 1.8) * vF * vF * vF) * uGain, 1.); }" }));
      m.name = "space-ghost" + i; m.frustumCulled = false; m.visible = false; m.renderOrder = 11; sword.parent!.add(m); return m; });
  }
  show(sword: Sword, from: THREE.Vector3, k: number, on: number, gain: number) { this.all.forEach((m, i) => { const back = (i + 1) * .19, at = k - back, g = [.95, .62, .36][i]! * on * gain; m.visible = at > -.12 && g > .01; if (!m.visible) return; m.quaternion.copy(sword.quaternion); m.scale.copy(sword.scale); m.position.copy(sword.position).lerp(from, Math.min(1, back / Math.max(.05, k))); m.material.uniforms.uGain!.value = g; }); }
  hide() { for (const m of this.all) m.visible = false; }
}

const q0 = v3(), q1 = v3(), q2 = v3(), q3 = v3(), out = v3();
/** The gathering, the loosing and the giant body of light; `lightning` is shared with the rest of the skill. */
export class SpaceSword {
  readonly bolts: Bolts; private readonly inflow: Inflow; private readonly rush: Inflow; private readonly body: LightBody; private readonly gulp: Inflow; private readonly aura: Aura; private readonly lens: BladeLens; private readonly shards: Splinters; readonly tongues: Jets; private readonly fangs: Jets; private readonly flare: Jets; private readonly swell: ShockFront; private readonly crown: ShockFront; private readonly lamp: PageLamp; private steel: U | null = null;
  readonly tip = v3(); readonly butt = v3(); readonly hub = v3(); private readonly d = v3(0, 0, -1); private readonly X = v3(1); private readonly Y = v3(0, 1); private readonly side = v3(1); /** The guard, where it was loosed. */ readonly loosed = v3(); private seed = 1;
  constructor(root: THREE.Object3D, private readonly s: Stage, f: HoleFrame) {
    const warp = s.frame.pass.scene, eye = s.eye; this.bolts = new Bolts(root, eye); this.inflow = new Inflow(root, warp); this.rush = new Inflow(root, warp); this.gulp = new Inflow(root, warp); this.body = new LightBody(root); { const m = this.body.sheet.material, at = m.fragmentShader.lastIndexOf("}"); /* light runs along the thrust in swells, from the hand to the foe */ m.fragmentShader = m.fragmentShader.slice(0, at) + "float run1 = pow(.5 + .5 * sin(vX * 1.05 - uTime * 40. + vL * .8), 3.); gl_FragColor.rgb *= (.42 + 1.25 * run1) * mix(vec3(1.), vec3(1.22, .92, .72), run1 * .6); }"; } this.tongues = new Jets(root); this.fangs = new Jets(root); this.flare = new Jets(root); this.swell = new ShockFront(root, warp); this.crown = new ShockFront(root, warp); this.aura = new Aura(root, f); this.lens = new BladeLens(warp, f);
    // Trails that also bend the court under them.
    for (const w of [this.inflow.mesh, this.rush.mesh, this.gulp.mesh]) w.material.fragmentShader = w.material.fragmentShader.replace("ramp(.38 + .34 * vU", "ramp(.54 + .34 * vU").replace("+ head * .8;", "+ head * .42;");
    this.body.sheet.material.fragmentShader = this.body.sheet.material.fragmentShader.replace("heat = .24 + .6 * hot", "heat = .40 + .5 * core * (1. - uErode) + .6 * hot").replace(".2 * core * fil * fil", "(.10 + .9 * fil) * core * (1. - .8 * uErode)");
    for (const w of [this.inflow, this.rush, this.gulp]) for (const m of [w.mesh.material, w.warp.material]) { const wind = "a = iA.x + iA.z * (s * .55 + .75 * s * s)"; if (!m.vertexShader.includes(wind)) throw new Error("element-space-sword: the inflow moved"); m.vertexShader = m.vertexShader.replace(wind, "a = iA.x + iA.z * .12 * s"); } // straight in: only the black hole turns
    for (const w of [this.inflow.warp, this.rush.warp, this.gulp.warp]) w.material.fragmentShader = w.material.fragmentShader.replace("vS * .0012 * k, vS * .0008 * k", "vS * .0052 * k, vS * .0044 * k");
    this.shards = new Splinters(root, f, s.n(74), { uClock: { value: 0 }, uHub: { value: this.hub }, uDir: { value: this.d }, uLen: { value: 1 } }, "uniform float uClock, uLen; uniform vec3 uHub, uDir;\n", /* glsl */ `
        // Broken off the court round the sword, lifted, wound once round the blade and swallowed by it. iA: birth, life, bearing, radius · iB: place on the blade, size, lift, seed
        float k = (uClock - iA.x) / iA.y; if (k > 0. && k < 1.) { float f1 = fract(iB.w * 5.7), thrown = step(iB.w, .46), go = mix(1., 1. - pow(1. - min(1., k / .24), 3.), thrown), e = mix(k, max(0., (k - .16) / .84), thrown); e *= e * (.25 + .75 * e); vec3 to = uHub + uDir * uLen * iB.x, from = vec3(uHub.x + cos(iA.z) * iA.w, .12, uHub.z + sin(iA.z) * iA.w * .8); from = mix(vec3(uHub.x, .3, uHub.z), from + vec3(0., .55 * thrown * iB.z, 0.), go); vec3 o = turn(from - to, uDir, 2.6 * e * (f1 > .3 ? 1. : -1.)) * (1. - e); c = to + o + vec3(0., iB.z * sin(3.14159 * k) * (1. - .6 * k), 0.);
          pull = normalize(to - c + 1e-4); out1 = 2.4 * smoothstep(.55, .95, k); size = iB.y * smoothstep(0., .16, k) * (1. - smoothstep(.88, 1., k)); spin = iB.w * 40. + k * (5. + 6. * f1); hot = .25 + 1.3 * k * k; }`, 18);
    this.lamp = s.page!.lamp(0xa58cff, 0, 19, 2); // one of the four lamps every skill of the game shares
    bindTone(s.tone, [this.bolts.mesh, this.inflow.mesh, this.rush.mesh, this.gulp.mesh, this.body.sheet, this.body.strands, this.tongues.mesh, this.fangs.mesh, this.flare.mesh, this.swell.mesh, this.crown.mesh]); for (const w of [this.swell.warp, this.crown.warp]) { w.material.uniforms.uTime = s.tone.time; w.material.uniforms.uNoise = s.tone.grain; } for (const w of [this.inflow.warp, this.rush.warp, this.gulp.warp]) w.material.uniforms.uTime = s.tone.time;
  }
  /** The sword has arrived: it takes the night steel before anything is compiled. */
  dress() { this.steel = nightSteel(this.s.sword) as U; this.ghosts = new Ghosts(this.s.sword); }
  private ghosts: Ghosts | null = null;
  plan(seed: number) {
    if (this.steel) { let top: THREE.Object3D | null = this.s.g; while (top && !top.userData.forgeFrame) top = top.parent; if (top) (this.steel.uOwn!.value as THREE.Matrix4).copy(top.matrixWorld).invert(); }
    this.seed = seed; this.inflow.plan(6, .56, HUSH - .03, 5.2, seed + .4, 2); this.rush.plan(5, HUSH * .46, HUSH - .01, 4.6, seed + 7.1, 0, .52); this.gulp.plan(11, HUSH - .05, HUSH + .115, 5.4, seed + 3.3, 4, .125);
    for (let i = 0; i < this.shards.n; i++) { const h = (k: number) => hash(seed * 3.1 + i * 2.17 + k * 1.31), life = .95 - .35 * h(0), at = STEPS[Math.min(2, Math.floor(h(8) * 3.2))]!, birth = h(7) < .46 ? Math.min(at + .03 * h(9), HUSH - .55) : .42 + (HUSH - .10 - life - .12) * h(1) ** .75; this.shards.put(i, [birth, Math.min(life, HUSH - .03 - birth), TAU * h(2), 2.3 + 3.9 * h(3)], [-.04 + .62 * h(4) ** 1.3, .18 + .44 * h(5) ** 2.4, .5 + 1.5 * h(6), h(7)]); } this.shards.done();
    this.tongues.plan(); for (let i = 0; i < 12; i++) { const a = (i + .75 * (hash(seed + i * 3.3) - .5)) * TAU / 12, h = hash(seed * 1.7 + i * 5.1); this.tongues.add(q0.set(Math.cos(a), .10 + .35 * h, Math.sin(a) * .86).normalize(), (7.5 + 6.5 * hash(i * 2.9 + seed)) * (Math.sin(a) > .72 ? .75 : 1), 1.4 + 4.2 * h, 1.15 + .95 * hash(i * 4.7 + seed), .05 * hash(i + 6), i * .77 + seed); }
    this.flare.plan(); { const d = this.s.aim, X = q1.crossVectors(d, UP).normalize(), Y = q2.crossVectors(X, d).normalize(); let j = 0; for (const [b, many] of [[0, 3], [1, 4], [2, 5]] as const) for (let i = 0; i < many; i++, j++) { const a = (i + .7 * hash(seed + j * 4.1)) * TAU / many + b; this.flare.add(q0.copy(X).multiplyScalar(Math.cos(a)).addScaledVector(Y, .75 * Math.sin(a) + .2).addScaledVector(d, .5 * (hash(j * 3.3 + seed) - .5)).normalize(), 2.3 + 1.0 * b + 1.2 * hash(j * 1.7 + seed), .3, .55 + .16 * b, STEPS[b]! + .02 * (i % 3), j * 1.13 + seed); } }
    this.fangs.plan(); const on = Math.atan2(this.s.way.z, this.s.way.x); for (let i = 0; i < 12; i++) { const a = on + (i + .7 * (hash(seed + i * 7.7) - .5)) * TAU / 12, h = hash(seed * 2.3 + i * 3.7), ahead = Math.cos(a - on); this.fangs.add(q0.set(Math.cos(a), .10 + .42 * h, Math.sin(a) * .9).normalize(), (5.2 + 5.0 * hash(i * 1.9 + seed)) * (.82 + .38 * ahead), .8 + 2.6 * h, 1.15 + .85 * hash(i * 5.3 + seed), .04 * hash(i + 3), i * .91 + seed); }
    // Sparks close to the blade, each to its own place on it.
    const s = this.s, d = s.aim, X = q1.crossVectors(d, UP).normalize(), Y = q2.crossVectors(X, d).normalize(); for (let j = 0; j < s.n(300); j++) { const h = (k: number) => hash(seed * 41 + j * 1.7 + k), w = TAU * h(0), life = .34 + .26 * h(1), birth = Math.min(.42 + (HUSH - life - .12) * h(2) ** .7, HUSH - life), R = (1.7 + 2.9 * h(3)) * (.65 + .45 * birth / HUSH), at = s.look.length * (.45 * h(4) - .30) * (.4 + .6 * birth / HUSH), o = q3.copy(X).multiplyScalar(R * Math.cos(w)).addScaledVector(Y, R * Math.sin(w)).addScaledVector(d, 1.4 * (h(5) - .5)), y = 2.7 / .86 + d.y * at;
      if (y + o.y < .1) o.y = .1 - y; const b0 = s.realAt(birth), l0 = s.realAt(birth + life) - b0; s.motes.emit(b0, s.at.x + d.x * at + o.x, y + o.y, s.at.z + d.z * at + o.z, -o.x / l0, -o.y / l0, -o.z / l0, l0, .020 + .034 * h(6) ** 2, .02, 0, .74 + .26 * h(7), .25, .75); }
    // The last breath: dust from all round is drawn into the point.
    { const b = s.realAt(HUSH - .02), e = s.realAt(HUSH + .105), y = (s.act.high ?? 2.7) / .86; for (let j = 0; j < s.n(260); j++) { const h = (k: number) => hash(seed * 23 + j * 1.9 + k), w = TAU * h(0), life = .09 + .07 * h(1), t0 = b + (e - b - life) * h(2), R = 2.2 + 5.6 * h(3), o = q3.copy(X).multiplyScalar(R * Math.cos(w)).addScaledVector(Y, R * Math.sin(w)).addScaledVector(d, -1.5 + 5.5 * h(4)), tx = s.at.x + d.x * 2.2, ty = y + d.y * 2.2, tz = s.at.z + d.z * 2.2; if (ty + o.y < .1) o.y = .1 - ty; s.motes.emit(t0, tx + o.x, ty + o.y, tz + o.z, -o.x / life, -o.y / life, -o.z / life, life, .022 + .040 * h(6) ** 2, .02, 0, .74 + .26 * h(7), .15, .95); } }
  }
  private frame(m: Moment, f: { toWorld(v: THREE.Vector3): THREE.Vector3 }) { f.toWorld(this.tip.copy(m.tip)); f.toWorld(this.butt.copy(m.butt)); f.toWorld(this.hub.copy(m.hub)); this.d.subVectors(this.tip, this.butt).normalize(); this.X.crossVectors(this.d, UP).normalize(); this.Y.crossVectors(this.X, this.d).normalize(); this.side.crossVectors(this.d, q0.subVectors(this.s.eye.position, this.hub)).normalize(); return this.tip.distanceTo(this.butt); }
  charge(m: Moment, slit: { at: THREE.Vector3; way: THREE.Vector3 } | null = null, rise = 0) {
    const { s, hub, d, tip, side, bolts } = this, { t, k, pulse, held, live } = m, L = this.frame(m, s.place), guard = tip.distanceTo(hub), G = s.gain, F = s.flares, frame = Math.round(t * 60), born = t - STANDS, ball = born > 0 ? (.35 * ease(born / .07) + .65 * fade(born, .07, .36)) * fade(born, .22, .5) : 0, build = ease(t / 1.1) * live, w = m.L / 7, u = this.steel;
    if (u) { (u.uSlitAt!.value as THREE.Vector4).set(slit?.at.x ?? 0, slit?.at.y ?? 0, slit?.at.z ?? 0, slit ? 1 : 0); if (slit) (u.uSlitN!.value as THREE.Vector3).copy(slit.way); u.uPass!.value = t > STANDS + .05 && t < .95 ? -.15 + 1.45 * ease((t - STANDS - .05) / .42) : -9; u.uSink!.value = 0; u.uSurge!.value = .10 + .35 * k + .30 * rise * rise + .45 * pulse + .35 * held; u.uStill!.value = held; u.uGlow!.value = .80 + .25 * ball + .14 * k + .34 * rise ** 1.3 + .18 * pulse + .16 * held; u.uWhite!.value = 0; }
    const x = clamp((t - HUSH) / (GATHER - HUSH)), still = ease((x - .60) / .14); if (x > 0 && u) { u.uPass!.value = -.15 + 1.6 * ease(x / .66); u.uWhite!.value = .26 * still; u.uGlow!.value += .35 * x + .80 * still; u.uSurge!.value += .35 * still; }
    // Only a soft heart at the guard: this sword is not lit by a star, it stands in the crease of a page of night (element-space.ts `book`).
    F.add(0, m.hub, 4.6, .05 * ball * G); F.add(0, m.hub, (1.2 + .8 * pulse) * w, (.05 * build + .08 * pulse) * G);
    F.add(0, m.p, m.L * .40, (.015 * live * ease(t / .3) + .03 * held + .03 * pulse) * G);
    const sheath = ease((t + .02) / .22); this.aura.set(q0.copy(hub).addScaledVector(d, -.10 * L), q1.copy(tip).addScaledVector(d, .06 * L), L * .060, .62 * (.16 + .14 * k + .60 * rise ** 1.4 + .28 * pulse + .16 * sheath * (1 - ease((t - .5) / .4))) * sheath * G * (1 - .35 * held), held);
    this.inflow.u.uScale!.value = .72 + .34 * k; this.inflow.u.uWide!.value = 1.05; this.rush.u.uWide!.value = 1.0; const g = .85 * G * live; this.inflow.show(hub, this.X, this.Y, d, t, g); this.rush.show(hub, this.X, this.Y, d, t, t > HUSH * .42 ? g : 0);
    (this.shards.u.uHub!.value as THREE.Vector3).copy(hub); this.shards.u.uClock!.value = t; this.shards.u.uLen!.value = guard; this.shards.mesh.visible = t > .42 && t < HUSH; this.gulp.u.uWide!.value = 1.15; this.gulp.show(tip, this.X, this.Y, d, t, t > HUSH - .06 && x < .78 ? 1.35 * G : 0);
    if (!s.reduced) this.lens.set(q0.copy(hub).addScaledVector(d, -.12 * L), tip, s.eye, (.0010 + .0018 * k + .0028 * pulse) * (1 - .55 * held) * ease((t - STANDS) / .3), .10 + .07 * k + .03 * pulse);
    // The three beats: a dome of pressed air and torn light thrown over the court, each wider and harder than the last.
    for (let i = 0; i < 3; i++) { const a = t - STEPS[i]!, e = a / .50; if (a >= 0 && e < 1) this.swell.set(q0.copy(hub).setY(.08), UP, { r: .9 + [3.6, 4.6, 12.5][i]! * (1 - (1 - e) ** 3), l: [.62, .80, 2.1][i]! * fade(e, .30, .7), bow: .80, tear: .10 + .88 * ease((e - .08) / .86), gain: [.34, .40, .86][i]! * G * fade(e, .35, .6), heat: .70, shell: 3.2, bend: s.reduced ? 0 : .004 + .002 * i, seed: this.seed + i, wild: 2.4 }); }
    // Lightning: a few arcs that leap from the guard down the blade, short branches off it; new every two frames, a new road every sixth of a second.
    bolts.begin(); if (!s.reduced && t > STANDS - .02) {
      const z = L / 8; for (let j = 0; j < 3; j++) { const id = Math.floor((frame + j * 4) / 10) * 31 + j * 17 + this.seed; if (hash(id) > .55 + .35 * k + .4 * pulse) continue; const a0 = .30 * hash(id + 1), a1 = Math.min(1.04, a0 + .38 + .55 * hash(id + 2)); out.copy(side).multiplyScalar(j % 2 ? 1 : -1).addScaledVector(this.Y, .5 * hash(id + 4)).normalize(); bolts.arc(q0.copy(hub).addScaledVector(d, guard * a0), q1.copy(hub).addScaledVector(d, guard * a1), out, (.26 + .44 * hash(id + 3)) * z, .50 * z, .27 * z, (1.0 + .45 * k + .5 * pulse) * live * G, .97, id, frame, 1); }
      const n = Math.round(1 + .6 * k + 3.4 * rise * rise + 2 * pulse); for (let j = 0; j < n; j++) { const id = Math.floor((frame + j * 3) / 7) * 23 + j * 41 + this.seed; if (hash(id) > .72 + .28 * pulse) continue; const w1 = TAU * hash(id + 5), r = (.8 + 1.3 * hash(id + 6)) * z * (1 + 1.5 * rise ** 1.3 + .7 * pulse); q0.copy(hub).addScaledVector(d, guard * (.75 * hash(id + 1) - .06)); out.copy(side).multiplyScalar(Math.cos(w1) < 0 ? -1 : 1).addScaledVector(this.Y, .7 * Math.sin(w1)).normalize(); q1.copy(q0).addScaledVector(out, r).addScaledVector(d, r * (1.1 * hash(id + 7) - .2)); bolts.arc(q0, q1, d, .12 * z, (.34 + .30 * rise) * z, (.21 + .15 * rise) * z, (.95 + .5 * pulse) * live * G, .97, id, frame, 1, .95); }
      // Drawn back: all of it runs down the steel into the point.
      if (x > 0 && x < .60) for (let j = 0; j < 7; j++) { const id = 900 + Math.floor((frame + j) / 3) * 13 + j * 29 + this.seed, u0 = clamp(x * 1.25 - .15 + .5 * hash(id + 1)), sd = j % 2 ? 1 : -1; out.copy(side).multiplyScalar(sd).addScaledVector(this.Y, .8 * hash(id + 2) - .3).normalize(); q0.copy(hub).addScaledVector(d, guard * (u0 - .30)).addScaledVector(out, (.5 + 1.3 * hash(id + 3)) * z * (1 - .6 * x)); bolts.arc(q0, q1.copy(tip), out, .30 * z, .55 * z, .30 * z, 1.35 * G, .97, id, frame, 1); }
    } bolts.end();
    s.frame.lamp(0, q0.copy(m.p).addScaledVector(m.d, -.40 * m.L), q1.copy(m.p).addScaledVector(m.d, .45 * m.L), 1.45 + .5 * k + .8 * ball + .7 * pulse, (1.5 + 1.6 * ball + 1.4 * k + 2.0 * pulse) * G * ease(t / .3) * (1 - .25 * held) * (1 - .35 * still));
    this.light(hub, 1.0, (1 - .45 * still) * (10 + 26 * ball + 9 * k + 78 * rise ** 1.05 + 20 * pulse) * ease(t / .3) * G); this.loosed.copy(hub);
  }
  /** From the stab until the hole has taken over its power goes on growing: bolts spring from where it stands in the ground, out along the tear and over the slabs, in three bursts, each wider than the last. `at`: the point of the stab, `along` the tear (world). */
  strains(age: number, at: THREE.Vector3, along: THREE.Vector3) {
    const { s, bolts, hub, tip, side } = this, G = s.gain; bolts.begin(); if (!s.reduced && age > .06 && age < 1.25) { const frame = Math.round(age * 60) + 900, fades = 1 - ease((age - .85) / .40);
      [.08, .34, .60].forEach((T, b) => { const q = (age - T) / (.30 + .05 * b); if (q <= 0 || q >= 1) return; const reach = [2.6, 4.2, 6.2][b]! * (.45 + .55 * ease(q * 3)), g = [.95, 1.15, 1.40][b]! * Math.min(1, (1 - q) * 2.6) * fades * G; for (let j = 0; j < 4 + 2 * b; j++) { const id = 1300 + b * 97 + j * 31 + this.seed + Math.floor((frame + j * 3) / 8) * 7, sd = j % 2 ? 1 : -1, off = (j < 2 ? .16 : .35 + 1.0 * hash(id)) * sd, w = Math.atan2(along.z, along.x) + (j % 4 < 2 ? 0 : Math.PI) + off; if (hash(id + 3) < .12) continue; q0.copy(at).setY(.25); q1.set(at.x + Math.cos(w) * reach * (.7 + .5 * hash(id + 1)), .18, at.z + Math.sin(w) * reach * (.7 + .5 * hash(id + 1))); out.set(0, 1, 0); bolts.arc(q0, q1, out, .25 + .25 * b, .55 + .20 * b, .26 + .09 * b, g, .97, id, frame, 1, .9); } });
      for (let j = 0; j < 2 + Math.floor(age * 3); j++) { const id = 1700 + Math.floor((frame + j * 4) / 7) * 23 + j * 41 + this.seed; if (hash(id) < .22) continue; const a0 = .05 + .5 * hash(id + 1); out.copy(side).multiplyScalar(j % 2 ? 1 : -1).addScaledVector(this.Y, .5 * hash(id + 4)).normalize(); bolts.arc(q0.copy(hub).lerp(tip, a0 * .4), q1.copy(hub).lerp(at, .55 + .4 * hash(id + 2)), out, .5 + .5 * hash(id + 3), .55, .26, (1.0 + .5 * age) * fades * G, .97, id, frame, 1); }
    } bolts.end();
  }
  private light(at: THREE.Vector3, up: number, power: number) { this.lamp.position.copy(at).setY(Math.max(.9, at.y) + up); this.lamp.intensity = power; }
  /** The drive: four frames from where it lay into the ground. The steel is drawn out by its speed and leaves itself behind three times. k 0 → 1. */
  travel(m: Moment, k: number) {
    const { s, tip } = this; this.frame(m, s.steel); if (this.steel) { const u = this.steel; u.uSurge!.value = .9; u.uStill!.value = 0; u.uGlow!.value = 1.7; u.uWhite!.value = .40; u.uWide!.value = 0; u.uPass!.value = -9; }
    this.aura.set(q0.copy(this.hub).addScaledVector(this.d, -.35 * this.tip.distanceTo(this.butt)), q1.copy(tip), .62, .55 * s.gain, .3); this.light(q0.copy(tip).setY(.4), 2.4, 130 * s.gain); if (k <= 0) this.from.copy(m.p); s.flares.add(1, s.place.toLocal(q1.copy(tip)), 2.6, 1.2 * s.gain, 1, this.seed);
    // Its light runs over the slabs under it.
    s.frame.lamp(1, q0.copy(m.tip), q1.copy(m.tip).addScaledVector(m.d, -1.2 * m.L), 4.2, 26 * s.gain);
  }
  private readonly from = v3();
  /** The images it leaves behind on its way; `struck` real seconds since the blow (below 0 before), k how far it has come. */
  trail(k: number, struck: number) { this.ghosts?.show(this.s.sword, this.from, k, struck < 0 ? 1 : fade(struck, .03, .09), this.s.gain); }
  /** The spear: one body of light from where it was loosed to its point, a torn cone of pressed air round the point, the bell it left behind where it was loosed. `run` real seconds since then, `struck` since the blow. World metres. */
  spear(run: number, struck: number, tip: THREE.Vector3, foe: THREE.Vector3) {
    const { s } = this, G = s.gain, q = Math.max(0, struck), B = q3.copy(struck < 0 ? tip : foe).lerp(this.hub, struck < 0 ? .62 : .55 * (1 - ease(q / .10))), A = q2.copy(this.loosed), d = out.subVectors(foe, this.loosed).normalize(); if (B.y < .12) B.addScaledVector(d, (B.y - .12) / Math.max(.05, -d.y));
    const eaten = ease((q - .05) / .20), burnt = ease((q - .24) / .46); if (run < 0 || burnt >= 1) { this.body.hide(); this.crown.hide(); this.swell.hide(); return; }
    // The air stands open along the whole way; it goes from the launch end first. What is left stands in the ground as one body of light round the sword, until the hole takes its light over: it is eaten into threads, never dimmed.
    if (struck < 0) A.lerp(B, .10 * clamp(run * 15)); else if (struck > .045) { B.copy(this.butt).addScaledVector(d, -1.6 - 6.5 * (1 - eaten) + 2.0 * burnt); A.copy(foe).addScaledVector(d, .6).setY(.12); } // under the flash it turns round: thick and white where it stands in the ground, thin along the blade
    this.body.u.uSeed!.value = this.seed * .37; if (A.distanceTo(B) > .6) this.body.set(A, B, 1, 1.0 + .85 * ease((struck - .04) / .03) * (1 - .45 * burnt), (1.9 + 1.5 * eaten) * G * fade(q, .42, .24), Math.min(.92, .16 + .70 * burnt), .40 * burnt, .34 * fade(q, .10, .36), 1); else this.body.hide();
    if (struck < .10) { const g = fade(q, .02, .08); this.crown.set(q0.copy(struck < 0 ? tip : foe).addScaledVector(d, struck < 0 ? 1.1 : .2), d, { r: 1.25 + 9 * q, l: 5.6 * (1 - .5 * ease(q / .10)), bow: .70, tear: .40 + .5 * ease(q / .10), gain: 1.5 * G * g, heat: 1.05, shell: 2.4, lobe: .35, bend: s.reduced ? 0 : .030 * g, seed: this.seed + 5, wild: 5.5 }); } else this.crown.hide();
    { const o = 1 - (1 - clamp(run / .26)) ** 2.6; if (run < .30) this.swell.set(q1.copy(this.loosed).addScaledVector(d, .9), d, { r: 1.2 + 4.4 * o, l: 1.6 + 4.4 * o, bow: .62, tear: .34 + .72 * ease((run - .05) / .24), gain: 2.1 * G * fade(run, .06, .20), heat: 1.0 - .3 * o, shell: 2.6, lobe: .5, bend: s.reduced ? 0 : .026 * fade(run, .12, .16), seed: this.seed + 2 }); else this.swell.hide(); }
    if (run < .20) { const w = run < 1.5 / 60 ? 1 : .5 * fade(run, .03, .14), at = s.place.toLocal(q0.copy(this.loosed)).clone(); s.flares.add(1, at, 3.4, 1.0 * w * G, 1, this.seed); s.flares.add(0, at, 5.0, .34 * w * G); s.flares.add(2, at, 24, 1.0 * w * G, .012, 1); }
  }
  /** Where the steel really is once it has struck (world): light, bolts and lamps hang on it and not on where it was a frame earlier. */
  private planted() { const { s } = this, m = s.sword, L = m.scale.y; q0.set(0, 1, 0).applyQuaternion(m.quaternion); s.steel.toWorld(this.butt.copy(m.position).addScaledVector(q0, .5 * L)); s.steel.toWorld(this.tip.copy(m.position).addScaledVector(q0, -.5 * L)); this.hub.copy(this.butt).lerp(this.tip, 1 - ((m.userData.guard as number | undefined) ?? .72)); this.d.subVectors(this.tip, this.butt).normalize(); }
  /** In the wound: steel, a hard line of light along the blade as it goes in, then only its own glow. */
  after(age: number, struck: number, foe: THREE.Vector3, clip: { at: THREE.Vector3; way: THREE.Vector3 }, strain: number, on: number) {
    this.planted();
    if (this.steel) { const u = this.steel; u.uSurge!.value = Math.max(.75 * fade(age, .10, .4), .10 + .35 * strain); u.uGlow!.value = .46 + .04 * strain + .75 * fade(struck, .05, .22); u.uSink!.value = 1; u.uWhite!.value = .42 * fade(struck, .04, .16); u.uWide!.value = 0; u.uMelt!.value = .05; u.uPass!.value = -9; (u.uSlitAt!.value as THREE.Vector4).set(clip.at.x, clip.at.y, clip.at.z, on); (u.uSlitN!.value as THREE.Vector3).copy(clip.way); }
    { const g = fade(age, .05, .30) * .8 + .35 * strain; this.aura.set(q0.copy(this.hub).addScaledVector(this.d, -.2), q1.copy(foe).setY(.6), .55, g * this.s.gain * (1 - ease((age - .9) / .5)), 0); }
  }
  private giant(age: number, grow: number, foe: THREE.Vector3) {
    const { s, d, bolts, side } = this, G = s.gain, gone = ease((age - .07) / .30), A = q2.copy(this.loosed).addScaledVector(d, -.8), B = q3.copy(foe).setY(.35); d.subVectors(B, A).normalize(); A.lerp(B, .94 * gone * gone); this.X.crossVectors(d, UP).normalize(); this.Y.crossVectors(this.X, d).normalize(); side.crossVectors(d, q0.subVectors(s.eye.position, A)).normalize();
    this.body.u.uSeed!.value = this.seed * .37; this.body.set(A, B, Math.max(.25, grow), 2.1 * (1 - .25 * ease(age / .5)), 2.4 * (.70 + .30 * ease((age + .05) / .12)) * G * fade(age, .16, .22), ease((age - .14) / .40), .5 * ease((age - .10) / .4), .8 * fade(age + 8 / 60, .035, .09), 1); const L = A.distanceTo(B), power = fade(age, .12, .26), frame = Math.round(age * 60) + 200;
    bolts.begin(); if (!s.reduced && power > .02) {
      // Lightning winds round the body, thick at the guard; three arcs spring back off it.
      for (let j = 0; j < 9; j++) { const id = j * 17 + Math.floor((frame + j * 3) / 9) * 31 + this.seed, w = TAU * hash(id), u0 = .02 + .34 * hash(id + 1), u1 = Math.min(1, u0 + .42 + .5 * hash(id + 2)) * Math.max(.3, grow), flick = hash(Math.floor(frame / 2) + j * 9) > .16 ? 1 : .35; out.copy(side).multiplyScalar(Math.cos(w)).addScaledVector(this.Y, .8 * Math.sin(w) + .25).normalize(); bolts.arc(q0.copy(A).addScaledVector(d, L * Math.min(u0, u1 * .7)), q1.copy(A).addScaledVector(d, L * u1), out, (.8 + 1.3 * hash(id + 3)) * (.75 + .25 * power), .75, (j < 3 ? .20 : .14) * (.35 + .65 * power), 1.15 * power * flick * G, .97, id, frame, j % 2 ? 2 : 1); }
      if (age < .3) for (let j = 0; j < 4; j++) { const id = 400 + j * 23 + Math.floor(frame / 7) * 11, w = j * TAU / 4 + hash(id); out.copy(this.X).multiplyScalar(Math.cos(w)).addScaledVector(this.Y, Math.sin(w)).normalize(); bolts.arc(this.loosed, q1.copy(this.loosed).addScaledVector(out, 2.4 + 1.6 * hash(id + 1)).addScaledVector(d, -1.2 - 1.6 * hash(id + 2)), d, .3, .5, .24, 1.1 * fade(age, .02, .26) * G, .97, id, frame, 1); }
    }
    if (age >= 0) this.light(q0.copy(foe), 2.4, 46 * fade(age, .05, .5) * G);
  }
  /** Tongues of light and stone that the blow throws out, longest on along the thrust. */
  thrown(C: THREE.Vector3, q: number, G: number) { if (q > 0 && q < .46) this.fangs.show(q0.copy(C).setY(.4), q, .46, 2.0 * G); else this.fangs.hide(); }
  hide() { this.ghosts?.hide(); this.inflow.hide(); this.rush.hide(); this.gulp.hide(); this.body.hide(); this.tongues.hide(); this.fangs.hide(); this.flare.hide(); this.swell.hide(); this.crown.hide(); this.aura.mesh.visible = this.lens.mesh.visible = this.shards.mesh.visible = this.bolts.mesh.visible = false; this.lamp.intensity = 0; }
  /** A free lamp for the rest of the skill. */
  shine(at: THREE.Vector3, up: number, power: number) { this.light(at, up, power); }
}
