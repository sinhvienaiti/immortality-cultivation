// Source: games/.wt-ic-lab-bell/src/lab/heaven-bell-forms-shape.ts sha256 031f2a4d5a9e @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** The bell's new outline and what is laid out on it, for the study of three thin bodies (Claude, 24/12/2026; lab: ?bell=guard&body=a|b|c).
 * Taken from old Chinese bells: a wide mouth cut into eight lobes under a thick lip, sides that hang almost straight from a broad shoulder, a low crown (temple
 * bells); an oval body, wider than deep, with rows of bosses between raised straps (bianzhong); a loop cast as a dragon with a head at each end (pulao); script
 * inside the wall as well as outside (the Yongle bell). The body leans away from the eye, foot flat on the court: looked down upon, it still shows its side. */
import * as THREE from "three";
import { clamp, hash, TAU } from "../light-skill-kit";

const SIDE: readonly (readonly [number, number])[] = [[3.92, 0], [3.70, .20], [3.27, .66], [2.97, 1.28], [2.79, 2.10], [2.69, 3.10], [2.62, 4.15], [2.56, 5.20], [2.49, 6.00], [2.40, 6.42], [2.14, 6.68], [1.62, 6.88], [.95, 7.00], [.02, 7.05]];
export const TALL = 7.05, LEAN = .46, LOBES = 8, WAVE = .36;
/** How deep the oval is at a height, of its width. */
export const deep = (y: number) => 1 - (.08 + .18 * Math.min(1, y / TALL));
/** How much of the mouth's lobes is left at a height. */
export const lobe = (y: number) => Math.max(0, 1 - y / 1.25) ** 1.4;
const N2 = 260;
export class Side {
  readonly r = new Float32Array(N2 + 1); readonly y = new Float32Array(N2 + 1); readonly long: number;
  constructor() { const c = new THREE.CatmullRomCurve3(SIDE.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, "centripetal"); c.arcLengthDivisions = 1200; const p = new THREE.Vector3(); this.long = c.getLength(); for (let i = 0; i <= N2; i++) { c.getPointAt(i / N2, p); this.r[i] = Math.max(.01, p.x); this.y[i] = p.y; } }
  private read(f: Float32Array, s: number) { const x = clamp(s / this.long) * N2, i = Math.min(N2 - 1, Math.floor(x)); return f[i]! + (f[i + 1]! - f[i]!) * (x - i); }
  R(s: number) { return this.read(this.r, s); } Y(s: number) { return this.read(this.y, s); }
  n(s: number): [number, number] { const e = .05, dr = this.R(s + e) - this.R(s - e), dy = this.Y(s + e) - this.Y(s - e), l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l]; }
  at(y: number) { let i = 0; while (i < N2 && this.y[i]! < y) i++; return i / N2 * this.long; }
}
/** A place on the wall (bearing, metres up the side, metres out of it), leaning. */
export function onWall(P: Side, a: number, s: number, h: number, out: THREE.Vector3) { const n = P.n(s), y0 = P.Y(s), y = y0 + n[1] * h + WAVE * lobe(y0) * (.5 - .5 * Math.cos(LOBES * (a - Math.PI / 2))), r = P.R(s) + n[0] * h; return out.set(Math.cos(a) * r, y, Math.sin(a) * r * deep(y0) - LEAN * y); }

/** What lies where, metres up the side. */
export const LIP = .40, PETALS = [.535, .995] as const, FIELD = [1.80, 5.30] as const, KNOBS = [6.16, 7.02] as const, DOME = [7.36, 9.30] as const, GROUPS = 8;
/** Raised cords round the body: [s, half width, height]. */
export const CORDS: readonly (readonly [number, number, number])[] = [[.480, .042, .075], [1.050, .044, .065], [1.640, .056, .085], [1.770, .026, .045], [5.335, .028, .050], [5.490, .064, .095], [6.10, .052, .075], [7.075, .042, .070], [7.235, .074, .10], [9.36, .060, .08]];
export const BANDS = [{ from: 1.11, row: .46, rows: 1, cols: 34, w: .42, h: .41 }, { from: 5.56, row: .52, rows: 1, cols: 26, w: .46, h: .46 }] as const;
export interface Sign { readonly a: number; readonly s: number; readonly w: number; readonly h: number; readonly id: number; readonly band: number }
const PLAIN = [13, 14, 15, 11, 13, 7, 14, 15] as const;
export const SIGNS: readonly Sign[] = BANDS.flatMap((b, band) => Array.from({ length: b.rows * b.cols }, (_, i): Sign => ({ a: (i + .5) / b.cols * TAU, s: b.from + .5 * b.row, w: b.w, h: b.h, id: PLAIN[(i * 3 + Math.floor(hash(i * 3.7 + band * 41) * 2)) % 8]!, band })));
/** The open panel before him: a lobed cloud frame. Bearing 90 degrees; half width and half height in metres of wall. */
export const PANEL = { s: 3.13, wide: 1.40, high: 1.24 } as const;
/** Metres to the panel's edge, negative inside. `x` across, `y` up from its middle. */
export function panel(x: number, y: number) { const a = Math.atan2(y / PANEL.high, x / PANEL.wide), r = Math.hypot(x / PANEL.wide, y / PANEL.high), k = 1 - .10 * Math.abs(Math.cos(2 * a)) ** .55 * 0 - .085 * (1 - Math.abs(Math.sin(2 * a)) ** .35); return (r - k) * Math.min(PANEL.wide, PANEL.high); }
