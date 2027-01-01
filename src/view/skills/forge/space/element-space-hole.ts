// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-space-hole.ts sha256 2188b3fcf7f2 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Space, the hole (Claude, 23/12/2026): light traced past a black heart, the abyss behind the court, and everything that streams in.
 * World metres. The hole lies under the court; the way in is one spiral (`INFALL`), shared by slabs, stones, streaks and foes. */
import * as THREE from "three";
import { clamp, hash, TAU } from "../light-skill-kit";
import { ADD, WARP } from "./element-gather-kit";
import { DEEP_SKY } from "./element-space-deep";

export type U = Record<string, THREE.IUniform>;
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** What every part of the hole reads: where the court breaks, where the heart lies, the plane of the light round it. */
export interface HoleFrame { centre: THREE.Vector3; hole: THREE.Vector3; e1: THREE.Vector3; e2: THREE.Vector3; n: THREE.Vector3; time: { value: number }; noise: { value: THREE.Texture }; u: U }
/** Radius of the heart (m); what looks black is 2.6 times that. */
export const HEART = 1.60, DEEP = 6.4;
/** Where everything that falls in ends: just outside what looks black. */
export const RIM = 2.75;
export function holeFrame(time: { value: number }, noise: { value: THREE.Texture }): HoleFrame {
  const f = { centre: v3(), hole: v3(), e1: v3(1), e2: v3(0, 0, 1), n: v3(0, 1, 0), time, noise } as HoleFrame;
  f.u = { uAt: { value: f.centre }, uHole: { value: f.hole }, uE1: { value: f.e1 }, uE2: { value: f.e2 }, uN: { value: f.n }, uEnd: { value: 1 }, uTime: time, uNoise: noise }; return f;
}
/** Sets the ring of light round the heart: turned to the eye far enough that no part of it passes before the black. */
export function aimHole(f: HoleFrame, camera: THREE.Camera, at: THREE.Vector3, open: number, roll: number) {
  const e = camera.matrixWorld.elements, r = v3(e[0], e[1], e[2]), up = v3(e[4], e[5], e[6]), back = v3(e[8], e[9], e[10]), c = Math.cos(roll), s = Math.sin(roll);
  f.centre.copy(at); f.e1.copy(r).multiplyScalar(c).addScaledVector(up, s); const u2 = up.clone().multiplyScalar(c).addScaledVector(r, -s); f.n.copy(u2).multiplyScalar(Math.cos(open)).addScaledVector(back, Math.sin(open)).normalize(); f.e2.crossVectors(f.e1, f.n).normalize();
  // Under the court, moved back along the view so that it stands in the middle of the gap.
  const d = at.clone().sub(camera.getWorldPosition(v3())).normalize(); f.hole.copy(at).addScaledVector(d, DEEP / -d.y);
}
export const INFALL = /* glsl */ `
uniform vec3 uAt, uHole, uE1, uE2; uniform float uEnd;
/** rest: metres from the middle of the break. e 0 → 1 over the way in; turn: radians round the heart. */
vec3 infall(vec3 rest, float e, float turn) {
  float r0 = length(rest.xz), a = atan(rest.z, rest.x) + turn * e * e, r = mix(min(uEnd, r0), r0, pow(max(0., 1. - e), .82));
  vec3 flat0 = uAt + vec3(cos(a) * r, rest.y * (1. - e), sin(a) * r), in0 = uHole + (uE1 * cos(a) + uE2 * sin(a)) * r; float k = smoothstep(.12, .92, e); return mix(flat0, in0, k * k * (3. - 2. * k));
}`;
const FI = v3(), IN = v3();
/** The same way in for the foes' matrices. */
export function infall(f: HoleFrame, x: number, y: number, z: number, e: number, turn: number, out: THREE.Vector3) {
  const r0 = Math.hypot(x, z), a = Math.atan2(z, x) + turn * e * e, end = Math.min(f.u.uEnd!.value as number, r0), r = end + (r0 - end) * Math.max(0, 1 - e) ** .82; let k = clamp((e - .12) / .80); k = k * k * (3 - 2 * k); k = k * k * (3 - 2 * k);
  FI.set(f.centre.x + Math.cos(a) * r, y * (1 - e), f.centre.z + Math.sin(a) * r); IN.copy(f.hole).addScaledVector(f.e1, Math.cos(a) * r).addScaledVector(f.e2, Math.sin(a) * r); return out.lerpVectors(FI, IN, k);
}

/** Light past the heart. Lengths in heart radii, axes of the world. `sky(p, d)` is what lies behind; `lit` how hot the ring burns. */
const TRACE = /* glsl */ `
uniform vec3 uE1, uE2, uN; uniform sampler2D uNoise; uniform float uTime, uLit, uOut, uFull;
/** Lanes of light that run all the way round: the grain is read along a very small circle, so it hardly changes with the angle and quickly with the distance. */
float lane(vec2 c, float r, float s) { return textureLod(uNoise, c * .020 + r * vec2(.10, .23) + s, 1.5).r * .56 + textureLod(uNoise, c * .026 + r * vec2(.62, .17) + s * 1.7, 2.).g * .48 + textureLod(uNoise, c * .022 + r * vec2(.29, .88) + s * 2.3, 2.).r * .22; }
vec4 ring(vec3 q, vec3 rd) {
  float r = length(q); if (r < 2.7 || r > uOut) return vec4(0.);
  vec3 h = q / r; float a = atan(dot(q, uE2), dot(q, uE1)) * .15915494, w = 1.15 * pow(3. / r, 1.5) + .08, p = fract(uTime * .30), p2 = fract(p + .5), m = abs(p * 2. - 1.);
  float t1 = 6.2831853 * (a - w * p / .30), t2 = 6.2831853 * (a - w * p2 / .30); vec2 c1 = vec2(cos(t1), sin(t1)), c2 = vec2(cos(t2), sin(t2)); float n = mix(lane(c1, r, .13), lane(c2, r, .13), m), run = mix(textureLod(uNoise, c1 * .13 + r * .03, 2.).r, textureLod(uNoise, c2 * .13 + r * .03, 2.).r, m), body = smoothstep(2.75, 3.25, r) * (1. - smoothstep(uOut * .50, uOut, r + (n - .5) * uOut * .55));
  float t = pow(3. / r, 1.6), dop = 1. / (1. - .52 * sqrt(3. / r) * dot(cross(uN, h), rd)); dop = pow(dop, 2.3); float thick = body * smoothstep(.34 - .20 * uFull, .80 - .16 * uFull, n + .22 * t), wire = smoothstep(.34, .84, n);
  vec3 c = mix(vec3(.020, .009, .11), vec3(.32, .21, .92), clamp(t * 1.25 * dop - .20, 0., 1.)); c = mix(c, vec3(1.45, .30, .62), .80 * smoothstep(uOut * .50, uOut * .86, r + (n - .5) * 1.6)); // hot rose where the disc thins out, blue-white at the heart
  float gold = smoothstep(3.25, 3.95, r) * (1. - smoothstep(4.35, 5.15, r + (n - .5) * 1.5)) * smoothstep(.30, .62, run + .25 * wire); c = mix(c, mix(vec3(.60, .17, .03), vec3(2.3, 1.22, .32), clamp(wire * 1.1, 0., 1.)), .88 * gold); // one warm band, gold to amber, torn like the rest
  c = mix(c, vec3(1.75, 1.95, 2.6), clamp(t * t * dop * 1.1 - .36, 0., 1.) * wire) * (.26 + .22 * uFull + 1.15 * wire) * mix(.55, 1.15, clamp(dop - .4, 0., 1.));
  float arc = mix(textureLod(uNoise, c1 * .30 + r * .05 + .4, 1.).g, textureLod(uNoise, c2 * .30 + r * .05 + .4, 1.).g, m); c *= .50 + .80 * smoothstep(.34, .68, run) + .55 * smoothstep(.50, .80, arc); // what is seen to go round: long swells of light, never a gap
  return vec4(c * uLit, 1.) * thick * mix(.50, .94, min(1., t));
}
/** ro may be far: the walk begins where the pull is felt. Returns light and how much is covered; d, p leave as the bent ray; gone = 1 when it falls in. */
vec4 trace(inout vec3 p, inout vec3 d, out float gone, out float near) {
  const float B = 13.; float b = dot(p, d), c0 = dot(p, p) - B * B, h = b * b - c0; gone = 0.; near = 99.; vec4 acc = vec4(0.);
  if (h < 0.) return acc; if (c0 > 0.) p += d * (-b - sqrt(h)); vec3 k = cross(p, d); float h2 = dot(k, k), side = dot(p, uN);
  for (int i = 0; i < 34; i++) {
    float r = length(p); near = min(near, r); if (r < 1.02) { gone = 1.; break; } if (r > B + .5 && dot(p, d) > 0.) break;
    float s = clamp(r * .19, .10, 1.7); d += -1.5 * h2 * p / (r * r * r * r * r) * s; vec3 q = p + d * s; float s1 = dot(q, uN);
    if (side * s1 < 0.) { vec4 l = ring(mix(p, q, side / (side - s1)), normalize(d)); acc += l * (1. - acc.a); }
    p = q; side = s1;
  }
  d = normalize(d); return acc;
}`;

/** The abyss: seen only through the break; nothing in it is near, and it is dark. */
const SKY = /* glsl */ `
float h12(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 dots(vec2 p, float some, float sharp, float t) { vec2 g = floor(p), f = p - g; float h = h12(g), h2 = h12(g + 17.3), h3 = h12(g + 41.9), s = h3 * h3 * h3 * h3; vec2 o = .16 + .68 * vec2(h2, h3); float q = dot(f - o, f - o); return step(1. - some, h) * mix(vec3(.72, .70, 1.35), vec3(1.4, 1.22, 1.15), h2) * (exp(-q * mix(sharp, sharp * .45, s)) * (.35 + 2.6 * s) + .06 * s * exp(-q * 40.)) * (.72 + .28 * sin(t * (1.5 + 4. * h) + h * 50.)); }
vec2 spun(vec2 v, float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c) * v; }
vec3 sky(vec3 p, vec3 d) { // p from the heart, metres
  float down = max(-d.y, .16); vec3 c = vec3(0.); float clear = 1.;
  for (int i = 0; i < 4; i++) {
    float D = i == 0 ? 5. : i == 1 ? 17. : i == 2 ? 46. : 120., w = i == 0 ? .050 : i == 1 ? .022 : i == 2 ? .009 : .003, S = i == 0 ? .080 : i == 1 ? .034 : i == 2 ? .0135 : .0056;
    float t = max(0., (p.y + D) / down); vec2 q = p.xz + d.xz * t; float r = length(q); q = spun(q, uTime * w * 4. / (1. + r * .02) + float(i) * 1.7); vec2 in0 = q / max(r, .1) * uTime * w * 6.;
    vec4 a = textureLod(uNoise, q * S + float(i) * .37, 0.), b = textureLod(uNoise, q * S * 2.7 + a.rb * .35 + float(i) * .21, .6); float mass = a.r * .62 + b.r * .38, vein = a.g * .5 + b.g * .5;
    // Near: black dust with a lit hem. Then a faint cloud; then the far one, small and even.
    float dust = i == 0 ? .92 * smoothstep(.50, .74, mass) : i == 1 ? .74 * smoothstep(.48, .74, mass) : i == 2 ? .45 * smoothstep(.5, .8, mass) : 0.;
    float glow = i == 0 ? .016 : i == 1 ? .060 : i == 2 ? .120 : .085; vec3 hue = i == 1 ? vec3(.34, .13, .95) : i == 2 ? vec3(.16, .15, .85) : vec3(.22, .10, .60);
    vec3 cloud = hue * glow * vein * smoothstep(.36, .72, mass) * (i == 0 ? smoothstep(.75, .5, mass) * 2.5 : 1.);
    vec3 st = i == 0 ? dots(q * .21, .055, 300., uTime) * 2.6 : i == 1 ? dots(q * .27, .15, 520., uTime) * 1.7 : i == 2 ? dots(q * .20, .60, 240., uTime) * 1.2 : dots(q * .12, .85, 150., uTime) * .65;
    c += clear * (cloud + st * (1. - dust)); clear *= 1. - dust;
  }
  return c;
}`;

/** The gap in the court, drawn over whatever stood there: its depth is put at the far end, so slabs, foes and the hero stand before it. */
export class Abyss {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, f: HoleFrame, outline: readonly THREE.Vector2[], clouds: THREE.IUniform = { value: null }, galaxy: THREE.IUniform = { value: null }) {
    const v: number[] = [0, 0, 0], ix: number[] = []; outline.forEach((p, i) => { v.push(p.x, 0, p.y); ix.push(0, i + 1, (i + 1) % outline.length + 1); }); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    this.u = { ...f.u, uLit: { value: 1 }, uOut: { value: 5.6 }, uR: { value: HEART }, uDark: { value: 0 }, uClouds: clouds, uGalaxy: galaxy, uAfter: { value: 0 }, uWide: { value: 0 }, uWell: { value: 0 }, uVeil: { value: 0 }, uWob: { value: new THREE.Vector2() }, uFull: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthFunc: THREE.AlwaysDepth, uniforms: this.u, vertexShader: "uniform vec3 uAt; varying vec3 vW; varying float vRim; void main() { vRim = step(.01, length(position)); vW = uAt + position * .986; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); gl_Position.z = gl_Position.w * .999999; }",
      fragmentShader: "uniform vec3 uHole, uAt; uniform vec2 uWob; uniform float uR, uDark, uWide, uAfter, uWell, uVeil; uniform sampler2D uClouds, uGalaxy; varying vec3 vW; varying float vRim;\n" + TRACE + SKY + DEEP_SKY + /* glsl */ `
      /** The opening a blast leaves: one looks straight down. Sheets of space hang from its rim at three depths and slide past each other, light stands in the cracks between them; under them clouds drift down and stars run
       * in straight streams to one far point. Nothing in it turns. */
      vec3 chasm(vec3 w, vec3 d) { vec3 d0 = normalize(uAt - cameraPosition); vec2 a = d.xz / max(-d.y, .25) - d0.xz / max(-d0.y, .25), o = w.xz - uAt.xz; float t = uTime * .30;
        return deepsky(uNoise, uClouds, uGalaxy, o, a, vec2(.94, -.34), t, vec3(mix(4.6, 11., uWide), 50., 50.), vec3(uTime * .9, 0., 0.), .50, .50, uTime) * .60; }

      void main() {
        if (uDark > .995) { gl_FragColor = vec4(0., 0., 0., 1.); return; } vec3 d = normalize(vW - cameraPosition), p = (vW - uHole); float gone = 0., near = 99.; vec4 l = vec4(0.);
        if (uR > .02) { p /= uR; vec3 q = p; q += uE1 * dot(q, uE1) * uWob.x + uE2 * dot(q, uE2) * uWob.y; d += uE1 * dot(d, uE1) * uWob.x + uE2 * dot(d, uE2) * uWob.y; d = normalize(d); l = trace(q, d, gone, near); p = q * uR; }
        // Light that skims the heart is gathered from the whole sky and dies toward it.
        // What falls in stays in: the heart is black whatever burns round it.
        vec3 c = gone > .5 ? vec3(0.) : sky(p, d) * smoothstep(2.3, 4.4, near) * (1. - uVeil); l *= smoothstep(2.20, 3.05, near); if (gone > .5) l = vec4(0.); // no thin circle of folded light round the black
        if (uAfter > .001) c = chasm(vW, normalize(vW - cameraPosition)) * uAfter + vec3(1.05, .30, .95) * uWell * (.30 + 1.1 * textureLod(uNoise, vW.xz * .11, 1.).g);
        c = c * (1. - l.a) * (1. - uDark) + l.rgb; gl_FragColor = vec4(c, 1.);
      }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 1; this.mesh.name = "space-abyss"; parent.add(this.mesh);
  }
}

/** Bends the drawn picture toward a point: strongest at `reach`, with waves that run inward, so the pull is seen moving. */
export class Lens {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U; private readonly p = v3();
  constructor(scene: THREE.Object3D, f: HoleFrame) {
    this.u = { uP: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uK: { value: 0 }, uSwirl: { value: 0 }, uReach: { value: .3 }, uTime: f.time, uNoise: f.noise, uWave: { value: 0 }, uCalm: { value: 0 }, uHeroAt: { value: new THREE.Vector2(9, 9) } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...WARP, uniforms: this.u, vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: /* glsl */ `
      uniform vec2 uP; uniform vec2 uHeroAt; uniform float uAspect, uK, uSwirl, uReach, uTime, uWave, uCalm; uniform sampler2D uNoise; varying vec2 vP;
      void main() { vec2 o = (vP - uP) * vec2(uAspect, 1.) * .5; float r = length(o); vec2 d = o / max(r, .001); float x = r / uReach, g = x * x / (.35 + x * x * x) * 1.15, a = atan(d.y, d.x) * .159155, n = texture2D(uNoise, vec2(a, r * .16 + uTime * .05)).r - .5;
        g *= 1. + uWave * (.20 * sin(r * 21. + uTime * 11. + n * 6.) + .9 * n); g *= smoothstep(.05, .19, length((vP - uHeroAt) * vec2(uAspect, 1.) * .5)); g *= smoothstep(uCalm * .35, uCalm + .001, r); vec2 rim = 1. - smoothstep(vec2(.80), vec2(1.), abs(vP)); g *= rim.x * rim.y; gl_FragColor = vec4((d * uK + vec2(-d.y, d.x) * uSwirl * exp(-x * .8)) * g, 0., 1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
  }
  set(at: THREE.Vector3, camera: THREE.PerspectiveCamera, k: number, swirl: number, reach: number, wave: number, hero?: THREE.Vector3, calm = 0) { this.u.uCalm!.value = calm; if (hero) { this.p.copy(hero).setY(1).project(camera); (this.u.uHeroAt!.value as THREE.Vector2).set(this.p.x, this.p.y); } this.p.copy(at).project(camera); (this.u.uP!.value as THREE.Vector2).set(this.p.x, this.p.y); this.u.uAspect!.value = camera.aspect; this.u.uK!.value = k; this.u.uSwirl!.value = swirl; this.u.uReach!.value = reach; this.u.uWave!.value = wave; this.mesh.visible = Math.abs(k) + Math.abs(swirl) > .0002; }
}

/** Light drawn in from afar. Each stream is one whole curve, always there from sixteen metres and more down to the rim: nothing at its far end, strongest where it
 * melts into the ring; light runs along it inward, the whole curve winds slowly round, comes up and goes out by itself. All wind the same way and never cross. */
export class Streams {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, f: HoleFrame, readonly n: number, bands: number, order: number) {
    const S = 52, g = new THREE.InstancedBufferGeometry(), v: number[] = [], ix: number[] = []; for (let j = 0; j <= S; j++) { v.push(j / S, -1, 0, j / S, 1, 0); if (j < S) { const i = j * 2; ix.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); } } g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.instanceCount = n;
    const a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const big = i < bands, h = (k: number) => hash(i * 3.17 + k * 1.31 + 11); a.set([15 + 8 * h(0), TAU * (big ? (i + .5 * h(1)) / bands : (i * .61803 + .1 * h(1)) % 1), .12 + (big ? .5 : .9) * h(2) ** 2, h(3)], i * 4); b.set([big ? .52 + .80 * h(4) : .115 + .125 * h(4) ** 2, big ? .85 + .25 * h(5) : .55 + .40 * h(5), .75 + .55 * h(6), big ? -.01 - h(7) : h(7)], i * 4); }
    g.setAttribute("iA", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("iB", new THREE.InstancedBufferAttribute(b, 4)); this.u = { ...f.u, uPhase: { value: 0 }, uPull: { value: 0 }, uGain: { value: 1 }, uSqueeze: { value: 0 }, uTurn: { value: 3.3 }, uTight: { value: 1 }, uOver: { value: 0 }, uHero: { value: v3(99, 0, 99) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: INFALL + /* glsl */ `
      attribute vec4 iA, iB; uniform float uPhase, uPull, uSqueeze, uTurn, uTight, uOver; uniform vec3 uHero; varying vec2 vP; varying float vK, vE, vBig, vS, vGold;
      // Over the court all the way: they go down only where it is broken, so no floor cuts them into pieces.
      vec3 at(float e, vec3 rest) { e = mix(clamp(e, 0., 1.), 1., uSqueeze); float r0 = length(rest.xz), a = atan(rest.z, rest.x) + uTurn * e * e, r = mix(min(uEnd, r0), r0, pow(max(0., 1. - e), .82)), k = 1. - smoothstep(4.6, 8.6, r);
        return mix(uAt + vec3(cos(a) * r, .12 + rest.y * (1. - e), sin(a) * r), uHole + (uE1 * cos(a) + uE2 * sin(a)) * r, k * k * (3. - 2. * k)); }
      void main() { float big = step(iB.w, 0.), u = fract(iA.w + uPhase * iB.z * .42), q = position.x, a0 = iA.y + .75 * u; vec3 rest = vec3(cos(a0) * iA.x * uTight, iA.z, sin(a0) * iA.x * .82 * uTight), p = at(q, rest), d = at(q + .012, rest) - at(q - .012, rest), side = normalize(cross(d + 1e-4, cameraPosition - p));
        float w0 = iB.x * (.35 + .85 * q) * (1. - .5 * smoothstep(.80, 1., q)), w = max(w0, 1.7 * distance(p, cameraPosition) / (projectionMatrix[1][1] * 540.)); // never thinner than the screen can hold: a finer one is only fainter, not dotted
        vP = vec2(q, position.y); vK = abs(iB.w); vBig = big; vE = q; { float r0 = length(rest.xz), rd = mix(min(uEnd, r0), r0, pow(max(0., 1. - q), .82)) / max(uEnd, .1); vGold = smoothstep(1.18, 1.46, rd) * (1. - smoothstep(1.62, 2.10, rd)) * mix(.10, .88, step(fract(vK * 5.3), .72)) * step(1., uEnd); }
        vS = smoothstep(.0, .50, q) * (1. - smoothstep(.88, 1., q)) * smoothstep(0., .26, u) * smoothstep(1., .70, u) * step(fract(iA.w * 7.3), uPull) * mix(1., smoothstep(.25, .60, uPull), big) * smoothstep(1.4, 5., distance(p.xz, uHero.xz)) * min(1., 1.6 * w0 / w); // none of them runs to the hero
        vec3 w3 = p + side * position.y * w; gl_Position = projectionMatrix * viewMatrix * vec4(w3, 1.); if (uOver > .5) { vec3 g = cameraPosition + (w3 - cameraPosition) * ((.66 - cameraPosition.y) / (w3.y - cameraPosition.y)); vec4 lay = projectionMatrix * viewMatrix * vec4(g, 1.); gl_Position.z = lay.z / lay.w * gl_Position.w; } }`,
      fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uGain, uPhase; varying vec2 vP; varying float vK, vE, vBig, vS, vGold;
      void main() { float y = vP.y, k = 1. - y * y; if (vS < .002) discard;
        // Light runs down the curve in long swells; between them it only thins, it never breaks.
        float run = textureLod(uNoise, vec2(vE * .30 - uPhase * .60 + vK * 7., vK * 3.), 1.).r, swell = .66 + .60 * smoothstep(.36, .70, run);
        if (vBig > .5) { vec3 n = textureLod(uNoise, vec2(vE * .34 - uTime * .22 + vK * 5., y * .55 + vK), 1.).rgb, m = textureLod(uNoise, vec2(vE * .80 - uTime * .46, y * 1.3 + vK * 3.), 1.).rgb; float t = k * smoothstep(.26, .85, n.g * .55 + m.r * .55 + .25 * k); gl_FragColor = vec4(mix(mix(vec3(.30, .040, .17), vec3(.07, .028, .36), smoothstep(.15, .62, vE)), mix(vec3(1.05, .36, .72), vec3(.62, .56, 1.45), smoothstep(.45, .85, vE)), t * t) * t * 1.25 * vS * swell * uGain * (.05 + 1.05 * vE * vE), 1.); }
        else { float core = exp(-y * y * 4.); gl_FragColor = vec4((mix(vec3(.24, .11, .72), vec3(1.0, .88, 1.6), swell * .55 * vE) * core * .62 + vec3(.08, .03, .32) * k) * vS * swell * uGain * (.05 + .95 * vE * vE), 1.); }
        float lum = dot(gl_FragColor.rgb, vec3(.34, .42, .24)); gl_FragColor.rgb = mix(gl_FragColor.rgb, lum * mix(vec3(1.9, .62, .14), vec3(1.75, 1.08, .36), clamp(lum * 1.6, 0., 1.)) * 1.35, vGold); }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "space-streams"; parent.add(this.mesh);
  }
  set(phase: number, pull: number, squeeze: number, gain: number) { this.u.uPhase!.value = phase; this.u.uPull!.value = pull; this.u.uSqueeze!.value = squeeze; this.u.uGain!.value = gain; this.mesh.visible = pull > .001 && gain > .004; }
}

/** Broken stone on the same way in, dark against the light. */
export class Stones {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, f: HoleFrame, readonly n: number) {
    const base = new THREE.IcosahedronGeometry(1, 1), p = base.getAttribute("position"); for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 31) * 7 + Math.round(p.getY(i) * 29) * 13 + Math.round(p.getZ(i) * 37) * 3, s = .66 + .5 * hash(k); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * .72, p.getZ(i) * s * .9); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", p); g.instanceCount = n; const a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const h = (k: number) => hash(i * 2.71 + k * 1.9 + 5); a.set([4.5 + 13 * h(0), TAU * h(1), .1 + 1.6 * h(2) ** 2, h(3)], i * 4); b.set([.07 + .52 * h(4) ** 3.4, h(5), .7 + .6 * h(6), h(7)], i * 4); }
    g.setAttribute("iA", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("iB", new THREE.InstancedBufferAttribute(b, 4)); this.u = { ...f.u, uPhase: { value: 0 }, uPull: { value: 0 }, uSqueeze: { value: 0 }, uGlow: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: INFALL + /* glsl */ `
      attribute vec4 iA, iB; uniform float uPhase, uPull, uSqueeze; varying vec3 vW, vL; varying float vE;
      vec3 turn(vec3 p, vec3 a, float t) { return p * cos(t) + cross(a, p) * sin(t) + a * dot(a, p) * (1. - cos(t)); }
      void main() { float u = fract(iA.w + uPhase * iB.z * .8), e = u * u * (.4 + .6 * u); e = mix(e, 1., uSqueeze); vec3 rest = vec3(cos(iA.y) * iA.x, iA.z + 1.4 * smoothstep(0., .25, u) * iB.w, sin(iA.y) * iA.x * .82), c = infall(rest, e, 3. + iB.y); float on = step(fract(iA.w * 5.7), uPull) * smoothstep(0., .1, u) * (1. - smoothstep(.86, 1., e));
        vec3 l = turn(position, normalize(vec3(iB.y - .5, iB.w - .4, iB.z - .9) + .01), u * 14. + iB.w * 9.) * iB.x * on; vL = position * 1.3 + iB.y * 9.; vE = e; vW = c + l; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); if (on < .01) gl_Position = vec4(2., 2., 2., 1.); }`, fragmentShader: /* glsl */ `
      uniform vec3 uHole; uniform sampler2D uNoise; uniform float uGlow; varying vec3 vW, vL; varying float vE;
      void main() { vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(cameraPosition - vW); if (dot(n, v) < 0.) n = -n; vec3 l = uHole - vW; float d = length(l); l /= d; vec3 t = texture2D(uNoise, vL.xy * .21 + vL.z * .1).rgb; vec3 c = vec3(.060, .058, .066) * (.5 + t.r) * (.25 + .75 * max(0., dot(n, vec3(-.45, .78, .44)))) * (1. - .75 * vE); float rim = pow(1. - max(dot(n, v), 0.), 2.); c += vec3(.62, .48, 1.35) * uGlow * (max(dot(n, l), 0.) * .8 + rim * .35) * 14. / (14. + d * d); gl_FragColor = vec4(c, 1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 4; this.mesh.name = "space-stones"; parent.add(this.mesh);
  }
  set(phase: number, pull: number, squeeze: number, glow: number) { this.u.uPhase!.value = phase; this.u.uPull!.value = pull; this.u.uSqueeze!.value = squeeze; this.u.uGlow!.value = glow; this.mesh.visible = pull > .001; }
}

/** Dust and light dragged over the court from far outside, in streaks that quicken: the floor itself seems to run. */
export class Draft {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, f: HoleFrame, inner: number, outer: number, order: number) {
    const A = 96, B = 10, v: number[] = [], ix: number[] = []; for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { v.push(a / A, b / B, 0); if (a < A && b < B) { const i = b * (A + 1) + a; ix.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    this.u = { ...f.u, uPhase: { value: 0 }, uGain: { value: 1 }, uIn: { value: inner }, uOut: { value: outer }, uHero: { value: v3(99, 0, 99) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: "uniform vec3 uAt; uniform float uIn, uOut; varying vec2 vP; varying vec3 vW; void main() { float a = position.x * 6.2831853, r = mix(uIn, uOut, position.y); vP = position.xy; vW = uAt + vec3(cos(a) * r, .10 + .5 * position.y, sin(a) * r * .86); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }",
      fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform vec3 uHero; uniform float uPhase, uGain, uIn, uOut; varying vec2 vP; varying vec3 vW;
      void main() { float r = mix(uIn, uOut, vP.y), l = log(r), a = vP.x - .10 * l; vec3 n = textureLod(uNoise, vec2(a * 5., l * .34 + uPhase * .30), 1.).rgb, m = textureLod(uNoise, vec2(a * 12. + n.r * .15, l * .62 + uPhase * .62), 1.).rgb, h = textureLod(uNoise, vec2(a * 2., l * .5 + uPhase * .16), 1.).rgb;
        float t = smoothstep(.48, .86, m.r * .52 + n.g * .36 + h.r * .30) * smoothstep(1., .70, vP.y) * smoothstep(0., .16, vP.y) * smoothstep(1.6, 3.4, distance(vW.xz, uHero.xz)), hot = t * t * smoothstep(.75, .15, vP.y); vec3 c = mix(vec3(.050, .042, .085), vec3(.13, .095, .30), hot) * t; gl_FragColor = vec4(c, t * .48) * uGain; }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "space-draft"; parent.add(this.mesh);
  }
  set(phase: number, gain: number, hero: THREE.Vector3) { this.u.uPhase!.value = phase; this.u.uGain!.value = gain; (this.u.uHero!.value as THREE.Vector3).copy(hero); this.mesh.visible = gain > .004; }
}
