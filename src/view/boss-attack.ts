import { BOSSES } from "../content/data/boss";
import { SIM } from "../content/rules";
import type { BeastState, BossId, SimEvent } from "../content/types";

/** The existing bossAct telegraphs are the attack events; a reused slot never animates another serial. */
export function bossAttackFor(event: SimEvent, beast: BeastState): number | null {
  if (!beast.boss || !beast.alive || event.type !== "telegraph" || event.stage !== "start" || event.source?.serial !== beast.serial || event.source.slot !== beast.slot) return null;
  const act = BOSSES[beast.species as BossId]?.bossAct;
  if (!act || ![act.voXe, act.charge, act.summonCall, act.spit?.telegraph].includes(event.def)) return null;
  return Math.max(0, (event.strikeTick - event.tick) / SIM.tickHz);
}
