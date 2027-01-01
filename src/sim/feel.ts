/** Optional solo playtest. Replay state exists only for an opted-in match. */
import type { SimCommand, World } from "../content/types";
import { CHAN_NGUYEN } from "../content/rules";
import { earn } from "./economy";
import { emit } from "./events";

export const FEEL = { reach: 1, streak: 2, goal: 4, camp: 8, counter: 16, breach: 32, highlight: 64 } as const;
export function feelMask(off: string | null): number {
  const skip = new Set(off?.split(","));
  return Object.entries(FEEL).reduce((m, [key, bit]) => skip.has(key) ? m : m | bit, 0);
}
export function createFeel(mask: number) {
  return { mask, quiet: 0, lastHit: -1, longShots: 0, streak: 0, primed: false, doubles: 0,
    progress: 0, slots: 0, goals: 0, picked: 0, counters: 0, counterAt: 0, breaches: 0,
    kills: [] as number[], best: 0, bestTick: 0, bestWave: 0 };
}
export function enabled(w: World, bit: number): boolean {
  return ((w.feel?.mask ?? 0) & bit) !== 0;
}

// A long shot uses the normal sword, rate, flight and damage. No fire during rest.
export function autoRange(w: World, range: number): number {
  return w.phase === "wave" && enabled(w, FEEL.reach) && w.feel!.quiet >= 240 ? 60000 : range;
}
export function stepQuiet(w: World): void {
  const f = w.feel!;
  f.quiet = w.phase === "wave" && w.beasts.live && f.lastHit !== w.tick ? f.quiet + 1 : 0;
}

const goals = [
  { kind: "clean", name: "Error-free words", count: 4 },
  { kind: "slots", name: "Different slots", count: 3 },
  { kind: "kill", name: "Slay beasts", count: 16 },
  { kind: "slots", name: "Different slots", count: 3 },
  { kind: "clean", name: "Error-free words", count: 8 },
  { kind: "kill", name: "Slay beasts", count: 22 },
] as const;
export const waveGoal = (wave: number) => goals[wave - 1];
function advance(w: World, kind: "clean" | "slots" | "kill"): void {
  const f = w.feel!, goal = waveGoal(w.waves.index);
  if (w.phase !== "wave" || !enabled(w, FEEL.goal) || goal?.kind !== kind || f.progress >= goal.count) return;
  if (++f.progress === goal.count) {
    f.goals++;
    earn(w, 0, 8, "goal");
  }
}
export function feelWord(w: World, errors: number, slot: number | null): void {
  const f = w.feel!;
  if (enabled(w, FEEL.streak)) {
    f.streak = errors ? 0 : f.streak + 1;
    if (f.streak === 3) {
      f.streak = 0;
      if (!f.primed) {
        f.primed = true;
        emit(w, { type: "sword-ready" });
      }
    }
  }
  if (!errors) advance(w, "clean");
  if (slot && w.phase === "wave" && !(f.slots & (1 << slot))) {
    f.slots |= 1 << slot;
    advance(w, "slots");
  }
}
export function feelKill(w: World): void {
  const f = w.feel!;
  advance(w, "kill");
  if (!enabled(w, FEEL.highlight)) return;
  while (f.kills.length && w.tick - f.kills[0]! >= 300) f.kills.shift();
  f.kills.push(w.tick);
  if (f.kills.length > f.best) {
    f.best = f.kills.length;
    f.bestWave = w.waves.index;
    f.bestTick = w.tick;
  }
}

export function campPick(w: World, c: Extract<SimCommand, {type:"camp"}>): boolean {
  if (!enabled(w, FEEL.camp) || c.seat !== 0 || w.phase !== "break" || w.cardOffer || w.feel!.picked === w.waves.index) return false;
  const state = w.seats[0]!;
  if (c.reward === "qi" && state.chanNguyenPm < CHAN_NGUYEN.full * 1000) {
    state.chanNguyenPm = Math.min(CHAN_NGUYEN.full * 1000, state.chanNguyenPm + 12000);
  } else if (c.reward === "gold") earn(w, 0, 12, "camp");
  else return false;
  w.feel!.picked = w.waves.index;
  emit(w, { type: "camp-pick", reward: c.reward });
  return true;
}

/** Return two seconds to the attack with the longest remaining cooldown. */
export function counter(w: World): void {
  if (!enabled(w, FEEL.counter) || w.feel!.counterAt > w.tick) return;
  let best = null;
  for (const entry of w.words.live) {
    if (entry.seat !== 0 || !entry.slot || entry.state !== "cooldown" || entry.until <= w.tick || entry.until <= (best?.until ?? 0)) continue;
    const role = skillIn(w.seats[0]!.loadout, entry.slot).role;
    if (role === "attack") best = entry;
  }
  if (!best?.slot) return;
  const saved = Math.min(120, best.until - w.tick);
  best.until -= saved;
  w.skills.seats[0]!.cooldownUntil[best.slot] = best.until;
  w.feel!.counterAt = w.tick + 300;
  w.feel!.counters++;
  emit(w, { type: "counter", slot: best.slot, saved });
}
import { skillIn } from "../content/data/skill-registry";
