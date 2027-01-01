/** Compose journeys over measured rooms. Usage: node --import tsx scripts/balance/hidden-paths.ts <rooms...> */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRng } from "../../src/kit/platform/rng";
import { TRIAL_TOPIC_WORDS } from "../../src/content/data/trial-set";
import { BORROWED_V1 } from "../../src/content/data/short-modes";
import { HIDDEN_PATHS, type PathWay } from "../../src/content/data/paths";
import { answerPath, beginPath, choosePath, currentWord, finishRoom, pathResult, sessionFor, validPathRun } from "../../src/app/path-run";
import { pathVocabulary } from "../../src/app/paths";
import type { PathSample } from "./paths-rooms";

const words = pathVocabulary({
  records: TRIAL_TOPIC_WORDS.map(w => ({ wordId: w.text, text: w.text, level: w.level, group: "known", mastery: 0, recalls: 0 })),
  gloss: new Map(TRIAL_TOPIC_WORDS.map(w => [w.text, { vi: w.vi, ipa: w.ipa }])),
});
const samples = process.argv.slice(2).flatMap(file => readFileSync(file, "utf8").trim().split("\n").map(s => JSON.parse(s) as PathSample));
const seeds = [...new Set(samples.map(r => r.runSeed))];
assert.ok(seeds.length && samples.length === seeds.length * HIDDEN_PATHS.rooms.length);
const ways = HIDDEN_PATHS.commands;
const routes = ways.flatMap(a => ways.flatMap(b => ways.map(c => [a, b, c])));
function journey(seed: number, route: PathWay[]) {
  const recall = createRng(seed).words;
  let run = beginPath({ runId: "measure-" + seed, seed, preset: "balanced", skills: BORROWED_V1 });
  let ticks = 0, questions = 0, right = 0, makeup = false;
  while (run.phase !== "done") {
    assert.ok(validPathRun(run));
    if (run.phase === "fork") {
      run = choosePath(run, route[run.route.length]!);
    } else if (run.phase === "battle") {
      const session = sessionFor(run);
      const row = samples.find(s => s.runSeed === seed && s.seed === session.seed)!;
      assert.equal(row.room, session.activity.room);
      assert.equal(row.way, run.route.at(-1) ?? "safe");
      assert.ok(row.out === "victory" || row.out === "defeat");
      ticks += row.ticks;
      run = finishRoom(run, row.out, row.waves, row.words.filter(w => words.has(w.id)));
    } else {
      makeup ||= run.phase === "makeup";
      const id = currentWord(run);
      assert.ok(id);
      const correct = recall.chance(0.8);
      questions++;
      right += Number(correct);
      run = answerPath(run, correct ? "submit" : "skip", id);
    }
  }
  assert.ok(validPathRun(run));
  const seconds = ticks / 60 + run.route.length * 20 + questions * 8;
  return { seed, plan: route.map(w => w[0]).join(""), ...pathResult(run), ticks, questions, right, makeup, seconds };
}

const matrix = seeds.flatMap(seed => routes.map(route => journey(seed, route)));
const random = seeds.map(seed => {
  const rng = createRng(seed).ai;
  const plan = Array.from({ length: 3 }, () => rng.chance(0.5) ? "s" : "r").join("");
  return matrix.find(row => row.seed === seed && row.plan === plan)!;
});
function report(label: string, runs: typeof matrix) {
  const t = runs.filter(r => r.passed).map(r => r.seconds).sort((a, b) => a - b);
  const median = (t[Math.floor((t.length - 1) / 2)]! + t[Math.floor(t.length / 2)]!) / 2;
  const sum = (key: "seals" | "right" | "questions") => runs.reduce((n, r) => n + r[key], 0);
  console.error([label, t.length, runs.length, median.toFixed(2), (sum("seals") / runs.length).toFixed(2),
    runs.filter(r => r.bonus).length, sum("right"), sum("questions")].join("\t"));
}
for (const plan of new Set(matrix.map(r => r.plan))) report(plan, matrix.filter(r => r.plan === plan));
report("random", random);
report("all", matrix);
for (const r of matrix) console.log(JSON.stringify({ ...r, random: random.includes(r) }));
