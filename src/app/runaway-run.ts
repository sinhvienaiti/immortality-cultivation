import type { LivingHeader } from "../content/data/living";
import { createRunaway, stepRunaway, type Runaway } from "../sim/living/runaway";
import { RUNAWAY } from "../content/data/runaway";

export interface RunawayTape {
  header: LivingHeader;
  keys: { tick: number; key: string }[];
}
export const RUNAWAY_CUES = {
  catch: "key-word", struggle: "key-lock", burst: "grade-mastery",
  escape: "heart-hit", warning: "trial-tick", wrong: "key-wrong",
} as const;

export function cues(s: Runaway) {
  const ids: string[] = [];
  for (const event of s.events) {
    switch (event.type) {
      case "catch": case "struggle": case "burst": case "escape":
        ids.push(RUNAWAY_CUES[event.type]); break;
      case "miss": if (event.reason === "typing") ids.push(RUNAWAY_CUES.wrong); break;
      case "unmatched": ids.push(RUNAWAY_CUES.wrong); break;
    }
  }
  const left = RUNAWAY.duration - s.tick;
  if (left > 0 && left <= 600 && left % 60 === 0) ids.push(RUNAWAY_CUES.warning);
  return ids;
}

// Independent of MatchRunner. The tape only advances on unpaused simulation ticks.
export function runawayRun(header: LivingHeader, replay?: RunawayTape) {
  const state = createRunaway(replay?.header ?? header);
  const tape: RunawayTape = replay ?? { header, keys: [] };
  let paused = false, cursor = 0, longest = 0, elapsed = 0;
  let last: number | undefined;
  const groups = new Map<string,number>();
  const waiting: string[] = [];
  function step() {
    if (paused || state.result !== "playing") return;
    const tick = state.tick + 1;
    let key = "";
    if (replay) {
      if (tape.keys[cursor]?.tick === tick) key = tape.keys[cursor++]!.key;
    } else {
      key = waiting.shift() ?? "";
      if (key) tape.keys.push({ tick,key });
    }
    stepRunaway(state,key);
    for (const event of state.events) {
      if (event.type === "catch") {
        const group = state.group!;
        groups.set(group,(groups.get(group) ?? 0)+1);
        longest = Math.max(longest,state.streak || RUNAWAY.chain);
      }
    }
  }
  return {
    state, tape, step, playback: !!replay,
    get paused() { return paused; },
    get longest() { return longest; },
    get best() { return [...groups].sort((a,b) => b[1]-a[1])[0]?.[0]; },
    get pending() { return waiting.length; },
    pause(value: boolean) { paused = value; last = undefined; if (paused) waiting.length = 0; },
    input(key: string) {
      if (!paused && !replay && state.result === "playing") waiting.push(key);
    },
    frame(now: number, consume: (s: Runaway) => void) {
      if (paused || state.result !== "playing") return;
      if (last !== undefined) elapsed += Math.min(250,Math.max(0,now-last))*60;
      last = now;
      while (elapsed >= 1000 && !paused && state.result === "playing") {
        elapsed -= 1000;
        step();
        consume(state);
      }
    },
  };
}
export type RunawayRun = ReturnType<typeof runawayRun>;
