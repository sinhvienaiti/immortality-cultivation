// Source: captures/tu-tien/van-phong-chuong-DUYET-r6-src/gale5-plan.ts sha256 1f44930b6bfa (26/12/2026, approved r6).
/** Vạn Phong Vân Chưởng r5: places, times and camera of r4. Only the starting points of nine palms move by a hair, so that no near hand passes over the palm that is landing (tools/clear.mts). */
import { blows as lay, type Blow, ROWS as R4, type Row } from "./gale4-plan";
export * from "./gale4-plan";
const MOVED: Readonly<Record<number, Row>> = {
  6: [7.3, -1.7, 216, .97, -.08, 393, 2.45, .34, 0], 7: [-5.6, -3.9, 225, -.72, -.67, 397, 2.44, -.4, 0], 9: [-13.9, 0, 243, -.82, -.07, 410, 2.54, -.29, 0], 11: [-8.8, -12, 261, -.84, .56, 393, 2.35, -.3, 0],
  12: [3.1, -6.2, 271, .78, .78, 398, 2.35, .21, 0], 13: [-6.8, 0, 280, -.73, -.64, 404, 2.52, -.07, 0], 16: [9, 0, 307, .7, -.63, 388, 2.35, .36, 0], 18: [5, -10, 326, .78, .78, 390, 2.35, .26, 0], 19: [-14, -3, 335, -.91, .27, 403, 2.53, -.45, 0],
};
export const ROWS: readonly Row[] = R4.map((r, i) => MOVED[i] ?? r);
export const blows = (hero: { x: number; z: number }): Blow[] => lay(hero, ROWS).map(b => b.pair || b.n < 3 ? b : { ...b, hold: b.great ? 8 : 5 }); // the struck palm makes room for the next
/** Ticks: cloud may lie over a hand only this long after it is born · a palm that has struck fades this fast · the last pair. */
export const BORN = 12, GONE = 15, GONE2 = 20;
/** A ring of pressed air lives this long: with nine ticks between two blows there are never more than two. */
export const RING = 18;
