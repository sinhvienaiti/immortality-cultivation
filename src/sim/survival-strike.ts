/** Survival overrides retain legacy IDs without changing the heart rules hash. */
import { TELEGRAPHS } from "../content/data/telegraphs";
import { SURVIVAL } from "../content/rules";
import type { TelegraphDef } from "../content/types";

export function survivalTelegraphDef(id: string): TelegraphDef {
  const def = TELEGRAPHS[id];
  if (!def) throw new Error("survival telegraph: no def " + id);
  if (id === "vuong-thiet-boi-xung") return {
    ...def,
    answers: def.answers.filter((answer) => answer !== "pillar"),
    strike: {
      ...def.strike, formation: 0, formationPm: 0,
      hpMaxPm: SURVIVAL.boss.unsolvedHpPm, knockMm: SURVIVAL.boss.knockMm, wardHalves: true,
    },
  };
  let rule: { hp: number; warnMs: number; radiusMm?: number; knockMm?: number };
  switch (id) {
    case "hoa-nha-dive-heart":
    case "hoa-nha-dive-node": rule = SURVIVAL.beasts.hoaNha; break;
    case "nham-vien-throw-heart":
    case "nham-vien-throw-node": rule = SURVIVAL.beasts.nhamVien; break;
    case "thiet-giap-tru-ram": rule = SURVIVAL.beasts.thietGiapTru; break;
    default: return def;
  }
  return {
    ...def,
    ...(rule.radiusMm !== undefined ? { sizeMm: { reach: rule.radiusMm, width: rule.radiusMm * 2 } } : {}),
    chargeMs: rule.warnMs,
    strike: { ...def.strike, formation: 0, formationPm: 0, playerHp: rule.hp, knockMm: rule.knockMm ?? 0 },
  };
}
