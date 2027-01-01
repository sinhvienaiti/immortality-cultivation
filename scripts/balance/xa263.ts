// Source: games/.wt-ic-duong-tu/scripts/balance/xd01.ts (same hands, separate path selection).
import assert from "node:assert/strict";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { SIM } from "../../src/content/rules";
import type { CultivationPath, LiveWord, World } from "../../src/content/types";
import { rebuildSurvival, runSurvival } from "./survival-bot";

type Policy = CultivationPath | "normal";
function createHand(policy: Policy) {
  let open = false, ready = -1, intervening = 0;
  let wave = false, hadBeasts = false, liveTicks = 0, damage = 0, rewards = 0, patterns = 0;
  return {
    totals: () => ({ damage, liveTicks, patterns, rewards }),
    choose(w: World, base?: LiveWord) {
      if (policy !== "sword" || open || !base || base.typed || (base.slot !== 2 && base.slot !== 4)) return base;
      return w.words.live.find(x => x.seat === 0 && x.slot === 1 && x.kitSlot >= 0 && !x.jammed && x.state === "ready") ?? base;
    },
    release(w: World) {
      return policy !== "sigil" || intervening > 0 || w.tick - ready >= 6 * SIM.tickHz;
    },
    observe(w: World) {
      // A wave starts before spawns and ends in cleanup. Count its final tick
      // even on a timeout with survivors, and a last kill before cleanup.
      let active = wave && hadBeasts;
      for (const e of w.events.lastTick()) {
        if (e.type === "phase") {
          wave = e.phase === "wave";
          if (wave && hadBeasts) active = true;
          open = false;
        }
        if (wave && e.type === "spawn") active = true;
        if (e.type === "hit" && wave) { damage += e.amount; active = true; }
        if (e.type === "path-pattern" && e.state === "success") {
          patterns++;
          if (e.rewarded) rewards++;
        }
        if (e.type === "word-complete") {
          open = e.slot === 1 && e.errors === 0;
          if (!e.slot) continue;
          if (e.slot === 5) { ready = e.tick; intervening = 0; }
          else if (ready >= 0) intervening++;
        }
      }
      hadBeasts = w.beasts.live > 0;
      if (active || (wave && hadBeasts)) liveTicks++;
      if (!w.casts.prepared[0]) { ready = -1; intervening = 0; }
    }
  };
}

function measure(seed: number, policy: Policy, path?: CultivationPath) {
  const xd01 = createHand(policy);
  const r = runSurvival({
    seed, preset: "balanced", bot: "standard", policy: "stand", arena: "open",
    iceRain: "lotus", skills: DEFAULT_SKILLS, cardPolicy: "greedy-damage", path, xd01, recordLog: true,
  });
  assert.notEqual(r.outcome, "timeout");
  assert.equal(r.header.path, path);
  assert.equal(r.header.seats[0]!.profile.e, 35);
  const tail = r.checkpoints.at(-1)!;
  const replay = createHand(policy);
  assert.deepEqual(rebuildSurvival(r, replay.observe), tail);
  assert.deepEqual(replay.totals(), xd01.totals());
  return {
    seed, policy, path: path ?? "none", won: r.outcome === "victory", ...xd01.totals(),
    rulesHash: r.header.rulesHash, ...tail,
  };
}

const [group = "all", start = "1", end = "100"] = process.argv.slice(2);
for (let seed = Number(start); seed <= Number(end); seed++) {
  for (const policy of ["sword", "sigil", "normal"] as const) {
    const choices = policy === "normal" ? [undefined, "sword", "sigil"] as const : [undefined, policy] as const;
    for (const path of choices) {
      if (group === "all" || group === (path ? "selected" : "control")) console.log(JSON.stringify(measure(seed, policy, path)));
    }
  }
}
