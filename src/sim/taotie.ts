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
  const hero = world.heroes?.[nearestHero(world, boss, true)];
  if (!hero) return;
  const id = TAOTIE.sequence[(world.boss.strikes ?? 0) % 3]!;
  // Leave room for the whole sequence (including waves/swallow) before the next scheduled meal.
  const lengthMs = id === TAOTIE.stomp ? TAOTIE.stompChargeMs + TAOTIE.flightMs + 2 * TAOTIE.lobStaggerMs + TAOTIE.waveMs : id === TAOTIE.cone ? TAOTIE.beamChargeMs + TAOTIE.beamFlightMs + TAOTIE.swallowMs : TAOTIE.pullChargeMs + TAOTIE.pullMs;
  if (world.boss.phase === 3 && state?.serial === boss.serial && world.tick + msToTicks(lengthMs) >= state.nextDevour) return;
  const dx = hero.x - boss.x, dz = hero.z - boss.z, len = isqrt(dx * dx + dz * dz);
  const offset = Math.min(mmToU(TAOTIE.mouthForwardMm), Math.max(0, len - mmToU(1000)));
  const origin = { x: boss.x + (len ? Math.round(dx * offset / len) : 0), z: boss.z + (len ? Math.round(dz * offset / len) : offset) };
  // Lock a hero-area snapshot; only the beam starts at the jaw. Extend beyond the hero for a clean line hit.
  const aim = { x: hero.x + (len ? Math.round(dx * mmToU(2000) / len) : 0), z: hero.z + (len ? Math.round(dz * mmToU(2000) / len) : mmToU(2000)) };
  boss.telegraph = telegraph(world, telegraphDef(id), boss, id === TAOTIE.cone ? origin : hero, id === TAOTIE.cone ? aim : hero).id;
  world.boss.strikes = (world.boss.strikes ?? 0) + 1;
  boss.attackAt = world.tick + msToTicks(6000);
}

/** Fixed-tick displacement and expanding fronts. Each wave pays each beast once by serial. */
export function stepTaotieWaves(world: World): void {
  for (const t of [...world.telegraphs.active]) {
    const suction = t.def === "taotie-suction", beam = t.def === "taotie-beam-pull", wave = isTaotieWave(t.def);
    if (!wave && !suction && !beam) continue;
    const boss = t.source && beastAt(world, t.source);
    if (!boss || controlled(world, boss)) { cancelTelegraph(world, t.id); continue; }
    const reach = wave ? Math.floor(t.reachU * Math.min(world.tick - t.startTick, t.strikeTick - t.startTick) / Math.max(1, t.strikeTick - t.startTick)) : t.reachU;
    for (const beast of world.beasts.list) {
      if (!beast.alive || beast.boss) continue;
      if (wave) {
        if (!within(beast.x, beast.z, t.from.x, t.from.z, reach) || t.taotieVictims?.some(v => v.slot === beast.slot && v.serial === beast.serial)) continue;
        t.taotieVictims = [...(t.taotieVictims ?? []), { slot: beast.slot, serial: beast.serial }];
        damageBeast(world, beast, 20, "physical", { seat: -1, source: "formation", grade: null, scaled: true });
      } else {
        if (beam ? !t.taotieVictims?.some(v => v.slot === beast.slot && v.serial === beast.serial) : !inTelegraph(t, beast.x, beast.z)) continue;
        const dx = t.from.x - beast.x, dz = t.from.z - beast.z, len = isqrt(dx * dx + dz * dz);
        const pull = Math.min(mmToU(TAOTIE.pullMm) / msToTicks(TAOTIE.pullMs), len);
        if (len > 0) { insideField(world, beast.x + Math.round(dx * pull / len), beast.z + Math.round(dz * pull / len), beast); beast.cell = -1; }
      }
    }
    emit(world, { type: "telegraph", stage: "strike", id: t.id, def: suction ? "taotie-pull-tick" : t.def, shape: beam ? "line" : "circle", source: t.source,
      x: uToM(t.from.x), z: uToM(t.from.z), toX: uToM(t.to.x), toZ: uToM(t.to.z), reachM: uToM(reach), widthM: beam ? uToM(t.widthU) : uToM(reach * 2),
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
      if (world.shop.stalls) { delete slot.rank; delete slot.owner; }
      slot.mech = null; slot.level = 0; slot.paid = 0; slot.paidInBreak = 0; slot.breakId = -1; slot.nextFire = 0;
      const state = world.boss.taotie;
      if (state?.serial === boss.serial) { state.meals = Math.min(TAOTIE.maxMeals, state.meals + 1); state.empoweredAt = world.tick; }
      boss.attackAt = world.tick + msToTicks(TAOTIE.recoveryMs);
    }
    return;
  }
  strikeTelegraph(world, t);
  if (t.def === TAOTIE.pull) {
    boss.telegraph = telegraph(world, telegraphDef("taotie-suction"), boss, t.from, t.from).id;
    return;
  }
  if (t.def === TAOTIE.cone) {
    boss.telegraph = telegraph(world, telegraphDef("taotie-beam-travel"), boss, t.from, t.to).id;
    return;
  }
  if (t.def === TAOTIE.stomp) {
    for (let n = 0; n < 3; n++) {
      const offset = TAOTIE.lobOffsetsMm[n]!;
      const at = { x: t.from.x + mmToU(offset[0]), z: t.from.z + mmToU(offset[1]) };
      boss.telegraph = telegraph(world, telegraphDef(`taotie-lob-${n + 1}`), boss, boss, at).id;
    }
    return;
  }
  if (t.def.startsWith("taotie-lob-")) {
    if (t.def === "taotie-lob-3") {
      // The third cauldron closes the triangle: a moment later all three toll and the ground between them goes up.
      const [dx, dz] = TAOTIE.lobOffsetsMm[2], mid = { x: t.to.x - mmToU(dx), z: t.to.z - mmToU(dz) };
      telegraph(world, telegraphDef(TAOTIE.toll), boss, mid, mid);
    }
    boss.telegraph = telegraph(world, telegraphDef(`taotie-wave-${t.def.slice(-1)}`), boss, t.to, t.to).id;
    return;
  }
  if (t.def === "taotie-suction" || t.def === "taotie-beam-travel") {
    const victims = world.beasts.list.filter(b => b.alive && !b.boss && inTelegraph(t, b.x, b.z));
    for (const beast of victims) damageBeast(world, beast, t.def === "taotie-suction" ? 15 : 60, "physical", { seat: -1, source: "formation", grade: null, scaled: true });
    if (t.def === "taotie-beam-travel") {
      const pull = telegraph(world, telegraphDef("taotie-beam-pull"), boss, t.from, t.to);
      pull.taotieVictims = victims.filter(b => b.alive).map(b => ({ slot: b.slot, serial: b.serial }));
      for (const beast of victims) if (beast.alive) { cancelSourceTelegraphs(world, beast); beast.hardUntil = Math.max(beast.hardUntil, pull.strikeTick); }
      boss.telegraph = pull.id;
      return;
    }
  }
  boss.attackAt = world.tick + msToTicks(TAOTIE.recoveryMs);
}
