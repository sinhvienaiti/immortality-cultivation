import { canStartAttack } from "./skill-films";
import { survivalRest } from "./survival-rest";
// Source: games/dragon-hold/src/sim/boss.ts @06cd4e6 (adapted: shape only — per-general skill clock, a wind-up the general stands still for, resolve at its tick; Tru Đàn and the three-phase Thú Vương written for canon §10.4–10.5)
/**
 * Lang Đầu Đàn and Thiết Bối Lang Vương (canon §10.4, §10.5).
 *
 * Tru Đàn: ring 1.5 s (the general stands still), 3 Phong Lang at the nearest
 * ground gate; at most once every 20 s, 2 times a wave and the wave's
 * `summonMaxW100`; only when `liveRoom` fits the whole call, else the turn is
 * skipped (no queue). The
 * Vương walks in from gate A (waves.ts spawns it; this file adopts it): P1
 * Vồ Xé (6 m cone at the node, 2.0 s) and Gọi Đàn every 30 s; P2 Thiết Bối Xung (line to the heart,
 * charge T) and no Gọi Đàn; P3 Cuồng +25 %, Gọi Đàn every 18 s, Thiết Bối Xung
 * 15 s after the last one ended. Gọi Đàn (1 cluster + 2 Phong Lang = 4.31 W)
 * stops at 30 % W_Vương and needs room for the whole call. Phase change: roar
 * 2.5 s (no damage), the old Ấn is cancelled, Thế full again, its telegraphs
 * cancelled. Thiết Bối Xung answers: (a) phá thế cancels it (posture.ts);
 * (b) an intact Trận Trụ on the line stops it: stun 2 s, the pillar takes a
 * ram (`hitPillar`); (c) a `ward` ring crossing the line at the strike tick:
 * Trận Lực loses half (`wardCrosses`, D34); (d) Phong Ấn Võng's −15 Thế
 * (mechanisms.ts) helps (a). Unsolved: Trận Lực −8 %, players in the line
 * pushed 3 m (`local`). stepBoss ends with the telegraph sweep.
 * Owner: Lane 5.
 */
// WANT EVENT: boss-phase { beast, phase, roarUntilTick } (HUD and view read world.boss and the beast's "roar" mode until then).
import { resolveTaotie, stepTaotie, stepTaotieWaves } from "./taotie";
import { chargeEnd, reachOf } from "./bell-wall";
import { placeBossNearHero, stepBossBurrow } from "./boss-approach";
import { arenaBounds, clampToArena } from "./arena";
import { BEASTS } from "../content/data/beasts";
import { BOSSES } from "../content/data/boss";
import { TAOTIE } from "../content/data/taotie";
import { BOSS, SURVIVAL, matchMode } from "../content/rules";
import type { ActiveTelegraph, BeastId, BeastState, BossDef, BossId, BossState, GateId, GeneralDef, PointU, WaveGroupDef, World, WorldInit } from "../content/types";
import { clamp, mmToU, msToTicks, within } from "./fixed";
import { damageFormation, hitPillar, pillarOnSegment } from "./formation";
import { refillPosture } from "./posture";
import { beastDamage, controlled, heartEdgeToward, lineImpact, wardHalves } from "./pressure";
import { spawnGroup, liveRoom } from "./spawn";
import { nearestHero, pushBeast } from "./survival-seek";
import { survivalTelegraphDef } from "./survival-strike";
import { aimNode, chooseTarget, speciesDef, straightDistance } from "./targeting";
import { cancelSourceTelegraphs, cancelTelegraph, dueTelegraphs, findTelegraph, stepTelegraphs, strikeTelegraph, telegraph, telegraphDef } from "./telegraph";
import { releaseWord } from "./words";
import { beastAt } from "./world";

// BossState.{defeated, summonTelegraph, chargeTelegraph, waveSummonWave, waveSummonW100} live in content/types.ts.

export function createBossState(_init: WorldInit): BossState {
  return { beast: null, phase: 0, roarUntil: -1, nextSummon: -1, nextCharge: -1, summonedW100: 0, defeated: false, summonTelegraph: -1, chargeTelegraph: -1, waveSummonWave: 0, waveSummonW100: 0 };
}

const ref = (beast: BeastState) => ({ slot: beast.slot, serial: beast.serial });
const at = (beast: BeastState): PointU => ({ x: beast.x, z: beast.z });

/** S8: extend the locked ray 3 m past the hero, clipping along that ray at the arena edge. */
function survivalChargeEnd(world: World, beast: BeastState, hero: PointU): PointU {
  let dx = hero.x - beast.x;
  let dz = hero.z - beast.z;
  let distance = straightDistance(beast.x, beast.z, hero.x, hero.z);
  let reach = distance + mmToU(3000);
  if (distance === 0) {
    dz = 1;
    distance = 1;
  }
  const field = arenaBounds(world.stage);
  if (dx > 0) reach = Math.min(reach, Math.floor((mmToU(field.maxXMm) - beast.x) * distance / dx));
  if (dx < 0) reach = Math.min(reach, Math.floor((mmToU(field.minXMm) - beast.x) * distance / dx));
  if (dz > 0) reach = Math.min(reach, Math.floor((mmToU(field.maxZMm) - beast.z) * distance / dz));
  if (dz < 0) reach = Math.min(reach, Math.floor((mmToU(field.minZMm) - beast.z) * distance / dz));
  const end = { x: beast.x + Math.round(dx * reach / distance), z: beast.z + Math.round(dz * reach / distance) };
  return world.arena ? clampToArena(end.x, end.z, undefined, world.arena) : end;
}

/** The stage's Thú Vương def, or null. */
export function stageBoss(world: World): BossDef | null {
  // A boss of another kind on the field (the dev summon) is run by its own def; otherwise the stage's.
  const live = world.beasts.list.find((beast) => beast.alive && beast.boss);
  if (live !== undefined && Object.hasOwn(BOSSES, live.species)) return BOSSES[live.species as BossId];
  return world.stage.boss === null ? null : (BOSSES[world.stage.boss] ?? null);
}

/** W × 100 of one Gọi Đàn (1 Thạch Thử cluster + 2 Phong Lang = 431). */
export function callW100(def: BossDef): number {
  return def.summon.reduce((sum, group) => sum + BEASTS[group.species].w100 * group.count, 0);
}

/** Gọi Đàn's cap: 30 % of W_Vương with the seat factor (canon §10.5; 1 920 solo). */
export function summonCapW100(world: World, def: BossDef): number {
  const seatPm = world.seats.length >= 7 ? BOSS.sevenHpPm : (BOSS.seatHpPm[world.seats.length - 1] ?? BOSS.seatHpPm[0]!);
  return Math.round((((def.w100 * seatPm) / 1000) * BOSS.summonCapPct) / 100);
}

/** The phase the Vương's HP calls for: P1 while HP > 60 %, P2 while > 30 %, then P3. */
export function phaseFor(beast: BeastState, def: BossDef): number {
  for (let index = 0; index < def.phases.length; index += 1) if (beast.hp * 100 > def.phases[index]!.untilHpPct * beast.hpMax) return index + 1;
  return def.phases.length;
}

/** The ground gate nearest `point` (summons come out of it, canon §10.4). */
export function nearestGate(world: World, point: PointU): GateId {
  let best: GateId = "A";
  let bestD = -1;
  for (const gate of world.stage.field.gates) {
    if (!gate.ground) continue;
    const d = straightDistance(point.x, point.z, mmToU(gate.at.xMm), mmToU(gate.at.zMm));
    if (bestD < 0 || d < bestD) {
      best = gate.id;
      bestD = d;
    }
  }
  return best;
}

/** A summoned group leaving `gate` now. */
const group = (gate: GateId, species: BeastId, count: number, cluster: boolean): WaveGroupDef => (cluster ? { atMs: 0, gate, species, count, cluster: true } : { atMs: 0, gate, species, count });

// ── Lang Đầu Đàn: Tru Đàn ───────────────────────────────────────────────────

function waveSummonLeft(world: World, wave: number): number {
  const max = world.stage.waves[wave - 1]?.summonMaxW100 ?? 0;
  const used = world.boss.waveSummonWave === wave ? (world.boss.waveSummonW100 ?? 0) : 0;
  return max - used;
}

function howlFits(world: World, general: BeastState, def: GeneralDef): boolean {
  const callW = BEASTS[def.howl.species].w100 * def.howl.count;
  return general.howls < def.howl.perWave && liveRoom(world) >= def.howl.count && waveSummonLeft(world, general.wave) >= callW;
}

function stepGenerals(world: World): void {
  for (const general of world.beasts.list) {
    if (!general.alive || !general.general || general.telegraph >= 0 || controlled(world, general) || world.tick < general.howlReadyAt) continue;
    if (!canStartAttack(world, general)) continue;
    const def = speciesDef(general.species) as GeneralDef;
    if (general.howls >= def.howl.perWave) continue;
    general.howlReadyAt = world.tick + msToTicks(def.howl.cooldownMs);
    // No room for the whole call: the turn is skipped (no queue).
    if (!howlFits(world, general, def)) continue;
    // It stands still for the ring (stepBeasts holds a beast with a live telegraph).
    general.telegraph = telegraph(world, telegraphDef(def.howl.telegraph), ref(general), at(general), at(general)).id;
    general.mode = "hold";
  }
}

function resolveHowl(world: World, t: ActiveTelegraph, general: BeastState): void {
  if (controlled(world, general)) return cancelTelegraph(world, t.id);
  const def = speciesDef(general.species) as GeneralDef;
  strikeTelegraph(world, t);
  if (!howlFits(world, general, def)) return;
  // Summons count 50 % ĐĐ (canon §14.2): initBeast reads `summoned`.
  const spawned = spawnGroup(world, group(nearestGate(world, at(general)), def.howl.species, def.howl.count, false), { wave: general.wave, summoned: true });
  if (spawned.length === 0) return;
  general.howls += 1;
  const callW = BEASTS[def.howl.species].w100 * def.howl.count;
  if (world.boss.waveSummonWave !== general.wave) {
    world.boss.waveSummonWave = general.wave;
    world.boss.waveSummonW100 = 0;
  }
  world.boss.waveSummonW100 = (world.boss.waveSummonW100 ?? 0) + callW;
}

// ── Thiết Bối Lang Vương ────────────────────────────────────────────────────

function callFits(world: World, def: BossDef): boolean {
  // xa52: reserve a bounded call in the survival final-wave headcount; heart keeps canon W.
  if (matchMode(world.header) === "survival" && world.arena === "open" && world.boss.summonedW100 >= callW100(def) * SURVIVAL.bossSummonCalls) return false;
  const count = def.summon.reduce((sum, g) => sum + g.count, 0);
  return liveRoom(world) >= count && world.boss.summonedW100 + callW100(def) <= summonCapW100(world, def);
}

/** The Vương on the field: waves.ts walks it in from gate A when the boss phase has room (wave 0). */
function liveVuong(world: World, def: BossDef): BeastState | null {
  return world.beasts.list.find((beast) => beast.alive && beast.boss && beast.species === def.id) ?? null;
}

function startRoar(world: World, beast: BeastState, def: BossDef, phase: number): void {
  const state = world.boss;
  state.phase = phase;
  if (def.id === "taotie" && phase === 3) state.taotie = {
    serial: beast.serial, nextDevour: world.tick + msToTicks(TAOTIE.devourEveryMs), meals: 0, empoweredAt: -1,
  };
  state.roarUntil = world.tick + msToTicks(BOSS.roarMs);
  beast.mode = "roar";
  beast.modeUntil = state.roarUntil;
  beast.speedPm = 0;
  cancelSourceTelegraphs(world, beast);
  state.summonTelegraph = -1;
  state.chargeTelegraph = -1;
  if (world.souls) {
    for (const entry of world.words.live) {
      if (entry.kind === "seal" && entry.beast?.serial === beast.serial) releaseWord(world, entry.index, "phase");
    }
  } else if (beast.seal >= 0) {
    releaseWord(world, beast.seal, "phase");
    beast.seal = -1;
  }
  refillPosture(world, beast);
  beast.target = chooseTarget(world, beast);
  const row = def.phases[phase - 1]!;
  state.nextSummon = row.summonEveryMs === null ? -1 : state.roarUntil + msToTicks(row.summonEveryMs);
  // Save the single Survival call for the pack after the phase-two charge.
  if (world.stage.battle === 6 && phase === 3) state.nextSummon = state.roarUntil;
  state.nextCharge = row.chargeEveryMs === null ? -1 : state.roarUntil;
  beast.attackAt = state.roarUntil;
}

function resolveGoiDan(world: World, t: ActiveTelegraph, beast: BeastState, def: BossDef): void {
  world.boss.summonTelegraph = -1;
  strikeTelegraph(world, t);
  if (!callFits(world, def)) return;
  const gate = nearestGate(world, at(beast));
  for (const call of def.summon) {
    const spawned = spawnGroup(world, group(gate, call.species, call.count, call.cluster), { wave: 0, summoned: true });
    // ΣĐĐ excludes the Vương, so its calls pay nothing either (canon §14.2).
    for (const called of spawned) called.threatW100 = 0;
  }
  world.boss.summonedW100 += callW100(def);
}

/** Thiết Bối Xung at its strike tick: (b) pillar, (c) ward crossing, or the full hit. */
function resolveCharge(world: World, t: ActiveTelegraph, beast: BeastState, def: BossDef): void {
  const state = world.boss;
  state.chargeTelegraph = -1;
  const row = def.phases[state.phase - 1];
  state.nextCharge = row?.chargeEveryMs == null ? -1 : world.tick + msToTicks(row.chargeEveryMs);
  if (matchMode(world.header) === "survival") {
    // Only local tests the hero and spends a ward charge for this strike.
    strikeTelegraph(world, t);
    const field = arenaBounds(world.stage);
    const end = chargeEnd(world, beast, t.from, t.to);
    beast.x = clamp(end.x, mmToU(field.minXMm), mmToU(field.maxXMm));
    beast.z = clamp(end.z, mmToU(field.minZMm), mmToU(field.maxZMm));
    if (world.arena) clampToArena(beast.x, beast.z, beast, world.arena);
    beast.cell = -1;
    return;
  }
  const strike = telegraphDef(t.def).strike;
  const pillar = pillarOnSegment(world, t.from, t.to);
  if (pillar !== null && !pillar.cracked) {
    const impact = lineImpact(t.from, t.to, pillar.at, pillar.radiusU);
    strikeTelegraph(world, t, impact);
    hitPillar(world, pillar);
    beast.x = impact.x;
    beast.z = impact.z;
    if (world.arena) clampToArena(beast.x, beast.z, beast, world.arena);
    beast.cell = -1;
    // Stunned 2 s: not a break (canon §10.5 (b)).
    beast.hardUntil = Math.max(beast.hardUntil, world.tick + msToTicks(BOSS.pillarStunMs));
    beast.mode = "stunned";
    return;
  }
  strikeTelegraph(world, t);
  let amount = beastDamage(world, Math.round((world.formation.heartMax * strike.formationPm) / 1000));
  if (wardHalves(world, t.from, t.to)) amount = Math.round(amount / 2);
  if (amount > 0) damageFormation(world, amount, "thiet-boi-xung");
  beast.x = t.to.x;
  beast.z = t.to.z;
  if (world.arena) clampToArena(beast.x, beast.z, beast, world.arena);
  beast.cell = -1;
}

function stepVuong(world: World): void {
  const def = stageBoss(world);
  const act = def?.bossAct;
  const state = world.boss;
  if (def === null || act === undefined || state.defeated) return;
  const tick = world.tick;
  if (state.phase === 0) {
    // Not on the field yet (the live cap may hold it at gate A for a while).
    const vuong = liveVuong(world, def);
    if (vuong === null) return;
    state.beast = ref(vuong);
    state.phase = 1;
    state.nextSummon = world.stage.battle === 6 ? -1 : tick + msToTicks(def.phases[0]!.summonEveryMs ?? 0);
    // A stationary summoned boss rises out of its pit first (owner 26/11): no strike in its first 3 s.
    vuong.attackAt = def.bossAct?.stationary === true ? tick + msToTicks(3000) : tick;
    // Owner 29/11 ("đẩy boss ra xa"): it rises off to the side of the hero, toward the field's centre line, so its orb
    // crosses open ground in frame (one integer step on entry; it never moves after).
    const side = def.bossAct?.stationary === true ? def.bossAct.sideMm ?? 0 : 0;
    const near = side > 0 ? world.heroes?.[nearestHero(world, vuong)] : undefined;
    if (near) {
      const field = arenaBounds(world.stage);
      vuong.x = clamp(near.x + (near.x < 0 ? mmToU(side) : -mmToU(side)), mmToU(field.minXMm), mmToU(field.maxXMm));
      if (world.arena) clampToArena(vuong.x, vuong.z, vuong, world.arena);
    }
    if (world.survival && act.burrow) placeBossNearHero(world, vuong, act.burrow.distanceMm);
    vuong.target = chooseTarget(world, vuong);
    return;
  }
  const beast = state.beast === null ? null : beastAt(world, state.beast);
  if (beast === null) {
    state.defeated = true;
    return;
  }
  if (stepBossBurrow(world, beast, act)) return;
  if (beast.mode === "roar") {
    if (tick < state.roarUntil) return;
    beast.mode = "walk";
    beast.modeUntil = -1;
  }
  const want = phaseFor(beast, def);
  if (want > state.phase) return startRoar(world, beast, def, def.id === "taotie" ? want : state.phase + 1);
  if (!canStartAttack(world, beast)) return;
  if (def.id === "taotie") { stepTaotie(world, beast); return; }
  const row = def.phases[state.phase - 1]!;
  if ((state.summonTelegraph ?? -1) >= 0 && findTelegraph(world, state.summonTelegraph ?? -1) === null) state.summonTelegraph = -1;
  if ((state.chargeTelegraph ?? -1) >= 0 && findTelegraph(world, state.chargeTelegraph ?? -1) === null) {
    // Cancelled (phá thế): the next one counts from now (canon §10.5 "tính từ lúc cú trước xong").
    state.chargeTelegraph = -1;
    state.nextCharge = row.chargeEveryMs === null ? -1 : tick + msToTicks(row.chargeEveryMs);
  }
  if (controlled(world, beast)) return;
  if (matchMode(world.header) === "survival" && beast.telegraph >= 0) return;
  if (row.summonEveryMs !== null && state.nextSummon >= 0 && (state.summonTelegraph ?? -1) < 0 && tick >= state.nextSummon) {
    state.nextSummon = tick + msToTicks(row.summonEveryMs);
    // Not enough room or over 30 % W_Vương: the turn is skipped (no queue).
    if (callFits(world, def)) {
      state.summonTelegraph = telegraph(world, telegraphDef(act.summonCall), ref(beast), at(beast), at(beast)).id;
      if (matchMode(world.header) === "survival") beast.telegraph = state.summonTelegraph;
    }
  }
  if (beast.telegraph >= 0) return;
  if (matchMode(world.header) === "survival") {
    const hero = world.heroes?.[nearestHero(world, beast, true)];
    if (!hero) return;
    const voXe = survivalTelegraphDef(act.voXe);
    if (row.attacks.includes(act.voXe) && tick >= beast.attackAt) {
      const bite = within(beast.x, beast.z, hero.x, hero.z, reachOf(world, beast, hero, mmToU(voXe.sizeMm.reach)));
      const spit = act.spit;
      const strikes = state.strikes ?? 0;
      // Owner 28/11 (Tương Liễu): every `every`-th strike, or past the bite's reach, a head spits an orb at the hero.
      const spitNow = spit !== undefined && within(beast.x, beast.z, hero.x, hero.z, mmToU(spit.reachMm))
        && (!bite || strikes % spit.every === spit.every - 1);
      if (bite || spitNow) {
        // The spit's circle is locked where the hero stands now; the bite's cone is aimed at the hero.
        beast.telegraph = spitNow
          ? telegraph(world, survivalTelegraphDef(spit.telegraph), ref(beast), { x: hero.x, z: hero.z }, { x: hero.x, z: hero.z }).id
          : telegraph(world, voXe, ref(beast), at(beast), hero).id;
        beast.attackAt = tick + msToTicks(act.voXeEveryMs);
        if (spit !== undefined) state.strikes = strikes + 1;
        return;
      }
    }
    if (row.chargeEveryMs !== null && state.nextCharge >= 0 && tick >= state.nextCharge && within(beast.x, beast.z, hero.x, hero.z, mmToU(14_000))) {
      const end = survivalChargeEnd(world, beast, hero);
      const line = telegraph(world, survivalTelegraphDef(act.charge), ref(beast), at(beast), end);
      beast.telegraph = line.id;
      state.chargeTelegraph = line.id;
      beast.mode = "ram";
    }
    return;
  }
  if (row.attacks.includes(act.voXe) && tick >= beast.attackAt) {
    const node = aimNode(world);
    const point = node === null ? { x: 0, z: 0 } : node.at;
    if (within(beast.x, beast.z, point.x, point.z, mmToU(telegraphDef(act.voXe).sizeMm.reach))) {
      beast.telegraph = telegraph(world, telegraphDef(act.voXe), ref(beast), at(beast), point).id;
      beast.attackAt = tick + msToTicks(act.voXeEveryMs);
      return;
    }
  }
  if (row.chargeEveryMs !== null && tick >= state.nextCharge && state.nextCharge >= 0 && beast.mode === "hold") {
    const line = telegraph(world, telegraphDef(act.charge), ref(beast), at(beast), heartEdgeToward(at(beast)));
    beast.telegraph = line.id;
    state.chargeTelegraph = line.id;
    beast.mode = "ram";
  }
}

function resolveDue(world: World): void {
  const def = stageBoss(world);
  for (const t of dueTelegraphs(world)) {
    if (t.source === null) continue;
    const beast = beastAt(world, t.source);
    if (beast === null) continue;
    if (beast.general) {
      if (t.def === (speciesDef(beast.species) as GeneralDef).howl.telegraph) resolveHowl(world, t, beast);
      continue;
    }
    if (!beast.boss || def === null || def.bossAct === undefined) continue;
    if (def.id === "taotie") { resolveTaotie(world, t, beast); continue; }
    if (t.def === def.bossAct.summonCall) resolveGoiDan(world, t, beast, def);
    else if (t.def === def.bossAct.charge) resolveCharge(world, t, beast, def);
    // Vồ Xé and a spit strike players only: the sweep below strikes them.
    else if (t.def === def.bossAct.spit?.telegraph || (def.id === "tuong-lieu" && t.def === def.bossAct.voXe)) blastBeasts(world, t, t.def === def.bossAct.voXe);
  }
}

/** Xiangliu v7 (blind judges: "the minions inside the wide blast do not react"): the orb's blast and the bite throw the
 * beasts inside the hit 3.5 m outward (no damage; the boss never hurts its own pack). */
function blastBeasts(world: World, t: ActiveTelegraph, bite: boolean): void {
  if (t.cancelled) return;
  const r = bite ? mmToU(6000) : t.reachU + mmToU(1500);
  for (const beast of world.beasts.list) {
    if (beast.alive && !beast.boss && within(beast.x, beast.z, t.to.x, t.to.z, r)) pushBeast(world, beast, t.to, mmToU(3500));
  }
}

/** Generals' Tru Đàn, the Vương's phases and mechanics, then the telegraph sweep. */
export function stepBoss(world: World): void {
  if (survivalRest(world)) return;
  if (world.phase === "victory" || world.phase === "defeat") return;
  stepTaotieWaves(world);
  resolveDue(world);
  stepGenerals(world);
  stepVuong(world);
  stepTelegraphs(world);
}
