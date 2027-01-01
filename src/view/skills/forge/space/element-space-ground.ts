// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-space-ground.ts sha256 cc6f1737bf92 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Space, the court under the gathering sword (Claude, 24/12/2026, round 3; owner: "MẶT ĐẤT và VẬT XUNG QUANH phải tham gia (nứt, nhấc, bị hút, cháy, đổ bóng), có
 * các nhịp bùng ra rồi hút vào"). A patch of the court's own picture is cut into thick pieces: three beats throw them open, each harder, and draw them
 * back; the loose ones hang, a few are swallowed by the steel; light stands in the cracks. When the sword is loosed they stay as they are: broken, lifted, sliding after it (round 17), and the hole takes them first.
 * Round 6: the cut goes through the whole court. Each beat is a wave that lifts the plates out to the last edge; some stay up; from every side light runs in along the long cracks.
 * Real shadows of foes and plants run away from the sword. World metres. */
import * as THREE from "three";
import { clamp, hash, TAU } from "../light-skill-kit";
import { finish } from "../finish";
import { INFALL, v3, type HoleFrame, type U } from "./element-space-hole";
import { AXIS, FLIGHT, hastens, hopOf, waveAt } from "./element-space-clock";
import { area, crackOf, cut, LASTS, middle, reachAt, rnd, takeAt, type Court, type Poly } from "./element-space-court";

const WIDE = 5.0, DEEPER = 3.9; /** The stab, on the clock of the gathering. */ const GATHERED = 2.30 + FLIGHT;
/** The ground round the sword (m): all that the eye sees of the game's endless field and a little more (in the lab forty by twenty-six, to the court's edge). */
const FLOOR = [-47, -37.8, 37, 12.2] as const;
function patch(): { outline: Poly; slabs: Poly[] } {
  const R = rnd(90127), [x0, z0, x1, z1] = FLOOR, V = (x: number, z: number) => new THREE.Vector2(x, z), outline: Poly = [V(x0, z0), V(x1, z0), V(x1, z1), V(x0, z1)];
  let out: Poly[] = [outline]; for (let i = 0; i < 6; i++) { const a = (i + .7 * (R() - .5)) / 6 * Math.PI, o = V((R() - .5) * 1.2, (R() - .5) * .9), d = V(Math.cos(a), Math.sin(a)); out = out.flatMap(p => cut(p, o, d).filter(q => q.length > 2 && Math.abs(area(q)) > .02)); }
  const done: Poly[] = [], want = (r: number) => (r < 4 ? .46 + .15 * r * r : 2.86 + .42 * (r - 4)) * (.35 + 2.4 * R() ** 1.7), todo = out.map(p => ({ p, a: want(middle(p).length()) }));
  while (todo.length) { const { p, a } = todo.pop()!, m = middle(p); if (Math.abs(area(p)) < a * 1.35) { done.push(p); continue; } let L = 0, d = new THREE.Vector2(1, 0); for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) { const e = p[i]!.distanceTo(p[j]!); if (e > L) { L = e; d = p[j]!.clone().sub(p[i]!).normalize(); } }
    const w = Math.atan2(d.y, d.x) + Math.PI / 2 + (R() - .5) * 1.2; for (const q of cut(p, m.clone().addScaledVector(d, (R() - .5) * .34 * L), new THREE.Vector2(Math.cos(w), Math.sin(w)))) if (q.length > 2 && Math.abs(area(q)) > .02) todo.push({ p: q, a: want(middle(q).length()) }); }
  return { outline, slabs: done };
}

interface Buffers { pos: number[]; nor: number[]; mid: number[]; how: number[]; kind: number[]; take: number[]; bit: number[] }
const buffers = (): Buffers => ({ pos: [], nor: [], mid: [], how: [], kind: [], take: [], bit: [] });
/** Is this point on the outline (and not on a new break inside it)? */
const lies = (p: Poly, m: THREE.Vector2) => p.some((a, i) => { const b = p[(i + 1) % p.length]!, dx = b.x - a.x, dz = b.y - a.y, l = Math.hypot(dx, dz) || 1, t = ((m.x - a.x) * dx + (m.y - a.y) * dz) / l; return t > -.01 && t < l + .01 && Math.abs((m.x - a.x) * dz - (m.y - a.y) * dx) / l < .02; });

export interface QuakeFloor {
  outline: Poly;
  whole: THREE.BufferGeometry;
  broken: THREE.BufferGeometry;
  falls: { x: number; z: number; T: number; r: number }[];
}
/** The patch and the light under it. */
export class Quake {
  /** The court as the gathering has broken it, and as the blow leaves it. */ private readonly whole: THREE.BufferGeometry; private readonly broken: THREE.BufferGeometry;
  readonly slabs: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly pit: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U; readonly at = v3(); /** Where slabs of the last wave come down again, and when (the gathering's clock). */ readonly falls: QuakeFloor["falls"];
  static *floor(beats: readonly [number, number, number], from: readonly [number, number]): Generator<void, QuakeFloor> {
    const falls: QuakeFloor["falls"] = [];
    const { outline, slabs } = patch(), R = rnd(5171), whole = buffers(), burst1 = buffers(), R2 = rnd(40961);
    /** One piece `p` of the slab whose middle, weight and temper are `of` (a whole slab is its own). */
    const lay = (to: Buffers, p: Poly, of: { c: THREE.Vector2; rho: number; s1: number; s2: number; thick: number; edge: Poly | null }) => {
      const { c, rho, s1, s2, thick } = of, cc = middle(p), big = Math.sqrt(Math.abs(area(p))), mx = cc.x + from[0], mz = cc.y + from[1], far = reachAt(Math.atan2(mz, mx)), rm = Math.hypot(mx, mz) / far, T = rm < 1.0 ? takeAt(mx, mz, Math.min(.879, Math.max(0, rm - .16 * big / far)), s1) - .02 : 99, D = LASTS(Math.min(1, rm), s1) * 1.2, n = p.length, B = Math.min(.06, .09 * big);
      for (let i = 0; i < n; i++) { const a = p[i]!, b = p[(i + 1) % n]!, e = b.clone().sub(a), l = e.length() || 1; e.divideScalar(l); const ox = e.y, oz = -e.x, h = (cc.x - a.x) * -ox + (cc.y - a.y) * -oz, crack = !of.edge || lies(of.edge, a.clone().lerp(b, .5)) ? crackOf(a, b, .7)[0]! : 0, inn = (q: THREE.Vector2) => q.clone().lerp(cc, B / Math.max(h, B * 1.5)), ai = inn(a), bi = inn(b), al = a.clone().lerp(cc, .16), bl = b.clone().lerp(cc, .16);
        const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, k: number, d: number) => { to.pos.push(x - c.x, y, z - c.y); to.nor.push(nx, ny, nz); to.mid.push(c.x, c.y, big, thick); to.how.push(rho, s1, s2, crack); to.kind.push(k, d); to.take.push(T, D); to.bit.push(cc.x - c.x, cc.y - c.y); };
        put(cc.x, 0, cc.y, 0, 1, 0, 0, h); put(bi.x, 0, bi.y, 0, 1, 0, 0, B); put(ai.x, 0, ai.y, 0, 1, 0, 0, B);
        const bx = ox * .66, bz = oz * .66; for (const [q, y, d] of [[ai, 0, B], [bi, 0, B], [b, -B * .8, 0], [ai, 0, B], [b, -B * .8, 0], [a, -B * .8, 0]] as const) put(q.x, y, q.y, bx, .75, bz, 1, d);
        for (const [q, y, d] of [[a, -B * .8, 0], [b, -B * .8, 0], [bl, -thick, 1], [a, -B * .8, 0], [bl, -thick, 1], [al, -thick, 1]] as const) put(q.x, y, q.y, ox, .1, oz, 2, d); put(cc.x, -thick * 1.08, cc.y, 0, -1, 0, 3, 1); put(al.x, -thick, al.y, 0, -1, 0, 3, 1); put(bl.x, -thick, bl.y, 0, -1, 0, 3, 1); /* its underside, for those that are thrown up */ }
    };
    for (const p of slabs) {
      yield;
      if (area(p) < 0) p.reverse(); const c = middle(p), rho = Math.hypot(c.x / WIDE, c.y / DEEPER), s1 = R(), s2 = R(), big = Math.sqrt(Math.abs(area(p))), thick = (.20 + .34 * big) * (.8 + .6 * R()), dm = Math.hypot(c.x + from[0], c.y + from[1]); { const r0 = c.length(), own = (s1 * 7.31 + s2 * 3.17) % 1, high = ((own * 5.3 + s1) % 1) ** 2.2; if (r0 > 8.5 && high > .22) falls.push({ x: c.x, z: c.y, T: beats[2] + r0 * .040 + .24 * own + .36, r: Math.min(1.5, .55 * big) }); if (dm > 7.5 && dm < 16 && big > 1.1 && own > .5) falls.push({ x: c.x, z: c.y, T: GATHERED + hastens(waveAt(dm) + hopOf(own)), r: Math.min(1.3, .48 * big) }); }
      const of = { c, rho, s1, s2, thick, edge: null }; lay(whole, p, of);
      // From the blow on the slabs round the point are in pieces: small at the point, larger outwards.
      const todo = [p]; while (todo.length) { const q = todo.pop()!, m = middle(q), r = Math.hypot(m.x + from[0], m.y + from[1]), want = r > 10.5 ? 99 : (.30 + .30 * r) * (.55 + 1.1 * R2()); if (Math.abs(area(q)) < want * 1.3 || todo.length > 60) { if (area(q) < 0) q.reverse(); lay(burst1, q, q === p ? of : { ...of, thick: Math.min(thick, .30 + .42 * Math.sqrt(Math.abs(area(q)))), edge: p }); continue; }
        let L = 0, d = new THREE.Vector2(1, 0); for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) { const w = q[i]!.distanceTo(q[j]!); if (w > L) { L = w; d = q[j]!.clone().sub(q[i]!).normalize(); } } const w = Math.atan2(d.y, d.x) + Math.PI / 2 + (R2() - .5) * 1.1, half = cut(q, m.clone().addScaledVector(d, (R2() - .5) * .3 * L), new THREE.Vector2(Math.cos(w), Math.sin(w))).filter(k => k.length > 2 && Math.abs(area(k)) > .03); if (half.length < 2) { lay(burst1, q, { ...of, edge: p }); continue; } todo.push(...half); }
    }
    const solid = (o: Buffers) => { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [["position", o.pos, 3], ["normal", o.nor, 3], ["aMid", o.mid, 4], ["aHow", o.how, 4], ["aKind", o.kind, 2], ["aTake", o.take, 2], ["aBit", o.bit, 2]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; };
    yield;
    return { whole: solid(whole), broken: solid(burst1), outline, falls };
  }
  constructor(parent: THREE.Object3D, f: HoleFrame, court: Court, beats: readonly [number, number, number], hush: number, hub: THREE.Vector3, /** Where it lies, from the middle of the hole (m). */ from: readonly [number, number], floor = finish(Quake.floor(beats, from))) {
    const { outline, whole: g } = floor;
    this.whole = g; this.broken = floor.broken; this.falls = floor.falls;
    this.u = { ...f.u, uTime: f.time, uNoise: f.noise, uPrint: court.u.uPrint!, uVP: court.u.uVP!, uBase: { value: this.at }, uAxis: { value: new THREE.Vector2(AXIS.dx, AXIS.dz) }, uHub: { value: hub }, uT: { value: 0 }, uRun: { value: -1 }, uBeat: { value: new THREE.Vector3(...beats) }, uHush: { value: hush }, uDim: { value: 1 }, uGlow: { value: 0 }, uPull: { value: 0 }, uLight: { value: 0 }, /** Violet light of the sword over the whole court. */ uFlood: { value: 0 }, /** Real seconds since the blow let the picture go again (below 0 before), and how hard its flash still lies on the slabs. */ uBlow: { value: -1 }, uFlash: { value: 0 }, /** Round here nothing is lifted: the hero stands beside it (from the sword). */ uCalm: { value: new THREE.Vector2(-5.6, -1.6) } };
    this.slabs = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: INFALL.replace("min(uEnd, r0)", "min(uEnd * .22, r0)") + /* glsl */ `
      attribute vec4 aMid, aHow; attribute vec2 aKind, aTake, aBit; uniform mat4 uVP; uniform vec3 uBase, uHub, uBeat; uniform vec2 uAxis, uCalm; uniform float uT, uRun, uHush, uPull, uBlow; varying float vDig; varying vec3 vW, vN, vK; varying vec4 vC; varying vec2 vL; varying float vS, vE, vThick;
      vec3 turn(vec3 p, vec3 a, float t) { return p * cos(t) + cross(a, p) * sin(t) + a * dot(a, p) * (1. - cos(t)); }
      void main() {
        vec2 c = aMid.xy; float r0 = length(c), rho = aHow.x, s1 = aHow.y, s2 = aHow.z, late = r0 * mix(.030, .040, smoothstep(6., 12., r0)), loose = 1. - smoothstep(.50, 1., rho), wide = smoothstep(.85, 1.35, rho), held = max(loose, .75 * wide); vec3 out0 = vec3(c.x, 0., c.y) / max(r0, .1), side = vec3(-out0.z, 0., out0.x);
        // Each beat throws the pieces open for a quarter of a second, then draws them in; what has come loose stays loose.
        float kick = 0., draw = 0., grow = 0., toss = 0., far0 = smoothstep(6.5, 9.0, r0), own = fract(s1 * 7.31 + s2 * 3.17); /* far out the third beat is no swell: each slab is thrown up by itself, some high, some hardly, one after another */ for (int i = 0; i < 3; i++) { float q = uT - (i == 0 ? uBeat.x : i == 1 ? uBeat.y : uBeat.z) - late, a = i == 0 ? .55 : i == 1 ? .72 : 1.62; if (i == 2 && far0 > 0.) { q -= far0 * (.24 + .42 * smoothstep(14., 26., r0)) * own; /* the field goes on past the film's court: out there the wave is ragged, never a ring */ a *= mix(1., .12 + 1.55 * pow(fract(own * 5.3 + s1), 2.2), far0); } if (i < 2) { float wild = smoothstep(10., 21., r0); q -= wild * .60 * own; a *= mix(1., .15 + 1.4 * fract(own * 7.7 + s2), wild); } if (q > 0.) { float k1 = a * sin(min(q * (i == 2 ? mix(12., 8.2, far0) : 12.), 3.14159)); kick += k1; if (i == 2) toss = k1 * far0; draw += a * sin(clamp((q - .24) / .36, 0., 1.) * 3.14159); grow += .333 * (1. - exp(-q * 6.)); } }
        // Loosed: what hung in the sword's power drops and lies as it fell; what was prised up stays up. The tear runs through: beside it the slabs are thrown aside, and all of them slide after the sword.
        float run = max(0., uRun), live = smoothstep(1.3, 3.2, distance(c, uCalm)), drop = clamp((run - .008 * r0) / .32, 0., 1.); drop *= drop; vec2 m = c + uBase.xz - uAt.xz, across = vec2(-uAxis.y, uAxis.x); float dm = length(m), line = dot(m, across), al = dot(m, uAxis), when = ${FLIGHT.toFixed(4)} + .010 * abs(al), since = uRun < 0. ? -1. : uRun - when, passed = smoothstep(0., .17, since), beside = exp(-line * line / 4.5) * passed, follow = exp(-line * line / 46.) * passed, pull = uPull * smoothstep(25., 6., dm);
        float hang = grow * loose * s1 * s1, up = grow * wide * smoothstep(.50, 1., s1) * (.35 + 1.5 * s2) * mix(1., .55, smoothstep(14., 24., r0)), wob = sin(uT * 3.1 + s1 * 20.), shudder = (.016 * passed + .055 * pull) * sin(uT * (37. + 21. * s1) + s2 * 40.);
        float y = toss * .50 + (kick * .72 * (.40 + s2) * (.35 + .65 * loose + .30 * wide) + up * (1. + .10 * wob * (1. - drop) - .35 * draw) * (1. - .34 * drop) * (1. - .75 * beside) + (hang * (2.15 + .14 * wob) + .30 * grow * (s2 - .25) * loose) * (1. - drop) + drop * loose * (.05 + .42 * s1 * s2) + beside * (.12 + (.6 + 1.0 * s2) * exp(-max(0., since) * 5.)) + pull * (.10 + .55 * s1 * s2)) * live;
        vec3 slide = (out0 * (kick * .34 - (draw * .30 + grow * .16) * held) + side * (s2 - .5) * .22 * grow * held) * live; vec2 shift = (-uAxis * (.35 + 1.25 * s2) * follow + across * sign(line) * (.22 + .50 * s1) * beside - m / max(dm, .1) * (.10 + 1.25 * s2 * s2) * pull * pull) * live; slide += vec3(shift.x, 0., shift.y);
        float tip = ((kick - .82 * toss) * .62 * (.5 + s1) - (draw * .36 + grow * (.10 + .42 * s1)) * mix(loose, .55, wide) + .06 * (hang + up) * wob * (1. - drop)) * live, roll = ((s2 - .5) * mix(.95 * loose, .42, wide) * grow + shudder) * live;
        vec3 l = position, lc = vec3(aBit.x, 0., aBit.y); { float gap = 1. - (.05 + .08 * grow) * mix(1., .30, wide) * smoothstep(0., .2, grow) * live; l.xz *= gap; lc.xz *= gap; } vec3 n = normal; l = turn(l, side, -tip); lc = turn(lc, side, -tip); n = turn(n, side, -tip); l = turn(l, out0, roll); lc = turn(lc, out0, roll); n = turn(n, out0, roll);
        if (toss > 0.) { vec3 ax0 = normalize(vec3(own - .5, .12, s1 - .5) + .01); float t0 = toss * (.10 + .30 * s2) * live; l = turn(l, ax0, t0); lc = turn(lc, ax0, t0); n = turn(n, ax0, t0); }
        if (uRun > 0.) { vec3 ax1 = vec3(uAxis.x, 0., uAxis.y), in1 = vec3(-m.y, 0., m.x) / max(dm, .1); float t1 = -sign(line) * (.16 + .34 * s1) * beside * live, t2 = -((.05 + .30 * s2) * pull + shudder) * live; l = turn(l, ax1, t1); lc = turn(lc, ax1, t1); n = turn(n, ax1, t1); l = turn(l, in1, t2); lc = turn(lc, in1, t2); n = turn(n, in1, t2); }
        // The blow. Round the point the court is broken small and driven down, and it never comes up again: it goes on sinking until it tears. From there a wave runs to the edges: each piece is thrown up as it passes, turns over outwards, falls and lies as it fell.
        vDig = 0.; if (uBlow >= 0.) {
          l -= lc; slide += vec3(lc.x, 0., lc.z); y += lc.y; vec2 m3 = m + aBit; float r3 = length(m3), o1 = fract(own + dot(aBit, vec2(3.17, 5.71))), o2 = fract(s2 + dot(aBit, vec2(7.3, 2.9))), small = 1. / (1. + .5 * aMid.z);
          vec3 in3 = vec3(-m3.x, 0., -m3.y) / max(r3, .1), ax3 = vec3(-m3.y, 0., m3.x) / max(r3, .1); float b0 = 1. - clamp(r3 / (7.3 + 1.1 * o2), 0., 1.), press = 1. - exp(-uBlow * 34.), sink = smoothstep(.05, .40, uBlow), bowl = smoothstep(.02, .46, b0), rim3 = exp(-pow((r3 - 8.3) / 1.7, 2.)); // a floor, a wall, and a rim that is forced up vDig = bowl * (press + .4 * sink) * live;
          y = mix(y, y * .30, min(1., vDig)) - (4.6 * press + 3.0 * sink) * bowl * (.82 + .36 * o1) * live + (.35 + .75 * o2) * rim3 * press * live; slide += in3 * 1.1 * b0 * press * live; float steep = (.95 * smoothstep(0., .10, b0) * smoothstep(.62, .34, b0) * (.55 + .9 * o2) - .34 * rim3 * (.4 + o1)) * (press + .20 * sink) * live;
          float q3 = uBlow - max(0., r3 - 1.2) / 52., u3 = q3 / (.30 + .20 * o1), hard = mix(1., .36, smoothstep(5., 21., r3)) * live, air = 0., lies = 0.; if (q3 > 0.) { lies = min(1., u3); air = u3 < 1. ? 4. * u3 * (1. - u3) : .10 * sin(min(3.14159, (u3 - 1.) * 9.)); }
          float high = (1.1 + 4.6 * o1 * o1) * mix(small, 1.35 * small, step(.7, o1)); float rest3 = lies * hard * (.26 + 1.25 * o1) * 1.5 * small * (1. - .6 * b0); y += air * hard * high * (1. + .7 * rim3) + rest3 * .36 * aMid.z * (1. - bowl); slide -= in3 * lies * hard * (.30 + 1.5 * o2) * (1. - .8 * b0);
          float t3 = steep - hard * 1.7 * air * (.25 + .9 * o2) * (1. - .6 * b0) * 1.5 * small - rest3; l = turn(l, ax3, t3); n = turn(n, ax3, t3); float t4 = hard * (o2 - .5) * (1.6 * air + 1.7 * lies) * 1.4 * small; l = turn(l, in3, t4); n = turn(n, in3, t4);
        }
        vec3 p = uBase + vec3(c.x, y, c.y) + slide;
        // A few near the middle are swallowed whole before the breath is held: they went into the steel and do not come back.
        float gone = step(.74, s1) * step(rho, .70); if (gone > .5 && uRun >= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; } float e = gone * clamp((uT - uBeat.z + .30 - .42 * s2) / .62, 0., 1.); e = min(e, step(uT, uHush + .4)); e *= e; p = mix(p, uHub, e); float sz = 1. - .96 * e; vec3 to = normalize(uHub - p + 1e-3); l = turn(l, normalize(vec3(s2 - .5, .3, s1 - .7)), e * 6.); l += to * dot(l, to) * 1.6 * smoothstep(.3, .9, e); l *= sz;
        // The hole takes them, the nearest to the tear first: dragged in, turning, drawn out long.
        float u = clamp((uRun - ${FLIGHT.toFixed(4)} - aTake.x) / aTake.y, 0., 1.), f = u * u * (.30 + .70 * u); vE = f; if (f > .96) { gl_Position = vec4(2., 2., 2., 1.); return; } if (f > 0.) { vec3 ax2 = normalize(vec3(s2 - .5, .25 * (s1 - .5), s1 - .5) + vec3(-m.y, 0., m.x) / max(dm, .1) * .8); float tum = (1.2 + 3.4 * s1) * pow(u, 1.4); l = turn(l, ax2, tum); n = turn(n, ax2, tum); vec3 rest = p - uAt; rest.y = p.y + .9 * smoothstep(0., .3, u) * (.3 + s2); p = infall(rest, f, 1.3 + .8 * s1); vec3 in2 = normalize(uHole - p + 1e-3); float dr = smoothstep(.06, .60, f); l = mix(l, in2 * dot(l, in2), .62 * dr); l += in2 * dot(l, in2) * 2.1 * dr; l *= (1. - smoothstep(.66, .97, f)) * (1. - .80 * smoothstep(.01, .42, f)); }
        vW = p + l; vN = n; vK = vec3(aKind, aHow.w); vThick = aMid.w; vL = position.xz + c; vS = s1; vC = uVP * vec4(uBase.x + c.x + position.x, position.y, uBase.z + c.y + position.z, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
      }`, fragmentShader: /* glsl */ `
      uniform sampler2D uPrint, uNoise; uniform vec3 uHub, uHole; uniform float uDim, uGlow, uRun, uT, uLight, uFlood, uFlash; uniform vec3 uAt; varying float vDig; uniform vec3 uBeat; varying vec3 vW, vN, vK; varying vec4 vC; varying vec2 vL; varying float vS, vE, vThick;
      void main() { float rosy = 1. - smoothstep(uBeat.z + .26, uBeat.z + .46, uT); // no rose once the last wave runs: violet only

        vec3 n = normalize(vN), v = normalize(cameraPosition - vW), key = vec3(-.45, .78, .44); if (dot(n, v) < 0.) n = -n; vec3 l = uHub - vW; float d2 = dot(l, l); l *= inversesqrt(d2 + .01); vec3 t = texture2D(uNoise, vL * .21 + vS).rgb, c; float cool = uRun < 0. ? 1. : exp(-uRun * 1.25 - max(0., uRun - .30) * 1.7), r1 = length(vL);
        // The cracks open outwards with each beat; from then on light runs home along them, in long swells that quicken, rose at the edge of the court and white-violet at the sword.
        float open = smoothstep(3., 6., r1) * smoothstep(0., 3., max(min((uT - uBeat.x) * 25., 9.), max(min((uT - uBeat.y) * 25., 17.), (uT - uBeat.z) * 25.)) - r1 + 1.5), run = pow(.5 + .5 * sin(r1 * .44 + uT * (5. + 2.2 * uT) + 2.2 * vK.z * 6.), 1.5), far1 = open * smoothstep(.52, .86, vK.z) * (.42 + .85 * run) * (1. - .35 * smoothstep(12., 24., r1)) * (uRun < 0. ? 1. : mix(1., mix(.10, 1., smoothstep(.40, .62, texture2D(uNoise, vL * .16 + .7).r * .6 + texture2D(uNoise, vL * .47).b * .45)), smoothstep(0., .16, uRun)) * smoothstep(3., -3., r1 - max(6.5, 21. - 44. * uRun))); // loosed, its light runs home into the sword: the far ends go dark first
        vec3 hue = mix(mix(vec3(1.0, .70, 2.2), vec3(1.7, 1.55, 2.9), run * run), mix(vec3(.80, .52, 2.1), vec3(2.0, .55, 1.0), rosy), smoothstep(8., 19., r1));
        if (vK.x < 1.5) { vec3 pic = max(vec3(0.), texture2D(uPrint, vC.xy / vC.w * .5 + .5).rgb) * uDim; c = pic * clamp(max(dot(n, key), 0.) / key.y, .45, 1.35) * (1. + vec3(1.0, .80, 1.9) * (uGlow * cool * 1.1 / (1. + d2 * .022) + uFlood / (1. + d2 * .009)));
          float str = vK.z * (1. - smoothstep(1.2, 5.2, length(vL))), jag = (t.g - .5) * .10, w = .010 + .045 * str; c += vec3(1.0, .70, 2.2) * uGlow * cool * str * 1.5 * exp(-pow(max(0., vK.y + jag) / w, 1.6)) * smoothstep(.34, .62, t.r + .30 * str);
          c += hue * uGlow * cool * far1 * (1.6 * exp(-pow(max(0., vK.y + jag * 1.4) / (.034 + .030 * vK.z + .018 * far1), 1.6)) + .16 * exp(-vK.y / .34)) * (.55 + .75 * t.r); }
        else { // the broken side: a course of brick, a black joint, rough rock in beds below it; light comes up out of the gap and reaches only its foot
          float y = vK.y, deep = y * vThick; vec2 q = vec2(dot(vL, vec2(.83, .56)) + dot(vL, vec2(-.56, .83)) * .6, deep); vec3 a1 = textureLod(uNoise, q * vec2(.21, .50) + vS, 1.).rgb, a2 = textureLod(uNoise, q * vec2(.52, .85) + vS * 3., 1.).rgb; float beds = smoothstep(.05, .0, abs(fract(deep * 2.6 + a1.r * 1.3) - .5) - .02), block = smoothstep(.05, .0, abs(fract(q.x / 1.07 + vS) - .5) * 1.07);
          vec3 rock = mix(vec3(.13, .125, .145), vec3(.31, .295, .32), a2.g) * (.25 + 1.5 * a1.r * a1.r * 1.7) * (deep < .17 ? 1.25 * (1. - .7 * block) : .82) * (1. - .85 * smoothstep(.030, .0, abs(deep - .19))) * (1. - .45 * beds * step(.2, deep));
          vec3 foot = rock * vec3(1.5, 1.0, 4.2) * uGlow * cool * open * y * y * (vK.x > 2.5 ? .20 : .40); c = mix(rock * (.30 + .75 * max(dot(n, key), 0.)) * (uDim * 1.25 + .05) + rock * vec3(1.0, .80, 1.9) * uFlood * .8 * max(.10, dot(n, l)) / (1. + d2 * .009) + foot, vec3(.075, .070, .085) * (.25 + 1.2 * t.r) * (1. - .55 * y) * uDim + hue * uGlow * cool * open * y * y * (.10 + .55 * far1) * (.3 + t.g), rosy) + vec3(.60, .30, 1.9) * uGlow * cool * y * y * y * (.15 + .9 * t.g) * .8 * (1. - smoothstep(1.4, 4.2, length(vL))); }
        if (vK.x > .5 && vK.x < 1.5) c += vec3(.34, .24, .80) * uGlow * cool * max(dot(n, l), 0.) * 9. / (4. + d2);
        if (vK.x > 1.5 && uRun > 0.) c *= vK.x > 2.5 ? .42 : 1. - .62 * smoothstep(9., 13., length(vL)); // far from the light the undersides and broken sides that turn up are dark earth, not grey boards
        // Faces that turn to the sword take its light, those that turn away lose it (the lamps of the pass do the rest).
        c *= mix(1., mix(.45, 1.5, smoothstep(-.1, .9, dot(n, l))), smoothstep(uBeat.x - .03, uBeat.x + .20, uT)); // eased in, so that nobody sees the picture take over from the ground itself 
        // The flash of the blow stands in the point: what faces it is white-violet, what turns away is black. The bottom of the dent keeps the dark.
        { float low = smoothstep(.15, 3.6, -vW.y); c *= mix(1., .08 + .34 * max(0., dot(n, vec3(0., .30, .95))), low); } if (uFlash > .001) { vec3 h = vec3(uAt.x, .9, uAt.z) - vW; float dh = dot(h, h), f = max(dot(n, h * inversesqrt(dh + .01)), 0.); c = c * mix(1., .30 + 1.3 * smoothstep(.0, .35, f), min(1., uFlash)) + (vec3(.075, .062, .125) + .30 * t.r * vec3(.18, .15, .30)) * uFlash * (.25 + 2.6 * f) * 30. / (7. + dh); }
        // Once the hole is there its light lies on what faces it, and dies on what falls into it.
        if (uLight > .001) { vec3 h = uHole - vW; float dh = length(h); h /= dh; float face = max(dot(n, h), 0.), fr = pow(1. - max(dot(n, v), 0.), 3.); c += vec3(.46, .40, .86) * (face * face * .42 + fr * .20) * 26. / (26. + dh * dh) * uLight * (vK.x < 1.5 ? .35 : 1.) * (.4 + 1.1 * t.g); c *= 1. - .94 * smoothstep(.40, .78, vE); }
        gl_FragColor = vec4(c, 1.);
      }` }));
    const pv: number[] = [0, 0, 0], pi: number[] = []; outline.forEach((q, i) => { pv.push(q.x, 0, q.y); pi.push(0, i + 1, (i + 1) % outline.length + 1); }); const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(pv, 3)); pg.setIndex(pi);
    this.pit = new THREE.Mesh(pg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthFunc: THREE.AlwaysDepth, uniforms: this.u, vertexShader: "uniform vec3 uBase; varying vec2 vL; void main() { vL = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(uBase + position, 1.); gl_Position.z = gl_Position.w * .999999; }",
      fragmentShader: "uniform sampler2D uNoise; uniform vec3 uBeat; uniform float uTime, uGlow, uRun, uT; varying vec2 vL; void main() { float r1 = length(vL); float r = r1 * .27, n = texture2D(uNoise, vL * .13 + uTime * vec2(.04, .02)).g, m = texture2D(uNoise, vL * .34 - uTime * vec2(.03, .07)).g, hot = pow(n * .62 + m * .55, 2.) * max(0., 1. - r * r); float open = smoothstep(0., 3., max(min((uT - uBeat.x) * 25., 9.), max(min((uT - uBeat.y) * 25., 17.), (uT - uBeat.z) * 25.)) - r1 + 1.5) * smoothstep(2.5, 5., r1), run = pow(.5 + .5 * sin(r1 * .95 + uT * (6. + 2.6 * uT) + n * 4.), 2.5); vec3 deep = mix(vec3(.34, .15, 1.35), mix(vec3(.34, .17, 1.25), vec3(1.05, .22, .60), 1. - smoothstep(uBeat.z + .26, uBeat.z + .46, uT)), smoothstep(8., 19., r1)) * open * (.16 + .95 * run) * uGlow * (.35 + 1.1 * n) * (uRun < 0. ? 1. : exp(-uRun * 2.6));\n gl_FragColor = vec4(vec3(.006, .003, .024) + deep + mix(vec3(.22, .07, 1.2), vec3(1.9, 1.5, 3.6), min(1., hot * 1.2)) * hot * hot * uGlow * 1.5 * (uRun < 0. ? 1. : exp(-uRun * 3.)), 1.); }" }));
    [this.pit, this.slabs].forEach((m, i) => { m.frustumCulled = false; m.visible = false; m.renderOrder = [.9, 2][i]!; m.name = ["space-pit", "space-quake"][i]!; parent.add(m); });
  }
  /** t on the gathering's clock; run seconds since the loosing, below 0 before it; `pull` 0…1 how hard the hole draws, `light` how bright it is. From the first beat on this is the floor of the court, until it is swept in. */
  set(t: number, run: number, dim: number, glow: number, pull = 0, light = 0, flood = 0, blow = -1, flash = 0) { const u = this.u; u.uBlow!.value = blow; this.pick(blow >= 0); u.uFlash!.value = flash; u.uFlood!.value = flood; u.uT!.value = t; u.uRun!.value = run; u.uDim!.value = dim; u.uGlow!.value = glow; u.uPull!.value = pull; u.uLight!.value = light; this.pit.visible = this.slabs.visible = t > (u.uBeat!.value as THREE.Vector3).x - .03; }
  pick(broken: boolean) { const g = broken ? this.broken : this.whole; if (this.slabs.geometry !== g) this.slabs.geometry = g; }
  hide() { this.slabs.visible = this.pit.visible = false; }
  dispose() { this.whole.dispose(); this.broken.dispose(); }
}

const CAP = 110;
/** Shadows that run over the court away from the sword: what they cover takes no light from it. */
export class Shadows {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); private n = 0;
  constructor(parent: THREE.Object3D) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 2, 6, 1); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); g.setAttribute("iA", this.a); g.setAttribute("iB", this.b); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: "attribute vec4 iA, iB; varying vec2 vP; varying float vA; void main() { float s = position.x + .5; vec2 d = iA.zw, p = iA.xy + d * (s * iB.x - iB.y * .5) + vec2(-d.y, d.x) * position.y * iB.y * (1. + .55 * s); vP = vec2(s, position.y); vA = iB.z; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, .06, p.y, 1.); }",
      fragmentShader: "varying vec2 vP; varying float vA; void main() { float a = vA * smoothstep(0., .12, vP.x) * pow(max(0., 1. - vP.x), 1.1) * smoothstep(1., mix(.55, .1, vP.x), abs(vP.y)); gl_FragColor = vec4(0., 0., 0., a); }" }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3; this.mesh.name = "space-shadows"; parent.add(this.mesh);
  }
  begin(over = false) { this.n = 0; this.mesh.material.depthTest = !over; }
  /** Something `high` and `wide` standing at x, z, lit from `lamp`. */
  cast(x: number, z: number, high: number, wide: number, lamp: THREE.Vector3, k: number) { if (this.n >= CAP || k < .02) return; const dx = x - lamp.x, dz = z - lamp.z, r = Math.hypot(dx, dz) || 1, len = Math.min(5.2, high < lamp.y - .5 ? r * high / (lamp.y - high) : 5.2) + wide; this.a.setXYZW(this.n, x, z, dx / r, dz / r); this.b.setXYZW(this.n++, len, wide, .82 * k * clamp((13 - r) / 6), 0); }
  end() { (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = true; this.mesh.visible = this.n > 0; }
}
/** A plant small and near enough to lose its hold. */
export const uproots = (prop: number, r: number, key: number) => prop > 0 && prop < .44 && r < 8 && hash(key + 7) > .30;
