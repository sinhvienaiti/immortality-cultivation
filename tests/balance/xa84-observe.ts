/** Read-only event counts; boss wave zero belongs to the final wave. */
import type { World, SimEvent } from "../../src/content/types";
export const waveMetrics = Array.from({ length: 6 }, (_, i) => ({ wave: i + 1, count: 0, start: -1, end: -1, lastSpawn: -1 }));
export function attachWaves(world: World): void {
  const push = world.events.push.bind(world.events);
  world.events.push = (event: SimEvent): void => {
    if (event.type === "wave-start") waveMetrics[event.wave - 1]!.start = event.tick;
    if (event.type === "wave-end") waveMetrics[event.wave - 1]!.end = event.tick;
    if (event.type === "spawn") {
      const b = world.beasts.list[event.beast.slot]!;
      const row = waveMetrics[(b.wave || world.waves.total) - 1]!;
      row.count++; row.lastSpawn = event.tick;
    }
    if (event.type === "victory" || event.type === "defeat") waveMetrics[world.waves.index - 1]!.end = event.tick;
    push(event);
  };
}
