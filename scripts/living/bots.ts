// Run with node --import tsx scripts/living/bots.ts --jobs=2
import { dragonReader, forgeReader, runnerReader } from "./readers";
import { createEcho, stepEcho, type Echo } from "../../src/sim/living/echo";
import { createRunaway, stepRunaway, type Runaway } from "../../src/sim/living/runaway";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { strict as assert } from "node:assert";
import { LIVING, type Band, type LivingId } from "../../src/content/data/living";
import { livingHeader } from "../../src/sim/living/common";
import { createDragon, stepDragon, type Dragon } from "../../src/sim/living/dragon";

type Row = { id: LivingId; wpm: Band; seed: number; voice: boolean; win: number; ticks: number;
  decisions: number; words: number; errors: number; idleTicks: number; keys: number; early: number; bursts: number; swept: number; gate: number; replay: boolean; idleWin: number };

function measure<S extends Dragon | Runaway | Echo>(id: LivingId, wpm: Band, seed: number, voice: boolean,
  create: () => S, step: (s: S, key?: string) => void, choose: (s: S) => string): Row {
  const s = create(), idle = create();
  const keys = new Map<number, string>();
  const trace: string[] = [];
  const record = (state: S, events: string[]) => {
    if (state.events.length) events.push(JSON.stringify([state.tick, state.events]));
  };
  record(s, trace);
  let errors = 0;
  while (s.result === "playing") {
    assert(s.tick < 360 * 60);
    const key = choose(s);
    if (key) keys.set(s.tick + 1, key);
    step(s, key);
    errors += s.events.filter(e => e.type === "miss").length;
    record(s, trace);
  }
  // Replay the actual input tape without running the agent again.
  const replay = create(), replayTrace: string[] = [];
  record(replay, replayTrace);
  for (let i = 1; i <= s.tick; i++) {
    step(replay, keys.get(i));
    record(replay, replayTrace);
  }
  assert.deepEqual(replayTrace, trace);
  assert.deepEqual(replay, s);
  const same = replay.result === s.result && replay.tick === s.tick;
  while (idle.result === "playing" && idle.tick < 360 * 60) step(idle);
  assert.equal(idle.result, "lost");
  return { id, wpm, seed, voice, win: Number(s.result === "won"), ticks: s.tick, decisions: s.decisions,
    words: s.completed, errors, idleTicks: idle.tick, keys: keys.size,
    early: "early" in s ? s.early : 0, bursts: "bursts" in s ? s.bursts : 0,
    swept: "swept" in s ? s.swept : 0, gate: "gate" in s ? s.gate : 0, replay: same, idleWin: Number(idle.result !== "lost") };
}

function run(id: LivingId, wpm: Band, seed: number, voice: boolean): Row {
  const header = livingHeader(id, seed, wpm, voice);
  switch (id) {
    case "runaway-words": return measure(id, wpm, seed, false, () => createRunaway(header), stepRunaway, runnerReader(wpm, seed, "mix"));
    case "echo-forge": return measure(id, wpm, seed, voice, () => createEcho(header), stepEcho, forgeReader(wpm, seed, false));
    case "word-dragon": return measure(id, wpm, seed, false, () => createDragon(header), stepDragon, dragonReader(wpm));
  }
}

const part = process.argv.indexOf("--part");
if (part !== -1) {
  const rows: Row[] = [];
  for (const id of Object.keys(LIVING) as LivingId[]) {
    for (const speed of [25, 35, 70] as const) {
      for (let seed = Number(process.argv[part + 1]); seed <= 20; seed += 2) {
        rows.push(run(id, speed, seed, id === "echo-forge"));
        if (id === "echo-forge") rows.push(run(id, speed, seed, false));
      }
    }
  }
  console.log(JSON.stringify(rows));
} else {
  assert(process.argv.includes("--jobs=2"));
  const rows = (await Promise.all([1, 2].map(async n => {
    const result = await promisify(execFile)(process.execPath, ["--import", "tsx", process.argv[1]!, "--part", String(n)]);
    return JSON.parse(result.stdout) as Row[];
  }))).flat().sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : Number(b.voice) - Number(a.voice) || a.wpm - b.wpm || a.seed - b.seed);
  console.log(Object.keys(rows[0]!).join(","));
  for (const row of rows) console.log(Object.values(row).join(","));
  for (const id of Object.keys(LIVING)) for (const voice of id === "echo-forge" ? [true, false] : [false]) for (const speed of [25, 35, 70]) {
    const group = rows.filter(r => r.id === id && r.wpm === speed && r.voice === voice);
    assert.equal(group.length, 20);
    const stats = (values: number[]) => {
      values.sort((a, b) => a - b);
      return [values[0], (values[9]! + values[10]!) / 2, values[19]].join("/");
    };
    console.error(id, voice, speed, group.reduce((n, r) => n + r.win, 0), stats(group.map(r => r.ticks / 60)), stats(group.map(r => r.decisions)));
  }
}
