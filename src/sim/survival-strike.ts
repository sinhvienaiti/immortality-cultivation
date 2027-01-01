import { filmSafe } from "./skill-films";
import { survivalRest } from "./survival-rest";
/** Survival overrides retain legacy IDs without changing the heart rules hash. */
import { HIDDEN_PATHS } from "../content/data/paths";
import { TELEGRAPHS } from "../content/data/telegraphs";
import { SURVIVAL, TALISMAN_RULES } from "../content/rules";
import type { TelegraphDef, World } from "../content/types";
import { cardParam, cardValue } from "./card-effects";
import { stillMindReduction } from "./still-mind";
import { msToTicks, mulDiv } from "./fixed";

export function survivalMeleeGap(world: World, seat: number): number {
  return msToTicks(cardValue(world, "iron-skin", "firstStackMeleeGapMs", seat) || SURVIVAL.hero.meleeGapMs);
}

/** Applies to melee and telegraphs alike, before the local shield. */
export function realmInvulnerable(world: World, seat: number, tick = world.tick): boolean {
  return filmSafe(world, seat, tick) || survivalRest(world) || tick < (world.talismans?.invulnUntilTick?.[seat] ?? 0);
}

export function survivalDamageTaken(world: World, seat: number, amount: number, tick = world.tick, wardHalves = false): number {
  if (realmInvulnerable(world, seat, tick)) return 0;
  if (world.talismans) {
    const still = stillMindReduction(world, seat, tick);
    const remaining = Math.max(1000 - TALISMAN_RULES.stillMind.combinedReductionCapPm,
      wardHalves ? mulDiv(1000 - still, 1, 2) : 1000 - still);
    amount = mulDiv(amount, remaining, 1000);
  }
  if (world.arena === "open") amount = mulDiv(amount, SURVIVAL.balance.damagePm, 1000);
  const a = world.header?.activity;
  if (a?.id === "hidden-paths" && a.route.at(-1) === "risk") amount = mulDiv(amount, HIDDEN_PATHS.riskDamagePm, 1000);
  return mulDiv(amount, 1000 - cardParam(world, "iron-skin", "damageReductionPm", seat), 1000);
}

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
