// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-space-swept.ts sha256 5bc979c20f74 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Space, the court is swept in (Claude, 24/12/2026, round 15; before that it was folded in sheets, see r14-src/element-space-fold.ts): the hole has eaten the middle; now the front runs outward, always faster, and the
 * rest of the floor tears loose in many pieces. Each carries the court's own paving, bends and stretches along the one swirl, shows its broken underside as it rolls, burns at its rim and is gone at the edge of the
 * hole, which stays free to see. World metres from the middle. */
import { finish } from "../finish";
import * as THREE from "three";
import { clamp, ease, hash, TAU } from "../light-skill-kit";
import { DEEP_SKY } from "./element-space-deep";
import type { HoleFrame, U } from "./element-space-hole";
import { OVER } from "./element-space-end";
import { ISLE, isleAt, isleRadii, isleStands } from "./element-space-island";
import { notTheCourt } from "../lab/bare-court";
import { Plate, WIDE, widened } from "./void-plate";
export { WIDE, widened };
import { AXIS, CROWDS, FOLDS, pourAt, wellAt } from "./element-space-clock";

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** When it begins (seconds after the stab), and when the last piece is in. */
export const FOLD_AT = FOLDS, FOLD_END = FOLDS + 1.33;
/** The game's ground has no edge: what the skill breaks, sweeps in and lays down again is all of it that the eye sees, and a little more (metres from the middle; the lab's court was 25, -18.5, 15.2). */
export const X0 = 42, Z0 = -28, Z1 = 22; const RMAX = 50;
/** When a piece comes down again after the burst (`landsAt` of the clock, and its own chance). */
const LANDT = `float crowd(float r) { return ${CROWDS.map(k => `step(r, ${k.toFixed(1)})`).join(" + ")}; } float landT(float r, float seed) { return .52 + .22 * crowd(r) + .12 * (seed - .5); }`;
/** For everything that lies on the court: when the ground at k (metres from the middle) has come down, and how far that is from the edge of its piece. */
export const LAND = `uniform sampler2D uLand; vec2 landing(vec2 k) { vec2 q = vec2(k.x / ${(2 * X0).toFixed(1)} + .5, (k.y - ${Z0.toFixed(1)}) / ${(Z1 - Z0).toFixed(1)}); return q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. ? vec2(0., 9.) : textureLod(uLand, q, 0.).rg; }`;
/** Seconds after FOLD_AT at which the ground r metres from the middle tears loose, and how long it is under way. */
export const tearsAt = (r: number) => .02 + .82 * clamp((r - 5) / 25) ** .85 + .06 * clamp((r - 30) / 20);
export const LASTS_IN = .42;
/** When the ground round the hero lies level again (s after the burst). */
export const ISLE_LANDS = 1.06;
/** Beats of it: a crowd of pieces goes in. */
export const GULPS = [.20, .42, .60, .76, .90, 1.02, 1.14] as const;

const S = 7, T = 6;
/** The floor in pieces: rings and sectors, laid like bricks and pushed about by one smooth field, so that no edge is ruled and all still fit. */
export function* sweptPieces() {
  const rest: number[] = [], cell: number[] = [], how: number[] = [], ix: number[] = [], rings = [4.0]; while (rings[rings.length - 1]! < RMAX) rings.push(rings[rings.length - 1]! + 1.7 + .055 * rings[rings.length - 1]!);
  const push = (x: number, z: number): [number, number] => { const a = .62, w = (u: number, v: number, s: number) => Math.sin(u * 1.1 + s) * Math.cos(v * .93 + s * 1.7) + .6 * Math.sin(u * 2.3 - v * 1.9 + s * 2.3) + .35 * Math.sin(v * 4.1 + u * 3.3 + s); return [x + a * w(x, z, 1.3), z + a * w(z, x, 4.1)]; };
  let n = 0; for (let k = 0; k < rings.length - 1; k++) { const r0 = rings[k]!, r1 = rings[k + 1]!, mid = (r0 + r1) / 2, count = Math.max(9, Math.round(TAU * mid / ((r1 - r0) * 1.25))), off = hash(k * 3.7); const cuts = Array.from({ length: count + 1 }, (_, i) => (i % count + off + .55 * (hash(k * 9.1 + (i % count) * 2.3) - .5) + (i === count ? count : 0)) / count * TAU);
    for (let i = 0; i < count; i++) { if (i % 16 === 0) yield;
      const a0 = cuts[i]!, a1 = cuts[i + 1]!, am = (a0 + a1) / 2, [cx, cz] = push(Math.cos(am) * mid, Math.sin(am) * mid); if (Math.abs(cx) > X0 + 1.5 || cz < Z0 - 1.5 || cz > Z1 + 1.5) continue; const seed = hash(n * 1.93 + 7), size = Math.min(r1 - r0, (a1 - a0) * mid); n++;
      const P = (s: number, t: number): [number, number] => { const r = r0 + (r1 - r0) * s, a = a0 + (a1 - a0) * t; return push(Math.cos(a) * r, Math.sin(a) * r); }, put = (s: number, t: number, face: number, deep: number) => { const [x, z] = P(s, t); rest.push(x, z); cell.push(cx, cz, seed, size); how.push(s, t, face, deep); return rest.length / 2 - 1; };
      for (const face of [1, -1]) { const b = rest.length / 2; for (let v = 0; v <= T; v++) for (let u = 0; u <= S; u++) put(u / S, v / T, face, face > 0 ? 0 : 1); for (let v = 0; v < T; v++) for (let u = 0; u < S; u++) { const q = b + v * (S + 1) + u; ix.push(q, q + 1, q + S + 1, q + S + 1, q + 1, q + S + 2); } }
      const rim: [number, number][] = []; for (let u = 0; u < S; u++) rim.push([u / S, 0]); for (let v = 0; v < T; v++) rim.push([1, v / T]); for (let u = S; u > 0; u--) rim.push([u / S, 1]); for (let v = T; v > 0; v--) rim.push([0, v / T]);
      const b = rest.length / 2; for (const [s, t] of rim) { put(s, t, 0, 0); put(s, t, 0, 1); } for (let j = 0; j < rim.length; j++) { const p = b + 2 * j, q = b + 2 * ((j + 1) % rim.length); ix.push(p, p + 1, q, q, p + 1, q + 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(rest.length / 2 * 3), 3)); g.setAttribute("aRest", new THREE.Float32BufferAttribute(rest, 2)); g.setAttribute("aCell", new THREE.Float32BufferAttribute(cell, 4)); g.setAttribute("aHow", new THREE.Float32BufferAttribute(how, 4)); g.setIndex(ix); return g;
}

export class Swept {
  readonly sheet: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly under: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; /** The hole itself, round, while the court goes in. */ readonly eye: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; readonly u: U;
  private readonly vp = new THREE.Matrix4(); private readonly wide = new THREE.PerspectiveCamera(); private readonly print: Plate;
  constructor(parent: THREE.Object3D, private readonly f: HoleFrame, clouds: THREE.IUniform, galaxy: THREE.IUniform, direct: () => boolean, pieces?: THREE.BufferGeometry) {
    this.print = new Plate(WIDE, direct);
    this.u = { uAt: { value: f.centre }, uTime: f.time, uNoise: f.noise, uClouds: clouds, uGalaxy: galaxy, uPicture: { value: null }, uVP: { value: this.vp }, uHeart: { value: 0 }, uRun: { value: 0 }, uDark: { value: 0 }, uTilt: { value: 0 }, uT: { value: 0 }, uEye: { value: 1 }, uEyeOn: { value: 0 }, uSpin: { value: 0 }, /** Seconds since the burst threw it all out again; -1 while it still goes in. */ uBack: { value: -1 }, uLit: { value: 1 }, uPour: { value: 0 }, uSlip: { value: new THREE.Vector2() }, uAxis: { value: new THREE.Vector2(AXIS.dx, AXIS.dz) }, uIsle: isleRadii, uStands: isleStands, uLand: { value: null } };
    const DECL = "uniform sampler2D uNoise, uClouds, uGalaxy, uPicture; uniform vec3 uAt; uniform float uTime, uHeart, uRun, uDark, uTilt, uBack;\n" + ISLE + "\n" + DEEP_SKY;
    this.sheet = new THREE.Mesh(pieces ?? finish(sweptPieces()), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: /* glsl */ `
      attribute vec2 aRest; attribute vec4 aCell, aHow; uniform mat4 uVP; uniform vec3 uAt; uniform vec2 uSlip, uAxis, uStands; uniform float uT, uEye, uBack; varying vec4 vC, vS, vE; varying vec3 vW, vN; varying vec2 vR;
      ${LANDT}
      vec3 turn(vec3 p, vec3 a, float t) { return p * cos(t) + cross(a, p) * sin(t) + a * dot(a, p) * (1. - cos(t)); }
      float gone; 
      vec3 way(vec2 p, vec2 st) { float r0 = length(p), rc = length(aCell.xy), a = atan(p.y, p.x), far = clamp((rc - 5.) / 25., 0., 1.), T = .02 + .82 * pow(far, .85) + .06 * clamp((rc - 30.) / 20., 0., 1.) + .11 * (aCell.z - .5), u = clamp((uT - T + (rc - r0) * .026) / ${LASTS_IN.toFixed(2)}, 0., 1.), e = u * u * (.30 + .70 * u); gone = e;
        // One spiral for all of it, wound tighter the nearer; what is ahead in a piece is drawn away from what is behind, so it stretches along its own way.
        float r = mix(uEye * .55, r0, pow(1. - e, .92)), w = a + (.34 + .34 * aCell.z) * pow(e, 1.35); if (r0 < uEye * .55) r = r0; float env = smoothstep(0., .22, e) * (1. - smoothstep(.62, 1., e));
        // It lifts at the edge that is nearer, rolls about its own way and rides over the dark at its own height.
        float roll = (aCell.z - .5) * 2.2 * (st.y - .5) + (.5 + .9 * fract(aCell.z * 7.3)) * (.5 - st.x); vec2 k1 = vec2(cos(w), sin(w)) * r, o1 = k1 - uStands; float d1 = max(length(o1), .01); k1 = mix(k1, uStands + o1 / d1 * pow(d1 * d1 * d1 + 74., .3333), smoothstep(0., .10, e) * (1. - smoothstep(.55, .9, e))); return vec3(k1.x, env * (.5 + 2.1 * fract(aCell.z * 3.7) + aCell.w * roll * .95) + .03 + .05 * smoothstep(T - .22, T, uT) * sin(uT * 90. + aCell.z * 40.) * step(e, .001), k1.y); }
      void main() { if (uBack > -.5) { // Thrown out of the one point again: each flies to where it lay, turning, drops into its place and strikes. What belonged where the wound gapes does not come back: that way stays open from the first moment on.
          float rc = length(aCell.xy), s1 = aCell.z, s2 = fract(s1 * 3.7), s3 = fract(s1 * 7.3), T = landT(rc, s1), t0 = .02 + .05 * s3 + .11 * crowd(rc), b1 = clamp((uBack - t0) / (T - t0), 0., 1.), since = uBack - T, al = dot(aCell.xy, uAxis), ac = dot(aCell.xy, vec2(-uAxis.y, uAxis.x)), W = (.95 + 3.15 * exp(-pow((al + .6) / 6.4, 2.)) + .55 * exp(-pow((al - 9.) / 3.5, 2.))) * 1.55, lost = step(abs(ac), W - .25 * aCell.w); if (b1 <= 0. || lost > .5 || since > .13 * (1. - lost) * step(W + .7 * aCell.w, abs(ac))) { gl_Position = vec4(2., 2., 2., 1.); return; }
          float go = 1. - pow(1. - b1, 1.75), away = 1. - b1 * b1 * (3. - 2. * b1); vec2 dir = aCell.xy / max(rc, .1), at = aCell.xy * go + vec2(-dir.y, dir.x) * (s2 - .5) * 3.2 * b1 * (1. - b1) * 4. * .5 + uAxis * (ac > 0. ? uSlip.x : uSlip.y) * b1; float high = (1.9 + 3.6 * s2) * 4. * b1 * (1. - b1) * (1. - .2 * b1) + (since > 0. ? .16 * exp(-since * 14.) * abs(sin(since * 27.)) : 0.);
          vec3 l = vec3(aRest.x - aCell.x, -aHow.w * (.46 + .13 * aCell.w), aRest.y - aCell.y) * mix(.22, 1., smoothstep(0., .34, b1)), ax = normalize(vec3(-dir.y, .5 * (s1 - .5), dir.x) + vec3(s3 - .5, 0., s2 - .5) * .8); float tum = away * (2.6 + 4.4 * s3) * (s2 > .5 ? 1. : -1.); l = turn(l, ax, tum); vN = turn(vec3(0., 1., 0.), ax, tum); vW = uAt + vec3(at.x, high + .02, at.y) + l; vR = aRest; vS = vec4(aHow.xyz, aCell.w); vE = vec4(b1, 1. - smoothstep(0., .12, since), s1, aHow.w); vC = uVP * vec4(uAt.x + aRest.x, 0., uAt.z + aRest.y, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); vec4 up1 = projectionMatrix * viewMatrix * vec4(vW + vec3(0., .45, 0.), 1.); gl_Position.z = up1.z / up1.w * gl_Position.w; return; }
        vec3 b = way(aRest + vec2(.12, 0.), aHow.xy + vec2(.12 / aCell.w, 0.) * 0.), c = way(aRest + vec2(0., .12), aHow.xy), p = way(aRest, aHow.xy); vec2 ds = vec2(.04, 0.); vec3 q1 = way(aRest, aHow.xy + ds.xy) - p, q2 = way(aRest, aHow.xy + ds.yx) - p; p = way(aRest, aHow.xy); vec2 rad = normalize(aRest + 1e-4), tan1 = vec2(-rad.y, rad.x);
        vec3 X = (b - p) + vec3(0., (q1.y * rad.x + q2.y * tan1.x) / .04 * .12 / aCell.w, 0.), Z = (c - p) + vec3(0., (q1.y * rad.y + q2.y * tan1.y) / .04 * .12 / aCell.w, 0.); vec3 n = normalize(cross(Z, X) + vec3(0., 1e-5, 0.)); vN = n; float loose = smoothstep(0., .07, gone);
        p -= n * aHow.w * .38 * loose * (1. - .5 * gone); if (aHow.z < -.5 && loose <= 0.) p.y -= .02; vW = uAt + p; vR = aRest; vS = vec4(aHow.xyz, aCell.w); vE = vec4(gone, loose, aCell.z, aHow.w); vC = uVP * vec4(uAt.x + aRest.x, 0., uAt.z + aRest.y, 1.);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); vec4 up = projectionMatrix * viewMatrix * vec4(vW + vec3(0., .45, 0.), 1.); gl_Position.z = up.z / up.w * gl_Position.w; if (gone > .985) gl_Position = vec4(2., 2., 2., 1.); }`, fragmentShader: DECL + /* glsl */ `
      uniform float uEye, uLit, uPour; varying vec4 vC, vS, vE; varying vec3 vW, vN; varying vec2 vR;
      float rough(vec2 p) { float a = textureLod(uNoise, p * .060, 1.5).g, b = textureLod(uNoise, p * .17 + .3, 1.).r, d = textureLod(uNoise, p * .52 + .7, .5).g; a = floor(a * 7. + b * 1.2) / 7. * .6 + a * .4; return a * 1.05 + b * .42 + d * .16; }
      void main() { if (isleAt(vR) > 0. || abs(vR.x) > ${X0.toFixed(1)} || vR.y < ${Z0.toFixed(1)} || vR.y > ${Z1.toFixed(1)}) discard;
        float loose = vE.y, r = length(vW.xz - uAt.xz); vec3 n0 = textureLod(uNoise, vR * .19 + vE.z, 1.).rgb, n1 = textureLod(uNoise, vR * .62 + vE.z * 3., 0.).rgb; float edge = min(min(vS.x, 1. - vS.x), min(vS.y, 1. - vS.y)) * vS.w, out2 = step(-.5, uBack), bite = loose * (.05 + .55 * n0.r * n0.r + .22 * n1.g) * (1. - out2), d = edge - bite; if (d < 0.) discard;
        if (loose * (1. - out2) > .02 && length(vW.xz - uAt.xz - uStands) < 3.7 + 1.1 * n1.g) discard; // nothing is drawn across the ground the hero keeps
        // At the edge of the hole it burns away, from its rim inwards.
        float close = smoothstep(2.05, .98, r / max(uEye, .4)) * (1. - out2), eaten = close * 1.25 - (n0.g * .62 + n1.r * .35 + min(.35, d * .22)); if (eaten > 0.) discard;
        vec3 v = normalize(cameraPosition - vW), key = vec3(-.45, .78, .44), m = normalize(vN); if (dot(m, v) < 0.) m = -m; bool top = dot(vN, v) > 0. && vS.z > .5; float lit = clamp(dot(m, key) / key.y, .22, 1.6), heat = mix(loose * (.26 + 1.2 * smoothstep(16., 4., r)), loose * 1.15, out2); vec3 c;
        if (top) { c = clamp(textureLod(uPicture, vC.xy / vC.w * .5 + .5, 0.).rgb, 0., 30.) * uLit; c *= mix(1., (.40 + .85 * lit) * mix(.72 + .6 * n1.g, 1., out2), loose); c += c / max(uLit, .05) * vec3(.80, .56, 1.95) * uPour * out2; /* the same light as on the floor that is down already */ }
        else if (vS.z < -.5 || vS.z > .5) { float h0 = rough(vR + vE.z), hx = rough(vR + vE.z + vec2(.16, 0.)) - h0, hz = rough(vR + vE.z + vec2(0., .16)) - h0; c = mix(vec3(.15, .13, .18), vec3(.30, .27, .31), n0.g) * clamp(.62 + 3.4 * dot(vec2(hx, hz), vec2(-.64, .77)), .1, 1.9) * (.40 + .85 * lit) * (.3 + .8 * smoothstep(.6, .95, h0)); }
        else c = mix(mix(vec3(.34, .32, .37), vec3(.19, .175, .21), out2), vec3(.15, .13, .18), step(.28, vE.w)) * (.35 + 1.1 * mix(n1.r, n0.r, out2)) * (.5 + .7 * lit) * mix(1., (.12 + .55 * uLit) * (1. - .8 * smoothstep(.05, .0, abs(vE.w - .30))), out2);
        // Light of the hole on what faces it; the rim burns, white-gold near it, violet far off, never evenly.
        vec3 l = uAt + vec3(0., .4, 0.) - vW; float dl = length(l); l /= dl; c += mix(mix(vec3(.12, .07, .45), vec3(2.0, .95, .40), exp(-dl * dl / 40.)), vec3(.55, .42, 1.5) * (.10 + 2.0 * c), out2) * abs(dot(m, l)) * loose * uHeart * 4.2 / (12. + dl * dl) * (.3 + n0.g);
        float some = smoothstep(.30, .66, n0.b * .6 + n1.b * .45), wide = mix(.02, .13, n0.g * n0.g * 1.6), rim = mix(exp(-d / wide) * some + .10 * exp(-d / .5), (vS.z > .5 ? exp(-d / .035) * .30 : exp(-vE.w * 9.) * .20) * some * some, out2), eat = exp(eaten * 15.) * smoothstep(.05, .5, close); c += mix(mix(vec3(.80, .45, 2.3), vec3(3.4, 2.1, 1.1), smoothstep(15., 5., r)), vec3(2.0, 1.5, 3.7), out2) * (rim * heat + .85 * eat);
        gl_FragColor = vec4(c * (1. - uDark), 1.); }` }));
    this.under = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthFunc: THREE.AlwaysDepth, uniforms: this.u, vertexShader: `uniform vec3 uAt; varying vec3 vW; void main() { vW = uAt + vec3(position.x * ${(2 * X0).toFixed(1)}, 0., mix(${Z0.toFixed(1)}, ${Z1.toFixed(1)}, position.y + .5)); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); vec4 up = projectionMatrix * viewMatrix * vec4(vW + vec3(0., .30, 0.), 1.); gl_Position.z = up.z / up.w * gl_Position.w; }`, fragmentShader: DECL + /* glsl */ `
      varying vec3 vW;
      void main() { vec2 k0 = vW.xz - uAt.xz; if (uBack > -.5 && isleAt(k0) > 0.) discard; // the island lies over it; once the court comes back its own floor is there
        vec3 d = normalize(vW - cameraPosition), dm = normalize(uAt - cameraPosition); vec2 a = d.xz / max(-d.y, .3) - dm.xz / max(-dm.y, .3), q = vW.xz - uAt.xz, e = vec2(1.); // to the edge of the screen and past it
       
        vec3 c = deepsky(uNoise, uClouds, uGalaxy, q, a, vec2(1., 0.), uRun, vec3(50.), vec3(0.), 0., .5 + .5 * uHeart, uTime) * .80; float r = length(q + a * 14.); c += (vec3(3.2, 2.1, 1.2) * exp(-r * r / 1.6) + vec3(1.2, .50, .55) * exp(-r * r / 14.) * .5) * uHeart; gl_FragColor = vec4(mix(vec3(.004, .004, .012), min(c, 9.), e.x * e.y) * (1. - uDark), 1.); }` }));
    // The hole: black, whole and round, its light in still rings round it. It lies on the sheet and is hidden by what is folded over it.
    this.eye = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...OVER, depthTest: true, uniforms: this.u, vertexShader: "uniform vec3 uAt; uniform float uEye; varying vec2 vP; void main() { vP = position.xy * 1.95; vec3 r = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), u = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y), p = uAt + (r * vP.x + u * vP.y) * uEye; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); vec3 g = cameraPosition + (p - cameraPosition) * ((.60 - cameraPosition.y) / (p.y - cameraPosition.y)); vec4 up = projectionMatrix * viewMatrix * vec4(g, 1.); gl_Position.z = up.z / up.w * gl_Position.w; }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uEyeOn, uSpin; varying vec2 vP;
      vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
      void main() { float r = length(vP), a = atan(vP.y, vP.x); if (r > 1.94) discard; r *= 1. + .20 * (textureLod(uNoise, rot(vP / max(r, .1), uSpin * 1.3) * .22, 2.).r - .5) + .09 * (textureLod(uNoise, rot(vP / max(r, .1), uSpin * 1.7) * .62, 1.).g - .5);
        // The same swirl, drawn into its last turns: torn streams that wind in, broad on one side and thin on the other, and a hot uneven brim. No rings.
        float w = uSpin * 1.0 - 1.9 * log(max(r, .3)); vec3 n1 = textureLod(uNoise, rot(vP, w) * .105 + .3, 1.).rgb, n2 = textureLod(uNoise, rot(vP, w * 1.25 + .6) * .26 + .1, .5).rgb; float stream = smoothstep(.34, .72, n1.g * .62 + n2.r * .42), side = .55 + .75 * pow(.5 + .5 * cos(a - .5 + .9 * (r - 1.)), 1.4), out1 = 1.22 + .36 * side + .50 * (n1.r - .45), in0 = smoothstep(.975, 1.03, r), band = in0 * smoothstep(out1, 1.02, r);
        vec3 c = mix(vec3(2.4, 2.1, 3.0), mix(vec3(2.5, 1.15, .50), vec3(.55, .24, 1.05), smoothstep(1.25, 1.75, r)), smoothstep(1.0, 1.22, r)) * band * (.10 + 1.5 * stream * stream) * side; float al = max(1. - smoothstep(.985, 1.03, r), band * (.35 + .6 * stream)); gl_FragColor = vec4(c, al) * uEyeOn; }` }));
    // The hole: black and whole; the same swirl in its last turns round it. It lies on the ground and what goes in burns away at its edge.
    this.eye = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...OVER, depthTest: true, uniforms: this.u, vertexShader: "uniform vec3 uAt; uniform float uEye; varying vec2 vP; void main() { vP = position.xy * 1.95; vec3 r = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), u = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y), p = uAt + (r * vP.x + u * vP.y) * uEye; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); vec3 g = cameraPosition + (p - cameraPosition) * ((.60 - cameraPosition.y) / (p.y - cameraPosition.y)); vec4 up = projectionMatrix * viewMatrix * vec4(g, 1.); gl_Position.z = up.z / up.w * gl_Position.w; }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uEyeOn, uSpin; varying vec2 vP;
      vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
      void main() { float r = length(vP), a = atan(vP.y, vP.x); if (r > 1.94) discard; r *= 1. + .20 * (textureLod(uNoise, rot(vP / max(r, .1), uSpin * 1.3) * .22, 2.).r - .5) + .09 * (textureLod(uNoise, rot(vP / max(r, .1), uSpin * 1.7) * .62, 1.).g - .5);
        // The same swirl, drawn into its last turns: torn streams that wind in, broad on one side and thin on the other, and a hot uneven brim. No rings.
        float w = uSpin * 1.0 - 1.9 * log(max(r, .3)); vec3 n1 = textureLod(uNoise, rot(vP, w) * .105 + .3, 1.).rgb, n2 = textureLod(uNoise, rot(vP, w * 1.25 + .6) * .26 + .1, .5).rgb; float stream = smoothstep(.34, .72, n1.g * .62 + n2.r * .42), side = .55 + .75 * pow(.5 + .5 * cos(a - .5 + .9 * (r - 1.)), 1.4), out1 = 1.22 + .36 * side + .50 * (n1.r - .45), in0 = smoothstep(.975, 1.03, r), band = in0 * smoothstep(out1, 1.02, r);
        vec3 c = mix(vec3(2.4, 2.1, 3.0), mix(vec3(2.5, 1.15, .50), vec3(.55, .24, 1.05), smoothstep(1.25, 1.75, r)), smoothstep(1.0, 1.22, r)) * band * (.10 + 1.5 * stream * stream) * side; float al = max(1. - smoothstep(.985, 1.03, r), band * (.35 + .6 * stream)); gl_FragColor = vec4(c, al) * uEyeOn; }` }));
    this.under.renderOrder = 3.2; this.sheet.renderOrder = 4; this.eye.renderOrder = 4; [this.under, this.sheet, this.eye].forEach((m, i) => { m.frustumCulled = false; m.visible = false; m.name = ["space-swept-depth", "space-swept-court", "space-swept-eye"][i]!; parent.add(m); });
  }
  /** Room for the picture, made early so that taking it costs nothing but the drawing. */
  ready(r: THREE.WebGLRenderer) { this.chart(r); this.u.uPicture!.value = this.print.room(r); }
  /** The scene as it stands now, wider than the screen, without what is hidden here. */
  take(view: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; eye: THREE.PerspectiveCamera }, camera: THREE.PerspectiveCamera, hide: readonly THREE.Object3D[], show: readonly THREE.Object3D[]) {
    const r = view.renderer, gone = notTheCourt(hide, view.scene, false), all = [...gone, ...show]; this.ready(r); const seen = all.map(o => o.visible); gone.forEach(o => { o.visible = false; }); show.forEach(o => { o.visible = true; });
    try { this.u.uPicture!.value = this.print.take(r, view.scene, widened(view.eye, this.wide)); } finally { all.forEach((o, i) => { o.visible = seen[i]!; }); } widened(camera, this.wide); this.vp.multiplyMatrices(this.wide.projectionMatrix, this.wide.matrixWorldInverse);
  }
  /** Carries a picture that was taken earlier with the same eye. */
  borrow(picture: THREE.Texture | null, vp: THREE.Matrix4) { this.u.uPicture!.value = picture; this.vp.copy(vp); }
  /** Is this place (metres from the middle) on what is swept in? */
  static holds(x: number, z: number) { return Math.abs(x) < X0 && z > Z0 && z < Z1; }
  /** The ground under the hero stays. */
  static island(x: number, z: number) { return isleAt(x, z) > 0; }
  /** t seconds since it began. */
  sweep(t: number, dark: number) {
    const u = this.u, heart = (.25 + 1.5 * clamp(t / 1.2) ** 1.6) * (1 - clamp((t - 1.30) / .12)); u.uT!.value = t; u.uHeart!.value = heart; u.uRun!.value = .8 * t + .9 * t * t; u.uDark!.value = dark; u.uTilt!.value = ease(clamp((t - .10) / .4)); u.uBack!.value = -1; u.uLit!.value = 1; this.under.renderOrder = 3.2; this.under.visible = t > .03; this.sheet.visible = t < 1.36;
  }
  /** The hole by itself: how large its black is (m), how strong, how far it has turned. */
  hole(size: number, on: number, spin: number) { this.u.uSpin!.value = spin; this.u.uEye!.value = size; this.u.uEyeOn!.value = on; this.eye.visible = on > .004 && size > .05; }
  /** c seconds after the burst: all that was swallowed comes out of the point again and falls into its places; until its piece is down no place shows any floor. `lit` the lamps, `near` and `away` how far the halves have slipped. */
  thrown(c: number, lit: number, near: number, away: number) { const u = this.u; this.eye.visible = false; this.sheet.visible = c > .02 && c < 1.44; this.under.visible = c < 1.40; this.under.renderOrder = 1.4; /* the halves of the court are laid over it, piece after piece */ u.uTilt!.value = 1; u.uBack!.value = c; u.uDark!.value = 0; u.uLit!.value = lit; u.uPour!.value = .46 * pourAt(c) + .24 * wellAt(c); u.uHeart!.value = 2.6 * Math.exp(-c * 2.4); u.uRun!.value = 2.4 + c; (u.uSlip!.value as THREE.Vector2).set(near, away); }
  /** The hero may have moved since the chart of the landings was drawn. */
  stands(r: THREE.WebGLRenderer) { if (this.map) this.chart(r); }
  dispose() { this.print.dispose(); this.map?.dispose(); this.map = null; this.drawn?.scene.children.forEach((o, k) => { const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>; m.material.dispose(); if (k) m.geometry.dispose(); }); this.drawn = null; }
  hide() { this.sheet.visible = this.under.visible = this.eye.visible = false; this.u.uBack!.value = -1; }
  private map: THREE.WebGLRenderTarget | null = null; private drawn: { scene: THREE.Scene; eye: THREE.OrthographicCamera; at: THREE.Vector2 } | null = null;
  /** Drawn once, from above: for every place of the court, when its piece comes down (red) and how far it is from the edge of that piece (green). */
  private chart(r: THREE.WebGLRenderer) {
    if (this.map) { if (this.drawn!.at.distanceToSquared(isleStands.value) > .0025) this.plot(r); return; } this.map = new THREE.WebGLRenderTarget(2048, Math.round(2048 * (Z1 - Z0) / (2 * X0)), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.u.uLand!.value = this.map.texture; const scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), flat = { depthTest: false, depthWrite: false, side: THREE.DoubleSide } as const, on = `vec4(p.x / ${X0.toFixed(1)}, (p.y - ${Z0.toFixed(1)}) / ${(Z1 - Z0).toFixed(1)} * 2. - 1., 0., 1.)`;
    const all = new THREE.Mesh(this.sheet.geometry, new THREE.ShaderMaterial({ ...flat, vertexShader: `attribute vec2 aRest; attribute vec4 aCell, aHow; varying vec4 vH; varying float vT; ${LANDT} void main() { vH = vec4(aHow.xy, aCell.w, 0.); vT = landT(length(aCell.xy), aCell.z); vec2 p = aRest; gl_Position = aHow.z < .5 ? vec4(2., 2., 2., 1.) : ${on}; }`, fragmentShader: "varying vec4 vH; varying float vT; void main() { gl_FragColor = vec4(vT, min(min(vH.x, 1. - vH.x), min(vH.y, 1. - vH.y)) * vH.z, 0., 1.); }" }));
    const isle = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...flat, uniforms: { uIsle: isleRadii, uStands: isleStands }, vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: `varying vec2 vP; ${ISLE} void main() { float d = isleAt(vec2(vP.x * ${X0.toFixed(1)}, (vP.y * .5 + .5) * ${(Z1 - Z0).toFixed(1)} + ${Z0.toFixed(1)})); if (d < 0.) discard; gl_FragColor = vec4(${ISLE_LANDS.toFixed(2)}, d, 0., 1.); }` }));
    all.frustumCulled = isle.frustumCulled = false; isle.renderOrder = 1; scene.add(all, isle); this.drawn = { scene, eye, at: new THREE.Vector2(NaN, 0) }; this.plot(r);
  }
  /** Again when the hero has stepped to another place: the round spot under him comes down first, wherever it is. */
  private plot(r: THREE.WebGLRenderer) {
    const { scene, eye, at } = this.drawn!; at.copy(isleStands.value); const was = r.getRenderTarget(), old = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), auto = r.autoClear; try { r.setRenderTarget(this.map); r.setClearColor(new THREE.Color(1.22, 1, 0), 1); r.autoClear = true; r.render(scene, eye); } finally { r.setRenderTarget(was); r.setClearColor(old, alpha); r.autoClear = auto; }
  }
}
