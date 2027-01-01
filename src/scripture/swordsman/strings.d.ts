export type Kind = "cut" | "thrust" | "ring" | "wave" | "slam" | "plunge" | "dash" | "kick";
export type Lane = "low" | "high";
export interface Stroke {
  lane: Lane;
  sheet: string;
  hit: string;
  back: string[];
  wind?: string;
  kind: Kind;
  step: number;
}
export declare const strings: Record<string, Stroke[]>;
export declare const finishers: Stroke[];
export declare const legacy: Stroke[];
export declare const airborne: string[];
export declare const running: Record<string, Stroke[]>;
export declare const rebound: Stroke;
