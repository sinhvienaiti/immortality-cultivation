/** Replayable dev capabilities. Ordinary worlds never gain a dev state property. */
import type { SimCommand, TalismansState, TrialKind, World } from "../content/types";
import { emit } from "./events";
import { grantTalisman } from "./talismans";
import { BOSSES } from "../content/data/boss";
import { damageBeast } from "./combat";
import { spawnBeast } from "./spawn";
import { placeAheadOfHero } from "./waves";

// Replays, tests and development use the full command set. Vite folds this away for release.
declare const __IC_RELEASE__: boolean;
export const scenarios = typeof __IC_RELEASE__ === "undefined" || !__IC_RELEASE__;

type DevState = TalismansState & { devNextTrial?: TrialKind };
export function consumeDevTrial(world: World): TrialKind | undefined {
  if (world.header.devTools !== true || !world.talismans) return undefined;
  const state: DevState = world.talismans, kind = state.devNextTrial;
  delete state.devNextTrial;
  return kind;
}
export function applyDevCommand(world: World, cmd: SimCommand): boolean {
  if (cmd.type === "dev-damage-boss") {
    const boss = world.beasts.list.find((beast) => beast.alive && beast.boss);
    if (world.header.devTools === true && boss !== undefined && cmd.amount > 0) {
      damageBeast(world, boss, cmd.amount - (cmd.amount % 1), "magic", { seat: 0, source: "slot1", grade: null, scaled: true });
      return true;
    }
    emit(world, { type: "rejected", command: cmd.type, reason: "dev-state" });
    return true;
  }
  if (cmd.type === "dev-summon-boss") {
    // Replayable review hook: the boss enters exactly as waves.ts would, only now and nearer the hero.
    const boss = cmd.boss !== undefined && Object.hasOwn(BOSSES, cmd.boss) ? cmd.boss : world.stage.boss;
    if (world.header.devTools === true && boss !== null && !world.waves.bossStarted) {
      world.waves.bossStarted = true;
      const beast = spawnBeast(world, boss, "A", { wave: 0 });
      placeAheadOfHero(world, beast, cmd.aheadMm > 0 ? cmd.aheadMm - (cmd.aheadMm % 1) : 0);
      return true;
    }
    emit(world, { type: "rejected", command: cmd.type, reason: "dev-state" });
    return true;
  }
  if (cmd.type !== "dev-grant-talisman" && cmd.type !== "dev-next-trial") return false;
  let reason = "command";
  if (world.header.devTools === true && world.header.mode === "survival" && world.header.skillMode === "talisman" && world.talismans) {
    const state: DevState = world.talismans;
    reason = "dev-state";
    if (cmd.type === "dev-grant-talisman") {
      if (Number.isInteger(cmd.seat) && grantTalisman(world, cmd.seat, cmd.talisman)) return true;
    } else if (!state.realm && !state.pendingOpens.length && ["scripture", "mend", "question", "truth"].includes(cmd.kind)) {
      state.devNextTrial = cmd.kind; return true;
    }
  }
  emit(world, { type: "rejected", command: cmd.type, reason });
  return true;
}
