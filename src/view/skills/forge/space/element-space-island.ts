// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-space-island.ts sha256 8848be72c553 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Space, the ground the hero keeps (Claude, 24/12/2026, round 17; both judges on round 16: "a square tile, like a pasted picture"). While the court is torn away under her a ragged piece of it stays: broken along no line, thick with
 * rock below it, hanging over the deep, leaning a little to the hole; crumbs break off its edge and are drawn away. World metres. */
import * as THREE from "three";
import { clamp, ease, hash, TAU } from "../light-skill-kit";
import { v3, type HoleFrame, type U } from "./element-space-hole";
import { HERO_Z } from "./element-space-clock";
import { Splinters } from "./element-space-sword";
import { asStone } from "./element-space-dust";

const N = 64;
/** How far it reaches round her (m), every way: less toward the hole, bitten in at a few places. */
const REACH = Array.from({ length: N }, (_, i) => { const a = i / N * TAU, wave = (f: number, s: number) => { const x = i / N * f, k = Math.floor(x), q = x - k, u = q * q * (3 - 2 * q); return hash((k % f) * 3.1 + s) * (1 - u) + hash(((k + 1) % f) * 3.1 + s) * u; }; return Math.max(2.15, 2.72 + .30 * Math.abs(Math.cos(a)) - .22 * Math.max(0, -Math.sin(a)) + 1.05 * (wave(7, 2) - .5) + .75 * (wave(17, 9) - .5) + .26 * (hash(i * 5.7) - .5)); });
/** Where the hero stands, from the middle of the hole (m). In the film that was one place; in the game he steps out of the way of blows, and the ground he keeps is the ground under his feet when the floor goes. */
export const isleStands = { value: new THREE.Vector2(0, HERO_Z) };
/** Metres inside its edge (below 0: outside), from the middle of the hole. */
export function isleAt(x0: number, z: number) { const x = x0 - isleStands.value.x, oz = z - isleStands.value.y, a = ((Math.atan2(oz, x) / TAU * N) % N + N) % N, i = Math.floor(a), f = a - i; return REACH[i % N]! * (1 - f) + REACH[(i + 1) % N]! * f - Math.hypot(x, oz); }
export const ISLE = `uniform vec2 uStands; uniform float uIsle[${N}]; float isleAt(vec2 k) { vec2 o = k - uStands; float a = mod(atan(o.y, o.x) / 6.2831853 * ${N}. + ${N}., ${N}.); int i = int(a); return mix(uIsle[i], uIsle[(i + 1) % ${N}], fract(a)) - length(o); }`;
export const isleRadii = { value: REACH };

export class Island {
  private readonly mask: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private readonly crumbs: Splinters; readonly u: U;
  constructor(parent: THREE.Object3D, f: HoleFrame, picture: THREE.IUniform, vp: THREE.IUniform) {
    const pos: number[] = [], kind: number[] = [], ix: number[] = [], put = (x: number, y: number, z: number, k: number, e: number) => { pos.push(x, y, z); kind.push(k, e); return pos.length / 3 - 1; }, quad = (a: number, b: number, c: number, d: number) => ix.push(a, b, c, c, b, d);
    const M = N * 2, at = (j: number, r: number): [number, number] => { const q = j / 2, i = Math.floor(q), R = (REACH[i % N]! + REACH[Math.ceil(q) % N]!) / 2 * r, a = q / N * TAU; return [Math.cos(a) * R, Math.sin(a) * R]; };
    const rings = [0, .42, .66, .84, 1]; for (let k = 0; k < rings.length; k++) for (let j = 0; j <= M; j++) { const [x, z] = at(j % M, rings[k]!); put(x, 0, z, 0, (1 - rings[k]!) * 2.7); } for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < M; j++) quad(k * (M + 1) + j, k * (M + 1) + j + 1, (k + 1) * (M + 1) + j, (k + 1) * (M + 1) + j + 1);
    // Under the course of brick: rock in rough steps, narrower and narrower, that ends in broken teeth.
    const levels = [[1, 0], [1.01, -.05], [1, -.24], [1.035, -.28], [1.02, -.95], [.92, -1.7], [.76, -2.5], [.52, -3.4], [.18, -4.6]] as const, base = pos.length / 3; levels.forEach(([r, y], l) => { for (let j = 0; j <= M; j++) { const b = j % M, h = (k: number) => hash(b * 2.3 + l * 7.9 + k * 4.1) - .5, lump = hash(Math.floor(b / 7) * 3.7 + 5), [x, z] = at(b, r * (l < 2 ? 1 : 1 + (l < 4 ? .03 : .16) * h(1) + (l > 3 ? .16 * (lump - .5) : 0))); put(x, y * (l > 3 ? .62 + .95 * lump : 1) + (l > 3 ? .34 * h(2) : 0), z, l === 0 ? 1 : 2, -y); } }); for (let l = 0; l < levels.length - 1; l++) for (let j = 0; j < M; j++) quad(base + l * (M + 1) + j, base + l * (M + 1) + j + 1, base + (l + 1) * (M + 1) + j, base + (l + 1) * (M + 1) + j + 1);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aKind", new THREE.Float32BufferAttribute(kind, 2)); g.setIndex(ix);
    this.u = { uAt: { value: f.centre }, uNoise: f.noise, uPicture: picture, uVP: vp, uLean: { value: 0 }, uLit: { value: 1 }, uHeart: { value: 0 }, uPour: { value: 0 }, /** 1 once the court lies round it again: only the round spot she stands on is left of it. */ uSpot: { value: 0 }, uStands: isleStands, uTime: f.time };
    const PUT = `attribute vec2 aKind; uniform vec3 uAt; uniform vec2 uStands; uniform float uLean, uTime; uniform mat4 uVP; varying vec3 vW, vL; varying vec2 vK; varying vec4 vC; void main() { vK = aKind; vL = position; vec3 p = position; float z = sign(p.z) * max(0., abs(p.z) - 1.25); p.y += uLean * (.17 * z + .035 * p.x * smoothstep(1.2, 2.4, abs(p.x)) + .018 * sin(uTime * 41. + p.x * 2.) * smoothstep(1.4, 3., length(p.xz))); vC = uVP * vec4(uAt.x + uStands.x + position.x, 0., uAt.z + uStands.y + position.z, 1.); vW = vec3(uAt.x + uStands.x, 0., uAt.z + uStands.y) + p; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);`;
    // First its outline, to clear the depth of the floor that was here; then the piece itself.
    this.mask = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthFunc: THREE.AlwaysDepth, colorWrite: false, uniforms: this.u, vertexShader: PUT + " gl_Position.z = gl_Position.w * .99999; }", fragmentShader: "uniform float uSpot; varying vec3 vL; varying vec2 vK; void main() { if (uSpot > .5 && (vK.x > .5 || length(vL.xz) > 1.96)) discard; gl_FragColor = vec4(0.); }" }));
    this.body = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: PUT + " }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise, uPicture; uniform vec3 uAt; uniform float uLit, uHeart, uLean, uPour, uSpot; varying vec3 vW, vL; varying vec2 vK; varying vec4 vC;
      void main() { if (uSpot > .5 && (vK.x > .5 || length(vL.xz) > 1.96)) discard; vec3 v = normalize(cameraPosition - vW), n = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(n, v) < 0.) n = -n; vec2 q = vec2(atan(vL.z, vL.x) * 2.8, vK.y); vec3 n1 = textureLod(uNoise, q * vec2(.21, .40), .5).rgb, n2 = textureLod(uNoise, q * vec2(.70, 1.2) + .3, 0.).rgb, l = uAt + vec3(0., .6, 0.) - vW; float dl = length(l); l /= dl; vec3 c;
        if (vK.x < .5) { c = clamp(textureLod(uPicture, vC.xy / vC.w * .5 + .5, 0.).rgb, 0., 30.) * (vec3(uLit) + vec3(.80, .56, 1.95) * uPour); c = mix(c, vec3(.004, .003, .012), .88 * smoothstep(.006, .05, c.b - 1.35 * c.r) * uLean); /* what gapes in it is deep and dark */ float crumbled = smoothstep(.34, .02, vK.y + .30 * (n2.g - .5)) * uLean; c = mix(c, c * (.35 + .8 * n2.r), crumbled); c += c * mix(vec3(.6, .35, 1.6), vec3(2.6, 1.5, .8), .5) * uHeart * uLean * 9. / (20. + dl * dl) * 3.; }
        else { float course = step(vK.y, .26), joint = smoothstep(.035, .0, abs(vK.y - .265)); c = mix(vec3(.105, .10, .125), vec3(.27, .25, .28), n2.g) * (.30 + 1.3 * n1.r * n1.r * 1.7) * mix(.62, 1.15, course) * (1. - .8 * joint) * (1. - .55 * smoothstep(.05, .0, abs(n1.b - .5))) * (.25 + .9 * max(0., dot(n, normalize(vec3(-.45, .5, .62))))) * (.35 + 1.1 * uLit); c *= mix(1.25, .30, smoothstep(.5, 3.8, vK.y));
          // The hole lights what faces it; from the deep a cold breath on the teeth below.
          c += mix(vec3(.30, .16, 1.1), vec3(1.9, .95, .55), exp(-dl * dl / 70.)) * pow(max(0., dot(n, l)), 1.4) * uHeart * 14. / (26. + dl * dl) * (.3 + n2.g) + vec3(.15, .11, .48) * max(0., -n.y + .45) * smoothstep(.3, 2.0, vK.y) * (.2 + n2.r); }
        gl_FragColor = vec4(c, 1.); }` }));
    // Crumbs. iA: bearing on the edge, when, how long, seed · iB: height of the arc, size, –, seed
    this.crumbs = new Splinters(parent, f, 46, { uAt: { value: f.centre }, uC: { value: -1 }, uIsle: isleRadii, uStands: isleStands }, "uniform vec3 uAt; uniform float uC;\n" + ISLE + "\n", /* glsl */ `
        float t = (uC - iA.y) / iA.z; if (t > 0. && t < 1.) { float e = t * t * (.35 + .65 * t); vec2 d = vec2(cos(iA.x), sin(iA.x)); float R = isleAt(uStands + d * .01) ; vec3 from = uAt + vec3(uStands.x + d.x * R, -.05, uStands.y + d.y * R), to = uAt + vec3(0., .4, 0.); vec2 round1 = normalize(from.xz - to.xz + 1e-3); float side = sign(d.x + 1e-3); c = mix(from, to, e) + vec3(round1.y, 0., -round1.x) * -side * 1.9 * sin(3.14159 * e) + vec3(0., iB.x * sin(3.14159 * min(1., e * 1.3)), 0.); pull = normalize(to - c + 1e-3); out1 = 1.5 * smoothstep(.4, .9, e); size = iB.y * smoothstep(0., .12, t) * (1. - smoothstep(.70, .98, e)); spin = iB.w * 20. + t * (6. + 9. * iA.w); hot = .8 * e * e; }`, 7); asStone(this.crumbs);
    for (let i = 0; i < 46; i++) { const h = (k: number) => hash(i * 4.9 + k * 1.7 + 3), a = h(0) < .7 ? -Math.PI * h(1) : TAU * h(1); this.crumbs.put(i, [a, .20 + 1.02 * h(2), .46 + .30 * h(3), h(4)], [.5 + 1.5 * h(5), .10 + .30 * h(6) ** 2.2, 0, h(7)]); } this.crumbs.done();
    this.mask.renderOrder = 3.25; this.body.renderOrder = 3.3; [this.mask, this.body].forEach((m, i) => { m.frustumCulled = false; m.visible = false; m.name = i ? "space-island" : "space-island-outline"; parent.add(m); });
  }
  /** t seconds since the court began to tear loose; `lean` 0…1 how far it hangs free; `lit` the lamps on its picture; `heart` the light of the hole. */
  show(t: number, lean: number, lit: number, heart: number, pour = 0, spot = false) { this.u.uPour!.value = pour; this.u.uSpot!.value = spot ? 1 : 0; this.mask.visible = this.body.visible = true; this.u.uLean!.value = lean; this.u.uLit!.value = lit; this.u.uHeart!.value = heart; this.crumbs.u.uC!.value = t; this.crumbs.mesh.visible = t > .15 && t < 1.7; }
  hide() { this.mask.visible = this.body.visible = this.crumbs.mesh.visible = false; }
  static readonly settles = (c: number) => 1 - ease(clamp((c - .10) / .45));
}
