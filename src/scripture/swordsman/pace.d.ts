export type Gait = "idle" | "walk" | "run" | "sprint";
export interface Pace {
  clock: number; last: number; wpm: number; speed: number; distance: number;
  eta: number; target: number; remaining: number; fallen: boolean;
  keys: {time: number; correct: boolean}[]; gaps: number[];
}
export declare function pace(): Pace;
export declare function speedAt(wpm: number): number;
export declare function gait(speed: number): Gait;
export declare function press(state: Pace, correct?: boolean): Pace;
export declare function advancePace(state: Pace, ms: number): Pace;
