// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-space-court.ts sha256 785c5fc29d35 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Space, the court that breaks (Claude, 23/12/2026). The picture of the court as it is drawn (taken once, without foes or light) is cut into thick
 * uneven slabs; each carries its piece of the picture on its face, slips out of line, tips, and falls into the heart from the middle outward.
 * At rest a slab shows exactly what was there, so the break needs no trick at the start and none at the end. */
import * as THREE from "three";
import { hash, TAU } from "../light-skill-kit";
import { INFALL, type HoleFrame, type U } from "./element-space-hole";
import { shutAt } from "./element-space-mirror";
import { BURN } from "./element-space-end";
import { AXIS } from "./element-space-clock";
import { WIDE, widened } from "./element-space-swept";
import { notTheCourt } from "../lab/bare-court";
import { Plate } from "./void-plate";

export interface Slab { x: number; z: number; r: number; rho: number; seed: number }
export type Poly = THREE.Vector2[];
export const rnd = (s: number) => { let k = s; return () => { k = k * 16807 % 2147483647; return k / 2147483647; }; };
export const area = (p: Poly) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]!; a += p[i]!.x * q.y - q.x * p[i]!.y; } return a / 2; };
export const middle = (p: Poly) => { let a = 0, x = 0, y = 0; for (let i = 0; i < p.length; i++) { const o = p[i]!, q = p[(i + 1) % p.length]!, c = o.x * q.y - q.x * o.y; a += c; x += (o.x + q.x) * c; y += (o.y + q.y) * c; } return new THREE.Vector2(x / (3 * a), y / (3 * a)); };
/** Cuts by the line through o along d. */
export function cut(p: Poly, o: THREE.Vector2, d: THREE.Vector2): [Poly, Poly] {
  const l: Poly = [], r: Poly = [], s = (q: THREE.Vector2) => (q.x - o.x) * d.y - (q.y - o.y) * d.x;
  for (let i = 0; i < p.length; i++) { const a = p[i]!, b = p[(i + 1) % p.length]!, sa = s(a), sb = s(b); if (sa <= 0) l.push(a); if (sa >= 0) r.push(a); if (sa * sb < 0) { const m = a.clone().lerp(b, sa / (sa - sb)); l.push(m); r.push(m); } }
  return [l, r];
}
/** How strong a crack runs along an edge (0…1), its own chance, and which side of the line this piece lies on. Edges on one cut share it, so a crack is one long line; most of them are hardly there,
 * the ones that pass close by the middle are the great ones. */
export function crackOf(a: THREE.Vector2, b: THREE.Vector2, near = .95): readonly [number, number, number] {
  let nx = b.y - a.y, ny = a.x - b.x; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; let side = 1; if (nx < 0 || (nx === 0 && ny < 0)) { nx = -nx; ny = -ny; side = -1; } const off = nx * a.x + ny * a.y, key = Math.round(Math.atan2(ny, nx) * 40) * 1.7 + Math.round(off * 9) * .37, h = hash(key), h2 = hash(key + 5.3);
  return [Math.abs(off) < near ? .62 + .38 * h : h > .70 ? .14 + .52 * (h - .70) / .30 : 0, h2, side];
}
/** Reach of the break round its middle: 14 m to the sides, short of the hero toward the eye. */
export const reachAt = (a: number, wide = 15, far = 13.2, near = 7.3) => 1 / Math.sqrt((Math.cos(a) / wide) ** 2 + (Math.sin(a) / (Math.sin(a) > 0 ? near : far)) ** 2);
/** `coarse`: the same outline in few, large pieces (the number picks the pattern). */
export function fracture(seed = 5, coarse = 0): { outline: Poly; slabs: Poly[] } {
  let R = rnd(seed * 7919 + 13), outline: Poly = []; const N = 34; for (let i = 0; i < N; i++) { const a = (i + .7 * (R() - .5)) / N * TAU, k = reachAt(a) * (i % 2 ? .84 + .10 * R() : .96 + .10 * R()); outline.push(new THREE.Vector2(Math.cos(a) * k, Math.sin(a) * k)); }
  if (coarse) R = rnd(coarse * 6151 + 29); let out: Poly[] = [outline]; const split = (o: THREE.Vector2, d: THREE.Vector2, only?: (p: Poly) => boolean) => { const next: Poly[] = []; for (const p of out) { if (only && !only(p)) { next.push(p); continue; } for (const q of cut(p, o, d)) if (q.length > 2 && Math.abs(area(q)) > .02) next.push(q); } out = next; };
  // Long cracks that run through the middle, never two at the same angle or through the same point.
  const lines = coarse ? 2 : 5; for (let i = 0; i < lines; i++) { const jit = R(), a = i ? (i + .8 * (jit - .5)) / lines * Math.PI + (coarse ? .35 : 0) + (coarse ? 0 : 1.1) : Math.atan2(AXIS.dz, AXIS.dx); /* the first crack is the line of the thrust */ split(new THREE.Vector2((R() - .5) * 2.4 * Math.sign(i), (R() - .5) * 1.7 * Math.sign(i)), new THREE.Vector2(Math.cos(a), Math.sin(a))); }
  // Then each piece breaks across its long side until it is small enough for its place: slivers at the middle, plates at the rim, uneven everywhere.
  const done: Poly[] = [], want = (r: number) => coarse ? (3.0 + .098 * r ** 2.0) * (.70 + 1.2 * R() ** 1.4) : (1.15 + .082 * r ** 2.0) * (.36 + 2.3 * R() ** 1.7); let todo = out.map(p => ({ p, a: want(middle(p).length()) }));
  while (todo.length) { const { p, a } = todo.pop()!, m = middle(p); if (Math.abs(area(p)) < a * 1.35) { done.push(p); continue; }
    let L = 0, d = new THREE.Vector2(1, 0); for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) { const e = p[i]!.distanceTo(p[j]!); if (e > L) { L = e; d = p[j]!.clone().sub(p[i]!).normalize(); } }
    const w = Math.atan2(d.y, d.x) + Math.PI / 2 + (R() - .5) * 1.25; for (const q of cut(p, m.clone().addScaledVector(d, (R() - .5) * .34 * L), new THREE.Vector2(Math.cos(w), Math.sin(w)))) if (q.length > 2 && Math.abs(area(q)) > .03) todo.push({ p: q, a: want(middle(q).length()) }); }
  return { outline, slabs: done };
}

/** Seconds after the blow. All the middle (rho < CORE) is gone in one breath, so the light under it stands whole; the rows round it follow one after another; whatever lies past FAST only strains toward the hole. */
export const CORE = .64;
/** The hole bites three times more, each time a wider row of the court at once: when, and how far out it reaches. */
export const BITES = [[.92, .72], [1.18, .80], [1.40, .88]] as const;
export const FAST = .88;
export const TAKE = (rho: number, seed: number) => rho < CORE ? .12 + .66 * (rho / CORE) ** 1.2 + .10 * (seed - .5) : BITES.find(b => rho < b[1])![0] + .13 * seed;
/** The hole opens out of the tear: at first it is long along it and narrow across, and only then grows round. x, z from the middle. */
export const takeAt = (x: number, z: number, rho: number, seed: number) => { const r = Math.hypot(x, z) || 1, across = Math.abs(z * AXIS.dx - x * AXIS.dz) / r, k = Math.min(1, Math.max(0, (rho - .22) / .42)), shape = .62 + .66 * across; return TAKE(rho < CORE ? Math.min(CORE - .001, rho * (shape + (1 - shape) * k * k * (3 - 2 * k))) : rho, seed); };
export const LASTS = (rho: number, seed: number) => rho < CORE ? .34 + .16 * rho + .10 * seed : .34 + .14 * rho + .10 * seed;

export class Court {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; /** The same pieces while they fall, drawn again before the light they fall through. */ readonly over: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U; readonly outline: Poly; readonly count: number;
  /** Every edge of every piece: ax, az, bx, bz, when it shuts, how strong a crack it is. */
  readonly seams: readonly (readonly [number, number, number, number, number, number])[];
  private readonly print: Plate; private readonly vp = new THREE.Matrix4(); private readonly wide = new THREE.PerspectiveCamera();
  constructor(parent: THREE.Object3D, f: HoleFrame, direct: () => boolean) {
    this.print = new Plate(WIDE, direct); const { outline, slabs } = fracture(5); this.outline = outline; this.count = slabs.length; const R = rnd(4243);
    const seams: [number, number, number, number, number, number][] = [], crack: number[] = [], pos: number[] = [], nor: number[] = [], mid: number[] = [], how: number[] = [], kind: number[] = [];
    for (const p of slabs) {
      if (area(p) < 0) p.reverse(); const c = middle(p), rho = c.length() / reachAt(Math.atan2(c.y, c.x)), seed = R(), s2 = R(), big = Math.sqrt(Math.abs(area(p))), thick = (.22 + .34 * big) * (.75 + .6 * R()), T = rho < FAST ? takeAt(c.x, c.y, rho, seed) : 99, D = LASTS(rho, seed), whole = shutAt(c.x, c.y) + .09 * (s2 - .5); // home again with the mirror that stood over it
      let line: readonly [number, number, number] = [0, 0, 1]; const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, k: number, e: number) => { pos.push(x - c.x, y, z - c.y); nor.push(nx, ny, nz); mid.push(c.x, c.y, whole, thick); how.push(T, D, seed, s2); kind.push(k, e, rho); crack.push(line[0], line[1], line[2]); };
      const B = Math.min(.09, .10 * big);
      const n = p.length;
      for (let i = 0; i < n; i++) {
        const a = p[i]!, b = p[(i + 1) % n]!, e = b.clone().sub(a), l = e.length() || 1; e.divideScalar(l); const cr = crackOf(a, b); if (l > .5 && rho < 1.02) seams.push([a.x, a.y, b.x, b.y, whole, cr[0]]); const ox = e.y, oz = -e.x, h = (c.x - a.x) * -ox + (c.y - a.y) * -oz; const inn = (q: THREE.Vector2) => q.clone().lerp(c, B / Math.max(h, B * 1.5)), ai = inn(a), bi = inn(b);
        line = cr;
        // Face, bevel, wall, underside. Seen from above the outline runs so that the face looks up.
        put(c.x, 0, c.y, 0, 1, 0, 0, h); put(bi.x, 0, bi.y, 0, 1, 0, 0, B); put(ai.x, 0, ai.y, 0, 1, 0, 0, B);
        const bx = ox * .66, bz = oz * .66, by = .75; put(ai.x, 0, ai.y, bx, by, bz, 1, B); put(bi.x, 0, bi.y, bx, by, bz, 1, B); put(b.x, -B * .8, b.y, bx, by, bz, 1, 0); put(ai.x, 0, ai.y, bx, by, bz, 1, B); put(b.x, -B * .8, b.y, bx, by, bz, 1, 0); put(a.x, -B * .8, a.y, bx, by, bz, 1, 0);
        const w = .82 + .1 * R(), al = a.clone().lerp(c, 1 - w), bl = b.clone().lerp(c, 1 - w); put(a.x, -B * .8, a.y, ox, .1, oz, 2, 0); put(b.x, -B * .8, b.y, ox, .1, oz, 2, 0); put(bl.x, -thick, bl.y, ox, .1, oz, 2, 1); put(a.x, -B * .8, a.y, ox, .1, oz, 2, 0); put(bl.x, -thick, bl.y, ox, .1, oz, 2, 1); put(al.x, -thick, al.y, ox, .1, oz, 2, 1);
        put(c.x, -thick * 1.12, c.y, 0, -1, 0, 3, 1); put(al.x, -thick, al.y, 0, -1, 0, 3, 1); put(bl.x, -thick, bl.y, 0, -1, 0, 3, 1);
      }
    }
    this.seams = seams;
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [["position", pos, 3], ["normal", nor, 3], ["aMid", mid, 4], ["aHow", how, 4], ["aKind", kind, 3], ["aCrack", crack, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    this.u = { ...f.u, uPrint: { value: null }, uVP: { value: this.vp }, uDim: { value: 1 }, uAge: { value: 0 }, uBack: { value: -1 }, uGape: { value: 1 }, uStrain: { value: 0 }, uHot: { value: 0 }, uSeam: { value: 0 }, uGlow: { value: 1 }, uSqueeze: { value: 0 }, uWave: { value: new THREE.Vector2() }, uWell: { value: 0 }, uRuin: { value: new THREE.Vector4() }, uRift: { value: new THREE.Vector4(-1, 0, 1, 0) }, };
    const make = (as: "" | "OVER") => new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, defines: as ? { [as]: 1 } : {}, ...(as ? { transparent: true } : {}), vertexShader: INFALL.replace("min(uEnd, r0)", "min(uEnd * .22, r0)") + /* glsl */ `
      attribute vec4 aMid, aHow; attribute vec3 aKind; attribute vec3 aCrack; uniform mat4 uVP; uniform float uAge, uBack, uGape, uStrain, uSqueeze; uniform vec2 uWave; uniform vec4 uRuin, uRift; varying float vSince; varying vec3 vW, vN, vK, vQ; varying vec4 vC, vS; varying vec2 vL; varying vec3 vR;
      vec3 turn(vec3 p, vec3 a, float t) { return p * cos(t) + cross(a, p) * sin(t) + a * dot(a, p) * (1. - cos(t)); }
      float spring(float x) { return x <= 0. ? 0. : 1. - exp(-x * 7.) * cos(x * 13.); }
      void main() {
        vec2 c = aMid.xy; float r0 = length(c), rho = aKind.z, t = uAge, s1 = aHow.z, s2 = aHow.w; vec3 out0 = vec3(c.x, 0., c.y) / max(r0, .1), side = vec3(-out0.z, 0., out0.x);
        // What the hole took stays gone until the mirror over its place folds shut: then the piece comes up out of the dark, level, straight into its place. No rubble hangs about.
        float taken = step(aHow.x, 50.), shutAt = aMid.z, b = uBack < 0. ? 0. : clamp((uBack - shutAt + .13) / .21, 0., 1.), up = mix(1., 1. - pow(1. - b, 2.6), taken * step(0., uBack)), home = uBack < 0. ? 0. : mix(smoothstep(0., .45, uBack), step(.0001, b), taken), shut = uBack < 0. ? 0. : mix(1., smoothstep(.55, 1., b), taken), away = 1. - home;
        // The crack runs outward; each piece jumps, rings and stays out of line.
        float late = max(r0 * .011, (aHow.x < 50. ? aHow.x : 1.10 + r0 * .035) - .26 - .10 * s2), open = (1. - pow(1. - clamp((t - late) / .10, 0., 1.), 3.)), jump = spring(t - late) * (1. - home), amp = mix(1., .42, smoothstep(.55, 1., rho)) * uGape;
        float u = clamp((t - aHow.x) / aHow.y, 0., 1.), e = u * u * (.30 + .70 * u); e = mix(e, 1., uSqueeze * step(aHow.x, 50.)) * (1. - home);
        if (uBack < 0. && t < aHow.x - .03) { gl_Position = vec4(2., 2., 2., 1.); return; } // till then the broken slabs of the gathering lie here (element-space-ground.ts); this is what they crumble to
        #ifdef OVER
        if (e < .012 || e > .97) { gl_Position = vec4(2., 2., 2., 1.); return; }
        #endif
        // Before it goes a piece is dragged at: its near edge lifts, it slides toward the hole, it shudders.
        float near = uStrain * (aHow.x > 50. ? smoothstep(1.02, .70, rho) : smoothstep(1.3, .0, aHow.x - t) * smoothstep(-.10, .20, t - late)) * (1. - home); // nothing stirs before the break has come to it
        vec3 l = position; float g = 1. - .060 * open * amp * away; l.xz *= g * mix(.86, 1., up); vec3 n = normal;
        float tip = ((s1 - .5) * .72 * jump * amp + (.10 + .34 * s2) * near), roll = (s2 - .5) * .70 * jump * amp; vec3 ax = normalize(side + out0 * (s2 - .5) * .7);
        l = turn(l, ax, tip); n = turn(n, ax, tip); l = turn(l, out0, roll); n = turn(n, out0, roll);
        vec3 ax2 = normalize(vec3(s2 - .5, .25 * (s1 - .5), s1 - .5) + side * .8); float tum = (1.6 + 4.2 * s1) * pow(u, 1.4) * (1. - home) * step(aHow.x, 50.); l = turn(l, ax2, tum); n = turn(n, ax2, tum);
        vec3 rest = vec3(c.x, 0., c.y); rest += (out0 * (.10 + .30 * s1) * jump * (1. - near) - out0 * (.25 + .9 * s2) * near + side * (s2 - .5) * .35 * jump) * amp; rest.y += ((s2 - .5) * 1.25 * jump + .55 * near * (.4 + s1)) * amp - 3.4 * (1. - up) + .035 * near * sin(t * 61. + s1 * 40.) * uStrain;
        rest.y += .9 * smoothstep(0., .3, u) * (1. - home) * (.3 + s2);
        // The last blast tears up what still lies round the break: each piece is thrown up and over as the front passes, hangs in the light, and drops back.
        float hitAt = r0 / 62., kick = uBack < 0. ? 0. : max(0., uBack - hitAt), torn = (1. - taken) * smoothstep(1.02, .82, rho) * sin(3.14159 * pow(clamp(kick / (.62 + .30 * s1), 0., 1.), .62)); rest.y += torn * (.9 + 1.9 * s2); rest += out0 * torn * (.9 + 1.4 * s1); float lean = torn * (.16 + .34 * s1); l = turn(l, side, lean); n = turn(n, side, lean); // its face turns to the light, never its thickness to the eye
        // After the last blow the whole court swings like a skin: waves run out under it, open its joints over the light, and die down until it lies flat.
        float w0 = r0 * .62 - uWave.x * 9.5, swing = uWave.y * exp(-uWave.x * 1.9) * smoothstep(0., .10, uWave.x - r0 / 60.) * (1. - smoothstep(.84, 1.03, rho)); rest.y += swing * (.85 * sin(w0) + .20 * (s2 - .3)); float sway = swing * (.26 * cos(w0) + .10 * (s1 - .5)); l = turn(l, side, -sway); n = turn(n, side, -sway); l.xz *= 1. - .035 * smoothstep(.02, .5, swing); shut *= 1. - smoothstep(.0, .25, swing);
        // What the last blow leaves: no piece lies where it lay; those along the rift sag into it, and when it slams shut they are thrown up and stay as a ridge. x how broken, y the lips, z the throw, w how burnt.
        float gone1 = 0.; if (uRuin.x > .001) { vec2 rd = uRift.zw - uRift.xy; float rl = length(rd); rd /= rl; vec2 o = c - uRift.xy; float al = dot(o, rd), ac = dot(o, vec2(-rd.y, rd.x)), by = exp(-ac * ac / 7.) * smoothstep(-1.5, 1.5, al) * smoothstep(rl + 1.5, rl - 1.5, al), w = smoothstep(1.02, .76, rho), amt = uRuin.x * w;
          rest.y += amt * ((s2 - .40) * 1.30 + .22 * sin(r0 * 1.7 + s1 * 5.)) * (1. - .6 * by) + by * w * uRuin.y * (.6 + .8 * s1) + uRuin.z * w * (.35 + s2) * exp(-abs(ac) * .14); rest += (vec3(-rd.y, 0., rd.x) * sign(ac) * by * .40 + out0 * (s1 - .4) * .30) * amt; vec3 rx = vec3(rd.x, 0., rd.y);
          float t1 = (s1 - .5) * .66 * amt + uRuin.z * w * (s1 - .5) * .5, t2 = sign(ac) * by * w * uRuin.y * .42; l = turn(l, ax, t1); n = turn(n, ax, t1); l = turn(l, rx, t2); n = turn(n, rx, t2); l.xz *= 1. - .055 * amt; shut *= 1. - min(1., amt * 3.);
        }
        vec3 p = infall(rest, e, 1.3 + .8 * s1); // into the middle itself, drawn out long on the way: a board never lies across the light float eat = smoothstep(.66, .97, e), sz = 1. - eat; vec3 to = normalize(uHole - p + 1e-3); float dr = smoothstep(.06, .60, e); l = mix(l, to * dot(l, to), .62 * dr); l += to * dot(l, to) * 2.1 * dr; l *= sz * (1. - .80 * smoothstep(.01, .42, e));
        vSince = t - late; vW = p + l; vN = n; vK = aKind; vS = vec4(s1, s2, e, home); vQ = vec3(shut, 1. - up, shutAt); vR = aCrack; vL = position.xz + c; vC = uVP * vec4(position.x + c.x + uAt.x, position.y, position.z + c.y + uAt.z, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
      }`, fragmentShader: /* glsl */ `
      uniform sampler2D uPrint, uNoise; uniform vec3 uHole; uniform float uDim, uHot, uSeam, uGlow, uTime, uAge, uBack, uWell; uniform vec2 uWave; uniform vec4 uRuin; varying float vSince; varying vec3 vW, vN, vK, vQ; varying vec4 vC, vS; varying vec2 vL; varying vec3 vR;
` + BURN + /* glsl */ `
      void main() {
        if (vS.z > .985) discard; float loose = smoothstep(-.02, .06, vSince), hotNow = uHot * loose * exp(-max(0., vSince) * 2.4) + .05 * loose; // a joint burns as it breaks, then it cools; where nothing has broken yet nothing shows
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW), key = vec3(-.45, .78, .44); if (dot(n, v) < 0.) n = -n; vec3 l = uHole - vW; float d = length(l); l /= d; float fall = 26. / (26. + d * d) * uGlow, deep = exp(min(0., vW.y) * .10), fr = pow(1. - max(dot(n, v), 0.), 3.); vec3 c, t = texture2D(uNoise, vL * .13 + vS.x).rgb;
        if (vK.x < 1.5) {
          // The picture on the face: lit as it was when level, brighter or darker as it tips, with one hard sheen.
          vec3 pic = max(vec3(0.), texture2D(uPrint, vC.xy / vC.w * .5 + .5).rgb) * uDim; float lit = mix(1., clamp(max(dot(n, key), 0.) / key.y, .42, 1.30), loose), off = clamp(abs(lit - 1.) * 6., 0., 1.); c = pic * mix(1., lit, off * (1. - vQ.x)) * deep; c *= 1. - .85 * vQ.y; float gl = pow(max(dot(reflect(-v, n), normalize(vec3(.42, .80, -.43))), 0.), 160.); c += vec3(.085, .075, .15) * gl * off * smoothstep(.40, .72, texture2D(uNoise, vL * vec2(.07, .23) + vS.y).r) * deep;
          if (vK.x > .5) c = c * mix(1., mix(.8, 1., vQ.x), loose) + mix(vec3(.06, .05, .10), vec3(.62, .58, .90), t.g) * loose * (.04 + .42 * off * smoothstep(.55, 1., dot(n, key)) + hotNow * .5) * (1. - vQ.x) * (1. - .92 * min(1., uWave.y * 2.)) * (1. - .88 * min(1., uRuin.x));
          // The seam: hot where it has just been torn or closed, then only a broken line that goes out.
          // Cracks, not a net: a few long ones, broad and bright near the middle, a hair further out, broken where they are weak, each with its own end.
          float torn = smoothstep(.16, .62, t.g * .7 + t.b * .5), r1 = length(vL), q1 = clamp(r1 / 13.5, 0., 1.), str = vR.x * pow(1. - q1, mix(1.5, .72, smoothstep(.5, .7, vR.x))), some = texture2D(uNoise, vL * .11 + .3).r;
          // The line wanders to either side of the joint, tapers where it is weak and has a white thread in a violet glow: light out of a crack, not a tube.
          float go = (texture2D(uNoise, vL * .085 + .7).r - .5) * 1.5 + (t.g - .4) * .22 + (texture2D(uNoise, vL * .55).r - .5) * .20, dev = go * (.35 + .65 * smoothstep(.0, 3., r1)) * vR.z, at = dev > 0. ? abs(vK.y - dev) : vK.y - dev, whole = smoothstep(.56 - .60 * str, .84 - .60 * str, some);
          float wide = (.010 + .085 * str * str) * (.25 + .9 * whole), line = exp(-pow(at / wide, 1.7)), soft = exp(-at / (.05 + .30 * str)); vec3 tint = mix(vec3(.62, .34, 1.9), vec3(1.5, 1.3, 2.2), line);
          c += tint * hotNow * (1.9 * line + .14 * soft) * (.35 + .9 * torn) * (.14 + 1.3 * str) * (.3 + .7 * whole);
          if (uSeam > .001) { float u = uBack - vQ.z, ends = vQ.z + .16 + .34 * vR.y, out1 = 1. - smoothstep(ends, ends + .36, uBack), last = 1. + .55 * sin(uBack * 47. + vR.y * 40.) * smoothstep(ends - .25, ends, uBack);
            float burn = uSeam * (1.2 * exp(-u * u * 60.) * str + 1.0 * step(0., u) * str + .16 * vQ.y * str) * out1 * last * whole; c *= 1. - .75 * min(1., burn) * exp(-at / .10); c += tint * burn * (2.5 * line + .34 * soft) * (.55 + .6 * torn); }
          // While it swings, light stands in the joints: rose far out, blue-white at the middle, and goes out from the rim inwards.
          if (uWave.y > .001) { float g = uWave.y * exp(-uWave.x * 1.5) * smoothstep(13.5 - uWave.x * 7., 9.5 - uWave.x * 7., r1) * smoothstep(0., 1.2, uWave.x * 60. - r1), w2 = .022 + .055 * str; c += mix(vec3(1.7, 1.15, 3.0), vec3(2.5, .50, .85), smoothstep(1., 7., r1)) * g * 1.7 * (exp(-pow(max(0., vK.y) / w2, 1.7)) * (.35 + 1.3 * str) + exp(-vK.y / .40) * .16) * (.5 + .7 * torn); }
        } else {
          // The thickness: black glass, a lit upper edge that is never even, threads of light inside, the heart's light on what faces it.
          float y = vK.y, edge = exp(-y * 9.), vein = smoothstep(.62, .95, texture2D(uNoise, vec2(dot(vL, vec2(.31, .27)), y * .16 + vS.x)).g); vec3 k = vec3(.0035, .003, .009) + vec3(.020, .015, .046) * t.r * (1. - y); k += vec3(.62, .58, .86) * edge * (1. - .75 * min(1., uRuin.x)) * (.05 + .55 * smoothstep(.52, .8, t.r + .22 * vS.y) + .7 * hotNow + .08 * vQ.y * (.25 + vR.x)) + vec3(.30, .22, .70) * vein * .12 * (1. - .6 * y); k += pow(max(dot(reflect(-v, n), normalize(vec3(-.45, .5, .74))), 0.), 30.) * vec3(.20, .17, .36) * smoothstep(.45, .8, t.g); k = mix(k, k * .06 + mix(vec3(1.9, .46, 1.05), vec3(.42, .12, .44), min(1., uRuin.x)) * (.12 + .88 * y) * (.3 + t.g) * exp(-uWave.x * 1.3), min(1., uWave.y * 3.)); k = k * (1. + 1.6 * min(1., uWell)) + (vec3(.95, .27, 1.05) * (1. - .50 * min(1., uRuin.x)) * y * y * (.08 + .95 * t.g) + vec3(.16, .11, .30) * (1. - y) * (.2 + t.r)) * uWell * (1. - vS.z); c = k * mix(.45, 1., deep) * step(vK.x, 2.5) + vec3(.004, .003, .010) * step(2.5, vK.x);
        }
        if (uRuin.w > .001) c = burnt(c, vL, uRuin.w * (1. - smoothstep(.98, 1.04, vK.z)), vK.x < 1.5 ? 1. : .35);
        #ifdef OVER
        vec3 rk = texture2D(uNoise, vL * .47 + vK.y * vec2(.31, .77) + vS.y).rgb; float grit = rk.g * .6 + rk.b * .5; c = c * vec3(.62, .50, .85) * (.4 + 1.2 * grit) + (vec3(1.9, .80, .34) * pow(max(dot(n, l), 0.), 2.5) * .55 * smoothstep(.30, .85, grit) + vec3(.55, .38, 1.3) * fr * .50 * grit) * smoothstep(.0, .12, vS.z) * (1. - smoothstep(.45, .8, vS.z)); // lit by the disc it falls through
        #endif
        float face = max(dot(n, l), 0.); c += vec3(.46, .40, .86) * (face * face * .42 + fr * .20) * fall * (vK.x < 1.5 ? .35 : 1.) * (.4 + 1.1 * t.g) * smoothstep(.0, .10, vS.z + step(vS.w, .5) * step(1.5, vK.x) * .1); c *= 1. - .94 * smoothstep(.40, .78, vS.z); /* no light comes back from so near the heart */ gl_FragColor = vec4(c, 1.);
      }` }));
    this.mesh = make(""); this.over = make("OVER"); [this.mesh, this.over].forEach((m, i) => { m.frustumCulled = false; m.visible = false; m.renderOrder = [2, 23][i]!; m.name = ["space-court", "space-court-falling"][i]!; parent.add(m); });
  }
  /** Takes the picture of the empty court with the lamps up. */
  take(view: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; eye: THREE.PerspectiveCamera }, camera: THREE.PerspectiveCamera, hide: readonly (THREE.Object3D | null)[]) {
    const own = notTheCourt(hide, view.scene), seen = own.map(o => o.visible); own.forEach(o => { o.visible = false; });
    try { this.u.uPrint!.value = this.print.take(view.renderer, view.scene, widened(view.eye, this.wide)); } finally { own.forEach((o, i) => { o.visible = seen[i]!; }); }
    widened(camera, this.wide); this.vp.multiplyMatrices(this.wide.projectionMatrix, this.wide.matrixWorldInverse); // the same eye in the module's own metres
  }
  dispose() { this.print.dispose(); }
}
