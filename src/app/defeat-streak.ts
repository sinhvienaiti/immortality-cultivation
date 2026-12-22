import type { Preset } from "../content/types";
import type { Outcome } from "../ui/results";

/** Session only. Retreats leave the stage's last result unchanged. */
export function createDefeatStreak() {
  const losses = new Map<string, number>();
  return {
    record(stageId: string, outcome: Outcome): void {
      if (outcome === "victory") losses.delete(stageId);
      else if (outcome === "defeat") losses.set(stageId, (losses.get(stageId) ?? 0) + 1);
    },
    suggest(stageId: string, preset: Preset): Preset | null {
      if ((losses.get(stageId) ?? 0) < 2) return null;
      return preset === "challenge" ? "balanced" : preset === "balanced" ? "relax" : null;
    },
  };
}
