// node --import tsx scripts/checks/xa298.mjs [first] [stride] from the merge clone.
import assert from "node:assert/strict";
import { runSurvival, rebuildSurvival } from "../balance/survival-bot.ts";
import * as base from "../../.base-xa298/scripts/balance/survival-bot.ts";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry.ts";
import { hashWorld, hashLocal } from "../../src/sim/hash.ts";
import * as before from "../../.base-xa298/src/sim/hash.ts";

import { STAGES } from "../../.base-xa298/src/content/data/stage-m0a.ts";
import { createLocal, stepLocal, drainLocalCommands, drainLocalEvents } from "../../.base-xa298/src/local/index.ts";
import { createWorld, step } from "../../.base-xa298/src/sim/world.ts";
// The old rebuild callback only exposes world. Drive the old modules directly to compare local too.
function replayBase(run, observe) {
  const world = createWorld(STAGES[run.header.stageId], run.seed, run.header);
  const local = createLocal(0, world.stage, world.gPm, "survival");
  let k = 0;
  for(let tick=0; tick<run.simulatedTicks; tick++) {
    const commands = [], inputs = [];
    while(run.log[k]?.tick===tick) {
      const e = run.log[k++];
      if ("command" in e) commands.push(e.command); else inputs.push(e.local);
    }
    stepLocal(local,world,inputs,false);
    drainLocalCommands(local); drainLocalEvents(local);
    step(world,commands);
    observe(world,local);
    world.events.drain();
  }
  assert.equal(k,run.log.length);
  assert.equal(world.phase,run.outcome);
  return {tick:world.tick};
}

const counts = {gain:0, spend:0, golden:0};
const check = (match, hashes, trace, collect = false) => {
  let ticks = 0;
  const out = trace ?? [];
  const run = match((world, local) => {
    const events = world.events.lastTick();
    const frame = [hashes.hashWorld(world), hashes.hashLocal(local), JSON.stringify(events)];
    assert.equal(world.tick, ++ticks);
    if (trace) assert.deepEqual(frame, trace[ticks-1], "tick "+ticks);
    else out.push(frame);
    if (collect) for (const e of events) {
      if (e.type === "soul-gain" && e.amount > 0) counts.gain++;
      if (e.type === "soul-spend") counts.spend++;
      if (e.type === "golden-done") counts.golden++;
    }
    return false;
  });
  assert.ok(ticks > 0);
  assert.equal(ticks, out.length);
  assert.equal(ticks, run.simulatedTicks ?? run.tick);
  assert.notEqual(run.outcome, "timeout");
  return {run, out};
};
for(let i=Number(process.argv[2] ?? 0); i<20; i+=Number(process.argv[3] ?? 1)){
  for(const on of [false,true]){
    const opts = {seed:30001+i, wpm:[35,60,45,20][i%4], evenHits:1, policy:i%2?"stand":"mobile", arena:"open",
      preset:"balanced", bot:"standard", skills:DEFAULT_SKILLS, iceRain:"lotus", recordLog:true,
      ...(on ? {souls:1,auto:["phi-kiem","kiem-hoan","kiem-toa"][i%3]} : {})};
    const start = Date.now();
    const hashes = {hashWorld,hashLocal};
    const {run,out} = check(cb=>runSurvival(opts,cb),hashes,undefined,on);
    assert.equal(run.header.souls,on?1:undefined);
    assert.equal(run.header.evenHits,1);
    const copy = () => JSON.parse(JSON.stringify(run));
    check(cb=>rebuildSurvival(copy(),cb),hashes,out);
    if(!on){
      const old = check(cb=>base.runSurvival(opts,cb),before,out).run;
      assert.equal(old.header.rulesHash,run.header.rulesHash);
      assert.deepEqual(old.header,run.header);
      assert.deepEqual(old.log,run.log);
      assert.equal(old.outcome,run.outcome);
      check(cb=>replayBase(copy(),cb),before,out);
    }
    console.log(JSON.stringify({seed:opts.seed,on,ticks:out.length,outcome:run.outcome,rulesHash:run.header.rulesHash,ms:Date.now()-start,counts}));
  }
}
for(const n of Object.values(counts)) assert.ok(n>0);
