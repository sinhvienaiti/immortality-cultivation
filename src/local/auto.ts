import { autoRange } from "../sim/feel";
/**
 * Đánh nền (canon §9.3, §12.1): `auto{seat, beast, origin}` at the school's
 * rate (Phi Kiếm every 1.2 s, 10 m, data/school-kiem.ts): the soft target when
 * it lives and is in range, else the beast nearest the heart in range
 * (sim/targeting.ts, canon §23.3). `origin` is the position rounded to 100 mm;
 * the sim checks range from it. Reads the world only; nothing while down.
 * Owner: Lane 2.
 */
import { SOULS } from "../content/data/souls";
import { dragonCircle } from "../sim/dragon-return";
import { areaVictims } from "../sim/combat";
import { SCHOOL_KIEM } from "../content/data/school-kiem";
import { matchMode, quantizeOrigin } from "../content/rules";
import type { BeastState, LocalState, PointU, World } from "../content/types";
import { dist2, mmToU, msToTicks, within } from "../sim/fixed";
import { nearestToHeart, nearestToHero } from "../sim/targeting";

/** The school's auto attack: every, range (the seat's school; Kiếm at M0a). */
export function autoSkill(): { readonly everyMs: number; readonly rangeMm: number } | null {
  for (const skill of SCHOOL_KIEM) if (skill.slot === "auto" && skill.effect.kind === "auto") return skill.effect;
  return null;
}

/** The pre-match header selects a targeting pattern. Every strike still goes
 * through the normal range, cadence, armour and replay checks in applyAuto. */
function soulTarget(local: LocalState, world: World, origin: PointU, range: number, first: BeastState, interval: number): BeastState {
  const auto = world.header.loadout.auto;
  const inReach = (b: BeastState) => within(b.x, b.z, origin.x, origin.z, range);
  if (auto === "kiem-hoan") {
    const pivot = dragonCircle(origin, mmToU(SOULS.orbit.radiusMm), local.tick * SOULS.orbit.degreesPerTick);
    const distance = (b: BeastState) => dist2(b.x, b.z, pivot.x, pivot.z);
    let best = first;
    for (const b of world.beasts.list) {
      if (!b.alive || !inReach(b)) continue;
      const delta = distance(b) - distance(best);
      if (delta < 0 || (delta === 0 && b.serial < best.serial)) best = b;
    }
    return best;
  }
  if (auto === "kiem-toa") {
    // Sweep a small disc over successive strikes, never hitting a serial twice in a sweep.
    const sweep = local.soulSweep;
    const { radiusMm, targets } = SOULS.spread;
    if (sweep && local.tick < sweep.until && sweep.struck.length < targets) {
      const { x, z } = sweep.centre;
      const next = areaVictims(world, x, z, mmToU(radiusMm), b => inReach(b) && !sweep.struck.includes(b.serial))[0];
      if (next) {
        sweep.struck.push(next.serial);
        return next;
      }
    }
    local.soulSweep = { centre: { x: first.x, z: first.z }, until: local.tick + interval * targets, struck: [first.serial] };
  }
  return first;
}

export function stepAuto(local: LocalState, world: World): void {
  if (local.down || local.tick < local.autoNext) return;
  const skill = autoSkill();
  if (!skill) return;
  const origin = quantizeOrigin(local);
  const range = mmToU(autoRange(world, skill.rangeMm));
  let target: BeastState | null = null;
  const soft = world.seats[local.seat]?.softTarget ?? null;
  if (soft) {
    const beast = world.beasts.list[soft.slot];
    if (beast && beast.alive && beast.serial === soft.serial && within(beast.x, beast.z, origin.x, origin.z, range)) target = beast;
  }
  target ??= matchMode(world.header) === "survival" ? nearestToHero(world, local.seat, origin, range) : nearestToHeart(world, origin, range);
  if (!target) return;
  const interval = msToTicks(skill.everyMs);
  if (world.souls) target = soulTarget(local, world, origin, range, target, interval);
  local.outbox.push({ type: "auto", seat: local.seat, beast: { slot: target.slot, serial: target.serial }, origin });
  local.autoNext = local.tick + interval;
}
