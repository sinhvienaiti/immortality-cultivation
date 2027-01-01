import type { Kind } from "./strings.js";
import type { Motion, Atlas, Point } from "./motion.js";
export interface Blow {
  release: number; kind: Kind; beat: number; last: boolean; move: string;
  contact: number; hit: Point; angle: number; big: boolean; gap: number;
  path: { t: number; tip: Point; grip: Point }[];
}
export interface Effects {
  aim(hit: Point, big: boolean, left: number): void;
  strike(blow: Blow): void;
  miss(): void;
  rest(seated: boolean): void;
  energy(fill: number, flow: number): void;
  step(ms: number): void;
  back(night: boolean): void;
  front(night: boolean): void;
  readonly hold: number;
}
export declare class Frames {
  constructor(atlas: Atlas, seed?: number);
  reset(seed: number): void;
  readonly m: Motion;
  attach(show: Effects): void;
  key(big: boolean): void;
  miss(): void;
  word(left: number): void;
  energy(fill: number, flow: number): void;
  advance(ms: number): void;
  draw(night?: boolean, still?: boolean): { page: number; vertices: number[] }[];
}
