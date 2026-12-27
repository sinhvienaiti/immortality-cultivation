// node --import tsx scripts/living/runaway.ts --jobs=2
import { strict as assert } from "node:assert";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { RUNAWAY } from "../../src/content/data/runaway";
import { runawayRun } from "../../src/app/runaway-run";
import { U_PER_M } from "../../src/sim/fixed";
import { createRng } from "../../src/kit/platform/rng";
import { livingHeader } from "../../src/sim/living/common";
import { createRunaway, stepRunaway, type Runaway } from "../../src/sim/living/runaway";
import type { Band } from "../../src/content/data/living";

type Runner = Runaway["runners"][number];
type Policy = "gate" | "chain" | "mix" | "skip" | "idle";

// Independent local benchmark: try both orders on the current field, no future
// spawns or typos. Protect both first, then maximize total clears and bursts.
function score(s: Runaway, a: Runner, b: Runner, period: number): number {
  const copy: Runaway = { ...s, nextSpawn: RUNAWAY.duration + 1, runners: s.runners.map(r => ({ ...r })), review: [], events: [] };
  let next = s.tick + 1;
  for (const target of [a,b]) {
    for (const key of target.word) {
      while (copy.tick + 1 < Math.round(next) && copy.result === "playing") stepRunaway(copy);
      if (copy.result !== "playing" || !copy.runners.some(r => r.id === target.id && !r.hidden)) break;
      stepRunaway(copy, key);
      if (!copy.typed && copy.runners.some(r => r.id === target.id)) break;
      next += period;
    }
    next += 17 + 27;
  }
  const saved = [a,b].filter(r => !copy.runners.some(c => c.id === r.id) && !copy.review.some(m => m.word === r.word)).length;
  return saved * 100 + (copy.completed + copy.swept - s.completed - s.swept) * 10 + copy.bursts - s.bursts;
}

function run(wpm: Band, seed: number, policy: Policy) {
  const header = livingHeader("runaway-words",seed,wpm);
  const s = createRunaway(header), ai = createRng(seed).ai;
  const period = 720 / wpm;
  const keys: { tick:number; key:string }[] = [];
  let skippedEscape = 0;
  let next = 1 + 27, choices = 0, right = 0, tie = 0, links = 0, skipped = 0;
  while (s.result === "playing") {
    let key = "";
    if (policy !== "idle" && s.tick + 1 >= Math.round(next)) {
      if (s.lock >= 0) {
        key = s.runners.find(r => r.id === s.lock)!.word[s.typed.length]!;
        if (ai.int(1,100) <= 3) key = "z";
      } else {
        if (policy === "skip" && !skipped) skipped = s.runners.find(r => r.word === "whisper")?.id ?? 0;
        const visible = s.runners.filter(r => !r.hidden && r.id !== skipped).sort((a,b) => a.due - b.due);

        const feasible = (r: Runner) => s.tick + 1 + Math.round((r.word.length-1)*period) < r.due;
        const urgent = visible.find(feasible);
        if (urgent) {
          const chain = s.streak ? visible.find(r => r.group === s.group && feasible(r)) : undefined;
          let target = urgent;
          if (chain && chain !== urgent) {
            // At five or more runners prioritize freeing lanes. Otherwise pay
            // for both words, unless the third catch could sweep the threat.
            const sweep = s.streak === RUNAWAY.chain-1 && Math.abs(chain.x-urgent.x) <= RUNAWAY.radius*U_PER_M;
            const canWait = visible.length >= 5 || sweep ||
              urgent.due-s.tick > (chain.word.length+urgent.word.length-1)*period+17;
            const link = policy === "chain" || (policy !== "gate" && canWait);
            if (link) target = chain;
            if (policy !== "skip") {
              const diff = score(s,chain,urgent,period) - score(s,urgent,chain,period);
              choices++;
              if (link) links++;
              if (!diff) tie++;
              else if ((diff > 0) === link) right++;
            }
          }
          key = target.word[0]!;
        }
      }
      if (key) next = (Math.round(next) < s.tick + 1 ? s.tick + 1 : next) + period;
    }
    if (key && policy === "mix") keys.push({ tick:s.tick+1,key });
    stepRunaway(s,key);
    if (skipped && s.events.some(e => e.type === "escape" && e.id === skipped)) skippedEscape++;
    if (key && !s.typed) next += ai.int(10,24) + 27;
  }
  if (policy === "mix") {
    const replay = runawayRun(header,{ header,keys });
    while (replay.state.result === "playing") replay.step();
    assert.deepEqual(replay.state,s);
  }
  if (policy === "idle") assert.equal(s.result,"lost");
  return { wpm,seed,policy,win:Number(s.result === "won"),ticks:s.tick,gate:s.gate,caught:s.completed,swept:s.swept,
    clears:s.completed+s.swept,choices,links,right,tie,skipped,skippedEscape };
}

type Row = ReturnType<typeof run>;
const part = Number(process.argv.find(a => a.startsWith("--part="))?.slice(7));
if (part) {
  const rows: Row[] = [];
  for (const wpm of [25,35,70] as const) for (let seed = part; seed <= 200; seed += 2)
    for (const policy of ["gate","chain","mix","skip","idle"] as const) rows.push(run(wpm, seed, policy));
  console.log(JSON.stringify(rows));
} else {
  assert(process.argv.includes("--jobs=2"));
  const rows = (await Promise.all([1,2].map(async n => JSON.parse((await promisify(execFile)(process.execPath,
    ["--import","tsx",process.argv[1]!, "--part="+n])).stdout) as Row[]))).flat().sort((a,b) => a.wpm-b.wpm || a.seed-b.seed);
  console.log(Object.keys(rows[0]!).join(","));
  for (const row of rows) console.log(Object.values(row).join(","));
  for (const wpm of [25,35,70]) for (const policy of ["gate","chain","mix","skip","idle"]) {
    const group = rows.filter(r => r.wpm === wpm && r.policy === policy);
    const sum = (key: Exclude<keyof Row,"policy">) => group.reduce((total,r) => total+r[key],0);
    assert.equal(group.length,200);
    if (policy === "mix") {
      assert(sum("win") >= 170 && sum("win") <= 190);
      for (const other of ["gate","chain"]) {
        const baseline = rows.filter(r => r.wpm === wpm && r.policy === other);
        assert(sum("win") >= baseline.reduce((n,r) => n+r.win,0));
        assert(sum("clears") > baseline.reduce((n,r) => n+r.clears,0));
      }
    }
    console.error(wpm,policy,sum("win"),sum("clears")/200, sum("choices")*3600/sum("ticks"),
      sum("links"),sum("choices"),sum("tie"),sum("right"),sum("right")/Math.max(1,sum("choices")-sum("tie")),group.filter(r=>r.skipped).length);
  }
}
