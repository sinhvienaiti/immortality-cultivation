import { finish } from "../finish";
// Source: captures/tu-tien/heaven-bell/r14-final-src/heaven-bell-shards.ts sha256 467b01e77a2e @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** The pieces of the great bell since round 11 (Claude, 24/12/2026; docs/work/tasks/chuong-r11.md). They are cut from the bell's own wall with its thickness, keep
 * its carving and wear a broken edge that glows; four of them carry a great character whole. Each is a body of its own: thrown along the turn, it tumbles, strikes
 * the stones with its corners, springs, slides. Because the pearl still lives it calls its gold home: a shard trembles, lifts, its nearest edge runs, and all of it
 * goes as one stream that curves into the pearl. Nothing here ever lies still. World metres, seconds. Comments inside the shaders are written between stars only. */
import * as THREE from "three";
import { LIB, type Kit } from "../meteor/element-gather-kit";
import { ease, hash, TAU } from "../light-skill-kit";
import { GOLD, READ } from "./heaven-bell-forms";
import { deep, LEAN, LIP, PANEL, Side, TALL } from "./heaven-bell-forms-shape";
import type { Seams } from "./heaven-bell-cracks";
import { cast, stand } from "./heaven-bell-veil";

/** Bearing (degrees) and character of the four pieces that carry one whole; its height up the side, how far such a piece reaches (bell metres). */
export const GREAT = [[90, 13], [180, 14], [270, 11], [0, 15]] as const; const GREAT_S = 3.62, GREAT_R = 1.20;
const MID = 52, SMALL = 44, COUNT = GREAT.length + MID + SMALL, HIST = 16, STEP = 1 / 120, G = 23;
const thick = (s: number) => s < .9 ? .34 - .10 * ease((s - .3) / .6) : .24;

interface Lump { at: THREE.Vector3; hull: Float32Array; inv: THREE.Matrix3; reach: number; great: number }

/** The wall in pieces. aK: bearing (turns), metres up the side, radius; aS: piece, face (0 outside, 1 inside, 2 broken), metres from its edge (across the break: 0…1), chance. */
export interface Wall { geometry: THREE.BufferGeometry; lumps: Lump[]; seams: Seams }
export function* cut(P: Side, size: number): Generator<void, Wall> {
  const N = 200, rows: number[] = []; for (let s = .02; s < P.long - .10; s += s < .5 ? .07 : .095) rows.push(s); rows.push(P.long - .06);
  const M = rows.length, A = new Float32Array(N * M), S = new Float32Array(N * M), p = new THREE.Vector3(), q = new THREE.Vector3(), o = new THREE.Vector3(), n = new THREE.Vector3(); for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { A[j * N + i] = i / N * TAU; S[j * N + i] = rows[j]!; }
  // Hearts of the pieces: four great ones, some forty broad ones, splinters between them (they weigh their distance more, so they stay small).
  const hearts: { p: THREE.Vector3; w: number }[] = GREAT.map(([d]) => ({ p: cast(P, d * Math.PI / 180, GREAT_S, 0, new THREE.Vector3()), w: 1 }));
  const clear = (a: number, s: number) => { cast(P, a, s, 0, p); return Math.min(...hearts.map((h, i) => p.distanceTo(h.p) - (i < 4 ? GREAT_R + .2 : 0))); };
  for (let i = 0, k = 0; i < MID; i++) { let best = -1, a0 = 0, s0 = 0; for (let j = 0; j < 14; j++, k++) { const a = TAU * hash(k * 1.7 + 3), s = P.long * hash(k * 2.9 + 11) ** 1.10, d = clear(a, s) * (s > 7.4 ? .8 : 1); if (d > best) { best = d; a0 = a; s0 = s; } } hearts.push({ p: cast(P, a0, s0, 0, new THREE.Vector3()), w: 1 }); }
  for (let i = 0; i < SMALL; i++) { let a = 0, s = 0; for (let j = 0; j < 9; j++) { a = TAU * hash(i * 5.3 + j * 1.9 + 70); s = P.long * hash(i * 3.1 + j * 2.3 + 90); cast(P, a, s, 0, p); if (hearts.slice(0, 4).every(h => h.p.distanceTo(p) > GREAT_R + .15)) break; } hearts.push({ p: cast(P, a, s, 0, new THREE.Vector3()), w: 2.0 + 1.1 * hash(i * 7.7) }); }
  const owner = (x: number, y: number, z: number) => { for (let i = 0; i < 4; i++) if (Math.hypot(hearts[i]!.p.x - x, hearts[i]!.p.y - y, hearts[i]!.p.z - z) < GREAT_R + .10 * Math.sin(x * 4.3 + y * 5.1 + i) + .07 * Math.sin(y * 9.7 - z * 8.1)) return i; x += .15 * Math.sin(y * 3.1 + z * 2.3); y += .15 * Math.sin(x * 2.7 - z * 3.9); let b = 1e9, c = 4; for (let i = 4; i < COUNT; i++) { const h = hearts[i]!, d = h.w * Math.hypot(h.p.x - x, h.p.y - y, h.p.z - z); if (d < b) { b = d; c = i; } } return c; };
  const tri: number[] = [], cell: number[] = []; for (let j = 0; j + 1 < M; j++) {
    yield;
    for (let i = 0; i < N; i++) { const v = j * N + i, r = j * N + (i + 1) % N; for (const t of (i + j) % 2 ? [[v, v + N, r], [r, v + N, r + N]] : [[v, v + N, r + N], [v, r + N, r]]) { p.set(0, 0, 0); for (const k of t) p.add(cast(P, A[k]!, S[k]!, 0, q)); p.divideScalar(3); tri.push(...t); cell.push(owner(p.x, p.y, p.z)); } }
  }
  yield;
  // Edges of the pieces, drawn straighter: every point on a break moves towards its neighbours on the break.
  const sides = new Map<string, number[]>(), key = (a: number, b: number) => a < b ? a + "|" + b : b + "|" + a; for (const [t, c] of cell.entries()) {
    if (t % 512 === 0) yield;
    for (let k = 0; k < 3; k++) { const e = key(tri[t * 3 + k]!, tri[t * 3 + (k + 1) % 3]!), l = sides.get(e); if (l) l.push(c); else sides.set(e, [c]); }
  }
  yield;
  const next = new Map<number, number[]>(); for (const [e, l] of sides) if (l.length > 1 && l[0] !== l[1]) { const [a, b] = e.split("|").map(Number) as [number, number]; (next.get(a) ?? next.set(a, []).get(a)!).push(b); (next.get(b) ?? next.set(b, []).get(b)!).push(a); }
  for (let pass = 0; pass < 3; pass++) { const moved: [number, number, number][] = []; for (const [v, l] of next) { let da = 0, ds = 0; for (const w of l) { da += Math.atan2(Math.sin(A[w]! - A[v]!), Math.cos(A[w]! - A[v]!)); ds += S[w]! - S[v]!; } moved.push([v, A[v]! + .5 * da / l.length, S[v]! + .5 * ds / l.length]); } for (const [v, a, s] of moved) { A[v] = a; S[v] = Math.max(.02, Math.min(P.long - .06, s)); } }
  const pos: number[] = [], nor: number[] = [], tan: number[] = [], k3: number[] = [], k4: number[] = [], index: number[] = [], lumps: Lump[] = [];
  const mine: number[][] = Array.from({ length: COUNT }, () => []); cell.forEach((c, t) => mine[c]!.push(t));
  for (let c = 0; c < COUNT; c++) {
    yield;
    const used = new Map<number, number>(), list: number[] = [], rim: [number, number][] = []; for (const t of mine[c]!) for (let k = 0; k < 3; k++) { const v = tri[t * 3 + k]!, w = tri[t * 3 + (k + 1) % 3]!; if (!used.has(v)) { used.set(v, list.length); list.push(v); } const l = sides.get(key(v, w))!; if (l.length < 2 || l[0] !== l[1]) rim.push([v, w]); }
    const at = new THREE.Vector3(); for (const v of list) at.add(cast(P, A[v]!, S[v]!, -.5 * thick(S[v]!), p)); at.divideScalar(Math.max(1, list.length)); const a0 = Math.atan2(at.z, at.x), edge = [...new Set(rim.flat())].map(v => cast(P, A[v]!, S[v]!, 0, new THREE.Vector3()));
    const put = (v: number, h: number, nx: number, ny: number, nz: number, face: number, far: number) => { const a = A[v]!, s = S[v]!; cast(P, a, s, h, p); pos.push((p.x - at.x) * size, (p.y - at.y) * size, (p.z - at.z) * size); nor.push(nx, ny, nz); { const m = face === 1 ? -1 : 1; tan.push(-Math.sin(a) * m, 0, Math.cos(a) * m); k3.push((a0 + m * Math.atan2(Math.sin(a - a0), Math.cos(a - a0))) / TAU, s, P.R(s)); } k4.push(c, face, far, hash(v * 1.37)); return pos.length / 3 - 1; };
    const first = pos.length / 3; for (const v of list) { const m = P.n(S[v]!), a = A[v]!; cast(P, a, S[v]!, 0, o); const far = Math.min(1, ...edge.map(e => e.distanceTo(o))); put(v, 0, Math.cos(a) * m[0], m[1], Math.sin(a) * m[0], 0, far); }
    const inner = pos.length / 3; for (const v of list) { const m = P.n(S[v]!), a = A[v]!; cast(P, a, S[v]!, 0, o); const far = Math.min(1, ...edge.map(e => e.distanceTo(o))); put(v, -thick(S[v]!), -Math.cos(a) * m[0], -m[1], -Math.sin(a) * m[0], 1, far); }
    for (const t of mine[c]!) { const [a, b, d] = [0, 1, 2].map(k => used.get(tri[t * 3 + k]!)!) as [number, number, number]; index.push(first + a, first + b, first + d, inner + a, inner + d, inner + b); }
    // The broken side: three rows, the middle one uneven, so that it catches the light like torn metal.
    for (const [v, w] of rim) { const mv = P.n(S[v]!), T = thick(S[v]!); cast(P, A[v]!, S[v]!, 0, o); cast(P, A[w]!, S[w]!, 0, q).sub(o).normalize(); n.set(Math.cos(A[v]!) * mv[0], mv[1], Math.sin(A[v]!) * mv[0]); const out = new THREE.Vector3().crossVectors(q, n).normalize(); const r: number[] = []; for (let k = 0; k < 3; k++) for (const x of [v, w]) { const i = put(x, -T * k / 2, out.x, out.y, out.z, 2, k / 2); if (k === 1) { const b = (.02 + .06 * hash(x * 3.3)) * size; pos[i * 3] = pos[i * 3]! + out.x * b; pos[i * 3 + 1] = pos[i * 3 + 1]! + out.y * b; pos[i * 3 + 2] = pos[i * 3 + 2]! + out.z * b; } r.push(i); } index.push(r[0]!, r[2]!, r[1]!, r[1]!, r[2]!, r[3]!, r[2]!, r[4]!, r[3]!, r[3]!, r[4]!, r[5]!); }
    // Its corners (what strikes the stones) and how hard it is to turn.
    const from = first * 3, many = pos.length / 3 - first, hull: number[] = [], seen = new Set<number>(); for (let k = 0; k < 16; k++) { const u = 1 - 2 * (k + .5) / 16, w = k * 2.39996, r = Math.sqrt(1 - u * u), x = r * Math.cos(w), z = r * Math.sin(w); let b = -1e9, i0 = 0; for (let i = 0; i < many; i++) { const d = pos[from + i * 3]! * x + pos[from + i * 3 + 1]! * u + pos[from + i * 3 + 2]! * z; if (d > b) { b = d; i0 = i; } } if (!seen.has(i0)) { seen.add(i0); hull.push(pos[from + i0 * 3]!, pos[from + i0 * 3 + 1]!, pos[from + i0 * 3 + 2]!); } }
    let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0, reach = 0; for (let i = 0; i < many; i++) { const x = pos[from + i * 3]!, y = pos[from + i * 3 + 1]!, z = pos[from + i * 3 + 2]!; xx += x * x; yy += y * y; zz += z * z; xy += x * y; xz += x * z; yz += y * z; reach = Math.max(reach, Math.hypot(x, y, z)); } const m = Math.max(1, many), e = .004;
    lumps.push({ at, hull: new Float32Array(hull), inv: new THREE.Matrix3().set((yy + zz) / m + e, -xy / m, -xz / m, -xy / m, (xx + zz) / m + e, -yz / m, -xz / m, -yz / m, (xx + yy) / m + e).invert(), reach, great: c < 4 ? GREAT[c]![1] : -1 });
  }
  yield;
  const g = new THREE.BufferGeometry(); for (const [name, src, k] of [["position", pos, 3], ["normal", nor, 3], ["aT", tan, 3], ["aK", k3, 3], ["aS", k4, 4]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(src, k)); g.setIndex(index);
  const seams = { A, S, pairs: [] as number[], between: [] as number[], weight: [] as number[] }; for (const [e, l] of sides) if (l.length > 1 && l[0] !== l[1]) { const [a, b] = e.split("|").map(Number) as [number, number], c = Math.min(l[0]!, l[1]!), d = Math.max(l[0]!, l[1]!); seams.pairs.push(a, b); seams.between.push(c, d); seams.weight.push(c < GREAT.length ? 2.4 : d >= GREAT.length + MID ? 1.5 : 1); } return { geometry: g, lumps, seams };
}

/** Where a shard is and which way its gold goes home; read by all three parts below. */
const POSE = /* glsl */ `
  uniform highp sampler2D uPose; uniform vec3 uGem; uniform float uNow, uFlake; /* 1: before it bursts, small flakes of it; b.x is their size then */ /* a: place, when it runs; q: how it lies; b, c: the bends of its way, how long, how large */
  vec3 rot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  vec3 way(vec3 a, vec3 b, vec3 c, float x) { float y = 1. - x; return a * y * y * y + 3. * b * y * y * x + 3. * c * y * x * x + uGem * x * x * x; }
  float gone(float m, float o) { float x = clamp((m - .40 * o) / .60, 0., 1.); return x * x * (1.75 - .75 * x); }`;
const VERT = /* glsl */ `
  attribute vec3 aT, aK; attribute vec4 aS; varying vec3 vP, vN, vT, vV, vK; varying vec4 vS; varying vec2 vRun; varying float vHigh; ${POSE}
  void main() { int id = int(aS.x + .5); vec4 a = texelFetch(uPose, ivec2(0, id), 0), q = texelFetch(uPose, ivec2(1, id), 0), b = texelFetch(uPose, ivec2(2, id), 0), c = texelFetch(uPose, ivec2(3, id), 0);
    vec3 p = rot(q, position) * (uFlake > .5 ? b.x : 1.), n = rot(q, normal), t = rot(q, aT), to = normalize(b.xyz - a.xyz + 1e-4); float m = (uNow - a.w) / b.w, ahead = dot(p, to) / max(c.w, .1);
    /* the edge turned to the pearl runs first, the rest is drawn after it */
    float o = clamp(.50 - .50 * ahead + .10 * (aS.w - .5), 0., 1.), x = gone(m, o); vec3 s = normalize(cross(to, vec3(.2, 1., .1)));
    float thin = mix(1., .13, smoothstep(0., .34, x)); p = way(a.xyz, b.xyz, c.xyz, x) + p * thin * (1. - .55 * smoothstep(.8, 1., x)) + s * .10 * sin(x * 17. + aS.x * 3. + uNow * 5.) * smoothstep(.05, .3, x) * smoothstep(1., .7, x);
    p.y = max(p.y, .035 + .02 * aS.w); vP = position; vN = n; vT = t; vK = aK; vS = aS; vRun = vec2(x, smoothstep(-.16, .02, m - .40 * o)); vHigh = p.y; vV = cameraPosition - p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); if (x > .985 || c.w <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`;
const FRAG = /* glsl */ `
  uniform float uHot, uAge; varying vec4 vS; varying vec2 vRun; varying float vHigh;
  void main() {
    vec3 V = normalize(vV), N = normalize(vN), T = normalize(vT), B = normalize(cross(T, N)); vec2 uv = vec2(vK.x, vK.y / LONG); vec4 g1 = texture(uVol, vP * .34 + vK * .05), g2 = texture(uVol, vP * 1.15 + g1.rgb * .3); float L; vec3 glow = vec3(0.);
    float crawl = .55 + .9 * smoothstep(.35, .70, texture(uVol, vP * .55 + vec3(0., uTime * .55, uTime * .2)).r), wake = vRun.y;
    if (vS.y < 1.5) { /* the bell's own carving, deep and readable; inside it is darker, as it was never polished */
      vec3 ra = slopes(uv), rb = texture2D(uRelB, uv).rgb; float stay = cutAt(vec2(vK.x, vK.y), .5), raised = smoothstep(-.012, .014, stay), great = texture2D(uRelC, uv).g * smoothstep(1.75, 1.95, vK.y) * smoothstep(5.4, 5.2, vK.y), on = smoothstep(.34, .50, vK.y); vec2 sl = (ra.xy * 2. - 1.) * 1.35 * on + (g2.rg - .5) * .16; vec3 n = normalize(T * sl.x + B * sl.y + N * sqrt(max(.05, 1. - min(.95, dot(sl, sl)))));
      float cav = mix(.16, 1., smoothstep(.14, .58, rb.r)), ridge = smoothstep(.56, .88, rb.r) * raised; L = shine(n, V, cav, vP) * 1.0 + .035 * cav + .075 * raised + ridge * .22 + .26 * great; L *= mix(.26, 1., max(raised, max(great, 1. - on))) * (.72 + .5 * g1.g) * mix(1., .70, step(.5, vS.y)); }
    else { /* the break: gold still molten between two skins */ float v = abs(vS.z * 2. - 1.), core = 1. - v * v; vec3 n = normalize(N + .9 * (g2.rgb - .5)); L = shine(n, V, .8, vP) * .6; float h = core * (.35 + .75 * smoothstep(.32, .66, g2.g)) * crawl * (.36 + .70 * uHot + .5 * wake); glow = mix(vec3(1.25, .30, .022), vec3(3.4, 2.0, .62), smoothstep(.25, .95, h)) * h * 1.15; }
    if (vS.y < 1.5) { /* heat creeps in from the break: a white thin line, then ember */ float e = vS.z + .10 * (g2.r - .5), line = exp(-max(e, 0.) / .030), warm = exp(-max(e, 0.) / .16); glow = (vec3(3.0, 1.75, .52) * line * (.30 + .75 * uHot + .7 * wake) + vec3(1.05, .26, .018) * warm * (.05 + .55 * uHot + .7 * wake)) * crawl; }
    vec3 c = gild(L) + glow; c *= mix(.62, 1., smoothstep(-.35, .55, N.y));
    /* it runs: the same gold, liquid, with a light that travels along it */
    float x = vRun.x, liquid = smoothstep(.0, .10, x); if (wake > .01) { vec3 n = normalize(N + .8 * (g1.rgb - .5)); float f = pow(1. - clamp(dot(n, V), 0., 1.), 2.), run = smoothstep(.36, .66, texture(uVol, vP * .22 + vec3(0., x * 2.4 - uTime * 1.1, vK.x * 3.)).r); vec3 m = gild(.20 + .46 * run * run + .42 * f + .22 * x) + vec3(1.6, .75, .14) * run * run * run * .34; c = mix(c, m, max(liquid, .45 * wake * smoothstep(.30, .0, vS.z))); }
    gl_FragColor = vec4(c * uGain, 1.); }`;
/** The way home as light: a soft torn ribbon round every stream. aL: along it, across it, whose. */
const RIBBON_V = /* glsl */ `attribute vec3 aL; varying vec4 vL; ${POSE}
  void main() { int id = int(aL.z + .5); vec4 a = texelFetch(uPose, ivec2(0, id), 0), b = texelFetch(uPose, ivec2(2, id), 0), c = texelFetch(uPose, ivec2(3, id), 0); float m = (uNow - a.w) / b.w, head = gone(m, -.06), tail = gone(m, 1.25), x = mix(tail, head, aL.x);
    vec3 p = way(a.xyz, b.xyz, c.xyz, x), d = normalize(way(a.xyz, b.xyz, c.xyz, x + .01) - way(a.xyz, b.xyz, c.xyz, x - .01) + 1e-5), s = normalize(cross(d, cameraPosition - p)); float w = (.26 + .34 * c.w) * mix(1., .55, x) * (.35 + .65 * sin(3.14159 * pow(aL.x, 1.5))); p += s * aL.y * w; p.y = max(p.y, .06);
    vL = vec4(aL.x, aL.y, x, aL.z); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); if (m <= .0 || tail > .98 || c.w <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`;
const RIBBON_F = /* glsl */ `uniform float uGain; varying vec4 vL;
  void main() { float y = vL.y, k = vL.w * .37, slow = texture2D(uNoise, vec2(vL.z * .9 - uTime * .55 + k, k)).r - .5, yy = y * 1.1 + slow * .9, n1 = texture2D(uNoise, vec2(vL.z * 1.6 - uTime * 1.1 + k, yy * .28 + k)).g, n2 = texture2D(uNoise, vec2(vL.z * 4.1 - uTime * 2.2, yy * .7 + k * 3.)).r, body = exp(-yy * yy * 3.0) * smoothstep(1., .7, abs(y)), torn = smoothstep(.30, .62, body * (.35 + 1.0 * n1) + .2 * (n2 - .5)), ends = smoothstep(0., .22, vL.x) * smoothstep(1., .90, vL.x) * smoothstep(0., .06, vL.z) * smoothstep(1., .93, vL.z);
    vec3 c = mix(vec3(.80, .26, .025), vec3(1.7, 1.05, .34), torn * n1 * 1.5) * torn * ends * .30; gl_FragColor = vec4(c * uGain, 0.); }`;
/** Under every piece: its shadow on the stones, and the light it throws there. */
const UNDER_V = /* glsl */ `attribute vec3 aU; varying vec2 vQ; varying vec3 vH; ${POSE}
  void main() { int id = int(aU.z + .5); vec4 a = texelFetch(uPose, ivec2(0, id), 0), b = texelFetch(uPose, ivec2(2, id), 0), c = texelFetch(uPose, ivec2(3, id), 0); float m = (uNow - a.w) / b.w, x = gone(m, .35), w = c.w * (1.9 + .28 * min(a.y, 6.)); vec3 p = way(a.xyz, b.xyz, c.xyz, x); vQ = aU.xy; vH = vec3(p.y, c.w, x); gl_Position = projectionMatrix * viewMatrix * vec4(p.x + aU.x * w, .32, p.z + aU.y * w, 1.); if (x > .8 || c.w <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`;
const UNDER_F = /* glsl */ `uniform float uGain, uHot; varying vec2 vQ; varying vec3 vH; void main() { float r = length(vQ); if (r > 1.) discard; float near = exp(-max(0., vH.x - .2) * .75), dark = smoothstep(.62, .05, r) * .62 * near * (1. - smoothstep(0., .25, vH.z)), ring = smoothstep(1., .30, r); ring *= ring; gl_FragColor = vec4(vec3(1.05, .42, .050) * ring * (.050 + .15 * uHot + .09 * smoothstep(0., .1, vH.z)) * (.35 + .65 * near) * uGain, dark); }`;

/** Something has just struck the stones: who, where, how hard (m/s). */
export interface Strike { i: number; x: number; y: number; z: number; v: number; reach: number }

export class Shards {
  readonly group = new THREE.Group(); readonly u: Record<string, THREE.IUniform>; readonly triangles: number; readonly count = COUNT; readonly lumps: Lump[]; readonly seams: Seams; readonly strikes: Strike[] = [];
  /** For measuring: the longest any of them lay without moving (seconds). */
  still = 0;
  readonly at = new Float32Array(COUNT * 3); readonly lie = new Float32Array(COUNT * 4); private readonly v = new Float32Array(COUNT * 3); private readonly w = new Float32Array(COUNT * 3); private readonly hist = new Float32Array(COUNT * HIST * 3); private readonly hits = new Uint8Array(COUNT); private readonly rest = new Float32Array(COUNT); private readonly quiet = new Float32Array(COUNT);
  /** When each begins to run home, and how long its way takes. */
  readonly when = new Float32Array(COUNT); readonly span = new Float32Array(COUNT); private readonly bend = new Float32Array(COUNT * 6); private readonly data = new Float32Array(COUNT * 16); private readonly tex = new THREE.DataTexture(this.data, 4, COUNT, THREE.RGBAFormat, THREE.FloatType);
  private readonly parts: THREE.Mesh[]; private steps = 0; private live = false; private head = 0; private readonly foot = new THREE.Vector3(); private seed = 0; private from = 0;
  constructor(parent: THREE.Object3D, kit: Kit, side: Side, private readonly size: number, carving: Record<string, THREE.IUniform>, wall?: Wall) {
    const { geometry, lumps, seams } = wall ?? finish(cut(side, size)), f = (x: number) => x.toFixed(4); this.lumps = lumps; this.seams = seams; this.group.name = "bell-shards"; this.group.visible = false; parent.add(this.group); this.triangles = geometry.index!.count / 3; this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.needsUpdate = true;
    this.u = { uRamp: { value: kit.tone.ramp }, uNoise: kit.tone.grain, uVol: kit.vol, uTime: kit.tone.time, uRelA: carving.uRelA!, uRelB: carving.uRelB!, uRelC: carving.uRelC!, uCap: { value: new THREE.Vector2(-9, 1) }, uShow: { value: 1 }, uGain: { value: 1 }, uPose: { value: this.tex }, uGem: { value: new THREE.Vector3() }, uNow: { value: 0 }, uFlake: { value: 0 }, uHot: { value: 1 }, uAge: { value: 0 } };
    const fill = (t: string) => t.replaceAll("@LONG", f(side.long)).replaceAll("@PANEL", f(PANEL.s)).replaceAll("@LIP", f(LIP)).replaceAll("@TOP", f(TALL)).replaceAll("@LEAN", f(LEAN)), over = { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u } as const;
    const body = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...over, depthWrite: true, vertexShader: VERT, fragmentShader: fill(LIB + GOLD + READ + FRAG) }));
    const L: number[] = [], I: number[] = [], SEG = 26; for (let i = 0; i < COUNT; i++) { const o = L.length / 3; for (let j = 0; j <= SEG; j++) for (const y of [-1, 1]) L.push(j / SEG, y, i); for (let j = 0; j < SEG; j++) { const a = o + j * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } const lg = new THREE.BufferGeometry(); lg.setAttribute("aL", new THREE.Float32BufferAttribute(L, 3)); lg.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(L.length), 3)); lg.setIndex(I);
    const ribbon = new THREE.Mesh(lg, new THREE.ShaderMaterial({ ...over, depthWrite: false, vertexShader: RIBBON_V, fragmentShader: LIB + RIBBON_F }));
    const U: number[] = [], J: number[] = []; for (let i = 0; i < COUNT; i++) { const o = i * 4; U.push(-1, -1, i, 1, -1, i, 1, 1, i, -1, 1, i); J.push(o, o + 1, o + 2, o, o + 2, o + 3); } const ug = new THREE.BufferGeometry(); ug.setAttribute("aU", new THREE.Float32BufferAttribute(U, 3)); ug.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(U.length), 3)); ug.setIndex(J);
    const under = new THREE.Mesh(ug, new THREE.ShaderMaterial({ ...over, depthWrite: false, vertexShader: UNDER_V, fragmentShader: LIB + UNDER_F }));
    this.parts = [under, body, ribbon]; this.parts.forEach((m, i) => { m.renderOrder = [3.5, 8, 9][i]!; m.name = ["bell-shard-shadows", "bell-shard-bodies", "bell-shard-streams"][i]!; m.frustumCulled = false; this.group.add(m); });
  }
  hide() { this.live = false; this.group.visible = false; this.falling.length = 0; }
  /** Round 15b: while it wears, small splinters of its own wall fall from the cracks, six at most. `at`, `v`: world metres. */
  private readonly falling: { i: number; age: number; at: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; ax: THREE.Vector3; w: number; k: number }[] = [];
  flake(at: THREE.Vector3, v: THREE.Vector3, chance: number) { if (this.falling.length >= 6) return; let i = GREAT.length + MID + Math.floor(chance * SMALL); while (this.falling.some(f => f.i === i)) i = GREAT.length + MID + (i - GREAT.length - MID + 1) % SMALL; this.falling.push({ i, age: 0, at: at.clone(), v: v.clone(), q: new THREE.Quaternion(), ax: new THREE.Vector3(hash(chance * 91) - .5, hash(chance * 57) - .5, hash(chance * 33) - .5).normalize(), w: 5 + 7 * hash(chance * 71), k: (.17 + .10 * hash(chance * 13)) / Math.max(.2, this.lumps[i]!.reach) }); }
  flakes(dt: number, gain: number) {
    const { data, falling, u } = this; if (this.live) return; if (!falling.length) { this.group.visible = false; return; } data.fill(0); u.uFlake!.value = 1; u.uNow!.value = 0; u.uAge!.value = 1; u.uHot!.value = .34; u.uGain!.value = gain; const q = new THREE.Quaternion();
    for (let n = falling.length - 1; n >= 0; n--) { const f = falling[n]!, low = .05; f.age += dt; f.v.y -= 11 * dt; f.at.addScaledVector(f.v, dt); if (f.at.y < low) { f.at.y = low; f.v.y = f.v.y < -1.6 ? -f.v.y * .32 : 0; f.v.x *= .6; f.v.z *= .6; f.w *= .55; } f.q.premultiply(q.setFromAxisAngle(f.ax, f.w * dt)); const k = f.k * ease(f.age / .12) * (1 - ease((f.age - 2.1) / .5)); if (f.age > 2.6) { falling.splice(n, 1); continue; } const o = f.i * 16; data[o] = f.at.x; data[o + 1] = f.at.y; data[o + 2] = f.at.z; data[o + 3] = 1e6; data[o + 4] = f.q.x; data[o + 5] = f.q.y; data[o + 6] = f.q.z; data[o + 7] = f.q.w; data[o + 8] = k; data[o + 11] = 1; data[o + 15] = this.lumps[f.i]!.reach; }
    this.tex.needsUpdate = true; this.group.visible = falling.length > 0; this.parts[0]!.visible = this.parts[2]!.visible = false;
  }
  private flung: number[] = [];
  /** It bursts: the pieces leave their places as the bell stood, turned by `turn` and spinning with `pace`. */
  burst(foot: THREE.Vector3, turn: number, pace: number, home: number, seed: number) {
    this.flung = this.lumps.map((_, i) => i).filter(i => this.lumps[i]!.great < 0 && this.lumps[i]!.reach > .42 && this.lumps[i]!.reach < .92 && this.lumps[i]!.at.y > 2.6).sort((a, b) => hash(a * 3.3 + seed) - hash(b * 3.3 + seed)).slice(0, 9); this.live = true; this.falling.length = 0; this.u.uFlake!.value = 0; this.parts[0]!.visible = true; this.group.visible = true; this.steps = 0; this.head = 0; this.still = 0; this.foot.copy(foot); this.seed = seed; this.strikes.length = 0; this.hits.fill(0); this.rest.fill(0); this.quiet.fill(0); this.from = foot.z; const c = new THREE.Vector3(), q = new THREE.Quaternion().setFromAxisAngle(X, -Math.atan(LEAN) * .95).multiply(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -turn));
    this.lumps.forEach((l, i) => {
      stand(c.copy(l.at), turn); const big = l.reach > .8, h = (k: number) => hash(i * 3.7 + k * 1.31 + seed * .1), x = c.x, z = c.z + LEAN * 3.6, r = Math.hypot(x, z) || 1; let dx = x / r + (h(1) - .5) * .5, dy = (c.y - 3.4) / 4.2 + (h(2) - .5) * .5, dz = z / r + (h(3) - .5) * .5; dx += -z / r * .80; dz += x / r * .80; if (dz > 0) { dx += (dx < 0 ? -1 : 1) * dz * (.3 + .9 * h(9)); dz *= .30; }
      const v = (big ? 6.2 + 9.5 * h(4) : 8.5 + 11 * h(4) ** 1.4) / Math.max(.55, Math.hypot(dx, dz)); this.at.set([foot.x + x * this.size, foot.y + c.y * this.size, foot.z + c.z * this.size], i * 3); this.lie.set([q.x, q.y, q.z, q.w], i * 4); this.v.set([dx * v, (big ? 2.2 : 2.8) + 4.6 * Math.max(0, dy) + 2.8 * h(5) - (c.y > 5 ? 1.6 : 0), dz * v], i * 3); const s = big ? 5.5 : 11; this.w.set([(h(6) - .5) * 2 * s, -pace * .25 + (h(7) - .5) * s, (h(8) - .5) * 2 * s], i * 3); for (let j = 0; j < HIST; j++) this.hist.set(this.at.subarray(i * 3, i * 3 + 3), (i * HIST + j) * 3); this.when[i] = home + .5; this.span[i] = 1;
    }); void deep;
  }
  /** Seconds since the burst the shard is called: near ones first, and never before it has touched the stones. */
  private call(home: number) { for (let i = 0; i < COUNT; i++) { const r = Math.hypot(this.at[i * 3]! - this.foot.x, this.at[i * 3 + 2]! - this.foot.z), h = hash(i * 7.3 + this.seed); const late = .024 * r + .20 * h, now = -.02 + .008 * r + .07 * h; /* all are drawn in at once; each still arrives at its old time */ this.when[i] = home + now; this.span[i] = .76 + .012 * r + .14 * hash(i * 2.1 + 5) + late - now; } }
  private step(i: number, e: number, gem: THREE.Vector3) {
    const { at, lie, v, w } = this, o = i * 3, l = this.lumps[i]!, dt = STEP, till = this.when[i]! - e; if (l.reach < .1 || till < -this.span[i]!) return; let px = at[o]!, py = at[o + 1]!, pz = at[o + 2]!, vx = v[o]!, vy = v[o + 1]!, vz = v[o + 2]!, wx = w[o]!, wy = w[o + 1]!, wz = w[o + 2]!;
    vy -= G * dt; const air = Math.exp(-dt * .55); vx *= air; vz *= air;
    // Called: it lifts off the stones and leans the way it will go.
    const up = till < .24 ? ease((.24 - till) / .20) : 0; if (up > 0) { const dx = gem.x - px, dz = gem.z - pz, d = Math.hypot(dx, dz) || 1, a = 9 * up; vy += up * (G + 7 * (.55 - py) - 5 * vy) * dt; vx += (dx / d * a - 2.2 * vx) * dt; vz += (dz / d * a - 2.2 * vz) * dt; wx += Math.sin(e * 41 + i) * 34 * up * dt; wz += Math.cos(e * 37 + i * 2) * 34 * up * dt; const c = Math.exp(-dt * 3 * up); wx *= c; wy *= c; wz *= c; }
    if (vz > 0 && pz > this.from + 1.6) vz *= Math.exp(-dt * 9); px += vx * dt; py += vy * dt; pz += vz * dt;
    let qx = lie[i * 4]!, qy = lie[i * 4 + 1]!, qz = lie[i * 4 + 2]!, qw = lie[i * 4 + 3]!; { const k = .5 * dt, a = k * (wx * qw + wy * qz - wz * qy), b = k * (wy * qw + wz * qx - wx * qz), c = k * (wz * qw + wx * qy - wy * qx), d = -k * (wx * qx + wy * qy + wz * qz); qx += a; qy += b; qz += c; qw += d; const n = 1 / Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw); qx *= n; qy *= n; qz *= n; qw *= n; }
    if (py < l.reach + .06) { // corners against the stones, one after another
      const xx = 1 - 2 * (qy * qy + qz * qz), xy = 2 * (qx * qy - qz * qw), xz = 2 * (qx * qz + qy * qw), yx = 2 * (qx * qy + qz * qw), yy = 1 - 2 * (qx * qx + qz * qz), yz = 2 * (qy * qz - qx * qw), zx = 2 * (qx * qz - qy * qw), zy = 2 * (qy * qz + qx * qw), zz = 1 - 2 * (qx * qx + qy * qy), I = l.inv.elements, turn = (x: number, y: number, z: number, out: Float64Array) => { const a = xx * x + yx * y + zx * z, b = xy * x + yy * y + zy * z, c = xz * x + yz * y + zz * z, u = I[0]! * a + I[3]! * b + I[6]! * c, s = I[1]! * a + I[4]! * b + I[7]! * c, t = I[2]! * a + I[5]! * b + I[8]! * c; out[0] = xx * u + xy * s + xz * t; out[1] = yx * u + yy * s + yz * t; out[2] = zx * u + zy * s + zz * t; };
      let deepest = 0, hard = 0, touch = false; for (let k = 0; k < l.hull.length; k += 3) { const hx = l.hull[k]!, hy = l.hull[k + 1]!, hz = l.hull[k + 2]!, rx = xx * hx + xy * hy + xz * hz, ry = yx * hx + yy * hy + yz * hz, rz = zx * hx + zy * hy + zz * hz, low = .035 - (py + ry); if (low < 0) continue; touch = true; deepest = Math.max(deepest, low); const cy = vy + wz * rx - wx * rz; if (cy >= 0) continue;
        // up: n = (0, 1, 0), r x n = (-rz, 0, rx)
        turn(-rz, 0, rx, R1); const ky = 1 + (R1[2]! * rx - R1[0]! * rz), back = cy < -2.2 && this.hits[i]! < 3 ? .46 : 0, j = -(1 + back) * cy / ky; vy += j; wx += R1[0]! * j; wy += R1[1]! * j; wz += R1[2]! * j; hard = Math.max(hard, -cy);
        const cx = vx + wy * rz - wz * ry, cz = vz + wx * ry - wy * rx, s = Math.hypot(cx, cz); if (s > 1e-4) { const tx = cx / s, tz = cz / s; /* r x t */ const ax = ry * tz, ay = rz * tx - rx * tz, az = -ry * tx; turn(ax, ay, az, R2); const kt = 1 + (ax * R2[0]! + ay * R2[1]! + az * R2[2]!), f = -Math.min(.15 * j, s / kt); vx += tx * f; vz += tz * f; wx += R2[0]! * f; wy += R2[1]! * f; wz += R2[2]! * f; } }
      if (touch) { py += deepest * .5; const c = Math.exp(-dt * 1.3); wx *= c; wy *= Math.exp(-dt * .5); wz *= c;
        // The wave that has passed still drags at it, round the way the bell turned, and the pearl a little inwards: it skids on, it does not stop.
        if (e > .45) { const dx = px - gem.x, dz = pz - gem.z, r = Math.hypot(dx, dz) || 1, calm = ease((till - .10) / .55), k = (6 + 9 * calm) * ease((e - .45) / .3) * dt, out = pz > this.from + 1 && dx > 0 ? -.3 : 1, tx = -dz / r - .25 * dx / r, tz = dx / r * out - .25 * dz / r; const v0 = Math.hypot(vx, vz); if (v0 < 1.6 + 3.0 * calm) { vx += tx * k; vz += tz * k; wy -= 6 * k * (hash(i) > .5 ? 1 : -.6); } } if (hard > 2.6 && e - this.rest[i]! > .07) { if (this.hits[i]! < 3) this.strikes.push({ i, x: px, y: Math.max(.1, py - l.reach * .5), z: pz, v: hard, reach: l.reach }); this.hits[i]!++; this.rest[i] = e; }
        // The pearl's pull is felt before it wins: what has come to lie starts to tremble at once.
        const slow = Math.hypot(vx, vy, vz) + .4 * Math.hypot(wx, wy, wz); if (slow < .5 && up <= 0) { this.quiet[i] = this.quiet[i]! + dt; if (this.quiet[i]! > .06) { const k = Math.min(1, (this.quiet[i]! - .06) * 6); vy += (hash(i + Math.floor(e * 22)) > .62 ? 1.5 : 0) * k; wx += (hash(i * 3 + Math.floor(e * 26)) - .5) * 5.0 * k; wz += (hash(i * 5 + Math.floor(e * 26)) - .5) * 5.0 * k; } this.still = Math.max(this.still, this.quiet[i]!); } else if (slow > .9) this.quiet[i] = 0; }
    }
    at[o] = px; at[o + 1] = py; at[o + 2] = pz; v[o] = vx; v[o + 1] = vy; v[o + 2] = vz; w[o] = wx; w[o + 1] = wy; w[o + 2] = wz; lie[i * 4] = qx; lie[i * 4 + 1] = qy; lie[i * 4 + 2] = qz; lie[i * 4 + 3] = qw;
  }
  /** `e` seconds since the burst; `home` when the pearl calls; `gem` where it hangs. */
  update(e: number, home: number, gem: THREE.Vector3, gain: number, eye?: THREE.Vector3) {
    if (!this.live) return; const to = Math.floor(e / STEP + 1e-6), called = Math.floor((home - .30) / STEP), { data, at, lie, bend, hist } = this; while (this.steps < to) { this.steps++; if (this.steps === called) this.call(home); const e1 = this.steps * STEP; for (let i = 0; i < COUNT; i++) this.step(i, e1, gem); if (this.steps % 2 === 0) { this.head = (this.head + 1) % HIST; for (let i = 0; i < COUNT; i++) { const o = (i * HIST + this.head) * 3; hist[o] = at[i * 3]!; hist[o + 1] = at[i * 3 + 1]!; hist[o + 2] = at[i * 3 + 2]!; } } }
    let any = false; for (let i = 0; i < COUNT; i++) { const o = i * 16; let x = at[i * 3]!, y = at[i * 3 + 1]!, z = at[i * 3 + 2]!; const m = e - this.when[i]!, dx = x - gem.x, dz = z - gem.z, r = Math.hypot(dx, dz) || 1, ux = dx / r, uz = dz / r, up = hash(i * 4.9), out = z > this.from + 1 && dx < 0 ? .3 : 1, lift = z > this.from + 1 ? 1.8 : 0; if (m < this.span[i]!) any = true;
      // Along the turn first, low; then it swings up and in from the side.
      if (m < 0) bend.set([x - ux * r * .10 - uz * (.8 + .42 * r) * out, .5 + 1.1 * up + lift, z - uz * r * .10 + ux * (.8 + .42 * r) * out, gem.x + ux * (1.2 + .16 * r) - uz * (1.6 + 1.6 * up), gem.y - .6 + 2.6 * up, gem.z + uz * (1.2 + .16 * r) * (dz > 0 ? .5 : 1) + ux * (1.6 + 1.6 * up)], i * 6);
      // Some are thrown at the eye and pass it; they fall back out of the sky on the place where they would have come to lie.
      const n = this.flung.indexOf(i); if (n >= 0 && eye) { const go = .02 + .020 * n, far = .27 + .03 * (n % 3), q = (e - go) / far; if (q > 0 && q < 1) { const p = q ** 1.3, s = n * 2.39996 + .7; x += (eye.x + (4.0 + 1.6 * (n % 3)) * Math.cos(s) - x) * p; y += (eye.y + 3 - y) * p; z += (eye.z + 1.0 + 4.2 * Math.sin(s) - z) * p; } else if (q >= 1) { const f = clampTo((e - .56 - .03 * n) / .22); y += f <= 0 ? 90 : 36 * (1 - f * f); } }
      data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = this.when[i]!; data[o + 4] = lie[i * 4]!; data[o + 5] = lie[i * 4 + 1]!; data[o + 6] = lie[i * 4 + 2]!; data[o + 7] = lie[i * 4 + 3]!; data[o + 8] = bend[i * 6]!; data[o + 9] = bend[i * 6 + 1]!; data[o + 10] = bend[i * 6 + 2]!; data[o + 11] = this.span[i]!; data[o + 12] = bend[i * 6 + 3]!; data[o + 13] = bend[i * 6 + 4]!; data[o + 14] = bend[i * 6 + 5]!; data[o + 15] = this.lumps[i]!.reach; }
    this.tex.needsUpdate = true; const u = this.u; (u.uGem!.value as THREE.Vector3).copy(gem); u.uNow!.value = e; u.uAge!.value = e; u.uHot!.value = .10 + (.46 + .30 * ease((e - .10) / .3)) * Math.exp(-Math.max(0, e - .16) * 2.0); u.uGain!.value = gain; this.group.visible = any; this.parts[2]!.visible = e > home;
  }
  /** Where shard `i` was `ago` sixtieths of a second before now. */
  past(i: number, ago: number, out: THREE.Vector3) { const o = (i * HIST + (this.head - Math.min(HIST - 1, Math.round(ago)) + HIST * 2) % HIST) * 3; return out.set(this.hist[o]!, this.hist[o + 1]!, this.hist[o + 2]!); }
  /** A place on the way home of shard `i`, 0 where it lay … 1 the pearl. */
  way(i: number, x: number, gem: THREE.Vector3, out: THREE.Vector3) { const y = 1 - x, a = y * y * y, b = 3 * y * y * x, c = 3 * y * x * x, d = x * x * x, o = i * 6, B = this.bend, A = this.at; return out.set(A[i * 3]! * a + B[o]! * b + B[o + 3]! * c + gem.x * d, A[i * 3 + 1]! * a + B[o + 1]! * b + B[o + 4]! * c + gem.y * d, A[i * 3 + 2]! * a + B[o + 2]! * b + B[o + 5]! * c + gem.z * d); }
}
const clampTo = (x: number) => Math.max(0, Math.min(1, x)), X = new THREE.Vector3(1, 0, 0), R1 = new Float64Array(3), R2 = new Float64Array(3);
