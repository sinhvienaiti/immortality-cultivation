import type { PointU, SimCommand, World } from "../../src/content/types";
import { SIM } from "../../src/content/rules";
import { logNormalDraw } from "../../src/kit/balance/math";
import { createRng } from "../../src/kit/platform/rng";
import { visibleGolden } from "../../src/sim/golden";

/** Independent hand stream. Same per-word CV and key jitter as HumanTypist,
 * no fatigue or crowd adjustment: measure at the declared raw WPM. */
export function goldenHand(seed: number, seat: number) {
  const rng = createRng((seed ^ 0x673230 ^ (seat << 20)) >>> 0).ai;
  let id = -1, next = 0, interval = 0, missAt = -1, attempts = 0;
  function schedule(world: World, start: boolean) {
    const { e, cv } = world.seats[seat]!.profile;
    if (start) interval = (SIM.tickHz * 12 / e) * logNormalDraw(rng, cv / 1000);
    next += interval * (0.85 + 0.3 * rng.float());
  }
  return (world: World, origin: PointU, commands: SimCommand[]): boolean => {
    const g = visibleGolden(world, seat);
    if (!g || g.until < 0) return false;
    const clock = world.souls![seat]!.clock;
    if (g.id !== id) {
      id = g.id;
      next = g.until - g.total + 2 * SIM.tickHz;
      const prefix = g.text.split(" ").slice(0, g.hidden[0]!).join(" ");
      missAt = rng.float() < 0.8 ? -1 : (prefix ? prefix.length + 2 : 1);
      attempts = 0;
      schedule(world, true);
    }
    if (clock >= Math.round(next)) {
      const ms = Math.floor(world.tick * 1000 / SIM.tickHz);
      const ch = g.text[g.typed]!.toLowerCase();
      if (ch === " ") commands.push({ type: "golden-space", seat, ms });
      else {
        // A failed guess needs the hint. Each attempt costs a real keystroke.
        let letter = ch.charCodeAt(0) - 97;
        if (g.typed === missAt && attempts < 3) letter = (letter + ++attempts) % 26;
        commands.push({ type: "key", seat, ms, letter, origin, aim: null });
      }
      schedule(world, ch === " ");
    }
    return true;
  };
}
