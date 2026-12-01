/** Integer-only Taotie rules. Local owns hero HP and displacement, as for Xiangliu. */
import { TAOTIE, isTaotieWave } from "../content/data/taotie";
import type { ActiveTelegraph, BeastState, World } from "../content/types";
import { insideField } from "./beasts";
import { damageBeast } from "./combat";
import { emit } from "./events";
import { dist2, isqrt, mmToU, msToTicks, uToM, within } from "./fixed";
import { slotPoint } from "./mechanisms";
import { useWard } from "./wards";
import { controlled } from "./pressure";
import { nearestHero } from "./survival-seek";
import { cancelSourceTelegraphs, cancelTelegraph, inTelegraph, strikeTelegraph, telegraph, telegraphDef } from "./telegraph";
import { beastAt } from "./world";

export function stepTaotie(world: World, boss: BeastState): void {
  const state = world.boss.taotie;
  if (world.boss.phase === 3 && state?.serial === boss.serial && world.tick >= state.nextDevour) {
    // Reserve this turn: no ordinary attack may overlap the 1.2 s warning.
    state.nextDevour += msToTicks(TAOTIE.devourEveryMs);
    if (boss.telegraph >= 0 || controlled(world, boss)) return;
    const candidates = world.mechanisms.slots.filter(s => s.mech !== null).map(s => ({ s, at: slotPoint(world, s.index) }))
      .filter(p => within(p.at.x, p.at.z, boss.x, boss.z, mmToU(TAOTIE.devourRangeMm)))
      .sort((a, b) => dist2(a.at.x, a.at.z, boss.x, boss.z) - dist2(b.at.x, b.at.z, boss.x, boss.z) || a.s.index - b.s.index);
    const pick = candidates[0];
    if (pick) {
      const t = telegraph(world, telegraphDef(TAOTIE.devour), boss, pick.at, boss);
      t.taotieMechanism = { slot: pick.s.index, mech: pick.s.mech!, level: pick.s.level, paid: pick.s.paid, breakId: pick.s.breakId };
      boss.telegraph = t.id;
      return;
    }
  }
  if (boss.telegraph >= 0 || controlled(world, boss) || world.tick < boss.attackAt) return;
  const hero = world.heroes?.[nearestHero(world, boss)];
  if (!hero) return;
  const id = TAOTIE.sequence[(world.boss.strikes ?? 0) % 3]!;
  // Leave room for the whole sequence (including waves/swallow) before the next scheduled meal.
  const lengthMs = id === TAOTIE.stomp ? 2200 + 3 * TAOTIE.waveMs : id === TAOTIE.cone ? 2200 + TAOTIE.swallowMs : 2000;
  if (world.boss.phase === 3 && state?.serial === boss.serial && world.tick + msToTicks(lengthMs) >= state.nextDevour) return;
  const dx = hero.x - boss.x, dz = hero.z - boss.z, len = isqrt(dx * dx + dz * dz);
  const offset = mmToU(id === TAOTIE.cone ? TAOTIE.mouthForwardMm : id === TAOTIE.stomp ? TAOTIE.stompForwardMm : 0);
  const origin = { x: boss.x + (len ? Math.round(dx * offset / len) : 0), z: boss.z + (len ? Math.round(dz * offset / len) : offset) };
  // Lock the direction before moving the apex: a nearby hero must not turn the jaw cone backwards.
  const reach = mmToU(12000);
  const aim = id === TAOTIE.cone ? { x: origin.x + (len ? Math.round(dx * reach / len) : 0), z: origin.z + (len ? Math.round(dz * reach / len) : reach) } : hero;
  boss.telegraph = telegraph(world, telegraphDef(id), boss, origin, aim).id;
  world.boss.strikes = (world.boss.strikes ?? 0) + 1;
  boss.attackAt = world.tick + msToTicks(6000);
}

/** Emits the expanding wave on each world tick; a local pays each wave once, when its front arrives. */
export function stepTaotieWaves(world: World): void {
  for (const t of [...world.telegraphs.active]) {
    const suction = t.def === "taotie-suction", swallow = t.def === "taotie-swallow";
    if (!isTaotieWave(t.def) && !suction && !swallow) continue;
    const boss = t.source && beastAt(world, t.source);
    if (!boss || controlled(world, boss)) { cancelTelegraph(world, t.id); continue; }
    if (suction || swallow) for (const beast of world.beasts.list) {
      if (!beast.alive || beast.boss || !(swallow ? t.taotieVictims?.some(v => v.slot === beast.slot && v.serial === beast.serial) : within(beast.x, beast.z, t.from.x, t.from.z, t.reachU))) continue;
      const dx = t.from.x - beast.x, dz = t.from.z - beast.z, len = isqrt(dx * dx + dz * dz);
      const pull = swallow ? Math.ceil(len / Math.max(1, t.strikeTick - world.tick)) : Math.min(mmToU(TAOTIE.pullMm) / msToTicks(TAOTIE.pullMs), len);
      if (len > 0) { insideField(world, beast.x + Math.round(dx * pull / len), beast.z + Math.round(dz * pull / len), beast); beast.cell = -1; }
    }
    if (swallow) continue;
    const reach = suction ? t.reachU : Math.floor(t.reachU * Math.min(world.tick - t.startTick, t.strikeTick - t.startTick) / Math.max(1, t.strikeTick - t.startTick));
    emit(world, { type: "telegraph", stage: "strike", id: t.id, def: t.def, shape: "circle", source: t.source,
      x: uToM(t.from.x), z: uToM(t.from.z), toX: uToM(t.from.x), toZ: uToM(t.from.z), reachM: uToM(reach), widthM: uToM(reach * 2),
      strikeTick: world.tick, answers: ["move", "ward"] });
  }
}

export function resolveTaotie(world: World, t: ActiveTelegraph, boss: BeastState): void {
  if (controlled(world, boss)) { cancelTelegraph(world, t.id); return; }
  if (t.def === TAOTIE.devour || t.def === TAOTIE.devourTravel) {
    const locked = t.taotieMechanism, slot = locked && world.mechanisms.slots.find(s => s.index === locked.slot);
    if (!locked || !slot || slot.mech !== locked.mech || slot.level !== locked.level || slot.paid !== locked.paid || slot.breakId !== locked.breakId) {
      cancelTelegraph(world, t.id); return;
    }
    const at = slotPoint(world, slot.index);
    if (t.def === TAOTIE.devour) {
      const ward = world.wards.list.find(w => w.charges > 0 && world.tick < w.untilTick
        && within(at.x, at.z, w.originU.x, w.originU.z, w.radiusU + mmToU(TAOTIE.devourWardMarginMm)));
      // Moving the escort away, a ward, or breaking the boss protects the mechanism.
      const inRange = within(at.x, at.z, boss.x, boss.z, mmToU(TAOTIE.devourRangeMm));
      if (!inRange || ward) {
        if (inRange && ward) useWard(world, { type: "ward-use", seat: ward.seat, wardId: ward.id });
        cancelTelegraph(world, t.id); boss.attackAt = world.tick + msToTicks(TAOTIE.recoveryMs); return;
      }
      strikeTelegraph(world, t);
      const flight = telegraph(world, telegraphDef(TAOTIE.devourTravel), boss, at, boss);
      flight.taotieMechanism = locked; boss.telegraph = flight.id;
    } else {
      strikeTelegraph(world, t);
      // Removal is a loss, never a sale: no refund or stale upgrade value remains.
      slot.mech = null; slot.level = 0; slot.paid = 0; slot.paidInBreak = 0; slot.breakId = -1; slot.nextFire = 0;
      const state = world.boss.taotie;
      if (state?.serial === boss.serial) { state.meals = Math.min(TAOTIE.maxMeals, state.meals + 1); state.empoweredAt = world.tick; }
      boss.attackAt = world.tick + msToTicks(TAOTIE.recoveryMs);
    }
    return;
  }
  strikeTelegraph(world, t);
  if (t.def === "taotie-swallow") {
    for (const beast of world.beasts.list) if (beast.alive && !beast.boss && t.taotieVictims?.some(v => v.slot === beast.slot && v.serial === beast.serial))
      damageBeast(world, beast, beast.hp, "typed", { seat: -1, source: "formation", grade: null, scaled: true });
  }
  if (t.def === TAOTIE.cone) {
    const swallow = telegraph(world, telegraphDef("taotie-swallow"), boss, t.from, t.to);
    swallow.taotieVictims = world.beasts.list.filter(b => b.alive && !b.boss && inTelegraph(t, b.x, b.z)).map(b => ({slot:b.slot,serial:b.serial}));
    for (const victim of swallow.taotieVictims) {
      const beast = beastAt(world, victim);
      if (!beast) continue;
      cancelSourceTelegraphs(world, beast); beast.hardUntil = Math.max(beast.hardUntil, swallow.strikeTick);
    }
    boss.telegraph = swallow.id;
    return;
  }
  if (t.def === TAOTIE.pull) {
    for (const beast of world.beasts.list) {
      if (!beast.alive || beast.boss || !within(beast.x, beast.z, t.from.x, t.from.z, t.reachU)) continue;
      // A small environmental hit through the existing formation damage bucket; no typed posture damage.
      damageBeast(world, beast, 15, "physical", { seat: -1, source: "formation", grade: null, scaled: true });
    }
  }
  if (t.def === TAOTIE.pull) { boss.telegraph = telegraph(world, telegraphDef("taotie-suction"), boss, boss, boss).id; return; }
  const next = t.def === TAOTIE.stomp ? 1 : isTaotieWave(t.def) ? Number(t.def.slice(-1)) + 1 : 4;
  if (next <= 3) boss.telegraph = telegraph(world, telegraphDef(`taotie-wave-${next}`), boss, t.from, t.from).id;
  else boss.attackAt = world.tick + msToTicks(TAOTIE.recoveryMs);
}
