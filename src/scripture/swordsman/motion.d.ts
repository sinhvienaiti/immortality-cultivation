export type Pose = Record<"hx" | "hy" | "ln" | "cv" | "hd" | "ra" | "rr" | "sw" | "la" | "lr" | "lg" | "ax" | "ay" | "bx" | "by" | "f" | "sh", number>;
export declare class Motion {
  constructor(hit?: (move: string) => void, seed?: number);
  readonly pose: Pose;
  readonly mode: "rest" | "fight" | "dizzy" | "sit";
  key(wordEnd: boolean): void;
  miss(): void;
  step(ms: number): Pose;
}
