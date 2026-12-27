// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale4-plan.ts sha256 5608446e14d2 (26/12/2026, approved r6).
/** Vạn Phong Vân Chưởng r4. Metres and ticks from the cast at 60 Hz. */
import * as THREE from "three";
export const F = 1 / 60, clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), soft = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const hash = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const DEG = Math.PI / 180;
/** The first palm strikes; the barrage; hush; the pair strikes; the court begins to heal, is whole; all over. */
export const FIRST = 116, OPENS = 188, HUSH = 354, PAIR = 430, HEAL = 652, WHOLE = 806, LAST = 834;
/** The court: middle, half width, half depth (it runs from z -18 to 8). */
export const COURT = { x: 0, z: -5, w: 20, d: 13 } as const;
/** Which way the storm turns, seen from above (+1: against the clock on the picture). */
export const TURN = 1;
/** `f0` it breaks out of the cloud beside the eye, `f0 + g` it is hurled, `f1` it strikes. `from` hangs in the air 28 to 40 m up; `out` how far beside that it is hidden in the cloud. */
export interface Blow { n: number; f0: number; g: number; f1: number; x: number; z: number; /** length of the hand, metres, the same all the way */ size: number; yaw: number; yaw0: number; roll: number; left: boolean; /** 0…1 */ power: number; great: boolean; pair: boolean; from: THREE.Vector3; via: THREE.Vector3; out: THREE.Vector3; seed: number; /** ticks it stays pressed */ hold: number }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** The share of its fall a palm has behind it at tick f: nothing while it gathers, then ever faster. The same rule is in gale4-air. */
export const fell = (b: Blow, f: number) => clamp((f - b.f0 - b.g) / (b.f1 - b.f0 - b.g)) ** 1.75;
/** Straight and hard from the cloud to the stone. */
export const wayAt = (b: Blow, u: number, out: THREE.Vector3) => out.lerpVectors(b.from, b.via.set(b.x, b.pair ? .85 : .60, b.z), u);
const DEEP = V(), RIGHT = V(), OVER = V(), PLACE = V(), TIP = V(), HEEL = V(), TILT = new THREE.Euler(0, 0, 0, "YXZ");
/** Where the eye is at tick f of the film (78 to 580), and a point of the picture at a depth: x, y in half pictures. */
export function eyeAt(f: number, hero: { x: number; z: number }) {
  const at = (k: "y" | "z" | "pitch" | "fov") => run(CAM[k].map(v => [v[0], v[1] ?? 0] as const), clamp(f, 78, 580)); TILT.set(at("pitch") * DEG, 0, 0);
  DEEP.set(0, 0, -1).applyEuler(TILT); RIGHT.set(1, 0, 0); OVER.set(0, 1, 0).applyEuler(TILT); PLACE.set(0, at("y"), at("z") + hero.z); const tan = Math.tan(at("fov") * DEG / 2);
  return { deep: (p: THREE.Vector3) => p.clone().sub(PLACE).dot(DEEP), place: (x: number, y: number, d: number) => PLACE.clone().addScaledVector(DEEP, d).addScaledVector(RIGHT, x * d * tan * 16 / 9).addScaledVector(OVER, y * d * tan),
    px: (p: THREE.Vector3, o: THREE.Vector3) => { o.copy(p).sub(PLACE); const d = o.dot(DEEP); return o.set(o.dot(RIGHT) / d / tan * 540, o.dot(OVER) / d / tan * 540, 0); } };
}
/** One blow: where it strikes (m), when, where in the picture it breaks out (half pictures), length at contact (px), how many times bigger near us, turn, a great one. Left hands (n < 0 in the picture) come from the left, right hands from the right. */
export type Row = readonly [x: number, z: number, f1: number, sx: number, sy: number, px: number, near: number, yaw: number, great: 0 | 1];
/** Set by tools/crowd.mts: at no tick do more than two hands lie over one another, and the others keep apart. */
export const ROWS: readonly Row[] = [
  [-7, -7, 116, -.72, -.18, 430, 2.75, -.36, 1], [8, -6, 147, .74, -.10, 430, 2.75, .30, 1], [0, -10, 178, -.56, -.44, 430, 2.75, -.28, 1],
  [-11.7, 0, 188, -1.03, 0.37, 412, 2.35, -0.08, 0],
  [1.6, -4.5, 197, 1.08, -0.24, 389, 2.9, 0.06, 0],
  [-14, -12, 206, -0.93, 0.67, 386, 2.52, -0.37, 1],
  [7.3, -1.8, 216, 0.97, -0.08, 393, 2.45, 0.34, 0],
  [-5.6, -3.9, 225, -0.73, -0.6, 397, 2.44, -0.4, 0],
  [9.7, -11.6, 234, 0.78, 0.43, 398, 2.8, 0.5, 0],
  [-14, 0, 243, -0.81, -0.08, 410, 2.54, -0.28, 0],
  [13.6, 0, 252, 0.87, -0.44, 392, 2.41, 0.42, 1],
  [-8.6, -12, 261, -0.83, 0.48, 393, 2.35, -0.19, 0],
  [3.1, -6.2, 271, 0.79, 0.67, 398, 2.35, 0.17, 0],
  [-6.8, 0, 280, -0.72, -0.62, 404, 2.52, -0.07, 0],
  [12.9, -11.2, 289, 0.7, 0.75, 407, 2.62, 0.46, 0],
  [-1.2, -12, 298, -0.72, 0.75, 394, 2.45, -0.5, 1],
  [9.2, 0, 307, 0.7, -0.57, 388, 2.35, 0.35, 0],
  [-8.9, -9, 316, -0.86, 0, 390, 2.75, -0.17, 0],
  [5, -10, 326, 0.78, 0.72, 390, 2.35, 0.26, 0],
  [-14, -3, 335, -0.89, 0.27, 403, 2.53, -0.45, 0],
  [13.4, -4.5, 344, 0.81, 0.55, 401, 2.4, 0.5, 1],
];
/** How long a palm stays on the stone, and how long it takes to go over into wind. */
export const STAY = { one: 12, blow: 7, great: 9, gone: 11 } as const;
/** The blows. No palm comes down on the caster. */
export function blows(hero: { x: number; z: number }, rows: readonly Row[] = ROWS): Blow[] {
  const out: Blow[] = [], add = (x: number, z: number, f1: number, fall: number, g: number, px: number, near: number, sx: number, sy: number, yaw: number, o: Partial<Blow>) => {
    const n = out.length, side = sx < 0 ? -1 : 1, eye = eyeAt(f1, hero); let size = 13;
    // Long enough for `px` on the picture when it lies on the stone; never rescaled on its way.
    for (let k = 0; k < 4; k++) { const c = Math.cos(yaw), s = Math.sin(yaw), e = (l: number, v: THREE.Vector3) => eye.px(v.set(x + s * l * size, .25 + .08 * size, z + c * l * size), v); size *= px / e(-.51, TIP).distanceTo(e(.46, HEEL)); }
    const f0 = f1 - fall - g, then = eyeAt(f0 + g, hero), d = eye.deep(TIP.set(x, 0, z)) / near, from = then.place(sx, sy, d);
    out.push({ n, f0, g, f1, x, z, size, yaw, yaw0: side * (.55 + .35 * hash(n * 3.1)) + (sy > .4 ? side * .5 : 0), roll: side * .26, left: side < 0, power: .56, great: false, pair: false, from, via: V(), out: then.place(sx + side * .62, sy * 1.25, d * .96).sub(from), seed: n + hash(n) * 7, hold: 10, ...o });
  };
  rows.forEach(([x, z, f1, sx, sy, px, near, yaw, great], n) => add(x, z, f1, n < 3 ? 20 : 18, n < 3 ? 14 : 11, px, near, sx, sy, yaw, { great: !!great, power: great ? .85 : .56, hold: n < 3 ? STAY.one : great ? STAY.great : STAY.blow }));
  for (const s of [-1, 1]) { add(s * 14.7, COURT.z, PAIR, 24, 34, 800, 2.2, s * 1.13, -.10, -s * .04, { yaw0: s * .10, roll: s * .20, power: 1, great: true, pair: true, seed: 71 + s, hold: 60 }); out.at(-1)!.from.x = s * 14.9; } // thumbs side by side in the middle, never crossed
  return out;
}
const UP = THREE.Object3D.DEFAULT_UP, AX = V(1), AZ = V(0, 0, 1), Q1 = new THREE.Quaternion();
/** Where a palm is and how it lies: it breaks sideways out of the cloud, its fingers raised towards us, draws back a little, then is hurled down flat, always the same number of metres long; only the distance makes it smaller. */
export function poseAt(b: Blow, f: number, pos: THREE.Vector3, q: THREE.Quaternion) {
  const age = f - b.f1, g = clamp((f - b.f0) / b.g), come = soft(g * 1.25) * .55 + .45 * (1 - (1 - g) ** 2), u = fell(b, f), fall = clamp((f - b.f0 - b.g) / (b.f1 - b.f0 - b.g)), side = b.left ? -1 : 1, draw = Math.sin(3.1416 * clamp((f - b.f0 - b.g * .45) / (b.g * .85))); wayAt(b, u, pos);
  pos.addScaledVector(b.out, 1 - come); pos.y += .9 * draw * (b.pair ? 1.6 : 1); if (age > 0) pos.y -= .10 * (1 - Math.exp(-age * .5)); // clear of the lip of its own print, which cut the thumb in r3
  const slap = soft(fall * 1.5), yaw = b.yaw0 + (b.yaw - b.yaw0) * soft(fall * 1.15), pitch = .40 * (1 - slap) + .10 * draw - .16 * Math.sin(3.1416 * clamp(fall * 1.1 - .1)), roll = b.roll * (1 - soft(fall * 1.2)) + side * .10 * (1 - g);
  q.setFromAxisAngle(UP, yaw).multiply(Q1.setFromAxisAngle(AX, pitch)).multiply(Q1.setFromAxisAngle(AZ, roll)); return { g, come, u, fall, age };
}
type Key = readonly [number, number | null];
/** The camera: rises over the storm, stays there, sinks slowly through its eye, and is at the play view at the end. `null`: what the lab has. */
const CAM: Record<"x" | "y" | "z" | "pitch" | "fov", readonly Key[]> = {
  x: [[6,null],[76,0],[640,0],[LAST-18,null]],
  y: [[6,null],[78,46],[176,46],[226,50],[352,50],[PAIR,51],[600,49],[LAST-18,null]],
  z: [[6,null],[78,12.3],[176,12.3],[226,13],[352,13],[PAIR,12.3],[600,14],[LAST-18,null]],
  pitch: [[6,null],[78,-67],[226,-67],[352,-67],[PAIR,-69],[600,-66],[LAST-18,null]],
  fov: [[6,null],[78,33],[176,33],[226,33.15],[352,33.15],[PAIR,34.8],[600,36],[LAST-18,null]],
};
function run(keys: readonly (readonly [number, number])[], f: number) {
  const n = keys.length; if (f <= keys[0]![0]) return keys[0]![1]; if (f >= keys[n - 1]![0]) return keys[n - 1]![1]; let i = 0; while (f > keys[i + 1]![0]) i++;
  const slope = (j: number) => { if (j === 0 || j === n - 1) return 0; const a = keys[j - 1]!, k = keys[j]!, b = keys[j + 1]!, l = (k[1] - a[1]) / (k[0] - a[0]), r = (b[1] - k[1]) / (b[0] - k[0]); return l * r <= 0 ? 0 : 2 * l * r / (l + r); };
  const a = keys[i]!, b = keys[i + 1]!, h = b[0] - a[0], s = (f - a[0]) / h, s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * a[1] + (s3 - 2 * s2 + s) * h * slope(i) + (3 * s2 - 2 * s3) * b[1] + (s3 - s2) * h * slope(i + 1);
}
const E = new THREE.Euler(0, 0, 0, "YXZ"); let lens = 0;
export function film(cam: THREE.PerspectiveCamera, t: number, on: boolean, hero: THREE.Vector3) {
  if (lens) { cam.fov = lens; lens = 0; } const f = t / F; if (on && f > 6 && f < LAST - 18) {
    lens = cam.fov; E.setFromQuaternion(cam.quaternion, "YXZ"); const go = (k: readonly Key[], own: number) => run(k.map(v => [v[0], v[1] ?? own] as const), f), c = cam.position, yaw = E.y * (1 - soft((f - 6) / 60) + soft((f - 660) / 100));
    c.set(go(CAM.x, c.x), go(CAM.y, c.y), go(CAM.z, c.z - hero.z) + hero.z); E.set(go(CAM.pitch, E.x / DEG) * DEG, yaw, 0); cam.quaternion.setFromEuler(E); cam.fov = go(CAM.fov, cam.fov);
  } cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
}
