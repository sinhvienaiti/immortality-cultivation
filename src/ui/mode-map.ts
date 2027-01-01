import type { ModeId } from "../content/data/stage-m0a";
import { WORD_GARDEN } from "../content/data/garden";
import { DAILY_TRIAL, TWIN_TIDE } from "../content/data/short-modes";
import { HIDDEN_PATHS } from "../content/data/paths";
import { KING_HUNT } from "../content/data/hunt";
import { SOUL_RECORD } from "../app/classic";
import type { SaveV2 } from "../app/progress";

export const route = ["survival", "king-hunt", "daily-trial", "word-garden", "twin-tide", "hidden-paths"] as const;
export interface Destination {
  name: string;
  goal: string;
}
export const destinations: Record<typeof route[number] | "heart", Destination> = {
  survival: { name: "Classic", goal: "Type words for souls. Spend souls to cast skills." },
  "king-hunt": KING_HUNT.text,
  "daily-trial": DAILY_TRIAL.text,
  "word-garden": WORD_GARDEN.text,
  "twin-tide": TWIN_TIDE.text,
  "hidden-paths": HIDDEN_PATHS.text,
  heart: { name: "Pass Defense", goal: "Protect the Core from beasts." },
};

export function modeRecord(save: SaveV2, id: ModeId): string {
  const best = (n: number | undefined, unit: string, recent = false) => n && n > 0
    ? (recent ? "Recent best " : "Best ") + n + " " + unit + (n === 1 ? "" : "s") : "";
  const r = save.records[id];
  if (id === "survival") {
    const record = (row: typeof r) => best(row?.bestStars, "star") || best(row?.bestWaves, "wave");
    const old = record(r);
    return [record(save.records[SOUL_RECORD]), old && "Old Classic · " + old].filter(Boolean).join("  /  ");
  }
  if (id === "daily-trial") return best(Math.max(0, ...Object.values(save.short?.daily ?? {}).map(d => d.seals)), "seal");
  if (id === "twin-tide") return best(Math.max(0, ...Object.values(save.short?.twin ?? {})), "skill slot");
  if (id === "hidden-paths") return best(Math.max(0, ...save.recent.map(m => m.paths?.seals ?? 0)), "seal", true);
  if (id === "king-hunt") return best(Math.max(0, ...save.recent.filter(m => m.mode === id && !m.hunt?.practice).map(m => m.waves)), "wave", true);
  return best(r?.bestStars, "star") || best(r?.bestWaves, "wave");
}
