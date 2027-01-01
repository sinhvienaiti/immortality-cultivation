import type { Pace, Gait } from "./pace.js";
import type { Stroke } from "./strings.js";
export type Point = [number, number];
export interface Cell {
  page: number; x: number; y: number; w: number; h: number;
  scale?: number;
  sword?: { grip: Point; tip: Point };
  foot: Point; hip: Point; air: boolean; grip: Point; tip: Point; origin: Point;
}
export interface Atlas {
  pages: { file: string; width: number; height: number }[];
  moves: string[];
  cells: Record<string, Cell>;
}
export declare const attacks: string[];
export declare class Motion {
  constructor(atlas: Atlas, seed?: number);
  readonly atlas: Atlas;
  readonly mode: "rest" | "fight" | "dizzy" | "sit";
  readonly pace: Pace;
  readonly gait: Gait;
  readonly phase: number;
  readonly stride: number;
  readonly leaping: boolean;
  readonly sliding: boolean;
  readonly age: number;
  readonly gap: number;
  readonly contact: number;
  readonly move: string;
  next: string;
  readonly combos: string[];
  readonly combo: string;
  readonly stroke: Stroke;
  readonly beat: number;
  readonly last: boolean;
  readonly offset: number;
  readonly follow: number;
  readonly ready: number;
  readonly recover: number;
  select(name: string): void;
  reset(seed: number): void;
  peek(big?: boolean): Stroke;
  left: number;
  plan(big?: boolean): string;
  key(big: boolean): void;
  miss(): void;
  step(ms: number, held?: number): void;
  pose(): string;
  transform(id: string, time?: number, impact?: boolean): { id: string; point(p: Point): Point };
}
