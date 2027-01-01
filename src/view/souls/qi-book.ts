// Written by art-src/lab/vfx/soul-qi/blender/pack.sh from our own Mantaflow smoke. Sizes in metres.
/** head: where the body starts (flights: the head) in the picture. way: a whole flight's chord, bow, lean, and degrees when it is part of a circle (flight.ts wayAt). */
export interface QiClip { readonly book: 0 | 1; readonly first: number; readonly frames: number; readonly fps: number; readonly size: readonly [number, number]; readonly head: readonly [number, number]; readonly way?: readonly [number, number, number, number?] }
export const QI_BOOKS = [
  { file: "khi", cols: 10, rows: 8, tau: 0.3191, flow: 0.2 },
  { file: "bay", cols: 8, rows: 9, tau: 0.5253, flow: 0.2 },
] as const;
/** tu*: smoke thrown out of its middle; played backwards it gathers. no*: the hit. bay*: one whole flight. */
export const QI_CLIPS = {
  tu1: { book: 0, first: 0, frames: 19, fps: 30, size: [3.8, 3.011], head: [0.5, 0.4981] },
  tu2: { book: 0, first: 19, frames: 19, fps: 30, size: [3.8, 3.011], head: [0.5, 0.4981] },
  no1: { book: 0, first: 38, frames: 19, fps: 30, size: [4.6, 3.809], head: [0.5, 0.3938] },
  no2: { book: 0, first: 57, frames: 19, fps: 30, size: [4.6, 3.809], head: [0.5, 0.3938] },
  bay1: { book: 1, first: 0, frames: 23, fps: 30, size: [3.7, 2.766], head: [0.2838, 0.3435], way: [1.5, 0.75, 0, 180] },
  bay2: { book: 1, first: 23, frames: 23, fps: 30, size: [5.4, 3.096], head: [0.1944, 0.3068], way: [3.2, 1.1, -0.1] },
  bay3: { book: 1, first: 46, frames: 23, fps: 30, size: [7.8, 3.343], head: [0.1346, 0.2842], way: [5.6, 1.35, 0.2] },
} as const satisfies Record<string, QiClip>;
