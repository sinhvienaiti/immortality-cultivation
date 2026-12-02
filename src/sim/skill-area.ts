/** Hero footprint scaling is survival-only; heart content and replays retain their authored sizes. */
import { SURVIVAL } from "../content/rules";
import type { World } from "../content/types";
import { mulDiv } from "./fixed";

export function heroArea(world: World, size: number): number {
  return world.survival ? mulDiv(size, SURVIVAL.heroAreaPm, 1000) : size;
}
