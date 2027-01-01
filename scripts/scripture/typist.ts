/** A seeded typist: types a run's words at a given rhythm and key accuracy, fixing most slips at once. */
import { RngStream } from "../../src/kit/platform/rng";
import { Engine, type EngineConfig, type EngineEvent, type EngineInput, type RunSummary } from "../../src/scripture/sim/engine";

export interface Typist { readonly wpm: number; readonly accuracy: number; readonly seed: number; /** Share of slips fixed with Backspace. */ readonly fixes?: number }

const LETTERS = "etaoinshrdlucmfwypvbgkqjxz";

export function typeRun(config: EngineConfig, typist: Typist): { summary: RunSummary; inputs: EngineInput[]; events: EngineEvent[] } {
  const engine = new Engine(config);
  const rng = new RngStream(typist.seed);
  const inputs: EngineInput[] = [];
  const events: EngineEvent[] = [];
  let t = 1000;
  const send = (input: EngineInput) => { inputs.push(input); events.push(...engine.input(input)); };
  const wait = () => { t += Math.round((12_000 / typist.wpm) * (0.7 + 0.6 * rng.float())); };
  while (!engine.ended) {
    const word = engine.words[engine.index]!;
    const pos = word.typed.length;
    const want = word.target[pos] ?? " ";
    wait();
    if (want !== " " && rng.float() * 100 >= typist.accuracy) {
      let c = LETTERS[rng.int(0, 25)]!;
      if (c === want) c = c === "e" ? "r" : "e";
      send({ k: "char", c, t });
      if (!engine.ended && rng.chance(typist.fixes ?? 0.8)) { wait(); send({ k: "back", t }); }
    } else send({ k: "char", c: want, t });
  }
  const end = events.find((event) => event.type === "end");
  if (end?.type !== "end") throw new Error("typist: the run did not end");
  return { summary: end.summary, inputs, events };
}

/** Hits random keys as fast as the hands allow. */
export function mashRun(config: EngineConfig, seed: number): RunSummary {
  const engine = new Engine(config);
  const rng = new RngStream(seed);
  for (let t = 1000; ; t += rng.int(40, 90)) {
    const end = engine.input({ k: "char", c: rng.chance(0.18) ? " " : LETTERS[rng.int(0, 11)]!, t }).find((event) => event.type === "end");
    if (end?.type === "end") return end.summary;
  }
}
