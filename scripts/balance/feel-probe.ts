import type { LocalState, SimCommand, World } from "../../src/content/types";
import { enabled, FEEL } from "../../src/sim/feel";

export interface FeelProbe {
  mask?: number;
  clock?: (stepMs: number) => void;
  watch?: (world: World, local: LocalState) => void;
}

/** Take energy only when all twelve points fit. Never preempt a card. */
export function chooseCamp(world: World, commands: SimCommand[]): void {
  if (!enabled(world, FEEL.camp) || world.phase !== "break" || world.cardOffer || world.feel!.picked === world.waves.index) return;
  commands.push({type:"camp", seat:0, reward:world.seats[0]!.chanNguyenPm <= 88000 ? "qi" : "gold"});
}
