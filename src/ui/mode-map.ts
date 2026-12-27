import type { ModeId } from "../content/data/stage-m0a";
import { WORD_GARDEN } from "../content/data/garden";
import { DAILY_TRIAL, TWIN_TIDE } from "../content/data/short-modes";
import { HIDDEN_PATHS } from "../content/data/paths";
import { KING_HUNT } from "../content/data/hunt";
import type { SaveV2 } from "../app/progress";

export const route = ["survival", "king-hunt", "daily-trial", "word-garden", "twin-tide", "hidden-paths"] as const;
export interface Destination {
  name: string;
  goal: string;
  label: [number, number];
  peak?: [number, number];
  mark?: string;
}
export const destinations: Record<typeof route[number] | "heart", Destination> = {
  survival: { name: "Classic", goal: "Survive the waves and defeat the boss.", label: [14.5, 94.5], mark: "sword" },
  "king-hunt": { ...KING_HUNT.text, label: [14, 43], peak: [14, 25], mark: "claw" },
  "daily-trial": { ...DAILY_TRIAL.text, label: [32, 67], peak: [34, 41], mark: "shrine" },
  "word-garden": { ...WORD_GARDEN.text, label: [54, 74], peak: [60, 47], mark: "leaf" },
  "twin-tide": { ...TWIN_TIDE.text, label: [84, 88], peak: [87, 48], mark: "wave" },
  "hidden-paths": { ...HIDDEN_PATHS.text, label: [75, 29], peak: [82, 19], mark: "peaks" },
  heart: { name: "Pass Defense", goal: "Protect the heart of the pass from beasts.", label: [50, 82] },
};

export function modeRecord(save: SaveV2, id: ModeId): string {
  const best = (n: number | undefined, unit: string, recent = false) => n && n > 0
    ? (recent ? "Recent best " : "Best ") + n + " " + unit + (n === 1 ? "" : "s") : "";
  const r = save.records[id];
  if (id === "daily-trial") return best(Math.max(0, ...Object.values(save.short?.daily ?? {}).map(d => d.seals)), "seal");
  if (id === "twin-tide") return best(Math.max(0, ...Object.values(save.short?.twin ?? {})), "skill slot");
  if (id === "hidden-paths") return best(Math.max(0, ...save.recent.map(m => m.paths?.seals ?? 0)), "seal", true);
  if (id === "king-hunt") return best(Math.max(0, ...save.recent.filter(m => m.mode === id && !m.hunt?.practice).map(m => m.waves)), "wave", true);
  return best(r?.bestStars, "star") || best(r?.bestWaves, "wave");
}
