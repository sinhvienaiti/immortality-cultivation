export type Point = [number, number];
export interface Cell {
  page: number; x: number; y: number; w: number; h: number;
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
  readonly age: number;
  readonly gap: number;
  readonly contact: number;
  readonly move: string;
  readonly next: string;
  left: number;
  plan(big?: boolean): string;
  key(big: boolean): void;
  miss(): void;
  step(ms: number, held?: number): void;
  pose(): string;
  transform(id: string, time?: number, impact?: boolean): { id: string; point(p: Point): Point };
}
