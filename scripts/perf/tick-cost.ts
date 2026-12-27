/** Node only. Run via heavy.sh --cores=1 node --import tsx scripts/perf/tick-cost.ts.
 * rank | crowd <ids> | record <dir> [count] | matches <dir> | replay <dir> [count].
 * Record once on baseline. Reuse those exact inputs across processes and revisions.
 * Pass the four highest median ids from rank as a comma-separated list to crowd.
 * TICK_CPU=1 uses main-thread CPU milliseconds instead of elapsed time for crowd.
 * TICK_RAW=<prefix> writes per-tick matches arrays (Float64 ms, Int32 bytes, -1 unknown).
 * TICK_STATES=<prefix> writes final replay states for byte comparisons across builds.
 * START=<index> resumes a record/replay job; count is the exclusive end index.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { getHeapStatistics } from "node:v8";
import { performance } from "node:perf_hooks";
import { DEFAULT_SKILLS, visibleSkills } from "../../src/content/data/skill-registry";
import { CHAN_NGUYEN, SIM, matchMode } from "../../src/content/rules";
import { selectMode, STAGES } from "../../src/content/data/stage-m0a";
import { huntSession } from "../../src/content/data/hunt";
import { pathSession } from "../../src/content/data/paths";
import { BORROWED_V1 } from "../../src/content/data/short-modes";
import type { LocalInput, ReplayEntry, ReplayHeader, SimCommand, SkillId, SkillSet, World } from "../../src/content/types";
import { openShortSession } from "../../src/app/short-session";
import { createWorld, step } from "../../src/sim/world";
import { stepSkills } from "../../src/sim/skills";
import { nextActionId, stepCasts } from "../../src/sim/cast";
import { spawnBeast } from "../../src/sim/spawn";
import { hashWorld, hashLocal, hex32 } from "../../src/sim/hash";
import { createLocal, drainLocalCommands, drainLocalEvents, stepLocal } from "../../src/local/index";
import { SURVIVAL_RECORDS, runSurvival, survivalHeader, type SurvivalOptions } from "../balance/survival-bot";
import { runM0a } from "../balance/m0a-bot";

import { matchRulesHash } from "../../src/content/match-rules";
import { createWordsState } from "../../src/sim/words";
import { PRACTICE, practiceLengths } from "../../src/typing/practice";
import { buildDeck } from "../../src/typing/deck";
import { createRng } from "../../src/kit/platform/rng";
import { isClosingTick } from "../../src/sim/realm";

const [job, arg, limit] = process.argv.slice(2);
const threadTime = job === "crowd" && process.env.TICK_CPU === "1";
const now = threadTime ? () => {
  const { user, system } = process.threadCpuUsage();
  return (user + system) / 1000;
} : () => performance.now();
function guard() {
  for (;;) {
    const check = spawnSync("pgrep", ["-f", "[h]eavy.sh --perf"]);
    if (check.status === 1) return;
    if (check.status !== 0) throw Error("Không kiểm tra được pgrep");
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000);
  }
}
const print = (x: unknown) => console.log(JSON.stringify(x));
function stats(values: number[]) {
  const a = values.slice().sort((a, b) => a - b);
  const n = a.length;
  assert(n > 0);
  return { n, mean: a.reduce((s, x) => s + x, 0) / n,
    median: (a[(n - 1) >> 1]! + a[n >> 1]!) / 2, p99: a[Math.ceil(.99 * n) - 1]!, max: a[n - 1]! };
}
function options(seed: number): SurvivalOptions {
  return { seed, preset: "balanced", policy: "stand", bot: "standard", arena: "open",
    skills: DEFAULT_SKILLS, iceRain: "lotus", skillMode: "slots" };
}

// A real wave with a forced population. Raise HP so the same 300 keep moving
// and colliding through the entire volley. No local damage or renderer.
function field(seed: number, skills: SkillSet) {
  const h = survivalHeader({ ...options(seed), skills });
  const w = createWorld(STAGES[h.stageId]!, seed, h);
  step(w, [{ type: "start" }]);
  while (w.phase === "warning") step(w);
  assert.equal(w.phase, "wave");
  w.spawn.pending.length = 0;
  w.survival!.portals.length = w.survival!.portalCount = 0;
  const hero = w.heroes![0]!;
  const types = ["thach-thu", "phong-lang", "thiet-giap-tru", "nham-vien", "phong-lang"] as const;
  const rng = w.rng.spawn;
  while (w.beasts.live < 300) {
    const i = w.beasts.live;
    spawnBeast(w, types[i % types.length]!, "A", { wave: 1,
      x: hero.x + rng.int(-9 * SIM.uPerM, 9 * SIM.uPerM),
      z: hero.z - rng.int(2 * SIM.uPerM, 14 * SIM.uPerM) });
  }
  for (const b of w.beasts.list) b.hp = b.hpMax = 10_000_000;
  w.events.endTick?.();
  w.events.drain();
  return w;
}
function arm(w: World, slot: 2 | 3 | 4 | 5) {
  const { x, z } = w.heroes![0]!;
  w.seats[0]!.chanNguyenPm = CHAN_NGUYEN.full * 1000;
  w.casts.held.push({ actionId: nextActionId(w, 0), seat: 0, slot, wordId: "storm", tick: w.tick,
    channel: "typing", quality: "perfect", origin: { x, z }, aim: { x, z: z - 6 * SIM.uPerM },
    state: "held", heldUntil: w.tick + 180, target: null, node: null });
}

// Isolate skill work from movement. Include resolution and delayed hits.
function rank() {
  const ids = visibleSkills().map(s => s.id);
  const costs = new Map<SkillId, number[]>();
  for (let round = 0; round <= 11; round++) {
    guard();
    for (const id of (round % 2 ? [...ids].reverse() : ids)) {
      const set = [id, ...DEFAULT_SKILLS.filter(x => x !== id)].slice(0, 4) as unknown as SkillSet;
      const w = field(279 + round, set);
      arm(w, 2);
      const start = now();
      for (let i = 0; i < 480; i++, w.tick++) {
        stepCasts(w);
        stepSkills(w);
        w.events.endTick?.();
      }
      const ms = now() - start;
      assert.equal(w.casts.resolved, 1, id);
      if (!round) costs.set(id, []);
      else costs.get(id)!.push(ms);
    }
  }
  print([...costs].map(([id, a]) => ({ id, ...stats(a) })).sort((a,b) => b.median - a.median));
}

guard();
assert(["rank", "crowd", "record", "matches", "replay"].includes(job!), "Expected rank, crowd, record, matches or replay");
if (job === "rank") rank();

type Match = {
  mode: string; header: ReplayHeader; log: ReplayEntry[]; endTick: number;
  checkpoints: { tick: number; world: string; local: string }[];
};
function record(i: number): Match {
  const mode = i < 20 ? "survival" : i < 25 ? "heart"
    : ["twin-tide", "daily-trial", "king-hunt", "hidden-paths"][(i - 25) % 4]!;
  const seed = i < 20 ? i + 1 : i < 25 ? i - 19 : 1 + Math.floor((i - 25) / 4);
  if (mode === "heart") {
    const r = runM0a({ seed, preset: "balanced", bot: "standard", pacing: true,
      skills: DEFAULT_SKILLS, iceRain: "lotus", record: true });
    assert.notEqual(r.outcome, "quit");
    return { mode, header: r.header, log: r.replay!.body, checkpoints: r.checkpoints, endTick: r.endTick };
  }
  const id = "tick-" + seed;
  const opts = options(seed);
  if (mode === "survival") {
    opts.path = seed % 3 === 0 ? "sword" : seed % 3 === 2 ? "sigil" : undefined;
    opts.policy = seed % 2 ? "stand" : "mobile";
  } else {
    const session = mode === "king-hunt" ? huntSession(id, seed, seed % 2 ? 0 : 1, 1)
      : mode === "hidden-paths" ? pathSession(id, seed, Array.from({ length: (seed - 1) % 4 },
        () => seed % 3 ? "safe" as const : "risk" as const), seed % 4 === 1 ? 0 : 1)
      : openShortSession(selectMode(mode), Date.UTC(2026, 0, seed), 0, 80, seed, id)!;
    opts.activity = session.activity;
    opts.seed = session.seed;
    opts.skills = BORROWED_V1;
  }
  const r = runSurvival({ ...opts, recordLog: true });
  assert.notEqual(r.outcome, "timeout");
  return { mode, header: r.header, log: r.log!, checkpoints: r.checkpoints, endTick: r.endTick };
}
function read(i: number): Match {
  const m: Match = JSON.parse(readFileSync(arg + "/" + i + ".json", "utf8"));
  const h = m.header;
  assert.equal(matchRulesHash(STAGES[h.stageId]!, { ...h, fourSkills: true }), h.rulesHash);
  return m;
}
function verify(m: Match, w: World, local: ReturnType<typeof createLocal>) {
  const end = { tick: w.tick, world: hex32(hashWorld(w)), local: hex32(hashLocal(local)) };
  assert.deepEqual(end, m.checkpoints.at(-1), m.mode + "/" + m.header.seed);
  return { mode: m.mode, seed: m.header.seed, rules: m.header.rulesHash, ...end };
}
if (job === "record" || job === "replay") {
  for (let i = Number(process.env.START ?? 0); i < Number(limit ?? 300); i++) {
    guard();
    if (job === "record") {
      const m = record(i);
      writeFileSync(arg + "/" + i + ".json", JSON.stringify(m));
      print({ i, mode: m.mode, seed: m.header.seed, ticks: m.endTick });
    } else {
      const m = read(i);
      print(measureMatch(m, undefined, i));
    }
  }
}

function initCost() {
  const header: number[] = [], deck: number[] = [], world: number[] = [], words: number[] = [];
  const full: number[] = [];
  for (let seed = 1; seed <= 100; seed++) {
    if (seed % 10 === 1) guard();
    const opts = options(seed);
    const start = now(), h = survivalHeader(opts), mid = now();
    const w = createWorld(STAGES[h.stageId]!, seed, h);
    const end = now();
    header.push(mid - start);
    world.push(end - mid);
    full.push(end - start);
    const init = { stage: w.stage, header: h, seed, preset: h.preset, realm: w.stage.realm,
      gPm: w.gPm, seats: h.seats.length, rng: createRng(seed) };
    const a = now();
    createWordsState(init);
    const b = now();
    // Same deck stream and practice options as loadMatch. Verify the isolated deal.
    const dealt = buildDeck(SURVIVAL_RECORDS, 2, Math.min(h.newWordAllowance, PRACTICE.perMatch),
      createRng((seed ^ 0x5eed_dec0) >>> 0).words, {
        practice: { lengths: practiceLengths(h.loadout, h.seats[0]!.profile.e, h.preset), retry: new Set() },
      });
    const c = now();
    assert.deepEqual(dealt, h.deck);
    words.push(b - a);
    deck.push(c - b);
  }
  return { first: full[0], full: stats(full), header: stats(header), world: stats(world),
    words: stats(words), deck: stats(deck) };
}

const heap = () => getHeapStatistics().used_heap_size;
function probeCost() {
  const empty: number[] = [];
  for (let i = 0; i < 2000; i++) {
    const start = heap();
    now(); now();
    empty.push(heap() - start);
  }
  return stats(empty).median;
}
const probe = job === "matches" || job === "crowd" ? probeCost() : 0;
type Spike = { seed: number; tick: number; wave: number; phase: string; live: number;
  ms: number; bytes: number; commands: string[]; events: Record<string, number>; tells: number; strikes: number };
class Samples {
  times: number[] = [];
  sizes: number[] = [];
  worst: Spike[] = [];
  missing = 0;

  // Estimate JS bytes from calibrated V8 heap growth. A collection may reclaim
  // unrelated objects, so never add a GC cycle's entire size to a single tick.
  measure(w: World, commands: SimCommand[]) {
    const tick = w.tick;
    const start = heap();
    const t = now();
    step(w, commands);
    const ms = now() - t;
    let bytes = heap() - start - probe;
    if (bytes < -probe) { this.missing++; bytes = -1; }
    else bytes = Math.max(0, bytes);
    this.times.push(ms);
    this.sizes.push(bytes);
    if (this.worst.length < 10 || ms > this.worst[9]!.ms) {
      const events: Record<string, number> = {};
      for (const e of w.events.lastTick()) {
        const key = "skill" in e && e.skill ? e.type + "/" + e.skill : e.type;
        events[key] = (events[key] ?? 0) + 1;
      }
      this.worst.push({ tick, wave: w.waves.index, seed: w.seed, phase: w.phase, live: w.beasts.live,
        ms, bytes, events, commands: commands.map(c => c.type), tells: w.telegraphs.active.length, strikes: w.skills.strikes.length });
      this.worst.sort((a, b) => b.ms - a.ms);
      if (this.worst.length > 10) this.worst.pop();
    }
  }
  summary() {
    return { ms: stats(this.times), bytes: stats(this.missing ? this.sizes.filter(x => x >= 0) : this.sizes), probe,
      missing: this.missing, worst: this.worst };
  }
}

function measureMatch(m: Match, samples?: Samples, index?: number) {
  const h = m.header;
  const w = createWorld(STAGES[h.stageId]!, h.seed, h);
  const local = createLocal(0, w.stage, w.gPm, matchMode(h));
  const commands: SimCommand[] = [], inputs: LocalInput[] = [];
  let cursor = 0, checkpoint = 0;
  while (w.tick < m.endTick) {
    if (w.tick && w.tick % 6000 === 0) guard();
    commands.length = inputs.length = 0;
    while (cursor < m.log.length && m.log[cursor]!.tick <= w.tick) {
      const entry = m.log[cursor++]!;
      if ("command" in entry) commands.push(entry.command);
      else inputs.push(entry.local);
    }
    const closing = isClosingTick(w, commands);
    assert(!w.talismans?.realm || closing);
    stepLocal(local, w, inputs, closing);
    drainLocalCommands(local);
    drainLocalEvents(local);
    if (samples) samples.measure(w, commands);
    else step(w, commands);
    w.events.drain();
    const mark = m.checkpoints[checkpoint];
    if (mark && mark.tick === w.tick) {
      assert.equal(hex32(hashWorld(w)), mark.world);
      assert.equal(hex32(hashLocal(local)), mark.local);
      checkpoint++;
    }
  }
  assert.equal(checkpoint, m.checkpoints.length);
  assert.equal(cursor, m.log.length);
  if (index !== undefined && process.env.TICK_STATES) {
    const state = JSON.stringify([w, local], (_key, v) => {
      if (v instanceof Map || v instanceof Set) return [...v];
      if (typeof v?.hashState === "function") return v.hashState();
      return v;
    });
    writeFileSync(process.env.TICK_STATES + "." + index + ".json", state);
  }
  return { ...verify(m, w, local), checkpoints: checkpoint };
}
function matches() {
  print({ init: initCost() });
  guard();
  measureMatch(read(0), new Samples());
  for (const mode of ["survival", "heart", "twin-tide", "daily-trial", "king-hunt", "hidden-paths"]) {
    const samples = new Samples(), checks = [];
    const first = mode === "survival" ? 0 : mode === "heart" ? 20 :
      25 + ["twin-tide", "daily-trial", "king-hunt", "hidden-paths"].indexOf(mode);
    for (let i = 0; i < (mode === "survival" ? 20 : 5); i++) {
      guard();
      const m = read(first + i * (first < 25 ? 1 : 4));
      assert.equal(m.mode, mode);
      checks.push(measureMatch(m, samples));
    }
    print({ mode, checks, ...samples.summary() });
    if (process.env.TICK_RAW) {
      writeFileSync(process.env.TICK_RAW + "." + mode + ".ms", new Float64Array(samples.times));
      writeFileSync(process.env.TICK_RAW + "." + mode + ".bytes", new Int32Array(samples.sizes));
    }
  }
}
function crowd(skills: SkillSet) {
  assert.equal(new Set(skills).size, 4);
  assert.equal(skills.length, 4);
  const samples = new Samples(), hashes = [];
  let firstTick = 0;
  for (let seed = 275; seed <= 283; seed++) {
    guard();
    const w = field(seed, skills);
    if (seed === 279) firstTick = w.tick;
    assert.deepEqual(w.seats[0]!.loadout.skills, skills);
    const s = seed < 279 ? new Samples() : samples;
    const commands: SimCommand[] = [];
    for (let i = 0; i < 480; i++) {
      if (i < 12 && i % 3 === 0) arm(w, (2 + i / 3) as 2 | 3 | 4 | 5);
      s.measure(w, commands);
      assert.equal(w.beasts.live, 300);
      w.events.drain();
    }
    assert.equal(w.casts.resolved, 4);
    assert.equal(w.phase, "wave");
    if (s === samples) hashes.push(hex32(hashWorld(w)));
  }
  print({ mode: "crowd", clock: threadTime ? "cpu" : "elapsed", skills, firstTick, hashes, ...samples.summary(), ticks: samples.times, sizes: samples.sizes });
}
if (job === "matches") matches();
if (job === "crowd") crowd(arg!.split(",") as unknown as SkillSet);
