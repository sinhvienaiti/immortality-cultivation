import { ECHO } from "./echo-forge";
import { RUNAWAY } from "./runaway";
import { DRAGON } from "./dragon-lines";

// CHE_DO_CHU_SONG. Only these rules use an independent typing session.
export const LIVING = {
  "word-dragon": DRAGON,
  "runaway-words": RUNAWAY,
  "echo-forge": ECHO,
} as const;

export type LivingId = keyof typeof LIVING;
export type Band = 25 | 35 | 70;
export type LivingActivity = { readonly v: 1; readonly voice: boolean } & (
  | { readonly id: "runaway-words"; readonly wpm: number }
  | { readonly id: "echo-forge" | "word-dragon"; readonly band: Band }
);
export interface LivingHeader<I extends LivingId = LivingId> {
  readonly kind: "living";
  readonly activity: LivingActivity & { readonly id: I };
  readonly seed: number;
  readonly stageId: string;
  readonly rulesHash: string;
}
