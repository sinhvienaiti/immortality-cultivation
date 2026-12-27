// Source: captures/tu-tien/kunpeng-water/r3-steady-src/kunpeng-flight.ts sha256 e6a7bfd20ca1 @24/12/2026
/** Camera-facing painted strips as in xa151c. Coordinates are metres on
 * the play camera's focal plane. The original shoulder track remains available for comparison. */
import * as T from "three";
import { FALL, GONE, lateOf, mirrorOf, PLUNGE, RELEASE, whaleRand } from "../../../content/data/sky-whale-clock";

export { FALL, GONE, PLUNGE, RELEASE };
/** The young ones' own clock ends here, whenever that is on the common one. */
export const HIT = 5.1,
  END = 7.6,
  RADIUS = 8.5;
const { smoothstep: ease, lerp, degToRad } = T.MathUtils;
const { sin, cos } = Math;

// Seconds, shoulder x/y, unwrapped heading, body scale, half span, dorsal view.
// Bank onto the dorsal painting for the far turn so the jaw never flips over.
const keys = [
  [0.98, -0.8, -8.4, 61, 0.32, 1, 0],
  [1.35, 1.6, -3.6, 48, 0.65, 7, 0],
  [1.88, 6, 1.42, 25, 1.11, 11.7, 0],
  [2.2, 10, 3.3, 43, 0.78, 9, 0.45],
  [2.48, 11, 5.5, 126, 0.57, 6, 1],
  [2.86, 4.5, 4.8, 179, 0.55, 6.3, 1],
  [3.26, -6.5, 4.1, 205, 0.62, 7.4, 1],
  [3.62, -11.4, -0.9, 264, 0.65, 8.7, 1],
  [3.93, -8.5, -3.1, 337, 0.62, 7.5, 0.85],
  [4.22, -3.8, -2.3, 391, 0.84, 11, 0.12],
  [4.66, -0.55, -0.45, 438, 1.04, 18.45, 0.72],
  [4.93, 0, 1.55, 450, 1.04, 19.25, 1],
  [5.1, 0, 1.65, 450, 0.88, 16, 1],
  [5.55, 0, 2.7, 450, 0.75, 10, 1],
];
const track = new T.CubicInterpolant(
  keys.map((k) => k[0]!),
  keys.flatMap((k) => k.slice(1)),
  6,
  new Float32Array(6),
);
// xa154c. Bake in effect time, so even a backwards seek samples the same
// springs and the same history as uninterrupted flight.
export const smoothFlight = true;
const hz = 120;
export const maxBank = 0.9;
function spring(rate: number) {
  const decay = Math.exp(-rate / hz);
  let value: number | undefined, velocity = 0;
  return (target: number) => {
    // Exact critically damped step with a constant target over 1/120 s.
    const gap = (value ?? target) - target;
    const c = velocity + rate * gap;
    velocity = (velocity - rate * c / hz) * decay;
    value = target + (gap + c / hz) * decay;
    return value;
  };
}

/** The great one is on its last straight, over the middle and out of the picture at the top: from STRAIGHT, its head leaves at CLIMB. */
export const CLIMB = GONE - 0.75, STRAIGHT = GONE - 2.05;
/** From here on it is where it will fall from. */
export const ABOVE = FALL - 0.06;
/** The way down, as the play camera (55 degrees) sees a fall that leans a little: across, up the picture, towards the eye. */
const DOWN = new T.Vector3(0.2, -0.6, -0.775).normalize();

type Mark = readonly [number, number, number, number];
// Seconds, nose XYZ in sky space. Distance per second eases down on
// either bend. The last dive continues away from the eye into the wash.
const lead = [
  [0.45, -1.5, -10, -1], [0.98, 0, -7.3, -0.6],
  [1.37, 3.8, -0.9, 0.8], [1.78, 9.55, 2.15, 2.25],
  [2.07, 12.2, 4.62, 0.3], [2.35, 11.25, 6.96, -1.3],
  [2.65, 7.65, 7.5, -2.5], [3.06, -3.4, 5.05, -2.9],
  [3.32, -9.15, 3.25, -1.4], [3.64, -12.15, -0.75, 0.1],
  [3.95, -9.1, -3.98, 1.1], [4.22, -4.1, -2.35, 1.4],
  [4.58, -1.25, 3.25, 1.4], [4.88, -0.64, 6.55, 1.3],
  [5.02, -0.25, 7.1, 0.6], [5.27, 0.54, 5.15, -3.6], [5.86, 0.72, 3.4, -6],
] as const;

// Local seconds from the same 1.0 release beat. The violet bird banks
// under the returning leader, the jade bird takes the wide right arc.
const violet: Mark[] = [
  [0.45, 0, -10, -1], [1, -2.2, -7.4, -0.8],
  [1.4, -7.4, -2.5, 0.4], [1.78, -12.6, 1.5, 1.2],
  [2.08, -16.4, 1.6, 0.2], [2.34, -17.4, -1.1, -1.6],
  [2.61, -14.1, -4.3, -2], [2.97, -5.6, -7.7, -2.2],
  [3.31, 2.7, -5.5, -1], [3.64, 4.3, 2.4, 0.2],
  [3.93, -0.2, 8.8, -0.8], [4.17, -6.8, 10.3, -1.4],
  [4.42, -12.4, 9.7, -1.9], [4.61, -15.3, 8.1, -2.9],
  [4.8, -13.1, 6.1, -5.7], [5.1, -5.6, 5.7, -7.1], [5.47, 0, 0.3, -10],
];
const jade: Mark[] = [
  [0.45, -1, -10, -1], [1, 1.6, -8.5, -0.4],
  [1.53, 5.3, -8, 1.2], [2.04, 12.4, -6.8, 0.8],
  [2.5, 17.2, -3.9, -1.4], [2.96, 16.8, 0.7, -2],
  [3.52, 14.8, 3.8, -1.5], [3.98, 16.1, 7.2, 0],
  [4.32, 16.5, 9.2, 0.5], [4.6, 13.5, 9.9, -0.5],
  [4.83, 9.8, 8.8, -2.5], [5.1, 5.7, 5.9, -4.3], [5.48, -1, 0.3, -7],
];

function bakeFlight(route: readonly Mark[], sizeFactor: number, frequency: number, phaseOffset: number,
  solo: boolean, bend: number, height: number, landing: T.Vector2) {
  const main = route === lead;
  const marks: readonly Mark[] = solo ? route : route.map(([t, x, y, z]) => {
    const travel = ease(t, 1, 2) * (1 - ease(t, 4, 4.85));
    return [t, x + travel * bend * sin(t * 2), y + travel * height * cos(t * 2.4), z];
  });
  const path = new T.CatmullRomCurve3(marks.map(([, x, y, z]) => new T.Vector3(x, y, z)));
  path.arcLengthDivisions = (marks.length - 1) * 128;
  const distances = path.getLengths();
  const clock = new T.CubicInterpolant(
    marks.map((m) => m[0]),
    marks.map((_, i) => distances[i * 128]!),
    1, new Float64Array(1),
  );
  const times = Array.from({ length: hz * 6 + 1 }, (_, i) => i / hz);
  const length = path.getLength();
  const raw = times.map((t) => path.getPointAt(T.MathUtils.clamp(clock.evaluate(t)[0] / length, 0, 1)));
  // Round acceleration changes at the joins before differentiating.
  const width = main ? 13 : 17;
  const radius = main ? 48 : 64;
  const weights = times.slice(0, 2 * radius + 1).map((_, j) => Math.exp(-0.5 * ((j - radius) / width) ** 2));
  const sum = weights.reduce((a, b) => a + b);
  const nose = times.map((_, i) =>
    weights.reduce((p, w, j) => {
      const neighbour = T.MathUtils.clamp(i + j - radius, 0, raw.length - 1);
      return p.addScaledVector(raw[neighbour]!, w / sum);
    }, new T.Vector3()),
  );
  if (!solo) {
    // Ease the nose off the crest onto the projected ground anchor. Continue
    // through it while the front of the mantle dissolves into the splash.
    const hit = nose[Math.round(HIT * hz)]!;
    const perspective = 1 - hit.z / 51;
    const dx = landing.x * perspective - hit.x, dy = landing.y * perspective - hit.y;
    // Blend over a long lead-in. A steep short blend puts a visible
    // kink in the acceleration just as the creature tips forward.
    const start = main ? 4.55 : 4.47;
    const contact = T.MathUtils.smootherstep(HIT, start, 5.47);
    for (let i = 0; i < nose.length; i++) {
      const t = times[i]!;
      const weight = T.MathUtils.smootherstep(t, start, 5.47) / contact;
      const wide = main ? 0 : Math.sign(landing.x) * 1.25 * ease(t, 3.25, 4.12) * (1 - ease(t, 4.59, HIT));
      nose[i]!.x += dx * weight + wide;
      nose[i]!.y += dy * weight;
    }
  }
  const yaw = spring(15), pitch = spring(15), bank = spring(14);
  const wrist = spring(11), wingRoll = spring(13), fluke = spring(14);
  let last = 1;
  const samples = times.flatMap((t, i) => {
    const pos = nose[i]!;
    // Look into the bend by the response time of the neck.
    const k = Math.min(i + 16, nose.length - 2);
    const v = nose[k + 1]!.clone().sub(nose[k - 1]!);
    // Pitch takes over during the dive, when the XY velocity reverses.
    // Use the lead's original heading into the final roll. Once the nose
    // crosses the zenith the dive is a pitch through depth, never a yaw flip.
    const tangent = Math.atan2(v.y, v.x);
    const course = main ? lerp(tangent, Math.PI / 2, ease(t, solo ? 4.52 : 4.39, solo ? 4.8 : 4.64)) : tangent;
    const change = Math.atan2(sin(course - last), cos(course - last));
    last += change;
    // Signed curvature times speed = change of tangent per second.
    const roll = bank(maxBank * Math.tanh(change * hz * 0.31) - 0.47 * (1 - ease(t, 1.46, 1.97)));
    const phase = frequency * (t - 1.25) + phaseOffset;
    const stroke = sin(phase - 0.36 * sin(phase));
    // Keep the original scale and span beats, soften acceleration either
    // side of the keys so the tips carry through the last downstroke.
    let size = 0, reach = 0;
    for (let j = -6; j <= 6; j++) {
      const p = track.evaluate(t + j / hz);
      const weight = (7 - Math.abs(j)) / 49;
      size += weight * p[3];
      reach += weight * p[4];
    }
    if (!main) {
      // Keep the escorts legible at distance, leaving the last full spread to the leader.
      size = sizeFactor * (0.53 + 0.47 * size) * lerp(0.46, 1, ease(t, 1, 1.82));
      reach = sizeFactor * (5.64 + 0.29 * reach) * (1 - 0.63 * ease(t, 4.52, HIT));
    }
    const incline = 0.62 * Math.tanh(v.z / Math.max(0.001, Math.hypot(v.x, v.y))) + 0.14 * (1 - ease(t, 1.54, 1.94));
    const dive = main && !solo ? T.MathUtils.smootherstep(t, 4.54, 4.99) : 0;
    return [
      pos.x, pos.y, pos.z, yaw(last),
      pitch(lerp(incline, -2.44, dive)),
      roll, stroke, wrist(stroke), wingRoll(roll), fluke(sin(5.4 * t - 6)), size, reach,
    ];
  });
  return new T.CubicInterpolant(times, samples, 12, new Float64Array(12));
}

// ── One steady speed (owner, 23/12/2026: "cần giữ độ bay nhất quán"). The way is a line; how far along it they are is the time times one speed. ──
// Nose across, up, towards the eye (and for the great one body scale and half span). `up`: the mark at the surface; `stop`: where the way has to be at the end.
// The great one: up from the pool, over the top, down the far side, round the foot of the picture and straight up through the middle, sails spread.
const round = [
  [6.6, -5.2, -1.4, 0.36, 2], [7.1, -0.4, -0.6, 0.46, 4.5], [7.7, 2.4, 0.4, 0.76, 8.4], [7.1, 4.7, 0.6, 0.84, 9.6], [4.7, 6.3, -0.4, 0.74, 8.6],
  [1.1, 6.6, -1.5, 0.67, 8.0], [-2.9, 5.5, -1.7, 0.66, 8.0], [-6.0, 3.1, -1.2, 0.69, 8.6], [-7.4, -0.2, -0.3, 0.75, 9.8], [-6.7, -3.4, 0.5, 0.85, 11.6],
  [-4.3, -5.5, 1.0, 0.94, 14.0], [-1.3, -5.2, 1.2, 1.0, 16.4], [0.6, -2.6, 1.2, 1.03, 18.2], [1.1, 1.6, 1.2, 1.04, 18.8], [1.1, 8, 1.2, 1.04, 18.8], [1.1, 14, 1.2, 1.04, 18.8], [1.1, 20, 1.2, 1.04, 18.8], [1.1, 28.8, 1.2, 1.04, 18.8], [1.1, 40, 1.2, 1.04, 18.8],
] as const;
// The violet one: a small round at the foot, up the near side, then under the great one to the far side. The jade one: an easy S along the near edge.
const near = [[5.2, -5.4, -1.2], [4.9, -0.3, -0.8], [2.2, 1.7, 0.3], [-0.9, -1.0, 0.5], [-0.8, -4.9, 0], [2.6, -7.1, -0.8], [6.6, -6.3, -1.2], [8.6, -2.9, -1], [8.4, 1.9, -0.6], [5.6, 6.5, -0.6], [1.2, 9.0, -1.0], [-4.6, 9.7, -1.4], [-9.6, 9.0, -1.6]] as const;
const edge = [[8.4, -5.0, -1.2], [8.7, -1.4, -0.5], [9.3, -5.2, 0.6], [12.9, -7.4, 0.8], [16.6, -5.4, 0], [17.4, -1.2, -1], [15.4, 1.9, -1.2], [14.9, 4.8, -0.8], [16.4, 7.6, -0.6], [14.6, 9.9, -0.8], [11.2, 9.5, -1.2]] as const;
/** Slow breathing of the speed: this much either way, one breath in so many seconds. */
const BREATH = 0.06, BREATHS = 2.6;

/** A flock flight on the common clock: `begin` and `end` are the moments of the surface and of the blow (for the great one: gone from sight). */
function bakeSteady(lane: number, sizeFactor: number, frequency: number, phaseOffset: number, bend: number, height: number,
  landing: T.Vector2, from: T.Vector2, begin: number, end: number, own: (t: number) => number) {
  type Bead = { p: T.Vector3; size: number; span: number };
  const main = !lane, marks: number[][] = (main ? round : lane < 0 ? near : edge).map(m => [...m]), stop = main ? 17 : marks.length + 2;
  // Seeds change the round a little, never its length by much.
  marks.forEach((m, i) => { const k = ease(i, 1, 3) * (1 - ease(i, marks.length - (main ? 9 : 3), marks.length - (main ? 7 : 1))); m[0]! += k * bend * 0.6 * sin(i * 0.9 + lane); m[1]! += k * height * 0.6 * cos(i * 0.8 + lane); });
  // The pool lies where this cast has put it.
  for (const [i, k] of [[0, 1], [1, 1], [2, 0.45]] as const) { marks[i]![0]! += k * (from.x - 7.1); marks[i]![1]! += k * (from.y - 7.1); }
  if (!main) for (const [x, y, z] of [[1.1, 8.4, -1.6], [0.5, 4.2, -3], [0, 0, -4.6], [-0.3, -4.4, -7.6]] as const) { const k = 1 - z / 51; marks.push([(landing.x + lane * x) * k, (landing.y + y) * k, z]); }
  const beads: Bead[] = [], curve = new T.CatmullRomCurve3(marks.map(([x, y, z]) => new T.Vector3(x, y, z)), false, "centripetal"), n = marks.length - 1, each = 60;
  for (let i = 0; i <= n * each; i++) { const j = Math.min(n - 1, Math.floor(i / each)), k = ease(i / each - j, 0, 1), a = marks[j]!, b = marks[j + 1]!; beads.push({ p: curve.getPoint(i / (n * each)), size: lerp(a[3] ?? 0, b[3] ?? 0, k), span: lerp(a[4] ?? 0, b[4] ?? 0, k) }); }
  const first = each, last = stop * each;
  // Round the line itself, then measure it.
  const before = new T.Vector3(), here = new T.Vector3();
  for (let pass = 0; pass < 60; pass++) {
    before.copy(beads[0]!.p);
    for (let i = 1; i < beads.length - 1; i++) {
      const p = beads[i]!.p;
      here.copy(p);
      p.multiplyScalar(2).add(before).add(beads[i + 1]!.p).multiplyScalar(0.25);
      before.copy(here);
    }
  }
  const far = [0]; for (let i = 1; i < beads.length; i++) far.push(far[i - 1]! + beads[i]!.p.distanceTo(beads[i - 1]!.p));
  const length = far[last]! - far[first]!, w = 2 * Math.PI / BREATHS, swell = (t: number) => t - begin + (BREATH / w) * (sin(w * (t - begin) + lane) - sin(lane)), speed = length / swell(end);
  let at = 0; const body = new T.Vector2();
  const bead = (s: number, out: T.Vector3, dimensions?: T.Vector2) => { s = T.MathUtils.clamp(s, 0, far[far.length - 1]!); while (at > 0 && far[at]! > s) at--; while (at < far.length - 2 && far[at + 1]! < s) at++; const k = (s - far[at]!) / Math.max(1e-6, far[at + 1]! - far[at]!), a = beads[at]!, b = beads[at + 1]!; out.lerpVectors(a.p, b.p, k); dimensions?.set(lerp(a.size, b.size, k), lerp(a.span, b.span, k)); };
  const times = Array.from({ length: hz * 8 + 1 }, (_, i) => i / hz), p = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
  const yaw = spring(15), pitch = spring(15), bank = spring(11), wrist = spring(11), wingRoll = spring(10), fluke = spring(14); let course = Number.NaN;
  const samples = times.flatMap((t) => {
    const s = far[first]! + speed * swell(t); bead(s, p, body); bead(s + 1.1, a); bead(s + 2.5, b); b.sub(a); // looks a little way along the bend
    const tangent = Math.atan2(b.y, b.x); if (Number.isNaN(course)) course = tangent; const change = Math.atan2(sin(tangent - course), cos(tangent - course)); course += change;
    const o = own(t), phase = frequency * (t - 1.25) + phaseOffset, stroke = sin(phase - 0.36 * sin(phase)), roll = bank(maxBank * Math.tanh(change * hz * 0.31) - 0.47 * (1 - ease(o, 1.46, 1.97)));
    let size = body.x, reach = body.y;
    if (!main) { const k = track.evaluate(o); size = sizeFactor * (0.53 + 0.47 * k[3]!) * lerp(0.46, 1, ease(o, 1, 1.82)); reach = sizeFactor * (5.64 + 0.29 * k[4]!) * (1 - 0.63 * ease(o, 4.52, HIT)); }
    const incline = 0.62 * Math.tanh(b.z / Math.max(0.001, Math.hypot(b.x, b.y))) + 0.14 * (1 - ease(o, 1.54, 1.94));
    return [p.x, p.y, p.z, yaw(course), pitch(incline), roll, stroke, wrist(stroke), wingRoll(roll), fluke(sin(5.4 * t - 6)), size, reach];
  });
  return { flight: new T.CubicInterpolant(times, samples, 12, new Float64Array(12)), speed };
}

export function createFlights(count: string | null, seed: number) {
  const solo = !smoothFlight || count === "1";
  const flights = [createFlight(lead, 0, 1, 4.42, 0, new T.Color(1, 1, 1), solo, seed)];
  if (!solo) {
    flights.push(createFlight(violet, 0.29, 0.63, 5.15, 0.6, new T.Color(1.32, 0.68, 1), false, seed));
    flights.push(createFlight(jade, 0.58, 0.55, 5.7, -0.9, new T.Color(0.65, 1.42, 0.83), false, seed));
  }
  return flights;
}
export type Flight = ReturnType<typeof createFlight>;

function createFlight(
  path: readonly Mark[], delay: number, size: number, frequency: number, phase: number, tint: T.Color,
  solo: boolean, seed: number,
) {
  const lane = path === lead ? 0 : path === violet ? -1 : 1;
  const landing = new T.Vector2(), projectedHit = new T.Vector2();
  let flight: T.CubicInterpolant | null = null;
  let offset = 0, mirror = 1, speed = 0;
  const back = new Float64Array(120 * 7);
  // The surge comes up out of a pool beside the hero (sky metres), then joins the baked path.
  const from = new T.Vector2();
  // Under water, before the leap: the same body on a circle instead of the baked path.
  let swim: ((t: number, m: Float64Array) => void) | null = null;
  const pond = new Float64Array(12), rise = new Float64Array(12);
  /** The fall of the great one: the only fast thing it does. */
  function deed(t: number) {
    const m = rise;
      const k = (t - FALL) / (PLUNGE - FALL), left = k < 1 ? 27 * (1 - Math.max(0, k) ** 1.18) : -(t - PLUNGE) * 105;
      m.fill(0); m[0] = projectedHit.x - DOWN.x * left; m[1] = projectedHit.y - DOWN.y * left; m[2] = -DOWN.z * left; m[3] = Math.atan2(DOWN.y, DOWN.x); m[4] = Math.asin(DOWN.z); m[9] = 0.2 * sin(t * 20);
    m[10] = 1.04; m[11] = 15; return m;
  }
  const sideOf = (n: number) => (!solo && T.MathUtils.euclideanModulo(sin(n * 73.13) * 19471.21, 1) < 0.5 ? -1 : 1);
  function reset(n: number) {
    const rand = (k: number) => whaleRand(n, k);
    mirror = solo ? 1 : mirrorOf(n);
    offset = lateOf(n, lane);
    const x = lane * (7.7 + rand(7 + lane));
    const z = lane ? 4.65 + rand(10 + lane) * 1.2 : 0;
    // Project the footprint at camera elevation 55 degrees, relative to -3.4.
    const k = 51 / (51 - (z - 2.1) * cos(degToRad(55)));
    projectedHit.set(x * k, (2.1 - z) * sin(degToRad(55)) * k);
    const bend = 2.1 * rand(13 + lane) - 1.05, height = 1.7 * rand(16 + lane) - 0.85;
    if (solo || !smoothFlight) { if (smoothFlight) flight = bakeFlight(path, size, frequency, phase, solo, bend, height, projectedHit); }
    else {
      for (let i = 0, lo = 0; i < back.length; i++) { let hi = lo + 0.05; for (let k = 0; k < 24; k++) { const t = (lo + hi) / 2; if (localTime(t) < i / 120) lo = t; else hi = t; } back[i] = hi; }
      const steady = bakeSteady(lane, size, frequency, phase, bend, height, projectedHit, from, RELEASE + delay, lane ? PLUNGE + offset : GONE, localTime);
      flight = steady.flight; speed = steady.speed;
    }
    landing.set(x * mirror, z);
  }
  reset(seed);
  /** A young one's own clock: late by `delay` at the surface and by more at the blow; the difference is spread evenly over its whole flight. */
  function localTime(t: number) {
    if (!lane) return t;
    const late = PLUNGE + offset - HIT, a = RELEASE + delay + 0.6, u = T.MathUtils.clamp((t - a) / (PLUNGE + offset - 0.9 - a), 0, 1), e = 0.22, k = 1 / (1 - e);
    return t - lerp(delay, late, u < e ? k * u * u / (2 * e) : u < 1 - e ? k * (u - e / 2) : 1 - k * (1 - u) ** 2 / (2 * e));
  }
  /** The common clock at a moment of its own. */
  function common(t: number) { if (!lane) return t; const f = T.MathUtils.clamp(t * 120, 0, back.length - 1.001), i = Math.floor(f); return lerp(back[i]!, back[i + 1]!, f - i); }
  // Each interpolant reuses its output. Read components before the next sample.
  function motion(t: number) {
    if (swim) { swim(t, pond); return pond; }
    const m = solo ? flight!.evaluate(t) as Float64Array : lane || t < ABOVE ? flight!.evaluate(common(t)) as Float64Array : deed(t);
    if (solo && (from.x || from.y)) {
      const k = 1 - T.MathUtils.smootherstep(t, 0.92, 2.05);
      m[0] = m[0]! + from.x * k;
      m[1] = m[1]! + from.y * k;
    }
    if (mirror < 0) {
      m[0] = -m[0]!;
      m[3] = Math.PI - m[3]!;
      m[5] = -m[5]!;
      m[8] = -m[8]!;
    }
    return m;
  }
  const projected = new Float32Array(6);
  function pose(time: number) {
    if (!smoothFlight) return track.evaluate(time) as Float32Array;
    const p = projected;
    // Skim tests need the projected shoulder. Estimate it from the
    // mid-neck tangent, well inside the 2.8 m target tolerance.
    const head = motion(time);
    const x = head[0]!, y = head[1]!, z = head[2]!;
    p[2] = T.MathUtils.radToDeg(head[3]!);
    p[3] = head[10]!;
    p[4] = head[11]!;
    p[5] = Math.cos(head[5]!);
    const mid = motion(time - 0.065);
    const length = p[3]! * 14.6 * 29 / 80;
    const perspective = 51 / (51 - z + length * sin(mid[4]!));
    p[0] = (x - length * cos(mid[3]!) * cos(mid[4]!)) * perspective;
    p[1] = (y - length * sin(mid[3]!) * cos(mid[4]!)) * perspective;
    return p;
  }
  return { localTime, common, get speed() { return speed; }, motion, pose, size, tint, phase, frequency, lane, solo, reset, landing, from, sideOf, set swim(v: typeof swim) { swim = v; }, /** Moment it strikes: on the common clock, and on its own. */
    get hit() { return (solo ? HIT : PLUNGE) + offset; }, end: lane || solo ? HIT : PLUNGE };
}

const side = [173, 133, 732, 329],
  back = [790, 129, 1362, 329];
const plume = [216, 336, 696, 606],
  wake = [772, 355, 1350, 607];
function rect(box: number[]) {
  return new T.Vector4(box[0]! / 1536, 1 - box[3]! / 1024, (box[2]! - box[0]!) / 1536, (box[3]! - box[1]!) / 1024);
}

function strip(root: T.Group, sheet: T.Texture, box: number[], order: number) {
  const body = box === side;
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    // Black from the source is transparent. Keep a deep backing even on the light floor.
    premultipliedAlpha: true,
    uniforms: {
      sheet: { value: sheet },
      cell: { value: rect(box) },
      dorsal: { value: rect(back) },
      bank: { value: 0 },
      fade: { value: 0 },
      emerge: { value: 1 },
      cool: { value: 0 },
    },
    vertexShader: `
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D sheet;
      uniform vec4 cell, dorsal;
      uniform float bank, fade, emerge, cool;
      void main(){
        vec3 c=texture2D(sheet,cell.xy+cell.zw*st).rgb;
        ${body ? "c=mix(c,texture2D(sheet,dorsal.xy+dorsal.zw*st).rgb,bank);" : ""}
        float v=max(c.b,max(c.g,c.r));
        float a=smoothstep(.026+cool*.94,.18+cool*.94,v)*fade;
        ${body || box === wake ? "a*=smoothstep(.0,.22,st.x+1.22*emerge-1.);" : ""}
        ${box === plume ? "a*=1.-smoothstep(.70-.12*bank,.965-.085*bank,st.x);" : ""}
        float backing=smoothstep(.15,.57,v);
        vec3 glow=texture2D(sheet,cell.xy+cell.zw*st,3.1).rgb;
        glow=min(vec3(.9),glow*vec3(.068,.145,.28));
        vec3 pigment=c*c*vec3(1.22,1.28,1.19);
        vec3 hot=c*smoothstep(.68,1.,c.r)*1.65;
        gl_FragColor=vec4((pigment+hot+glow)*a,a*backing*${box === wake ? ".21" : ".84"});
      }`,
  });
  const geo = new T.PlaneGeometry(1, 1, 56, 14);
  const pos = geo.getAttribute("position") as T.BufferAttribute;
  pos.setUsage(T.DynamicDrawUsage);
  const mesh = new T.Mesh(geo, material);
  mesh.renderOrder = order;
  mesh.frustumCulled = false;
  root.add(mesh);
  return { mesh, pos, uv: geo.getAttribute("uv"), u: material.uniforms };
}

export function createKunpeng(root: T.Group, sheet: T.Texture, reduced: boolean, { pose }: Flight) {
  const body = strip(root, sheet, side, 7),
    tail = strip(root, sheet, wake, 5);
  const wings = [strip(root, sheet, plume, 6), strip(root, sheet, plume, 8)];
  const tip = new T.Vector2(),
    shoulder = new T.Vector2(),
    fluke = new T.Vector2();
  const tips = [new T.Vector2(), new T.Vector2()];
  const shadows = wings.map((w) => {
    const mat = new T.MeshBasicMaterial({
      map: sheet,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.SubtractiveBlending,
    });
    mat.forceSinglePass = true;
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
        vec3 ink=texture2D(map,vec2(.140625,.408203125)+vMapUv*vec2(.3125,.263671875)).rgb;
        diffuseColor=vec4(vec3(ink.b*opacity),1.);
      `,
      );
    };
    const mesh = new T.Mesh(w.mesh.geometry, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    root.add(mesh);
    return mesh;
  });
  function update(t: number) {
    const fade = ease(t, RELEASE, RELEASE + 0.16) * (1 - ease(t, HIT + 0.02, HIT + 0.49));
    root.visible = fade > 0;
    if (!root.visible) return;
    const p = pose(t),
      x = p[0]!,
      y = p[1]!,
      angle = degToRad(p[2]!),
      scale = p[3]!,
      span = p[4]!;
    const bank = T.MathUtils.clamp(p[5]!, 0, 1);
    const dx = cos(angle),
      dy = sin(angle);
    shoulder.set(x, y);
    const cool = ease(t, HIT - 0.04, HIT + 0.5);
    body.u.bank!.value = bank;
    body.u.emerge!.value = ease(t, 0.88, 1.53);
    tail.u.emerge!.value = ease(t, 1.32, 1.95);
    body.u.cool!.value = tail.u.cool!.value = cool;
    body.u.fade!.value = fade;
    tail.u.fade!.value = fade * ease(t, 1.26, 1.78);
    const bend = T.MathUtils.clamp(degToRad(pose(t - 0.32)[2]!) - angle, -1.65, 0.5);
    const breath = sin(t * 5.6) * (reduced ? 0.28 : 1);
    // The throat stays rigid, with curvature increasing towards the fluke.
    const length = scale * 17;
    for (let i = 0; i < body.pos.count; i++) {
      const u = body.uv.getX(i),
        v = body.uv.getY(i);
      const f = Math.max(0, 0.59 - u);
      const jaw = ease(u, 0.55, 1) * (1 - bank);
      const along = (u - 0.59 - 0.046 * jaw * jaw) * length;
      const across =
        ((v - 0.5) * (0.36 + (1 - bank) * 0.069 + jaw * 0.062) + f * f * (0.31 * breath - bend * 0.52)) * length;
      body.pos.setXYZ(i, x + dx * along - dy * across, y + dy * along + dx * across, 0);
    }
    body.pos.needsUpdate = true;
    tip.set(
      x + dx * (0.364 - 0.04 * (1 - bank)) * length - dy * 0.08 * length * (1 - bank),
      y + dy * (0.364 - 0.04 * (1 - bank)) * length + dx * 0.08 * length * (1 - bank),
    );
    const offset = 0.19 * length * (0.31 * breath - bend * 0.52);
    fluke.set(x - dx * 0.435 * length - dy * offset, y - dy * 0.435 * length + dx * offset);
    for (let i = 0; i < tail.pos.count; i++) {
      const u = 1 - tail.uv.getX(i),
        v = tail.uv.getY(i);
      // Curl the stardust back into the frame on the last upstroke.
      const a = angle + bend * (0.35 + 0.38 * u) + 0.83 * ease(t, 4.43, 4.87) * u * u;
      const along = (0.18 - (0.78 - 0.26 * ease(t, 4.34, 4.76)) * u) * length;
      const across = ((v - 0.68) * 0.36 + 0.1 * u * sin(6 * t - 6 * u)) * length;
      const py = fluke.y + sin(a) * along + cos(a) * across;
      const edge = Math.max(0, Math.abs(py) - 9.7);
      const tuck = edge - 2.54 * Math.tanh(edge / 2.54);
      tail.pos.setXYZ(i, fluke.x + cos(a) * along - sin(a) * across - 0.55 * tuck, py - Math.sign(py) * tuck, 0);
    }
    tail.pos.needsUpdate = true;
    for (let j = 0; j < 2; j++) {
      const w = wings[j]!,
        sign = j ? -1 : 1;
      const open = ease(t, 1.12, 1.56);
      w.u.fade!.value = fade * open;
      w.u.bank!.value = j ? bank : 0;
      w.u.cool!.value = cool;
      const shadow = shadows[j]!;
      shadow.position.y = -2.2 * scale;
      shadow.material.opacity = fade * open * 0.24;
      const stroke = (t - 1.4) * 4.95;
      const downbeat = ease(t, HIT - 0.19, HIT + 0.07);
      for (let i = 0; i < w.pos.count; i++) {
        // Hinge at the painted shoulder (663,493). Flex reaches the
        // wrist first and the separate trailing feathers last.
        const u = (447 - w.uv.getX(i) * 480) / 421,
          v = (w.uv.getY(i) * 270 - 113) / 421;
        const flap = sin(stroke - u * 1.4 + v * 1.3) * (reduced ? 0.3 : 1);
        const reach = span * (1 + 0.075 * flap) * (1 - 0.14 * (1 - bank) * -sign);
        const sweep = lerp(j ? 0.045 : 0.56, 0.255, bank) + 0.16 * u - 0.205 * flap + 0.32 * (1 - open) + 0.27 * downbeat;
        const out = sign * (0.35 * scale + reach * (u * cos(sweep) + v * sin(sweep)));
        const along = -0.65 * scale + reach * (v * cos(sweep) - u * sin(sweep) + 0.11 * sin(u * Math.PI));
        const px = x + dx * along - dy * out,
          py = y + dy * along + dx * out;
        w.pos.setXYZ(i, px, py, 0.02);
        if (i === 3 * 57 + 3) tips[j]!.set(px, py);
      }
      // Compress a banking wing about its shoulder before a primary
      // can cross the safe frame. Use painted bounds, excluding padding.
      let fit = 1;
      for (let i = 0; i < w.pos.count; i++) {
        if (w.uv.getX(i) < 0.047 || w.uv.getY(i) < 0.12 || w.uv.getY(i) > 0.91) continue;
        const ax = w.pos.getX(i) - x,
          ay = w.pos.getY(i) - y;
        const sx = (21.55 - Math.sign(ax) * x) / Math.max(0.01, Math.abs(ax));
        const sy = (11.68 - Math.sign(ay) * y) / Math.max(0.01, Math.abs(ay));
        fit = Math.min(fit, sx, sy);
      }
      for (let i = 0; i < w.pos.count; i++) {
        w.pos.setXY(i, lerp(x, w.pos.getX(i), fit), lerp(y, w.pos.getY(i), fit));
      }
      tips[j]!.lerp(shoulder, 1 - fit);
      w.pos.needsUpdate = true;
    }
  }
  // Sample the actual moving sockets once. At 40 Hz the cache costs
  // under 9 KiB of coordinate data and supports jumps in either direction.
  const traces: T.Vector2[][] = [[], [], []];
  for (let i = 0; i <= 178; i++) {
    update(1.05 + i / 40);
    traces[0]!.push(tips[0]!.clone());
    traces[1]!.push(tips[1]!.clone());
    traces[2]!.push(fluke.clone());
  }
  function sample(slot: number, time: number, out: T.Vector2) {
    const path = traces[slot]!;
    const f = T.MathUtils.clamp((time - 1.05) * 40, 0, path.length - 1);
    const i = Math.min(Math.floor(f), path.length - 2);
    return out.lerpVectors(path[i]!, path[i + 1]!, f - i);
  }
  return { update, tip, tips, shoulder, fluke, sample };
}
