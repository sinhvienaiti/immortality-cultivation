/** TU_LUYEN §3. Word order is fixed at completion. Only resolved actions pay. */
import { skillIn } from "../content/data/skill-registry";
import { CHAN_NGUYEN, PATH_RULES } from "../content/rules";
import type { Cast, PathBreak, PathProgress, PathSummary, World } from "../content/types";
import { emit } from "./events";
import { msToTicks } from "./fixed";
import { slotEntry } from "./words";

export function createProgress(): PathProgress {
  return { successes: 0, paid: 0, pairs: [], seal: null };
}

/** One count for results, including valid patterns after the reward cap. */
export function pathSummary(world: World, seat: number): PathSummary | undefined {
  const state = world.cultivation?.[seat];
  if (!state) return undefined;
  return world.header.path === "sword" ? { cleanPairs: state.successes } : { storedReleases: state.successes };
}

function broken(world: World, seat: number, actionId: number, reason: PathBreak): void {
  emit(world, { type: "path-pattern", seat, path: world.header.path!, actionId, state: "break", reason });
}

export function clearPattern(world: World, seat: number, reason: PathBreak): void {
  const state = world.cultivation?.[seat];
  if (!state) return;
  for (const pair of state.pairs) broken(world, seat, pair.opener, reason);
  state.pairs.length = 0;
  if (state.seal) broken(world, seat, state.seal.actionId, reason);
  state.seal = null;
}

export function changePathPhase(world: World): void {
  world.cultivation?.forEach((state, seat) => {
    clearPattern(world, seat, "phase");
    // Warning belongs to the incoming wave. Lull and boss share the last wave's cap.
    if (world.phase === "warning") state.paid = 0;
  });
}

export function swordWord(world: World, seat: number, slot: Cast["slot"], actionId: number, errors: number): void {
  const pairs = world.cultivation![seat]!.pairs;
  const last = pairs.at(-1);
  if (last?.attack === null) {
    if (!errors && typeof slot === "number" && skillIn(world.seats[seat]!.loadout, slot).role === "attack") {
      last.attack = actionId;
      last.slot = slot;
    } else {
      pairs.pop();
      broken(world, seat, last.opener, errors ? "errors" : "wrong-slot");
    }
  }
  if (slot === 1 && !errors) {
    pairs.push({ opener: actionId, opened: false, attack: null, slot: null, until: null });
    emit(world, { type: "path-pattern", path: "sword", seat, actionId, state: "start", reason: "clean-opener" });
  }
}

export function storeSigil(world: World, cast: Cast): void {
  const { seat, actionId } = cast;
  world.cultivation![seat]!.seal = { actionId, intervened: false };
  emit(world, { type: "path-pattern", path: "sigil", seat, actionId, state: "start", reason: "prepared" });
}

function success(world: World, seat: number, actionId: number): boolean {
  const path = world.header.path!;
  const state = world.cultivation![seat]!;
  state.successes++;
  const rewarded = state.paid < PATH_RULES[path].perWave;
  if (rewarded) state.paid++;
  emit(world, { type: "path-pattern", seat, path, actionId, state: "success", rewarded,
    reason: !rewarded ? "cap" : path === "sword" ? "clean-pair" : "stored-release" });
  return rewarded;
}

/** Called after both the skill clock and its word preview have settled. */
export function settlePattern(world: World, cast: Cast): void {
  const { seat, slot, actionId } = cast;
  const state = world.cultivation?.[seat];
  if (!state || typeof slot !== "number") return;
  if (world.header.path === "sigil") {
    const seal = state.seal;
    if (!seal || cast.state !== "resolved") return;
    if (actionId === seal.actionId) {
      state.seal = null;
      if (!seal.intervened) broken(world, seat, actionId, "early-release");
      else if (success(world, seat, actionId)) {
        const player = world.seats[seat]!;
        player.chanNguyenPm = Math.min(CHAN_NGUYEN.full * 1000, player.chanNguyenPm + PATH_RULES.sigil.refund * 1000);
      }
    } else if (actionId > seal.actionId && skillIn(world.seats[seat]!.loadout, slot).role !== "energy") {
      seal.intervened = true;
    }
    return;
  }

  const index = state.pairs.findIndex(p => p.opener === actionId || p.attack === actionId);
  if (index < 0) return;
  const pair = state.pairs[index]!;
  if (cast.state === "fizzled") {
    state.pairs.splice(index, 1);
    broken(world, seat, pair.opener, "fizzled");
    return;
  }
  const clocks = world.skills.seats[seat]!.cooldownUntil;
  if (actionId === pair.opener) pair.opened = true;
  else pair.until = clocks[slot]!;
  if (!pair.opened || pair.until === null || pair.slot === null) return;
  state.pairs.splice(index, 1);
  if (!success(world, seat, pair.opener)) return;
  // A delayed opener must never shorten a later cast in the same slot.
  const attack = pair.slot;
  if (clocks[attack] !== pair.until || pair.until <= world.tick) return;
  const until = Math.max(world.tick, pair.until - msToTicks(PATH_RULES.sword.cooldownMs));
  clocks[attack] = until;
  const entry = slotEntry(world, seat, attack);
  if (entry?.until === pair.until) entry.until = until;
}
