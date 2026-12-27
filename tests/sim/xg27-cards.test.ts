import * as cardWord from "../../src/sim/card-word";
import { expect, it, vi } from "vitest";
import { writeFileSync } from "node:fs";
import { skills, sample } from "./xg27-cases";

it("preserves original card procs, posture and full burn tails for each cast", () => {
  const rows = [];
  for (const quality of ["good", "perfect"] as const) for (const card of ["ember-ink", "shatter-armor", "blood-drinker"] as const) {
    for (const id of ["lac-kiem-tran", "frost-lance", "hoi-kiem-ho-than", "van-kiem"]) {
      const entry = skills.find(e => e.id === id)!;
      for (const scene of [1, 20, 50, "boss"] as const) {
        const run = (even: boolean) => {
          // Ember Ink deduplicates repeated applications. Compare the callbacks
          // as well as the emitted events to catch even a suppressed extra proc.
          const callbacks: number[][] = [];
          const original = cardWord.onCardHit;
          const hook = vi.spyOn(cardWord, "onCardHit").mockImplementation((...args) => {
            const [world, beast, seat, damage] = args;
            callbacks.push([world.tick, beast.serial, seat, damage]);
            original(...args);
          });
          let result: ReturnType<typeof sample>;
          try {
            result = sample(entry, scene, even, card, -10, quality);
          } finally {
            hook.mockRestore();
          }
          const { stats, events, bodies, world } = result;
          expect(world.cards?.burns ?? []).toHaveLength(0);
          const procs = events.filter(e => e.type === "card-lifesteal" || (e.type === "card-proc" && e.kind === card));
          return { hp: stats.hp, floors: result.exhaustedFloors, procs, callbacks, posture: bodies.map(b => b.posture) };
        };
        const old = run(false), now = run(true);
        const label = [quality, card, id, scene].join(" / ");
        expect.soft(now.callbacks, label).toEqual(old.callbacks);
        expect.soft(now.procs, label).toEqual(old.procs);
        expect.soft(now.posture, label).toEqual(old.posture);
        expect.soft((now.hp - now.floors) * 10, label).toBeLessThanOrEqual(old.hp * 11);
        rows.push({ quality, card, id, scene, before: old.hp, after: now.hp, floors: now.floors, old: old.procs.length, now: now.procs.length });
      }
    }
  }
  if (process.env.XG27_REPORT) writeFileSync(".xg27-cards.json", JSON.stringify(rows));
});
