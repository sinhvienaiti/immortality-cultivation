import type { Gait } from "./pace.js";
import type { Kind, Lane } from "./strings.js";
import type { Motion, Atlas, Point } from "./motion.js";
import type { Heads, Present } from "./index";
export interface Blow {
  lane: Lane; release: number; kind: Kind; beat: number; last: boolean; move: string;
  contact: number; hit: Point; angle: number; big: boolean; gap: number;
  path: { t: number; tip: Point; grip: Point }[];
}
interface Foe { id: number; roll: number; left: number }
interface Snare { id: number; roll: number; hidden: boolean; keys: number; size: number }
export interface Effects {
  aim(hit: Point, big: boolean, left: number, plan: { kind: Kind; lane: Lane; eta: number }): void;
  run?(speed: number, pace: Gait): void;
  travel?(px: number): void;
  fall?(): void;
  leap?(blow: Blow): void;
  chasing?(on: boolean, foe: Foe | null, trap: Snare | null, metres?: number, flee?: boolean, gift?: Present | null): void;
  gift?(won: boolean): void;
  stumble?(): void;
  behind?(lag: number): void;
  finale?(ms?: number, hero?: number, tall?: number): void;
  trap?(phase: "sprung" | "passed", hidden: boolean): void;
  bite?(): void;
  slay?(): void;
  haste?(on: boolean): void;
  /** What stands in the road belongs to the place. */
  at?(place: string, cast?: { cells: Record<string, unknown>; picture: TexImageSource; width: number; height: number }): void;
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
  chase(on: boolean, foe: Foe | null, trap?: Snare | null, metres?: number, hunter?: number, gift?: Present | null): void;
  gift(won: boolean): void;
  heads(): Heads | null;
  finale(won: boolean): void;
  anchor: number;
  trap(phase: "sprung" | "passed", hidden: boolean): void;
  foe(phase: "bite" | "won"): void;
  haste(on: boolean): void;
  advance(ms: number): void;
  draw(night?: boolean, still?: boolean): { page: number; vertices: number[] }[];
}
