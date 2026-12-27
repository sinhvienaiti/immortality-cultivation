import { eventPlan, ordinarySurvival } from "../content/data/run-events";
import { matchRulesHash } from "../content/match-rules";
import { SAVE } from "../content/rules";
import type { ReplayHeader, StageDef } from "../content/types";
import { gameStorage, type JsonStore } from "./storage";

const key = SAVE.prefix + "previous-events";

/** Commit on starting a new playtest, never when watching or rebuilding a replay. */
export function withRunEvents(h: ReplayHeader, stage: StageDef, store: JsonStore = gameStorage): ReplayHeader {
  if (stage.battle || !ordinarySurvival(h)) return h;
  const runEvents = eventPlan(h.seed, store.readJson(key));
  const rulesHash = matchRulesHash(stage, { ...h, runEvents, ...(h.loadout.skills ? { fourSkills: true } : {}) });
  store.writeJson(key, runEvents.ids);
  return { ...h, runEvents, rulesHash };
}
