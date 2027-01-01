import { SHOP_V2 as R } from "../content/data/shop-ranks";
import type { EventOf, LocalState } from "../content/types";
import { msToTicks, pct } from "../sim/fixed";

/** Self effects follow the ordinary dose, including its same-seat and down checks. */
export function doseBonus(local: LocalState, event: EventOf<"consumable">): void {
  if (event.kind === "hoi-xuan-dan") {
    if (event.rank !== "Rare" && event.rank !== "Epic") return;
    const epic = event.rank === "Epic";
    if (epic) {
      const instant = Math.min(local.healLeft, pct(local.hpMax, R.pillInstantPct));
      local.hp = Math.min(local.hpMax, local.hp + instant);
      local.healLeft = local.healTotal = local.healLeft - instant;
    }
    const cards = local.survival?.cards?.shieldParts.reduce((sum, part) => sum + part.hp, 0) ?? 0;
    const shield = cards + pct(local.hpMax, epic ? R.epicShieldPct : R.shieldPct);
    if (shield > local.shield) {
      local.shield = shield;
      local.shieldUntil = local.tick + msToTicks(epic ? R.epicShieldMs : R.shieldMs);
    }
  } else if (event.kind === "kim-than-phu" && (event.rank === "Rare" || event.rank === "Epic") && !local.healLeft) {
    local.healLeft = local.healTotal = pct(local.hpMax, R.healPct);
    local.healFrom = local.tick;
    local.healUntil = local.tick + msToTicks(R.healMs);
  }
}
