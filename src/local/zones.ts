/**
 * Strikes on this player (canon §9.1, D34): the world only says where a
 * telegraphed attack struck (`telegraph strike`); this layer checks whether
 * the player stood inside the shape at the strike tick (its position before
 * this tick's move, i.e. where it was during that world tick) and pays the
 * Sinh lực part (× g(K) × preset) from the shield first. Standing in its own
 * `ward` with a charge left blocks the hit and sends `ward-use` (if the world
 * spent the last charge in that same tick, both are blocked: one block of
 * drift, accepted by canon §9.1). Kết Giới: −10 % damage inside; leaving
 * keeps it 1.5 s, then it fades over 3 s; re-entering joins after 1 s; no
 * stacking. Knock-back (Thiết Bối Xung 3 m) unless Lưu Quang Bộ's 0.3 s.
 * Shapes are tested in millimetres so every product stays exact.
 * Owner: Lane 2.
 */
import { bellGuards } from "../sim/wards";
import { BELL_WALL } from "../content/data/heaven-bell";
import { KING_HUNT } from "../content/data/hunt";
import { TAOTIE } from "../content/data/taotie";
import { consumeCardShield } from "./cards";
import { TELEGRAPHS } from "../content/data/telegraphs";
import { FORMATION, PRESETS } from "../content/rules";
import type { EventOf, LocalState, SimEvent, World } from "../content/types";
import { clamp, isqrt, mmToU, msToTicks, mulDiv, mulDivSym, unitPm, within } from "../sim/fixed";
import { realmInvulnerable, survivalDamageTaken, survivalTelegraphDef } from "../sim/survival-strike";
import { localEmit } from "./events";
import { moveBody } from "./player";

const BARRIER_U = mmToU(FORMATION.barrierRadiusMm);
const FULL_PM = FORMATION.barrierPlayerReductionPct * 10;
const GRACE = msToTicks(FORMATION.barrierGraceMs);
const FADE = msToTicks(FORMATION.barrierFadeMs);
const JOIN = msToTicks(FORMATION.barrierJoinMs);

/** Damage taken off by the Kết Giới at `tick`, ‰ (100 = −10 %). */
export function barrierReductionPm(local: LocalState, tick: number = local.tick): number {
  const buff = local.barrier;
  if (buff.inside && tick >= buff.joinAt) return FULL_PM;
  if (tick < buff.graceUntil) return FULL_PM;
  if (tick < buff.fadeUntil) return mulDiv(FULL_PM, buff.fadeUntil - tick, FADE);
  return 0;
}

/** After the move: entering or leaving the Kết Giới (r 9 m) updates the buff. */
export function stepZones(local: LocalState, _world: World): void {
  const tick = local.tick;
  const inside = within(local.x, local.z, 0, 0, BARRIER_U);
  const buff = local.barrier;
  if (inside && !buff.inside) {
    // Still at full strength (grace): it carries on; otherwise it joins after 1 s.
    buff.joinAt = barrierReductionPm(local, tick) >= FULL_PM ? tick : tick + JOIN;
    buff.inside = true;
  } else if (!inside && buff.inside) {
    buff.inside = false;
    if (tick >= buff.joinAt) {
      buff.graceUntil = tick + GRACE;
      buff.fadeUntil = buff.graceUntil + FADE;
    }
  }
}

const mm = (m: number): number => Math.round(m * 1000);

/** The player's point (mm) inside a telegraph's shape (types.ts SimEvent telegraph). */
export function insideShape(event: EventOf<"telegraph">, pxMm: number, pzMm: number): boolean {
  const reach = mm(event.reachM);
  const half = mm(event.widthM) / 2;
  const tx = mm(event.toX);
  const tz = mm(event.toZ);
  switch (event.shape) {
    case "circle":
      return (pxMm - tx) * (pxMm - tx) + (pzMm - tz) * (pzMm - tz) <= reach * reach;
    case "cell":
      return Math.abs(pxMm - tx) * 2 <= reach && Math.abs(pzMm - tz) * 2 <= reach;
    case "line":
    case "cone": {
      const ox = mm(event.x);
      const oz = mm(event.z);
      const dx = tx - ox;
      const dz = tz - oz;
      const length = isqrt(dx * dx + dz * dz);
      if (length === 0) return false;
      const vx = pxMm - ox;
      const vz = pzMm - oz;
      const along = vx * dx + vz * dz; // |v| |d| cos
      const across = Math.abs(vx * dz - vz * dx); // |v| |d| sin
      // 0 ≤ along / |d| ≤ reach; products stay under 2^53 for fields of ±150 m.
      if (along < 0 || along > reach * length) return false;
      // line: across / |d| ≤ half; cone: across / along ≤ half / reach.
      return event.shape === "line" ? across <= half * length : across * reach <= along * half;
    }
  }
}

const away = { x: 0, z: 0 };

/** Both survival bites and telegraphs pay shields first; only heart uses Kết Giới reduction. */
export function damagePlayer(local: LocalState, base: number, world?: World, strikeTick?: number, wardHalves = false, attack?: string): void {
  if (local.down) return;
  if (world && realmInvulnerable(world, local.seat, strikeTick ?? world.tick)) return;
  if (local.survival && world) {
    base = survivalDamageTaken(world, local.seat, base, strikeTick, wardHalves);
  }
  const amount = mulDiv(base, 1000 - (local.survival ? 0 : barrierReductionPm(local)), 1000);
  const absorbed = clamp(amount, 0, local.shield);
  consumeCardShield(local, absorbed);
  local.shield -= absorbed;
  const before = local.hp;
  local.hp = clamp(local.hp - (amount - absorbed), 0, local.hpMax);
  localEmit(local, { type: "player-hit", seat: local.seat, amount: before - local.hp, blocked: amount > 0 && amount === absorbed, ...(attack && world?.header?.activity?.id === "king-hunt" ? { attack } : {}), x: local.x / 60_000, z: local.z / 60_000 });
}

/** Knock-back away from the shape (a line pushes sideways, the rest away from the centre or apex). */
function knock(local: LocalState, world: World, event: EventOf<"telegraph">, distanceMm: number): void {
  const px = Math.round(local.x / 60);
  const pz = Math.round(local.z / 60);
  if (event.shape === "line") {
    const dx = mm(event.toX) - mm(event.x);
    const dz = mm(event.toZ) - mm(event.z);
    const side = (px - mm(event.x)) * dz - (pz - mm(event.z)) * dx >= 0 ? 1 : -1;
    unitPm(dz * side, -dx * side, away);
  } else {
    const cx = event.shape === "cone" ? mm(event.x) : mm(event.toX);
    const cz = event.shape === "cone" ? mm(event.z) : mm(event.toZ);
    unitPm(px - cx, pz - cz, away);
    if (away.x === 0 && away.z === 0) away.z = 1000;
  }
  const push = mmToU(distanceMm);
  moveBody(local, world.stage, mulDivSym(away.x, push, 1000), mulDivSym(away.z, push, 1000), world.heroes !== undefined);
}

/** The point of his bell nearest to where a blow comes from, or himself when it is struck from within (mm). */
function wallPoint(event: EventOf<"telegraph">, px: number, pz: number): { readonly x: number; readonly z: number } {
  const dx = mm(event.x) - px, dz = mm(event.z) - pz, d = isqrt(dx * dx + dz * dz), r = BELL_WALL.radiusMm;
  return d <= r ? { x: px, z: pz } : { x: px + Math.round(dx * r / d), z: pz + Math.round(dz * r / d) };
}

/** Pays the strikes of the world's last tick on this player (before this tick's move). */
export function strikePlayer(local: LocalState, world: World, events: readonly SimEvent[]): void {
  if (local.down) return;
  const px = Math.round(local.x / 60);
  const pz = Math.round(local.z / 60);
  // Charges this layer spent this tick, and wards whose last charge the world spent in the same tick.
  const spent = new Map<number, number>();
  const worldBlocks = new Set<number>();
  for (const event of events) if (event.type === "ward" && event.stage === "block") worldBlocks.add(event.wardId);
  for (const event of events) {
    if (event.type === "telegraph" && event.stage === "strike" && (event.def === "taotie-pull-tick" || event.def === "taotie-beam-pull")) {
      if (event.tick <= (local.lastTaotiePullTick ?? -1)) continue;
      local.lastTaotiePullTick = event.tick;
      const beam = event.def === "taotie-beam-pull", hit = local.taotieBeamHit;
      const eligible = beam ? hit && event.tick <= hit.untilTick && hit.source?.slot === event.source?.slot && hit.source?.serial === event.source?.serial : insideShape(event, px, pz);
      if (realmInvulnerable(world, local.seat, event.strikeTick) || local.tick < local.dashUntil || !eligible) continue;
      const dx = mmToU(mm(event.x)) - local.x, dz = mmToU(mm(event.z)) - local.z, length = isqrt(dx * dx + dz * dz);
      if (length > 0) { const pull = Math.min(mmToU(TAOTIE.pullMm) / msToTicks(TAOTIE.pullMs), length); moveBody(local, world.stage, Math.round(dx * pull / length), Math.round(dz * pull / length), world.heroes !== undefined); }
      continue;
    }
    if (event.type !== "telegraph" || event.stage !== "strike") continue;
    if (event.def.startsWith("taotie-")) {
      const hit = survivalTelegraphDef(event.def)?.strike;
      if (!hit || (hit.playerHp <= 0 && (hit.hpMaxPm ?? 0) <= 0 && hit.knockMm <= 0)) continue;
      // Remote phases may land out of ID order; never advance the other beasts' strike cursor.
      if (local.taotieStrikeHits?.includes(event.id) || !insideShape(event, px, pz)) continue;
      local.taotieStrikeHits = [...(local.taotieStrikeHits ?? []).slice(-11), event.id];
    } else {
      if (event.id <= local.lastStrikeSeen) continue;
      local.lastStrikeSeen = event.id;
    }
    if (realmInvulnerable(world, local.seat, event.strikeTick)) continue;
    const def = local.survival ? survivalTelegraphDef(event.def) : TELEGRAPHS[event.def];
    // Under the bell a bite from the wall need only reach the wall.
    const bell = bellGuards(world, local.seat, event.strikeTick), near = bell && event.shape === "cone" ? wallPoint(event, px, pz) : { x: px, z: pz };
    if (!def || !insideShape(event, near.x, near.z)) continue;
    const strike = def.strike;
    if (strike.playerHp <= 0 && (strike.hpMaxPm ?? 0) <= 0 && strike.knockMm <= 0) continue;
    // Own ward with a charge (canon §9.1: the player stands inside its ring at the strike tick).
    let blockedBy = -1;
    let halved = false;
    for (const ward of bell ? [] : world.wards.list) {
      if (ward.seat !== local.seat || ward.untilTick < event.strikeTick) continue;
      if (!within(local.x, local.z, ward.originU.x, ward.originU.z, ward.radiusU)) continue;
      const used = spent.get(ward.id) ?? 0;
      if (ward.charges - used > 0 || (ward.charges === 0 && used === 0 && worldBlocks.has(ward.id))) {
        blockedBy = ward.id;
        halved = strike.wardHalves === true;
        spent.set(ward.id, used + 1);
        break;
      }
    }
    if (blockedBy >= 0) {
      local.outbox.push({ type: "ward-use", seat: local.seat, wardId: blockedBy });
      if (!halved) {
        localEmit(local, { type: "player-hit", seat: local.seat, amount: 0, blocked: true, x: local.x / 60_000, z: local.z / 60_000 });
        continue;
      }
    }
    let base = strike.hpMaxPm !== undefined ? mulDiv(local.hpMax, strike.hpMaxPm, 1000)
      : mulDiv(mulDiv(strike.playerHp, world.gPm, 1000), PRESETS[world.preset].damagePm, 1000);
    const taotie = event.def.startsWith("taotie-") ? world.boss?.taotie : undefined;
    if (event.def.startsWith("taotie-") && taotie && event.source?.serial === taotie.serial)
      base = mulDiv(base, 1000 + taotie.meals * TAOTIE.damagePerMealPm, 1000);
    const hunt = world.header?.activity;
    if (hunt?.id === "king-hunt" && event.source) {
      const caster = world.beasts.list[event.source.slot];
      const leg = KING_HUNT.legs[hunt.leg];
      if (caster?.serial === event.source.serial && caster.species === leg.boss) base = mulDiv(base, leg.damagePm, 1000);
    }
    if (halved && !world.talismans) base = mulDiv(base, 1, 2);
    // The bell takes all of it on its armour: no ward charge is spent, he loses nothing and is not thrown.
    if (bell) {
      const hp = local.survival ? survivalDamageTaken(world, local.seat, base, event.strikeTick) : base;
      if (hp > 0) local.outbox.push({ type: "bell-hit", seat: local.seat, hp });
      localEmit(local, { type: "player-hit", seat: local.seat, amount: 0, blocked: true, x: local.x / 60_000, z: local.z / 60_000 });
      continue;
    }
    if (hunt?.id === "king-hunt") {
      damagePlayer(local, base, world, event.strikeTick, halved && !!world.talismans, event.def);
    } else {
      // Keep the ordinary strike call intact for the xa45 and xa84 damage observers.
      damagePlayer(local, base, world, event.strikeTick, halved && !!world.talismans);
    }
    if (event.def === "taotie-beam-travel") local.taotieBeamHit = { source: event.source, untilTick: event.tick + msToTicks(TAOTIE.swallowMs) };
    if (strike.knockMm > 0 && local.tick >= local.dashUntil) knock(local, world, event, strike.knockMm);

  }
}
