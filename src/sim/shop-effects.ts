import { SHOP_V2 as R, type Rank } from "../content/data/shop-ranks";
import type { BeastState, MechSlotState, PointU, World } from "../content/types";
import { addSlow, areaVictims, createAreaHit, damageBeast, nextStrikeId, wHpOf } from "./combat";
import { mmToU, msToTicks } from "./fixed";
import { holdAllowance } from "./mechanisms";
import { damageImmune, isBroken } from "./posture";
import { pushBeast } from "./survival-seek";

function pin(w: World, b: BeastState, ms: number): void {
  if (b.hardUntil > w.tick || isBroken(w, b)) return;
  const ticks = holdAllowance(w, b, msToTicks(ms));
  if (ticks > 0) b.hardUntil = w.tick + 1 + ticks;
}

export function escortBonus(w: World, slot: MechSlotState, b: BeastState, at: PointU): void {
  if (!b.alive || damageImmune(w, b) || !slot.rank || slot.rank === "Common") return;
  if (slot.mech === "kiem-thung") {
    pushBeast(w, b, at, mmToU(R.stakesPushMm));
    if (slot.rank === "Epic") pin(w, b, R.stakesPinMs);
  } else if (slot.mech === "loi-phu-tru") {
    addSlow(w, b, slot.mech, R.chainSlowPct, msToTicks(R.slowMs));
  } else {
    damageBeast(w, b, wHpOf(w, slot.rank === "Epic" ? R.netEpicW100 : R.netW100), "physical", {
      seat: slot.owner ?? 0, source: "mechanism", grade: null, area: createAreaHit(), strikeId: nextStrikeId(w),
    });
  }
  if (slot.mech === "phong-an-vong" && slot.rank === "Epic") {
    for (const other of areaVictims(w, b.x, b.z, mmToU(R.radiusMm))) {
      if (other !== b && !damageImmune(w, other)) addSlow(w, other, "phong-an-vong", R.netSlowPct, msToTicks(R.slowMs));
    }
  }
}

export function blastBonus(w: World, rank: Rank, b: BeastState, at: PointU): void {
  if (!b.alive || damageImmune(w, b)) return;
  if (rank === "Common") return;
  pushBeast(w, b, at, mmToU(R.blastPushMm));
  pin(w, b, R.blastPinMs);
}

export function wardPush(w: World, at: PointU): void {
  for (const b of areaVictims(w, at.x, at.z, mmToU(R.radiusMm))) {
    if (!damageImmune(w, b)) pushBeast(w, b, at, mmToU(R.wardPushMm));
  }
}
