import type { Motion } from "./motion.js";
export interface Atlas { cells: Record<string, { x: number; y: number; w: number; h: number; joints: number[][] }>; bones: Record<string, number> }
export declare class Figure {
  constructor(atlas: Atlas, motion?: Motion);
  readonly m: Motion;
  /** Moves on and gives the triangles of the picture: x, y, u, v, opacity, rim. */
  step(ms: number, night?: boolean): number[];
  draw(night?: boolean): number[];
}
