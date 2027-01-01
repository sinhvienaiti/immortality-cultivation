/**
 * The wall and the armour of the standing Heaven Bell (round 15b, owner 26/12/2026: foes are stopped outside the
 * bell and strike it instead of the hero; it breaks at its minute or when its armour is gone, whichever is first).
 * The wall is a circle round the caster wherever he stands, from LAND to BURST; other heroes, summons and shots at
 * them pass freely. Rooted bosses keep their place: they never walk and strike from afar. All in integers.
 */
import { BURST_AT, HOLD, LAND, STAND, tickOf } from "../content/data/bell-clock";
import { BOSSES } from "../content/data/boss";
import { BELL_WALL } from "../content/data/heaven-bell";
import type { BeastState, BossId, ForgeFx, PointU, World } from "../content/types";
import { pressureHeld } from "./forge-pressure";
import { insideField } from "./beasts";
import { emit } from "./events";
import { dist2, isqrt, mmToU, mulDiv, U_PER_MM, uToM } from "./fixed";
import type { ForgeCast } from "./forge";
import { separationRadiusU } from "./survival-seek";
import { speciesDef } from "./targeting";

export interface BellWall {
  readonly full: number;
  /** HP left; at 0 the ending begins and nothing more is taken. */
  armour: number;
  /** HP struck off it and not yet taken: a swarm cannot break it before its hold is over (BELL_WALL.holdTicks). */
  owed: number;
  /** Ticks cut from the minute: 0 until the armour is gone early. Every later mark comes so much sooner. */
  skip: number;
  toldAt: number;
  /** How many of its three stages of cracking are told. */
  cracks: number;
  /** Foes being carried out: from which tick, from how far. */
  out: Record<number, { readonly tick: number; readonly from: number }>;
  /** When each foe at the wall strikes next. */
  bites: Record<number, number>;
}

const FROM = tickOf(LAND), REST = tickOf(HOLD), TO = tickOf(STAND.to), BURST = tickOf(BURST_AT), MINUTE = BURST;
const RADIUS = mmToU(BELL_WALL.radiusMm), REACH = mmToU(BELL_WALL.reachMm), SLACK = mmToU(BELL_WALL.slackMm), WAIT = mmToU(BELL_WALL.waitMm);
// A foe right in the middle leaves by one of six ways (survival-seek.ts), so a crowd there is not one heap.
const WAY_X = [1000, 500, -500, -1000, -500, 500], WAY_Z = [0, 866, 866, 0, -866, -866];

export const createBellWall = (world: World): BellWall => {
  const full = mulDiv(BELL_WALL.armourHp, world.gPm, 1000);
  return { full, armour: full, owed: 0, skip: 0, toldAt: -BELL_WALL.tellTicks, cracks: 0, out: {}, bites: {} };
};

/** The seat's own bell, from its call until its gold is home. */
export function bellOf(world: World, seat: number): ForgeCast | undefined {
  return world.skills?.forge?.find(cast => cast.seat === seat && cast.bellGuard);
}
/** Its age on the clock of the rules (content/data/bell-clock.ts), the part cut from its minute counted as passed. */
export const bellAge = (cast: ForgeCast, tick: number): number => tick - cast.castTick + (cast.wall?.skip ?? 0);
export const bellStands = (cast: ForgeCast, tick: number): boolean => { const age = bellAge(cast, tick); return age >= FROM && age < BURST; };
/** Takes what is owed, as far as its age allows: while its hold lasts it loses its armour no faster than evenly over it, so however many strike it, it cracks step by step and stands `holdTicks`. */
function pay(wall: BellWall, age: number): void {
  const least = wall.full - mulDiv(wall.full, Math.min(age, BELL_WALL.holdTicks) - FROM, BELL_WALL.holdTicks - FROM), take = Math.min(wall.owed, Math.max(0, wall.armour - least));
  wall.armour -= take; wall.owed -= take;
}
/** How worn it is, ‰: the larger of the time used and of the armour lost. */
export function bellStrain(cast: ForgeCast, tick: number): number {
  const wall = cast.wall, time = mulDiv(Math.max(0, Math.min(MINUTE, tick - cast.castTick)), 1000, MINUTE);
  return wall ? Math.max(time, 1000 - mulDiv(wall.armour, 1000, wall.full)) : time;
}

const heroOf = (world: World, seat: number): PointU | undefined => world.heroes?.[world.seats.findIndex(row => row.seat === seat)];

/** A blow of `hp` meets the bell. `foe`: who struck the wall by hand; the picture and the sound are told from which side, four times a second at most. */
export function strikeBell(world: World, seat: number, hp: number, foe?: BeastState): boolean {
  const cast = bellOf(world, seat), wall = cast?.wall;
  if (!cast || !wall || !bellStands(cast, world.tick)) return false;
  if (bellAge(cast, world.tick) < TO) { wall.owed += Math.max(0, Math.trunc(hp) || 0); pay(wall, world.tick - cast.castTick); }
  if (foe && world.tick - wall.toldAt >= BELL_WALL.tellTicks) {
    wall.toldAt = world.tick;
    const hero = heroOf(world, seat) ?? cast.origin;
    emit(world, { type: "skill-fx", seat, skill: cast.skill, stage: "forge-block", x: uToM(foe.x), z: uToM(foe.z), toX: uToM(hero.x), toZ: uToM(hero.z), count: 0,
      forge: { stage: "forge-block", castId: cast.id, castTick: cast.castTick, x: Math.round(foe.x / U_PER_MM), z: Math.round(foe.z / U_PER_MM) } });
  }
  return true;
}

const said = (world: World, cast: ForgeCast, forge: ForgeFx): void => {
  const at = heroOf(world, cast.seat) ?? cast.origin, x = uToM(at.x), z = uToM(at.z);
  emit(world, { type: "skill-fx", seat: cast.seat, skill: cast.skill, stage: forge.stage, x, z, toX: x, toZ: z, count: 0, forge });
};

/** Once a tick, before its blows: it cracks as it wears; armour gone before the minute begins the approved ending, whole, from its first mark (never before the call is over). */
export function wearBell(world: World, cast: ForgeCast): void {
  const wall = cast.wall, age = world.tick - cast.castTick;
  if (!wall) return;
  if (bellStands(cast, world.tick)) {
    if (wall.owed > 0 && wall.armour > 0 && bellAge(cast, world.tick) < TO) pay(wall, age);
    const strain = bellStrain(cast, world.tick), level = BELL_WALL.cracksPm.filter(pm => strain >= pm).length;
    if (level > wall.cracks) { wall.cracks = level; said(world, cast, { stage: "forge-crack", castId: cast.id, castTick: cast.castTick, level }); }
  }
  if (wall.armour > 0 || wall.skip > 0 || age < REST || age >= TO) return;
  wall.skip = TO - age;
  said(world, cast, { stage: "forge-siege", castId: cast.id, castTick: cast.castTick, skip: wall.skip });
}

/** Half a foe's width at the wall. */
const girth = (beast: BeastState): number => beast.boss ? Math.max(separationRadiusU(beast), mmToU(Math.round(speciesDef(beast.species).placeholder.widthMm / 2))) : separationRadiusU(beast);
const rooted = (beast: BeastState): boolean => beast.boss && BOSSES[beast.species as BossId]?.bossAct?.stationary === true;

/** The standing bell that holds `hero` inside: where its middle is, and how near `beast` may come. Its caster first, so two heroes under one bell are told apart from two bells. */
export function wallBefore(world: World, beast: BeastState, hero: PointU): { readonly seat: number; readonly x: number; readonly z: number; readonly stop: number } | null {
  if (!world.survival || rooted(beast)) return null;
  let found = null;
  for (const cast of world.skills.forge ?? []) {
    if (!cast.bellGuard || !bellStands(cast, world.tick)) continue;
    const at = heroOf(world, cast.seat);
    if (!at || dist2(hero.x, hero.z, at.x, at.z) > RADIUS * RADIUS) continue;
    found = { seat: cast.seat, x: at.x, z: at.z, stop: RADIUS + girth(beast) };
    if (at.x === hero.x && at.z === hero.z) break;
  }
  return found;
}
/** What a foe must be within to strike at `hero`: `rangeU`, or the wall he stands behind. */
export function reachOf(world: World, beast: BeastState, hero: PointU, rangeU: number): number {
  const wall = wallBefore(world, beast, hero);
  return wall ? Math.max(rangeU, wall.stop + REACH) : rangeU;
}

/** Walks up to the wall, `step` u this tick. At it the foe strikes; one kept back by those before it goes round, so the crowd closes the ring instead of heaping up. */
export function walkToWall(world: World, beast: BeastState, wall: { readonly x: number; readonly z: number; readonly stop: number }, step: number, strikes: BeastState["mode"]): void {
  const dx = beast.x - wall.x, dz = beast.z - wall.z, d = isqrt(dx * dx + dz * dz) || 1, there = d <= wall.stop + REACH;
  const near = Math.min(step, Math.max(0, d - wall.stop)), round = there || d > wall.stop + WAIT ? 0 : Math.round(step / 3) * (beast.serial % 2 === 0 ? 1 : -1);
  insideField(world, beast.x - Math.round((dx * near + dz * round) / d), beast.z - Math.round((dz * near - dx * round) / d), beast);
  beast.cell = -1;
  beast.mode = there ? strikes : "walk";
  if (there) beast.speedPm = 0;
}

/** Where a charge from `from` to `to` ends: at the first wall in its way. */
export function chargeEnd(world: World, beast: BeastState, from: PointU, to: PointU): PointU {
  if (!world.survival) return to;
  const dx = to.x - from.x, dz = to.z - from.z, len = isqrt(dx * dx + dz * dz);
  let stop = len;
  for (const cast of world.skills.forge ?? []) {
    const at = cast.bellGuard && bellStands(cast, world.tick) ? heroOf(world, cast.seat) : undefined;
    if (!at || len === 0) continue;
    const r = RADIUS + girth(beast), cx = at.x - from.x, cz = at.z - from.z, along = Math.floor((cx * dx + cz * dz) / len), off2 = cx * cx + cz * cz - along * along;
    if (cx * cx + cz * cz <= r * r) stop = 0; else if (along > 0 && off2 < r * r) stop = Math.min(stop, Math.max(0, along - isqrt(r * r - off2) - 1));
  }
  return stop === len ? to : { x: from.x + Math.round(dx * stop / len), z: from.z + Math.round(dz * stop / len) };
}

/** The last word on where foes stand this tick: none living is inside a bell. Who was inside when it landed (or is suddenly deep in it) is carried out over 0.4 s, slow at both ends;
 * at the edge of the court they slide along the edge until they are out. */
export function stepBellWalls(world: World): void {
  if (!world.survival) return;
  for (const cast of world.skills.forge ?? []) {
    const wall = cast.wall, at = wall && bellStands(cast, world.tick) ? heroOf(world, cast.seat) : undefined;
    if (!wall || !at) continue;
    for (const beast of world.beasts.list) {
      if (!beast.alive || rooted(beast) || pressureHeld(world, beast)) continue;
      const r = RADIUS + girth(beast), d2 = dist2(beast.x, beast.z, at.x, at.z);
      if (d2 >= r * r) { if (wall.out[beast.serial]) delete wall.out[beast.serial]; continue; }
      const d = isqrt(d2), most = Math.ceil(r / BELL_WALL.outTicks);
      const out = wall.out[beast.serial] ?? (r - d > SLACK ? wall.out[beast.serial] = { tick: world.tick - 1, from: d } : undefined);
      let want = r;
      if (out) { const x = Math.min(1000, mulDiv(world.tick - out.tick, 1000, BELL_WALL.outTicks)); want = out.from + mulDiv(r - out.from, mulDiv(x * x, 3000 - 2 * x, 1_000_000), 1000); }
      if (want <= d) continue;
      const way = beast.serial % 6, ux = d === 0 ? WAY_X[way]! : beast.x - at.x, uz = d === 0 ? WAY_Z[way]! : beast.z - at.z, len = d === 0 ? 1000 : d, x0 = beast.x, z0 = beast.z;
      insideField(world, at.x + Math.round(ux * (want + 2) / len), at.z + Math.round(uz * (want + 2) / len), beast);
      if (dist2(beast.x, beast.z, at.x, at.z) < want * want) {
        // The edge of the court is in the way: along it, to the side that leads out sooner.
        const px = Math.round(ux * most / len), pz = Math.round(uz * most / len), a = insideField(world, x0 + px - pz, z0 + pz + px), b = insideField(world, x0 + px + pz, z0 + pz - px);
        const da = dist2(a.x, a.z, at.x, at.z), db = dist2(b.x, b.z, at.x, at.z), p = da > db || (da === db && beast.serial % 2 === 0) ? a : b;
        beast.x = p.x; beast.z = p.z;
      }
      beast.cell = -1;
    }
  }
}
