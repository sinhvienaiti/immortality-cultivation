/** Safe rest applies only to Survival; the wave clock and D42 stay unchanged. */
import { matchMode } from "../content/rules";
import type { World } from "../content/types";

export function survivalRest(world: World): boolean {
  return world.phase === "break" && matchMode(world.header) === "survival";
}
