import { createRng } from "../../src/kit/platform/rng";
import { RUNAWAY } from "../../src/content/data/runaway";
import { U_PER_M } from "../../src/sim/fixed";
import type { Runaway } from "../../src/sim/living/runaway";
import type { Echo } from "../../src/sim/living/echo";
import type { Dragon } from "../../src/sim/living/dragon";

// One keyboard clock per match. Preserve fractional intervals between consecutive keys.
function clock(wpm: number) {
  let due = 1;
  const period = 720 / wpm;
  return {
    period,
    ready: (tick: number) => tick >= Math.round(due),
    sent(tick: number) { due = (Math.round(due) < tick ? tick : due) + period; },
    rest(ticks: number) { due += ticks; },
  };
}

// Read the complete sentence after the scales appear. Think before every word.
export function dragonReader(wpm: number) {
  const timer = clock(wpm);
  let line = -1, index = -1, ready = 0;
  return (s: Dragon) => {
    if (!s.scales.length) return "";
    if (s.line !== line || s.next !== index) {
      ready = s.tick + (line === s.line ? 0 : 180) + 60;
      line = s.line;
      index = s.next;
    }
    if (s.tick+1 < ready || !timer.ready(s.tick+1)) return "";
    timer.sent(s.tick+1);
    return s.scales[index]!.word[s.typed.length]!;
  };
}

export function forgeReader(wpm: number, seed: number, waitTwo: boolean) {
  const timer = clock(wpm), ai = createRng(seed).ai;
  return (s: Echo) => {
    const heard = 51 + Math.ceil(18*s.word.length/5);
    if (s.finished || !timer.ready(s.tick+1) ||
        (waitTwo ? s.shown < 2 : s.tick+1-s.start < heard)) return "";
    timer.sent(s.tick+1);
    const key = s.word[s.typed.length]!;
    return s.typed && ai.int(1,100) <= 3 ? (key === "z" ? "x" : "z") : key;
  };
}

// c1: keep the original hand transition and mistakes, add 450 ms of reading.
export function runnerReader(wpm: number, seed: number, policy: "mix" | "gate") {
  const ai = createRng(seed).ai, timer = clock(wpm), period = timer.period;
  const reading = 27;
  timer.rest(reading);
  let sent = false;
  return (s: Runaway) => {
    if (sent && !s.typed) timer.rest(ai.int(10,24)+reading);
    sent = false;
    const tick = s.tick+1;
    if (!timer.ready(tick)) return "";
    let key = "";
    if (s.lock >= 0) {
      key = s.runners.find(r=>r.id===s.lock)!.word[s.typed.length]!;
      if (ai.int(1,100) <= 3) key = "z";
    } else {
      const visible = s.runners.filter(r=>!r.hidden).sort((a,b)=>a.due-b.due);
      const feasible = (r: Runaway["runners"][number]) => tick+Math.round((r.word.length-1)*period)<r.due;
      const urgent = visible.find(feasible);
      if (!urgent) return "";
      const chain = s.streak && policy === "mix" ? visible.find(r=>r.group===s.group && feasible(r)) : undefined;
      let target = urgent;
      if (chain && chain !== urgent) {
        const sweep = s.streak === RUNAWAY.chain-1 && Math.abs(chain.x-urgent.x)<=RUNAWAY.radius*U_PER_M;
        if (visible.length>=5 || sweep || urgent.due-s.tick>(chain.word.length+urgent.word.length-1)*period+17) target = chain;
      }
      key = target.word[0]!;
    }
    sent = true;
    timer.sent(tick);
    return key;
  };
}
