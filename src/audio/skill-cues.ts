/** Presentation cues only. The sim and its random streams never enter this bus. */
export type SkillElement = "fire" | "poison" | "dark" | "earth" | "ice";
export type ViewSoundCue =
  | { kind: "footstep"; element: "earth" }
  | { kind: "formation"; phase: "open" | "pulse" | "close"; element: string; enemy: boolean }
  | { kind: "boss"; phase: "charge" | "launch" | "impact" | "bite-release" | "bite-impact"; element: SkillElement; final?: boolean }
  /** Xiangliu breaking out of the ground (view/xiangliu-fx/emerge-fx.ts): rumble, earth burst, a bolt out of the dust. */
  | { kind: "emerge"; phase: "rumble" | "burst" | "thunder"; element: "earth" };
const listeners = new Set<(cue: ViewSoundCue) => void>();
export function emitViewSound(cue: ViewSoundCue): void { for (const listener of listeners) listener(cue); }
export function subscribeViewSound(listener: (cue: ViewSoundCue) => void): () => void {
  listeners.add(listener); return () => { listeners.delete(listener); };
}
export const bossSoundElement = (element: string): SkillElement => element === "shadow" ? "dark" : element === "venom" ? "poison" : element === "ash" ? "earth" : "fire";
