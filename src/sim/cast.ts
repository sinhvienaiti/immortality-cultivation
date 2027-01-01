/**
 * The Cast transaction (canon §6.1, D08, D42): one finished word = exactly one
 * Cast{seat, slot, actionId, wordId, tick, channel, quality, origin}; a
 * duplicate actionId is dropped. No valid target: `held` 3 s at no cooldown,
 * then `fizzled` (the slot takes its next word at once). Only `resolved`
 * Casts give Chân Nguyên, Dưỡng and practice points (addChanNguyen).
 *
 * Lane 4's `resolveCast` finds the target and schedules the hits; it must not
 * change the world when it answers false (a held Cast asks again every tick
 * until it resolves or fizzles). On `resolved` this file stamps the seat's
 * `lastResolvedTick` (Dưỡng window, canon §8.2), calls `addChanNguyen` for
 * every resolved word (canon §6.6: the ultimate's own word too, after it spent
 * the bar), and an Ấn takes Thế −35 / √seats from its beast (canon §10.7).
 * Events are pushed with the world tick, as sim/events.ts emit does.
 * Owner: Lane 3.
 */
import { resolveForge } from "./forge";
import { BUDDHA_PALM } from "../content/data/buddha-palm";
import { SOULS, soulCost } from "../content/data/souls";
import { skillIn, PRIORITY_SLOTS } from "../content/data/skill-registry";
import { CAST, POSTURE, SIM, TALISMAN_RULES, quantizeOrigin } from "../content/rules";
import type { Cast, CastsState, SimCommand, SimEvent, World, WorldInit } from "../content/types";
import { cardParam } from "./card-effects";
import { msToTicks } from "./fixed";
import { clearPattern, settlePattern, storeSigil } from "./cultivation";
import { addChanNguyen } from "./chan-nguyen";
import { addPity } from "./talismans";
import type { EventBody } from "./events";
import { releaseOtherEnergy } from "./energy";
import { postureHit } from "./posture";
import { castRefusal, castSkillId } from "./cast-skill";
import { resolveCast } from "./skills";
import { isBanQuyetLive, liveBeast, onCastSettled, slotEntry } from "./words";

const HELD_TICKS = Math.round((CAST.heldMs * SIM.tickHz) / 1000);

function out(world: World, body: EventBody): void {
  world.events.push({ ...body, tick: world.tick } as SimEvent);
}

/** floor(√n) for a non-negative integer (Newton, integers only). */
function isqrtInt(n: number): number {
  if (n < 2) return n;
  let x = n;
  let y = Math.floor((x + 1) / 2);
  while (y < x) {
    x = y;
    y = Math.floor((x + Math.floor(n / x)) / 2);
  }
  return x;
}

/** Thế an Ấn takes: 35 solo, 35 / √seats in a team (canon §10.7), rounded half up. */
export function sealPosture(seats: number): number {
  const rootX1000 = isqrtInt(Math.max(1, seats) * 1_000_000);
  return Math.floor((2 * POSTURE.seal * 1000 + rootX1000) / (2 * rootX1000));
}

export function createCastsState(init: WorldInit): CastsState {
  const seats = Math.max(1, init.seats);
  return {
    prepared: new Array<Cast | null>(seats).fill(null),
    held: [],
    nextAction: new Array<number>(seats).fill(0),
    resolved: 0,
    fizzled: 0,
    lastAction: new Array<number>(seats).fill(-1),
    duplicates: 0,
  };
}

/** seat × 2^20 + n (rules.ts CAST.actionSeatStride). */
export function nextActionId(world: World, seat: number): number {
  const casts = world.casts;
  const n = casts.nextAction[seat] ?? 0;
  casts.nextAction[seat] = n + 1;
  return seat * CAST.actionSeatStride + n;
}

function castEvent(world: World, cast: Cast): void {
  const skill = castSkillId(world, cast);
  out(world, { type: "cast", state: cast.state, seat: cast.seat, slot: cast.slot, ...(skill !== undefined ? { skill } : {}), actionId: cast.actionId, wordId: cast.wordId, origin: cast.origin });
}

/** Asks Lane 4 for a target; on success books the Cast as resolved. */
function tryResolve(world: World, cast: Cast): boolean {
  if (!resolveCast(world, cast)) return false;
  cast.state = "resolved";
  world.casts.resolved += 1;
  world.stats.castsResolved += 1;
  const seat = world.seats[cast.seat];
  if (seat !== undefined) seat.lastResolvedTick = world.tick;
  if (!world.souls) addChanNguyen(world, cast.seat, cast.quality, cast.slot === "seal");
  if (cast.quality === "flash" || cast.quality === "perfect") addPity(world, TALISMAN_RULES.pity.cleanWordHalfPoints);
  if (cast.slot === "seal" && cast.target !== null) {
    const beast = liveBeast(world, cast.target);
    if (beast !== null) postureHit(world, beast, sealPosture(world.seats.length), "seal");
  }
  castEvent(world, cast);
  onCastSettled(world, cast, "resolved");
  settlePattern(world, cast);
  return true;
}

/** Last correct letter: Lane 4's resolveCast looks for a target; none → held. */
export function emitCast(world: World, cast: Cast): void {
  if (world.talismans && typeof cast.slot === "number" && (cast.slot === 5 || !world.talismans.slotState[cast.seat]?.[cast.slot]?.unlocked)) return;
  const casts = world.casts;
  const n = cast.actionId - cast.seat * CAST.actionSeatStride;
  const last = casts.lastAction[cast.seat] ?? -1;
  if (n <= last) {
    // A duplicate (or replayed) actionId never casts twice (canon §6.1, CB6).
    casts.duplicates += 1;
    return;
  }
  casts.lastAction[cast.seat] = n;
  if (tryResolve(world, cast) || world.souls) return;
  cast.state = "held";
  cast.heldUntil = world.tick + HELD_TICKS;
  casts.held.push(cast);
  world.stats.castsHeld += 1;
  castEvent(world, cast);
  onCastSettled(world, cast, "held");
}

/** Replayable without the dev keyboard. No word, slot transaction or resource cost. */
export function castTestSkill(world: World, seat: number): void {
  if (world.header.testSkill !== "nhu-lai" || !world.survival || !isBanQuyetLive(world, seat) ||
      world.skills.forge?.some(c => c.skill === "nhu-lai")) return;
  resolveForge(world, {
    seat, slot: 5, tick: world.tick, actionId: -1, wordId: "", channel: "typing", quality: "good",
    origin: { x: 0, z: 0 }, aim: null, state: "held", heldUntil: -1, target: null, node: null,
  }, BUDDHA_PALM);
}

/** Button presses never create learning events or enter the held queue. */
export function castSoul(world: World, command: Extract<SimCommand, { type: "soul-cast" }>): void {
  const { seat, slot } = command;
  const state = world.souls?.[seat];
  const reject = (reason: string) => out(world, { type: "rejected", command: command.type, reason });
  if (!state || !isBanQuyetLive(world, seat)) return reject("phase");
  if (!PRIORITY_SLOTS.includes(slot)) return reject("slot");
  const skill = skillIn(world.seats[seat]!.loadout, slot);
  const cost = soulCost(skill);
  const cooldown = world.skills.seats[seat]!.cooldownUntil;
  if (state.balance < cost) return out(world, { type: "soul-short", seat, slot, missing: cost - state.balance });
  if (world.tick < state.readyAt || (skill.role === "guard" && world.tick < cooldown[slot]!)) return reject("cooldown");
  const cast: Cast = {
    seat, slot, actionId: nextActionId(world, seat), tick: world.tick, wordId: state.lastWordId,
    channel: "typing", quality: "good", origin: command.origin ?? quantizeOrigin(world.heroes![seat]!),
    aim: command.aim ?? null, state: "held", heldUntil: -1, target: null, node: null,
  };
  if (!tryResolve(world, cast)) return reject(castRefusal(world, cast) ?? "target");
  world.casts.lastAction[seat] = cast.actionId - seat * CAST.actionSeatStride;
  state.balance -= cost;
  // Only a successful spend starts the shared timer. Only guards have a private one.
  const tide = skill.source === "slot4" && skill.id !== "phan-than"
    ? msToTicks(cardParam(world, "tide-crescent", "cooldownReductionMs", seat)) : 0;
  state.readyAt = world.tick + Math.max(0, SOULS.cooldownTicks - tide);
  const qi = cardParam(world, "qi-circulation", "cooldownReductionMs", seat);
  if (qi) for (const other of PRIORITY_SLOTS) {
    if (other !== slot && cooldown[other]! > world.tick) cooldown[other] = Math.max(world.tick, cooldown[other]! - msToTicks(qi));
  }
  if (skill.role === "guard") cooldown[slot] = world.tick + SOULS.guardCooldownTicks;
  out(world, { type: "soul-spend", seat, slot, amount: cost, balance: state.balance });
}

/** The word is scored now; only a later Space may resolve this cast. The seat's other energy words go back. */
export function prepareUltimate(world: World, cast: Cast): void {
  if (world.talismans || typeof cast.slot !== "number") return;
  if (world.casts.prepared[cast.seat] == null) {
    world.casts.prepared[cast.seat] = cast;
    if (world.header.path === "sigil") storeSigil(world, cast);
    releaseOtherEnergy(world, cast.seat, cast.slot);
    return;
  }
  // One bar readies one skill: a second finished word never holds its slot.
  const entry = slotEntry(world, cast.seat, cast.slot);
  if (entry !== null && world.casts.prepared[cast.seat]!.slot !== cast.slot) {
    entry.state = "cooldown";
    entry.until = -1;
    entry.next = -1;
  }
}

/** No buffering and no held-target retry: each press makes exactly one attempt. */
export function releaseUltimate(world: World, command: Extract<SimCommand, { type: "ultimate" }>): void {
  if (world.talismans) return;
  const pending = world.casts.prepared[command.seat];
  if (!pending || !isBanQuyetLive(world, command.seat)) return;
  const cast: Cast = { ...pending, tick: world.tick, origin: command.origin, aim: command.aim };
  if (!tryResolve(world, cast)) {
    const refusal = castRefusal(world, cast);
    if (refusal === null) out(world, { type: "rejected", command: "ultimate", reason: "target" });
    else out(world, { type: "rejected", command: "ultimate", reason: refusal });
    return;
  }
  world.casts.prepared[command.seat] = null;
  const n = cast.actionId - cast.seat * CAST.actionSeatStride;
  world.casts.lastAction[cast.seat] = Math.max(world.casts.lastAction[cast.seat] ?? -1, n);
}

/** Wave end and death discard readiness, retaining the energy meter. */
export function clearUltimate(world: World, seat: number): void {
  const prepared = world.casts.prepared[seat];
  if (!prepared) return;
  if (world.header.path === "sigil") clearPattern(world, seat, "discarded");
  world.casts.prepared[seat] = null;
  const entry = typeof prepared.slot === "number" ? slotEntry(world, seat, prepared.slot) : null;
  if (entry) {
    entry.state = isBanQuyetLive(world, seat) ? "cooldown" : "dim";
    entry.until = -1;
    entry.next = -1;
  }
}

/** Retries held Casts and fizzles them at 3 s. */
export function stepCasts(world: World): void {
  const held = world.casts.held;
  let keep = 0;
  for (let index = 0; index < held.length; index += 1) {
    const cast = held[index]!;
    if (tryResolve(world, cast)) continue;
    if (world.tick >= cast.heldUntil) {
      cast.state = "fizzled";
      world.casts.fizzled += 1;
      world.stats.castsFizzled += 1;
      castEvent(world, cast);
      onCastSettled(world, cast, "fizzled");
      settlePattern(world, cast);
      continue;
    }
    held[keep] = cast;
    keep += 1;
  }
  held.length = keep;
}
