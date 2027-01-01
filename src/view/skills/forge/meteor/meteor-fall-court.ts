import { backstage } from "../../../backstage";
// Source: captures/tu-tien/meteor-fall/r14-src/meteor-fall-court.ts sha256 f0343cc9cf70 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** The court takes part in the burning meteor fall (Claude, 24/12/2026, round 3; owner: "cần có hiệu ứng bùng nổ ra xung quanh lúc tụ"). A rock is torn
 * out of it: its paving cracks in rings, slabs jump, sag inwards and are ripped off to stick to the rock, gulp by gulp; trees, posts, plants, stones
 * and foes are blown back and dragged in again. While the sky holds its breath everything left loose trembles. Lab props are borrowed and given back.
 * Technique of the cut paving, the props and the long shadows learnt from `.wt-ic-lab-fire/src/lab/fire-sea-court.ts` (24/12/2026), beats and motion are this skill's own. */
import * as THREE from "three";
import { volumeNoise } from "./element-gather-kit";
import type { LabHerd } from "../lab/herd";
import { clamp, ease, fade, hash, TAU, type Tone } from "../light-skill-kit";
import { FIELD_FRAGMENT, FIELD_VERTEX, fieldPaving } from "../lab/field";
import type { LocalCourt } from "../local-court";

/** When a ring of fire leaves the rock and how far it runs (m); the fourth is the throw. */
export interface Blows { at: readonly [number, number, number, number]; reach: readonly [number, number, number, number] }
export const RING_S = .34;
/** How far the ring of blow `k` has run at `e` seconds: the slabs' shader holds the same curve. */
export const runs = (reach: number, e: number) => reach * (1 - (1 - clamp(e / RING_S)) ** 2.4);
const EDGE = 13.2, FRONT = 6.4, PITS = 8;
/** Wind on what stands: `k` > 0 blows away from (x, z), < 0 draws in; `r` how far it is felt. */
export interface Wind { x: number; z: number; k: number; r: number }

/** Uneven plates that fill the court round the rock without a gap, small in the middle and broad outside: one mesh. */
interface Plate { x: number; y: number; z: number; w: number; rim: [number, number][] }
function plates(): { geometry: THREE.BufferGeometry; list: Plate[] } {
  const list: Plate[] = [];
  const at: [number, number][] = [];
  for (let i = 0; i < 9000 && at.length < 300; i++) { const r = (EDGE + 2.6) * Math.sqrt(hash(i * 1.73 + 11)), a = TAU * hash(i * 2.41 + 3), x = r * Math.cos(a), y = r * Math.sin(a), gap = (1.05 + .080 * r) * (.55 + 1.25 * hash(i + 131) ** 1.6); if (at.every(([u, v]) => Math.hypot(u - x, v - y) > gap)) at.push([x, y]); }
  const wave = (x: number, y: number, k: number) => Math.sin(x * 1.7 + k) * Math.cos(y * 1.9 - k * 2) + .5 * Math.sin(x * 4.1 - y * 3.9 + k * 3), P: number[] = [], N: number[] = [], C: number[] = [], K: number[] = [], E: number[] = [];
  at.forEach(([cx, cy], id) => {
    if (Math.hypot(cx, cy) > EDGE + 1.6) return; let poly: [number, number][] = [[cx - 6, cy - 6], [cx + 6, cy - 6], [cx + 6, cy + 6], [cx - 6, cy + 6]];
    for (const [ox, oy] of at) { if (ox === cx && oy === cy) continue; const nx = ox - cx, ny = oy - cy, m = (ox * ox + oy * oy - cx * cx - cy * cy) / 2, side = (p: [number, number]) => p[0] * nx + p[1] * ny - m, next: [number, number][] = []; for (let i = 0; i < poly.length; i++) { const a = poly[i]!, b = poly[(i + 1) % poly.length]!, u = side(a), v = side(b); if (u <= 0) next.push(a); if (u * v < 0) next.push([a[0] + (b[0] - a[0]) * u / (u - v), a[1] + (b[1] - a[1]) * u / (u - v)]); } poly = next; if (poly.length < 3) return; }
    const rim: [number, number][] = []; // rough edges, the same for both neighbours
    for (let i = 0; i < poly.length; i++) { const a = poly[i]!, b = poly[(i + 1) % poly.length]!, n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / .34)); for (let j = 0; j < n; j++) { const x = a[0] + (b[0] - a[0]) * j / n, y = a[1] + (b[1] - a[1]) * j / n; rim.push([x + .14 * wave(x, y, 1) + .05 * wave(x * 3.1, y * 3.1, 2), y + .14 * wave(x, y, 4) + .05 * wave(x * 3.1, y * 3.1, 5)]); } }
    list.push({ x: cx, y: cy, z: hash(id * 5.1), w: hash(id * 7.9 + 2), rim }); const deep = .38 + .34 * hash(id * 3.3), push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => { P.push(x, y, z); N.push(nx, ny, nz); C.push(cx, cy, hash(id * 5.1), hash(id * 7.9 + 2)); K.push(y / -deep); E.push(x === cx && z === cy && y === 0 ? 0 : 1); };
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i]!, b = rim[(i + 1) % rim.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, s = .8 + .12 * wave(a[0] * 2, a[1] * 2, 7), q = .8 + .12 * wave(b[0] * 2, b[1] * 2, 7), la = [cx + (a[0] - cx) * s, cy + (a[1] - cy) * s] as const, lb = [cx + (b[0] - cx) * q, cy + (b[1] - cy) * q] as const;
      push(cx, 0, cy, 0, 1, 0); push(b[0], 0, b[1], 0, 1, 0); push(a[0], 0, a[1], 0, 1, 0); push(a[0], 0, a[1], nx, .2, nz); push(b[0], 0, b[1], nx, .2, nz); push(lb[0], -deep, lb[1], nx, -.3, nz); push(a[0], 0, a[1], nx, .2, nz); push(lb[0], -deep, lb[1], nx, -.3, nz); push(la[0], -deep, la[1], nx, -.3, nz); push(cx, -deep, cy, 0, -1, 0); push(la[0], -deep, la[1], 0, -1, 0); push(lb[0], -deep, lb[1], 0, -1, 0);
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setAttribute("aC", new THREE.Float32BufferAttribute(C, 4)); g.setAttribute("aK", new THREE.Float32BufferAttribute(K, 1)); g.setAttribute("aE", new THREE.Float32BufferAttribute(E, 1)); return { geometry: g, list };
}
/** The same plates seen from above, for the rock under them: which plate lies at a place (r + 256 g, 0 none) and how far it is to its own edge (b, 1 = .7 m). */
export const SPAN = 16.4;
const FINE = 1024;
function* plan(list: readonly Plate[]) {
  const px = new Uint8Array(FINE * FINE * 4), at = (v: number) => (v / (2 * SPAN) + .5) * FINE;
  for (const [n, { rim }] of list.entries()) {
    yield;
    const id = n + 1, xs = rim.map(p => at(p[0])), ys = rim.map(p => at(p[1])), x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(FINE - 1, Math.ceil(Math.max(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(FINE - 1, Math.ceil(Math.max(...ys))), m = rim.length, unit = 2 * SPAN / FINE / .7 * 255;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const u = x + .5, v = y + .5; let inside = false, near = 1e9; for (let i = 0, j = m - 1; i < m; j = i++) { const ax = xs[i]!, ay = ys[i]!, bx = xs[j]!, by = ys[j]!; if (ay > v !== by > v && u < (bx - ax) * (v - ay) / (by - ay) + ax) inside = !inside; const dx = bx - ax, dy = by - ay, t = clamp(((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy || 1)), d = (u - ax - t * dx) ** 2 + (v - ay - t * dy) ** 2; if (d < near) near = d; } if (!inside) continue; const o = (y * FINE + x) * 4; px[o] = id & 255; px[o + 1] = id >> 8; px[o + 2] = Math.min(255, Math.sqrt(near) * unit); px[o + 3] = 255; }
  }
  // Single points no plate claims belong to the neighbour.
  for (let y = 1; y < FINE - 1; y++) for (let x = 1; x < FINE - 1; x++) { const o = (y * FINE + x) * 4; if (px[o + 3]) continue; const l = o - 4, r = o + 4, u = o - FINE * 4, d = o + FINE * 4, from = px[l + 3] && px[r + 3] ? l : px[u + 3] && px[d + 3] ? u : -1; if (from >= 0) { px[o] = px[from]!; px[o + 1] = px[from + 1]!; } }
  const t = new THREE.DataTexture(px, FINE, FINE, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}

const HOT = "uniform vec3 uMelt[5]; vec3 melt(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(uMelt[0], uMelt[1], clamp(h, 0., 1.)); c = mix(c, uMelt[2], clamp(h - 1., 0., 1.)); c = mix(c, uMelt[3], clamp(h - 2., 0., 1.)); return mix(c, uMelt[4], clamp(h - 3., 0., 1.)); }";
const slabMove = /* glsl */ `
  attribute vec4 aC; attribute float aK, aE; varying float vEdge; uniform vec3 uFoot, uBall, uMan; uniform vec4 uAt, uReach, uPits[${PITS}]; uniform vec3 uMouth, uPull; uniform float uShare, uSink; uniform float uT, uDraw, uShake, uGone, uLift, uRip; varying float vHot, vDeep, vBroke; varying vec3 vWorld; varying vec2 vFlat;
  mat3 turnBy(vec3 k, float a) { float c = cos(a), s = sin(a), o = 1. - c; return mat3(o * k.x * k.x + c, o * k.x * k.y + k.z * s, o * k.x * k.z - k.y * s, o * k.x * k.y - k.z * s, o * k.y * k.y + c, o * k.y * k.z + k.x * s, o * k.x * k.z + k.y * s, o * k.y * k.z - k.x * s, o * k.z * k.z + c); }
  float mild(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
  /** Where a slab is now. Each ring makes it jump and tilts it for good; the breath after it drags it inwards; three gulps rip the near ones off to the rock. */
  void slab(out vec3 shift, out mat3 turn, out float size, out float broke, out float hot) {
    float r = length(aC.xy); vec3 away = vec3(aC.x, 0., aC.y) / max(r, .1); float calm = smoothstep(1.1, 2.6, distance(aC.xy + uFoot.xz, uMan.xz)), hop = 0., lean = 0.; broke = 0.; hot = 0.; size = 1.;
    for (int k = 0; k < 4; k++) { float reach = uReach[k]; if (r > reach) continue; float e = uT - (uAt[k] + ${RING_S.toFixed(2)} * (1. - pow(1. - r / reach, 1. / 2.4)) - .03); if (e < 0.) continue; float a = (k == 0 ? 1.30 : .55 + .50 * float(k)) * (1.15 - r / reach) * (.45 + 1.1 * aC.z) * calm, s = clamp(e / (.32 + .08 * float(k)), 0., 1.); hop += a * 4. * s * (1. - s); broke = max(broke, mild(e / .12) * calm); lean += (.13 + .09 * float(k)) * (aC.w - .4) * mild(e / .2) * (1.2 - r / reach) * 2. * calm + a * .36 * exp(-e * 4.4) * sin(e * 12.) * (aC.z > .5 ? 1. : -1.); }
    if (uRip < .5 && r < uReach.w) { float e = uT - uAt.w - .30 * pow(r / uReach.w, 1.3), q = mild(e / .20) * (1. - mild((e - .55) / .60)); if (e > 0.) { lean += q * (.75 + .5 * aC.w) * calm; hop += q * .55 * calm; } } // the last shock stands them up one ring after the other
    if (r < 2.7) { float e = uT - .06 - .05 * r, s = clamp(e / .34, 0., 1.), a = (.5 + aC.z) * .55; if (e > 0.) { hop += a * 4. * s * (1. - s); broke = max(broke, mild(e / .12)); lean += .34 * mild(e / .3) * (1. - r / 3.4); } }
    // Under a coming rock the paving loosens, trembles and is lit dull red from below, more and more until it is struck.
    float dread = 0.; for (int k = 0; k < ${PITS}; k++) if (uPits[k].z > 0.) dread = max(dread, smoothstep(2.0, .3, distance(aC.xy + uFoot.xz, uPits[k].xy) / uPits[k].z + .5 * (aC.w - .5)) * mild((uT - uPits[k].w + 1.10) / 1.05)); dread *= calm * uRip; broke = max(broke, dread); hop += dread * dread * .13 * abs(sin(uT * (29. + 15. * aC.z) + aC.w * 40.)); lean += dread * .05 * sin(uT * 35. + aC.z * 50.); hot = .85 * dread;
    // While the sky is open every other slab hangs in the air over the melt, turning a little.
    float hung = uLift * calm * step(.05, broke) * smoothstep(.34, .60, aC.z) * smoothstep(3.6, 5.4, r); hop += hung * (.45 + 2.3 * aC.w * aC.w + .10 * sin(uT * 1.9 + aC.w * 30.)); lean += hung * (.30 * sin(uT * .9 + aC.z * 20.) + .35 * (aC.w - .5));
    float nerve = uShake * calm * step(.01, broke); hop += nerve * .075 * abs(sin(uT * (31. + 17. * aC.z) + aC.w * 40.)) * (.4 + aC.w); lean += nerve * .030 * sin(uT * 37. + aC.z * 50.);
    shift = vec3(0., hop + broke * (.02 + .50 * aC.z * aC.z * max(0., 1.1 - r / 13.)), 0.) - away * uDraw * broke * .34 * max(0., 1.2 - r / 12.);
    vec3 axis = normalize(vec3(-away.z, .12 * (aC.w - .5), away.x) + .7 * vec3(aC.z - .5, 0., aC.w - .5)); turn = turnBy(axis, lean);
    // Ripped off: one in three of the near ones with every gulp, a hard jerk and then straight up into the rock.
    float g = floor(aC.z * 2.999), quick = g > 1.5 ? .62 : 1.; if (uRip > .5 && r < 2.4 + 2.3 * g && aC.w < .80 && calm > .9) { float s = clamp((uT - (uAt[int(g)] + (.13 + .17 * aC.w) * quick)) / (.36 * quick), 0., 1.); if (s > 0.) { float go = s * s * (.35 + .65 * s); vec3 to = mix(vec3(0., .55 * mild(s / .3), 0.), uBall - vec3(aC.x, 0., aC.y), go); shift = mix(shift, to, mild(s / .10)); turn = turnBy(normalize(vec3(aC.z - .5, .3, aC.w - .4)), 4.6 * s * s + lean); size = (1. - .45 * go) * step(s, .985); hot = go; } }
    float hop1 = 0.; // The heat from above presses the floor down in a ring that runs outwards; it springs back. (A share can be drawn up into uMouth: first a few, slowly, then many, fast. What it has taken never lies here again.
    for (int k = 0; k < 3; k++) { float e = uT - uPull[k] - .022 * distance(aC.xy, uMouth.xz), s = clamp(e / .17, 0., 1.), s2 = clamp((e - .12) / (.32 + .05 * float(k)), 0., 1.); float up1 = k == 0 ? .62 : k == 1 ? 0. : .30, dn1 = 0.; hop1 += (.35 + 1.0 * aC.z) * 4. * (up1 * s2 * (1. - s2) - dn1 * s * (1. - s)) * calm * step(.05, broke); } shift.y += hop1;
    float weak = fract(aC.w * 5.13 + aC.z * 2.91); if (weak < uSink && uPull.x > 0. && r > 3.9 && broke > .4 && calm > .85) { float w1 = weak / uSink, late1 = w1 < .22 ? uPull.x : w1 < .56 ? uPull.y : uPull.z, s3 = mild((uT - late1 - .022 * distance(aC.xy, uMouth.xz)) / .34); shift.y -= 1.0 * s3 * s3; turn = turnBy(axis, lean + .7 * s3 * (aC.z - .5)); hot = max(hot, .8 * s3); size *= step(s3, .985); } // broken through: it goes down in the melt
    float lot = fract(aC.z * 7.31 + aC.w * 3.77); if (lot < uShare && r > 3.9 && broke > .4 && calm > .85) { float w0 = lot / uShare, late = w0 < .16 ? uPull.x : w0 < .46 ? uPull.y : uPull.z, s = clamp((uT - late - .22 * fract(lot * 37.)) / (w0 < .16 ? 1.0 : w0 < .46 ? .84 : .66), 0., 1.); if (s > 0.) { float go = s * (.24 + .76 * s), an = go * 1.2, ca = cos(an), sa = sin(an); vec2 p0 = mat2(ca, sa, -sa, ca) * (aC.xy - uMouth.xz) * (1. - .90 * go); shift = mix(shift, vec3(uMouth.x + p0.x - aC.x, uMouth.y * go + .55 * mild(s / .2), uMouth.z + p0.y - aC.y), mild(s / .12)); turn = turnBy(normalize(vec3(aC.z - .5, .35, aC.w - .4)), 5.5 * s * s + lean); size *= (1. - .12 * go) * step(s, .985); hot = max(hot, .9 * smoothstep(.40, 1., go)); } }
    if (uT > uAt.w) { if (r < 3.75) size = 0.; else if (r < 7.) { float s = mild((uT - uAt.w) / .22) * (1. - (r - 3.75) / 3.25); turn = turnBy(normalize(vec3(-away.z, .10 * (aC.w - .5), away.x) + .35 * vec3(aC.z - .5, 0., aC.w - .5)), -(.20 + .55 * aC.w) * s) * turn; shift.y += s * (.10 + .34 * aC.z); } } for (int k = 0; k < ${PITS}; k++) if (uPits[k].z > 0. && uT > uPits[k].w && distance(aC.xy + uFoot.xz, uPits[k].xy) < uPits[k].z) size = 0.;
    size *= (1. - uGone) * step(uFoot.z + aC.y, ${FRONT.toFixed(1)}) * step(abs(uFoot.x + aC.x), 18.6);
  }`;
/** What lies under the paving (r12; both judges: "holes cut out of paper"): the look goes down between the blocks of rock the slabs lay on. Where a slab is gone its place is open to the melt; the
 * outline of every gap is the broken edge of slabs that still stand, and their walls go down, lit from below. Dark only where it is very deep. */
const under = /* glsl */ `
  precision highp sampler3D; uniform sampler3D grain; uniform sampler2D uPlan, uState; uniform vec3 uFoot; uniform vec4 uPits[${PITS}]; uniform float uT, uClock, uGlow, uOut, uFew; varying vec3 vW; ${HOT}
  float gRim, gId;
  /** Height of the rock at p: 0 the floor itself, a broken bench under a slab that still lies there, far down where the slab is gone or two blocks have parted. */
  float rock(vec2 p) { vec4 t = textureLod(uPlan, p / ${(2 * SPAN).toFixed(1)} + .5, 0.); gId = floor(t.r * 255. + .5) + 256. * floor(t.g * 255. + .5); gRim = t.b * .7; if (gId < .5) return 0.; vec4 s = texelFetch(uState, ivec2(int(gId), 0), 0); if (s.x < .25) return 0.; if (s.y > .5) return -9.; return gRim < .055 + .085 * s.x + .05 * fract(gId * .617) ? -9. : -(.40 + .34 * fract(gId * .371)); }
  void main() {
    vec2 p = vW.xz - uFoot.xz; float top0 = rock(p); if (top0 > -.01) discard; vec3 v = normalize(vW - cameraPosition); vec2 slope = v.xz / max(.25, -v.y);
    vec4 wide = textureLod(grain, vec3(p * .043, .7), 0.), a = textureLod(grain, vec3(vW.xz * .9, .4), 0.); float abyss = smoothstep(.61, .73, wide.g), deep = mix(1.55 + .5 * wide.r, 3.6, abyss), st = deep / uFew, dep = 0., last = 0., h = top0; vec2 q = p, rough = (a.rg - .5) * .07; bool hit = false;
    for (int i = 0; i < 10; i++) { if (float(i) >= uFew) break; last = dep; dep += st; q = p + slope * dep + rough * min(1., dep * 3.); h = rock(q); if (-dep < h) { hit = true; break; } }
    vec3 c; float amber = (.42 + .85 * uGlow) * (1. - .75 * abyss);
    if (hit) {
      float lo = last, hi = dep; for (int i = 0; i < 4; i++) { if (uFew < 7. && i > 1) break; float m = .5 * (lo + hi); vec2 qm = p + slope * m + rough * min(1., m * 3.); if (-m < rock(qm)) { hi = m; q = qm; } else lo = m; } dep = hi; float hr = rock(q); bool bench = hr < -.1 && abs(dep + hr) < .05;
      vec3 P = vec3(q.x, -dep, q.y); vec4 g1 = textureLod(grain, P * vec3(.55, .80, .55), 0.), g2 = textureLod(grain, P * 1.7 + .3, 0.); float e = .11; vec2 n2 = uFew < 7. ? -normalize(slope + 1e-3) : vec2(step(-dep, rock(q - vec2(e, 0.))) - step(-dep, rock(q + vec2(e, 0.))), step(-dep, rock(q - vec2(0., e))) - step(-dep, rock(q + vec2(0., e)))); vec3 N = normalize(vec3(n2.x, bench ? 1.6 : .15, n2.y) + 1.1 * (g1.rgb - .5) + .7 * (g2.rgb - .5) + vec3(0., 1e-3, 0.));
      float course = smoothstep(.10, .0, abs(fract(dep * 1.9 + .5 * g1.r + gId * .37) - .5)), up = deep - dep, lamp = exp(-up * mix(1.35, .8, uGlow)) * (.30 + .70 * clamp(dot(N, normalize(vec3(-n2.x * .2, -1., -n2.y * .2 + .5))) + .65, 0., 1.)); vec3 stone = vec3(.115, .110, .114) * (.05 + 1.75 * smoothstep(.22, .72, g1.g)) * (.30 + 1.4 * g2.r) * (1. - .70 * course);
      c = stone * (vec3(1.0, .30, .060) * lamp * amber * 11.5 + vec3(1.0, .82, .68) * (.30 + 1.0 * max(0., dot(N, vec3(-.45, .78, .44)))) * exp(-dep * 1.5) * .85); float crack = smoothstep(.07, .0, abs(g1.b - .47)) * exp(-up * 1.7); c += melt(.34 + .2 * uGlow) * crack * amber * .5; c += vec3(.16, .15, .15) * smoothstep(.10, .0, dep) * (bench ? 0. : 1.) * (.3 + g2.g);
    } else {
      q = p + slope * deep; float r = length(q); vec2 in1 = q / max(r, .1); vec4 f1 = textureLod(grain, vec3(q * .075 + in1 * uClock * .040, uClock * .03), 0.), f2 = textureLod(grain, vec3(q * .20 + in1 * uClock * .085, uClock * .06) + .20 * (f1.rgb - .5), 0.), f3 = textureLod(grain, vec3(q * .55 + in1 * uClock * .13, uClock * .10) + .16 * (f2.rgb - .5), 0.);
      float skin = smoothstep(.47, .60, .40 * f2.g + .30 * f1.g + .30 * f3.g + .02), seam = smoothstep(.13, .0, abs(f3.g * .6 + f2.b * .4 - .48)), t1 = (.46 + .26 * uGlow + .34 * (f1.r - .5) + .24 * (f3.r - .5)) * mix(1., .46, skin) + seam * (.13 + .14 * uGlow) - .10 * smoothstep(6., 13., r); for (int k = 0; k < ${PITS}; k++) if (uPits[k].z > 0. && uT < uPits[k].w) t1 += .22 * smoothstep(2.1, .2, distance(vW.xz, uPits[k].xy) / uPits[k].z + .8 * (f1.g - .5)) * clamp((uT - uPits[k].w + 1.10) / 1.05, 0., 1.);
      t1 *= 1. - .62 * abyss; c = melt(t1) * smoothstep(.08, .42, t1) * (.35 + .95 * t1); dep = deep; }
    float haze = textureLod(grain, vec3(vW.x * .16, uClock * .22, vW.z * .16 + uClock * .15), 0.).g; c += melt(.42) * .075 * amber * smoothstep(.36, .70, haze) * smoothstep(.0, .8, dep); // hot air standing in the gaps
    gl_FragColor = vec4(c * uOut, uOut);
  }`;
const SHADOWS = 150, LAMP = new THREE.Color(0xff7a2c);
interface Prop { mesh: THREE.InstancedMesh; i: number; kind: "tree" | "plant" | "stone" | "post"; base: THREE.Matrix4; p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3; d: number; tall: number; h: number }

export class MeteorCourt {
  private readonly slabs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; private readonly bed: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private readonly shade: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  readonly u: Record<string, THREE.IUniform>; private readonly props: Prop[] = []; private dirty = false; private readonly list: Plate[]; private readonly state: Float32Array<ArrayBuffer>; private readonly stateMap: THREE.DataTexture; private readonly o = new THREE.Object3D(); private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly ax = new THREE.Vector3(); private readonly p = new THREE.Vector3(); private pits = 0;
  constructor(private readonly parent: THREE.Group, private readonly herd: LabHerd, tone: Tone, private readonly blows: Blows, private readonly reduced: boolean, private readonly touch: LocalCourt) {
    this.u = { uFoot: { value: new THREE.Vector3() }, uBall: { value: new THREE.Vector3() }, uMan: { value: new THREE.Vector3() }, uAt: { value: new THREE.Vector4(...blows.at) }, uReach: { value: new THREE.Vector4(...blows.reach) }, uPits: { value: Array.from({ length: PITS }, () => new THREE.Vector4()) }, uT: { value: 0 }, uClock: tone.time, uDraw: { value: 0 }, uShake: { value: 0 }, uGone: { value: 0 }, uLift: { value: 0 }, uRip: { value: 1 }, uMouth: { value: new THREE.Vector3(0, 20, 0) }, uPull: { value: new THREE.Vector3(1e6, 1e6, 1e6) }, uShare: { value: .60 }, uSink: { value: .46 }, uGlow: { value: 0 }, uOut: { value: 1 }, uMelt: { value: tone.ramp }, uFew: { value: 10 }, uPlan: { value: null }, uState: { value: null }, grain: { value: volumeNoise() } };
    this.bed = new THREE.Mesh(new THREE.PlaneGeometry(33, 33).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, premultipliedAlpha: true, depthWrite: true, vertexShader: "uniform vec3 uFoot; varying vec3 vW; void main() { vW = position + vec3(uFoot.x, .014, uFoot.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }", fragmentShader: under }));
    const { geometry, list } = plates(); this.list = list; this.state = new Float32Array((list.length + 1) * 4); this.stateMap = new THREE.DataTexture(this.state, list.length + 1, 1, THREE.RGBAFormat, THREE.FloatType); this.stateMap.needsUpdate = true; this.u.uState!.value = this.stateMap; this.slabs = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, .5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: "varying vec2 vQ; varying float vA; void main() { vQ = vec2(position.x * 2., position.z); vA = instanceColor.r; vec4 w = instanceMatrix * vec4(position.x * (.75 + .6 * position.z), 0., position.z, 1.); gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: "varying vec2 vQ; varying float vA; void main() { float a = smoothstep(1., .35 - .3 * vQ.y, abs(vQ.x)) * smoothstep(0., .06, vQ.y) * pow(1. - vQ.y, 1.2); gl_FragColor = vec4(.010, .004, .003, a * vA); }" }), SHADOWS); this.shade.setColorAt(0, new THREE.Color()); this.shade.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.shade.count = 0;
    [this.bed, this.slabs, this.shade].forEach((x, i) => { x.renderOrder = [-1, 0, 2.5][i]!; x.frustumCulled = x.visible = false; x.name = ["meteor-bed", "meteor-slabs", "meteor-shadows"][i]!; parent.add(x); });
  }
  /** The slabs wear the court's own paving: same maps, same scale, same light. */
  async load() {
    this.u.uPlan!.value = await backstage.steps(plan(this.list));
    const field = fieldPaving(this.parent); if (!field) return; const mat = field.material; mat.side = THREE.DoubleSide; // the game's paving
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u, field.uniforms);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + FIELD_VERTEX + slabMove).replace("#include <uv_vertex>", `vec3 sShift; mat3 sTurn; float sSize, sBroke, sHot; slab(sShift, sTurn, sSize, sBroke, sHot); vec3 sP = position - vec3(aC.x, 0., aC.y); sP.xz *= 1. - .085 * sBroke; sP.y -= .05 * sBroke * step(.001, length(sP.xz)) * (1. - step(.001, aK)); vec3 sW = uFoot + vec3(aC.x, .021, aC.y) + sShift + sTurn * (sP * sSize); vec2 sFlat = uFoot.xz + position.xz;
           vField = (uField * vec4(sFlat.x, 0., sFlat.y, 1.)).xz;
           #define uv fieldUv(vField)
           #include <uv_vertex>
           #undef uv`).replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(sTurn * normal);\n#ifdef USE_TANGENT\n vec3 objectTangent = vec3(1., 0., 0.);\n#endif").replace("#include <begin_vertex>", "vec3 transformed = sW; vHot = sHot; vDeep = aK; vBroke = sBroke; vWorld = sW; vFlat = sFlat; vEdge = aE;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\n" + FIELD_FRAGMENT + "precision highp sampler3D; uniform sampler3D grain; uniform vec3 uFoot; uniform float uT, uGlow; varying float vHot, vDeep, vBroke, vEdge; varying vec3 vWorld; varying vec2 vFlat;\n" + HOT)
        .replace("#include <map_fragment>", "#include <map_fragment>\n diffuseColor.rgb *= fieldTone(vField); vec4 sG = textureLod(grain, vWorld * .13, 0.), sF = textureLod(grain, vWorld * .41, 0.); diffuseColor.rgb *= mix(1., .55 + .5 * sF.r, step(.01, vDeep)); diffuseColor.rgb *= 1. - .45 * vHot; float sTop = vBroke * (1. - step(.01, vDeep)); vec4 sR1 = textureLod(grain, vWorld * 1.15, 0.); diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * vec3(.50, .62, .76), vec3(.056, .072, .092) * (.15 + 1.7 * sF.g) * (.30 + 1.4 * sR1.r), .84), sTop); float chip = smoothstep(.80, .965, vEdge + .16 * (sR1.g - .5)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15, .175, .205) * (.35 + 1.0 * sR1.b), chip * sTop * .75);")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .94, vBroke);")
        // Stone, not a printed sheet: its face is rough, so light and shade break up on it.
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n if (vBroke > .02) { vec3 q0 = vWorld * vec3(1., 1.6, 1.); float e0 = .035; vec2 hz = vec2(textureLod(grain, (q0 + vec3(e0, 0., 0.)) * .55, 0.).g + .45 * textureLod(grain, (q0 + vec3(e0, 0., 0.)) * 1.9, 0.).g, textureLod(grain, (q0 + vec3(0., 0., e0)) * .55, 0.).g + .45 * textureLod(grain, (q0 + vec3(0., 0., e0)) * 1.9, 0.).g) - textureLod(grain, q0 * .55, 0.).g - .45 * textureLod(grain, q0 * 1.9, 0.).g; normal = normalize(normal - vBroke * mix(5.5, 1.2, step(.01, vDeep)) * (viewMatrix * vec4(hz.x, 0., hz.y, 0.)).xyz); }")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
           float sR = length(vWorld.xz - uFoot.xz), sSide = smoothstep(.02, 1., vDeep) * vBroke, sH = sSide * (.26 + .42 * uGlow - .016 * sR) + vHot * vHot * (.30 + .5 * (sG.r - .3)) * smoothstep(.0, .5, vDeep + .25); totalEmissiveRadiance += melt(sH) * smoothstep(.10, .42, sH) * (1. - .35 * sF.b);`);
    }; mat.customProgramCacheKey = () => "meteor-slabs"; this.slabs.material.dispose(); this.slabs.material = mat;
  }
  /** Looks up what stands within 21 m of `foot` and remembers it as it is. */
  start(foot: THREE.Vector3, man: THREE.Vector3) {
    this.stop(); this.touch.open(foot, man, true); (this.u.uAt!.value as THREE.Vector4).set(...this.blows.at); (this.u.uReach!.value as THREE.Vector4).set(...this.blows.reach); this.u.uRip!.value = 1; (this.u.uPull!.value as THREE.Vector3).set(1e6, 1e6, 1e6); this.u.uShare!.value = .60; (this.u.uFoot!.value as THREE.Vector3).copy(foot).setY(0); (this.u.uMan!.value as THREE.Vector3).copy(man); for (const v of this.u.uPits!.value as THREE.Vector4[]) v.set(0, 0, 0, 0); this.pits = 0; let root: THREE.Object3D = this.parent; while (root.parent) root = root.parent;
    root.traverse(x => { if (!x.name.startsWith("stress-prop:") || !(x instanceof THREE.InstancedMesh)) return; const kind = /tree/.test(x.name) ? "tree" : /rock/.test(x.name) ? "stone" : /post/.test(x.name) ? "post" : "plant"; for (let i = 0; i < x.count; i++) { const base = new THREE.Matrix4(); x.getMatrixAt(i, base); const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); base.decompose(p, q, s); this.props.push({ mesh: x, i, kind, base, p, q, s, d: Math.hypot(p.x - foot.x, p.z - foot.z), tall: { tree: 4.6, stone: /cliff/.test(x.name) ? 2.6 : 1.2, post: 2.2, plant: .6 }[kind] * s.y, h: hash(i * 3.7 + p.x) }); } });
  }
  /** Places of the trees, for the burning leaves the cast plans ahead. */
  trees(out: (x: number, y: number, z: number, d: number) => void) { for (const x of this.props) if (x.kind === "tree" && x.d < 17) out(x.p.x, x.tall, x.p.z, x.d); }
  /** A second, greater blow somewhere else: the same paving lies broken round `at` from now on, heaving again at each of `times` (the last is the blow itself). */
  again(at: THREE.Vector3, times: readonly [number, number, number, number], reach: readonly [number, number, number, number]) { (this.u.uFoot!.value as THREE.Vector3).copy(at).setY(0); (this.u.uAt!.value as THREE.Vector4).set(...times); (this.u.uReach!.value as THREE.Vector4).set(...reach); this.u.uRip!.value = 0; (this.u.uPull!.value as THREE.Vector3).set(-20, -20, -20); this.u.uShare!.value = .34; }
  /** At each of `pulls` a share of the slabs is drawn into `mouth`, each time a larger one. */
  drink(mouth: THREE.Vector3, pulls: readonly [number, number, number], share = .60) { this.u.uShare!.value = share; const f = this.u.uFoot!.value as THREE.Vector3; (this.u.uMouth!.value as THREE.Vector3).copy(mouth).sub(f); (this.u.uPull!.value as THREE.Vector3).set(...pulls); }
  /** Heat and wind from above, beat `k`: foes slide outwards from `at`. */
  press(at: THREE.Vector3, k: number, way: readonly [number, number]) { const { herd } = this; for (let i = 0; i < herd.size; i++) { if (!herd.alive(i)) continue; const dx = herd.x(i) - at.x, dz = herd.z(i) - at.z, d = Math.hypot(dx, dz) || 1; if (d < 21) herd.shove(i, way[0], way[1], (1.0 + .6 * k) * (1.15 - d / 24)); } }
  /** The floor jumps: small foes within `r` of the rock jump with it. */
  quake(r: number) { const { herd } = this, foot = this.u.uFoot!.value as THREE.Vector3; for (let i = 0; i < herd.size; i++) if (herd.alive(i) && Math.hypot(herd.x(i) - foot.x, herd.z(i) - foot.z) < r) herd.hop(i); }
  /** A later hole: the slabs that lay there are gone from `birth` on. */
  pit(x: number, z: number, r: number, birth: number) { const v = (this.u.uPits!.value as THREE.Vector4[])[this.pits++]; v?.set(x, z, r, birth); }
  /** Which slabs are broken and which are gone now: the same rules as in `slabMove`, for the rock under them. */
  private follow(t: number) {
    const { u, state } = this, foot = u.uFoot!.value as THREE.Vector3, man = u.uMan!.value as THREE.Vector3, at = u.uAt!.value as THREE.Vector4, reach = u.uReach!.value as THREE.Vector4, pull = u.uPull!.value as THREE.Vector3, mouth = u.uMouth!.value as THREE.Vector3, pits = u.uPits!.value as THREE.Vector4[], rip = u.uRip!.value as number, sink = u.uSink!.value as number, share = u.uShare!.value as number, mild = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
    for (let i = 0; i < this.list.length; i++) {
      const { x, y, z, w } = this.list[i]!, r = Math.hypot(x, y), wx = x + foot.x, wz = y + foot.z, calm = mild((Math.hypot(wx - man.x, wz - man.z) - 1.1) / 1.5), o = (i + 1) * 4; let broke = 0, open = 0;
      for (let k = 0; k < 4; k++) { const far = reach.getComponent(k); if (r > far) continue; const e = t - (at.getComponent(k) + RING_S * (1 - (1 - r / far) ** (1 / 2.4)) - .03); if (e > 0) broke = Math.max(broke, mild(e / .12) * calm); }
      if (r < 2.7) { const e = t - .06 - .05 * r; if (e > 0) broke = Math.max(broke, mild(e / .12)); }
      for (let k = 0; k < PITS; k++) { const v = pits[k]!; if (v.z <= 0) continue; const d = Math.hypot(wx - v.x, wz - v.y); broke = Math.max(broke, mild((2.0 - d / v.z - .5 * (w - .5)) / 1.7) * mild((t - v.w + 1.10) / 1.05) * calm * rip); if (t > v.w && d < v.z) open = 1; }
      const g = Math.floor(z * 2.999), quick = g > 1.5 ? .62 : 1; if (rip > .5 && r < 2.4 + 2.3 * g && w < .80 && calm > .9 && t - (at.getComponent(g) + (.13 + .17 * w) * quick) > .09 * quick) open = 1;
      const far1 = .022 * Math.hypot(x - mouth.x, y - mouth.z), loose = r > 3.9 && broke > .4 && calm > .85, weak = (w * 5.13 + z * 2.91) % 1, lot = (z * 7.31 + w * 3.77) % 1; if (loose && weak < sink && pull.x > 0) { const q = weak / sink; if ((t - (q < .22 ? pull.x : q < .56 ? pull.y : pull.z) - far1) / .34 > .42) open = 1; } if (loose && lot < share) { const q = lot / share; if (t - (q < .16 ? pull.x : q < .46 ? pull.y : pull.z) - .22 * ((lot * 37) % 1) > .12) open = 1; }
      if (t > at.w && r < 3.75) open = 1; if (wz > FRONT || Math.abs(wx) > 18.6) broke = open = 0; if (open) broke = Math.max(broke, .5); state[o] = broke; state[o + 1] = open;
    } this.stateMap.needsUpdate = true;
  }
  stop() { this.touch.clear(); this.slabs.visible = this.bed.visible = this.shade.visible = false; if (this.dirty) for (const x of this.props) { x.mesh.setMatrixAt(x.i, x.base); x.mesh.instanceMatrix.needsUpdate = true; } this.dirty = false; this.props.length = 0; }
  private put(x: number, z: number, wide: number, tall: number, from: THREE.Vector3, k: number) {
    const { shade, o } = this; if (shade.count >= SHADOWS || k < .02) return; const dx = x - from.x, dz = z - from.z, d = Math.hypot(dx, dz); if (d < 1.2 || d > 21) return; o.position.set(x - dx / d * wide * .3, .056, z - dz / d * wide * .3); o.rotation.set(0, Math.atan2(dx, dz), 0); o.scale.set(wide * 1.25, 1, Math.min(9, tall * d / Math.max(1.2, from.y - tall * .6)) + wide * .6); o.updateMatrix(); shade.setMatrixAt(shade.count, o.matrix); shade.instanceColor!.setX(shade.count++, k * fade(d, 12, 9));
  }
  /** `glow` 0…1 heat in the gaps, `draw` how hard the rock pulls, `shake` the trembling, `gone` the paving given up, `back` plants grown again; `lamp`, `lit`: the light that throws the shadows. */
  update(t: number, ball: THREE.Vector3, o: { glow: number; draw: number; shake: number; lift: number; gone: number; back: number; lamp: THREE.Vector3; lit: number }, winds: readonly Wind[], burn: (x: number, y: number, z: number, size: number, age: number, id: number) => void) {
    this.touch.draw(ball, 14, clamp(o.draw) * (1 - o.gone)); this.touch.light(o.lamp, LAMP, Math.max(3, o.lamp.y), 0, 0);
    const { u, shade, m, q, ax, p } = this, foot = u.uFoot!.value as THREE.Vector3; u.uT!.value = t; (u.uBall!.value as THREE.Vector3).set(ball.x - foot.x, ball.y, ball.z - foot.z); u.uDraw!.value = Math.max(0, o.draw); u.uShake!.value = this.reduced ? 0 : o.shake; u.uGone!.value = o.gone; u.uLift!.value = o.lift; u.uGlow!.value = o.glow; u.uOut!.value = 1 - clamp(o.gone * 1.35) ** 1.5; /* the floor of the match comes back under the last slabs */ this.follow(t); this.slabs.visible = this.bed.visible = t > .04 && o.gone < 1; shade.count = 0;
    for (const x of this.props) {
      let lx = 0, lz = 0; for (const w of winds) { if (w.k === 0) continue; const dx = x.p.x - w.x, dz = x.p.z - w.z, d = Math.hypot(dx, dz) || 1, k = w.k * fade(d, w.r * .35, w.r * .65); lx += dx / d * k; lz += dz / d * k; }
      const force = Math.hypot(lx, lz), jit = (Math.sin(t * (17 + 9 * x.h) + x.h * 40) * .6 + Math.sin(t * 31 + x.h * 9) * .4) * (.05 + .5 * Math.min(1, force)) * Math.min(1, force * 3 + o.shake), bend = { tree: .52, post: .20, plant: .95, stone: x.tall < 2 ? 0 : .05 }[x.kind]; let size = 1, lift = 0, lean = bend * Math.min(1.25, force) + { tree: .10, post: .06, plant: .22, stone: 0 }[x.kind] * jit, sx = 0, sz = 0;
      if (x.kind === "plant") { let lit = 99; for (let k = 0; k < 4; k++) if (x.d < this.blows.reach[k]!) lit = Math.min(lit, this.blows.at[k]! + RING_S * (1 - (1 - x.d / this.blows.reach[k]!) ** (1 / 2.4))); const age = t - lit - .08 * x.h; if (age > 0) { const go = ease((age - .5) / .4); size = Math.max(1 - go, o.back); lift = go * (1 - o.back) * .8; if (age < .75) burn(x.p.x + lx * go, .25 * x.s.y + lift, x.p.z + lz * go, 1.1 + .7 * x.h, age, x.i); } }
      else if (x.kind === "stone" && x.tall < 2) { const s = Math.min(1.1, force) * (x.d < 14 ? 1 : .5); sx = lx * s * .9; sz = lz * s * .9; lean = s * 1.1; lift = o.lift * (.5 + 1.5 * x.h + .10 * Math.sin(t * 2.1 + x.h * 30)) + .45 * Math.max(0, force - .35) + o.shake * .10 * Math.abs(Math.sin(t * (27 + 12 * x.h) + x.h * 30)); }
      if (force > 1e-4) ax.set(lz / force, 0, -lx / force); else ax.set(1, 0, 0); q.setFromAxisAngle(ax, lean * (this.reduced ? .5 : 1)).multiply(x.q); p.set(x.p.x + sx, lift, x.p.z + sz); m.compose(p, q, ax.copy(x.s).multiplyScalar(Math.max(.001, size))); x.mesh.setMatrixAt(x.i, m); this.put(p.x, p.z, { tree: 1.9, stone: .95 * x.tall, post: .4, plant: .45 }[x.kind], x.tall * size, o.lamp, o.lit * .62 * size);
    }
    for (const x of this.props) x.mesh.instanceMatrix.needsUpdate = true; this.dirty = true; if (o.lit > .02) for (let i = 0; i < this.herd.size; i++) if (this.herd.alive(i)) this.put(this.herd.x(i), this.herd.z(i), 1.1 + .5 * this.herd.tier(i), 1.1 + .6 * this.herd.tier(i), o.lamp, o.lit * .7);
    shade.visible = shade.count > 0; shade.instanceMatrix.needsUpdate = true; shade.instanceColor!.needsUpdate = true;
  }
  /** Foes: thrown back by the ring of blow `k`, or dragged in by the breath after it. */
  strike(k: number, inwards: boolean) {
    if (!inwards) this.touch.burst(this.u.uFoot!.value as THREE.Vector3, this.blows.reach[k]!, 1 + .5 * k); // foes and plants of the field
    const { herd } = this, foot = this.u.uFoot!.value as THREE.Vector3; for (let i = 0; i < herd.size; i++) { if (!herd.alive(i)) continue; const dx = herd.x(i) - foot.x, dz = herd.z(i) - foot.z, d = Math.hypot(dx, dz) || 1; if (d > this.blows.reach[k]! + 2) continue; if (inwards) { if (d > 4) herd.shove(i, -dx / d, -dz / d, Math.min(d - 3.4, .9 + .45 * k)); } else { herd.shove(i, dx / d, dz / d, 1.0 + .45 * k); herd.hop(i); } }
  }
}
