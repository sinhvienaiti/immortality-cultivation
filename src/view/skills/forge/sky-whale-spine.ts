// Source: captures/tu-tien/kunpeng-water/r3-steady-src/sky-whale-spine.ts sha256 12e920c20ff5 @24/12/2026
/** The Sky Whale alive on its flight: the spine follows the way the nose has come (kunpeng-flight), a slow heavy beat starts in the shoulders and runs
 * out through the fins and down to the flukes, soft parts come after, the eyes and the head lead the turn. Metres of the lab's sky group, +Z to the camera. */
import * as T from "three";
import { ABOVE, HIT, maxBank, PLUNGE, RELEASE, STRAIGHT, type Flight } from "./kunpeng-flight";
import { LONG, whaleGeometry } from "./sky-whale-form";
import { FRAG, STATIONS, STEPS, VERT, whaleUniforms } from "./sky-whale-skin";

const { sin, cos, PI } = Math, { smoothstep: ease, lerp, clamp } = T.MathUtils, V = T.Vector3, SHOULDER = 29, SAMPLES = 222;
/** Across and back of the tip of the great fin, in lengths of the fin: the first ray of its fan. */
const TIP = (() => { let l = 0, k = 0; for (let m = 0; m < 8; m++) { const t = (m + .5) / 8, w = -.34 + 1.02 * t * t; l += cos(w) / 8; k += sin(w) / 8; } return [l, k] as const; })();
const project = (p: T.Vector3, out: T.Vector2) => out.set(p.x, p.y).multiplyScalar(51 / (51 - p.z));
/** Beats a second-ish: the great one slow, the young ones quick, each its own. */
const PACE = [3.05, 4.9, 5.5];

export function createWhale(root: T.Group, reduced: boolean, flight: Flight, noise: { value: T.Texture | null }, marks: { value: T.Texture | null }, style = 0, deferBake = false) {
  const { motion } = flight, coat = flight.lane === 0 ? 0 : flight.lane < 0 ? 1 : 2, young = coat > 0, pace = PACE[coat]!, still = reduced ? .4 : 1;
  const data = new Float32Array(STATIONS * 4 * 4), spineMap = new T.DataTexture(data, STATIONS, 4, T.RGBAFormat, T.FloatType); spineMap.minFilter = spineMap.magFilter = T.NearestFilter;
  const u = whaleUniforms(coat, 1.3 + coat * 2.1, noise, marks, spineMap); u.uStyle.value = style;
  const mesh = new T.Mesh(whaleGeometry({ young, seed: coat * 3.7 + 1 }), new T.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: true, side: T.DoubleSide, forceSinglePass: true,
    // Where the whale is, the picture's alpha goes to nought: the lamps that light the floor in the last pass leave its own colours alone.
    blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor }));
  mesh.name = "sky-whale"; mesh.frustumCulled = false; mesh.renderOrder = 6; root.add(mesh);
  const centre = Array.from({ length: STATIONS }, () => new V()), side = centre.map(() => new V()), up = centre.map(() => new V()), ahead = centre.map(() => new V());
  const tip = new T.Vector2(), shoulder = new T.Vector2(), fluke = new T.Vector2(), tips = [new T.Vector2(), new T.Vector2()], jewel = new T.Vector2();
  const a = new V(), b = new V(), S = new V(), U = new V(), F = new V(), wing = new V();
  function put(o: number, q: T.Vector3) {
    data[o] = q.x; data[o + 1] = q.y; data[o + 2] = q.z;
  }
  const times: number[] = [], limits: number[][] = [[], []], clearance: T.CubicInterpolant[] = [];
  function update(t: number, socketsOnly = false) {
    const great = coat === 0; root.visible = t > RELEASE && (great ? t < PLUNGE + .20 : t < HIT + .49); if (!root.visible && !socketsOnly) return;
    const head = motion(t), nose = a.set(head[0]!, head[1]!, head[2]!), yaw0 = head[3]!, bank0 = head[5]!, size = head[10]!, span = head[11]!, step = size * LONG / STEPS, spear = great && t > ABOVE ? 1 : 0, clock = flight.common(t), // strokes keep the common time, as the speed does
       tuck = great ? 0 : ease(t, 4.20, 4.66) * (1 - ease(t, 4.96, 5.22));
    centre[0]!.copy(nose);
    const last = socketsOnly ? STEPS : STATIONS - 1;
    for (let i = 0; i <= last; i++) {
      const s = i / STEPS, m = motion(great && t > ABOVE ? Math.max(ABOVE + .001, t - s * (.245 + .29 * s)) : t - s * (.245 + .29 * s)), flex = ease(s, .30, 1), swim = pace * clock - 5.2 * s + flight.phase, soft = Math.max(0, s - 1), calm = still * (1 - .85 * spear);
      const yaw = m[3]! + flex * (.10 * sin(swim) * calm - .30 * tuck) + soft * .9 * sin(swim * .9 - 1) * calm;
      const rise = m[4]! + calm * (.10 * sin(swim) * (1 - ease(s, .04, .38)) + .40 * flex * sin(swim - .9)) - flex * .62 * tuck + soft * .7 * sin(swim - 1.4) * calm;
      const f = ahead[i]!.set(cos(yaw) * cos(rise), sin(yaw) * cos(rise), sin(rise)); side[i]!.set(-sin(yaw), cos(yaw), 0).applyAxisAngle(f, -m[5]! * (1 - .35 * Math.min(1, soft * 3))); up[i]!.crossVectors(f, side[i]!);
      if (i) centre[i]!.copy(centre[i - 1]!).addScaledVector(f, -step * (1 - .17 * tuck * flex));
    }
    // The beat of the great fins, how far they are spread, folded and lifted.
    const phase = pace * (clock - 1.25) + flight.phase, late = motion(t - .15), lag = bank0 - late[8]!, turn = bank0 / maxBank, open = ease(t, 1.06, 1.72), down = great ? spear : T.MathUtils.smootherstep(t, 4.80, 5.14);
    const beat = phase - .34 * sin(phase), amp = still * (young ? .50 : .42) * (1 - .75 * down) * (.35 + .65 * open), lift = .12 + .42 * (1 - open) + (great ? .10 : .20) * down, fold = 1.05 * (1 - open) + (great ? 1.08 : .92) * down + .16 * turn * turn;
    const reach = span * (young ? .80 : .74) * (.50 + .50 * open), roll = clamp(lag * .55, -.30, .30);
    const j = Math.round(6.0 / LONG * STEPS), r = Math.round(4.9 / LONG * STEPS); S.copy(side[j]!); U.copy(up[j]!); F.copy(ahead[j]!);
    let fit = 1;
    for (let k = 0; k < 2; k++) {
      const sg = k ? -1 : 1, l0 = TIP[0] * cos(fold) - TIP[1] * sin(fold), back = TIP[1] * cos(fold) + TIP[0] * sin(fold), l = Math.max(l0, TIP[0] * .12); let x = 0, y = 0;
      for (let m = 0; m < 6; m++) { const q = (m + .5) / 6, phi = lift + roll * sg + amp * sin(beat - 1.75 * q) * (.32 + .68 * q) - .10 * q; x += cos(phi) * l / 6; y += sin(phi) * l / 6; }
      const base = b.copy(centre[r]!).addScaledVector(side[r]!, sg * 1.5 * size), way = wing.copy(S).multiplyScalar(sg * x).addScaledVector(U, y).addScaledVector(F, -back).multiplyScalar(reach);
      if (!clearance.length) { if (great && t > STRAIGHT - .3) limits[k]!.push(1); else { const px = way.x + 21.2 * way.z / 51 * Math.sign(way.x), py = way.y + 11.6 * way.z / 51 * Math.sign(way.y); let cap = 1; for (const [d, o, edge] of [[px, base.x, 21.4], [py, base.y, 11.7]] as const) if (Math.abs(d) > .1) cap = Math.min(cap, Math.max(.55, (edge * (1 - base.z / 51) - Math.sign(d) * o) / Math.abs(d))); limits[k]!.push(cap); } }
      const f = clearance[k]?.evaluate(t)[0] ?? 1; fit = Math.min(fit, f); tips[k]!.copy(project(base.addScaledVector(way, f), tips[k]!));
    }
    if (!clearance.length) times.push(t);
    project(centre[SHOULDER]!, shoulder); project(centre[0]!, tip); project(centre[STEPS]!, fluke); jewel.copy(project(b.copy(centre[12]!).addScaledVector(up[12]!, .75 * size), jewel));
    if (socketsOnly) return;
    for (let i = 0; i < STATIONS; i++) { const p = i * 4, w = STATIONS * 4; put(p, centre[i]!); put(p + w, side[i]!); put(p + w * 2, up[i]!); put(p + w * 3, ahead[i]!); }
    spineMap.needsUpdate = true;
    const next = motion(t + .20), dy = Math.atan2(sin(next[3]! - yaw0), cos(next[3]! - yaw0)), dp = next[4]!;
    u.uTime.value = t + coat * 1.7; u.uScale.value = size; u.uReach.value = reach * fit; u.uFold.value = fold; (u.uFlap.value as T.Vector4).set(beat, amp, lift, roll); (u.uFlick.value as T.Vector2).set(sin(pace * clock - 6.0 + flight.phase) * still * (1 - .5 * tuck), sin(pace * clock - 7.1 + flight.phase) * still);
    u.uJaw.value = .03 + .025 * sin(t * 1.9) + .62 * (great ? ease(t, STRAIGHT - .25, STRAIGHT + .1) * (1 - ease(t, STRAIGHT + .75, STRAIGHT + 1.05)) : ease(t, 4.36, 4.80) * (1 - ease(t, 5.12, 5.34))); (u.uLook.value as T.Vector2).set(clamp(dy * .22, -.10, .10), clamp((dp - head[4]!) * .10, -.05, .05));
    (u.uSway.value as T.Vector3).copy(side[STEPS]!).multiplyScalar(-1.4 * turn); u.uEmerge.value = ease(t, .96, 1.62); u.uCool.value = great ? 0 : ease(t, HIT + .02, HIT + .46);
    // The great one goes into the water like a spear: what has passed the surface is gone.
    u.uSink.value = great && t > PLUNGE ? (t - PLUNGE) * 105 / size : 0;
  }
  const traces = Array.from({ length: 4 }, () => Array.from({ length: SAMPLES }, () => new T.Vector2()));
  /** The way of the fin tips, tail and shoulder worked out beforehand, in short steps. */
  function* baking() {
    clearance.length = times.length = 0; for (const l of limits) l.length = 0;
    for (let i = 0; i < SAMPLES; i++) { update(1.05 + i / 40, true); if (i % 45 === 44) yield; }
    for (const l of limits) { const cap = l.map((_, i) => { let c = 1; for (let j = 0; j < times.length; j++) c = Math.min(c, l[j]! + 5 * (times[i]! - times[j]!) ** 2); return c; }), smooth = cap.map((_, i) => { let s = 0; for (let j = -4; j <= 4; j++) s += (5 - Math.abs(j)) * cap[clamp(i + j, 0, cap.length - 1)]!; return s / 25; }); clearance.push(new T.CubicInterpolant(times, smooth, 1, new Float64Array(1))); }
    yield;
    for (let i = 0; i < SAMPLES; i++) { update(1.05 + i / 40, true); traces[0]![i]!.copy(tips[0]!); traces[1]![i]!.copy(tips[1]!); traces[2]![i]!.copy(fluke); traces[3]![i]!.copy(shoulder); if (i % 90 === 89) yield; }
    root.visible = false;
  }
  function bake() { for (const _ of baking()) { /* at once, at load */ } }
  if (!deferBake) bake();
  function sample(slot: number, time: number, out: T.Vector2) { const path = traces[slot]!, f = clamp((time - 1.05) * 40, 0, path.length - 1), i = Math.min(Math.floor(f), path.length - 2); return out.lerpVectors(path[i]!, path[i + 1]!, f - i); }
  return { bake, baking, update, sample, tip, tips, shoulder, fluke, jewel, mesh, uniforms: u, frames: { centre, side, up, ahead }, triangles: mesh.geometry.index!.count / 3 };
}
void lerp; void PI;
