/** The reward table of section 5.5 over the simulated typists. */
import { RngStream } from "../../src/kit/platform/rng";
import { FALLBACK_TEXT } from "../../src/scripture/data/fallback";
import type { EngineConfig } from "../../src/scripture/sim/engine";
import { median } from "../../src/scripture/sim/score";
import { randomWords, toWords } from "../../src/scripture/sim/texts";
import { mashRun, typeRun } from "./typist";

export const SPEEDS = [20, 30, 40, 60, 90, 120] as const;
export const ACCURACIES = [80, 90, 96, 99] as const;
const POOL = toWords(FALLBACK_TEXT).map((word) => word.toLowerCase().replace(/[^a-z]/g, "")).filter((word) => word.length > 1);

export const config = (seed: number, seconds: number, usual: number | null): EngineConfig => ({
  seed, mode: "time", size: seconds, textId: null, usual, more: 1, repeat: 1, bonus: 1,
  words: randomWords(POOL, seconds * 6, new RngStream(seed)),
});

export interface Cell { wpm: number; accuracy: number; net: number; ink: number; chest: number; golden: number }

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

export function cell(wpm: number, accuracy: number, usual: number | null, seconds: number, runs: number): Cell {
  const list = Array.from({ length: runs }, (_, i) => typeRun(config(i + 1, seconds, usual), { wpm, accuracy, seed: 7000 + i }));
  return {
    wpm, accuracy,
    net: mean(list.map((run) => run.summary.wpm)),
    ink: mean(list.map((run) => run.summary.ink)),
    chest: mean(list.map((run) => run.summary.chest)),
    golden: mean(list.map((run) => run.events.filter((event) => event.type === "golden" && event.phase === "won").length)),
  };
}

/** The player's usual WPM at this rhythm and accuracy (the median of ten runs, as the store keeps it). */
export const usualOf = (wpm: number, accuracy: number, seconds: number): number =>
  median(Array.from({ length: 10 }, (_, i) => typeRun(config(900 + i, seconds, null), { wpm, accuracy, seed: 40 + i }).summary.wpm))!;

export interface Report {
  table: Cell[];
  /** Per speed: what 90 → 98 % accuracy gains, and what +10 % speed gains. */
  care: { wpm: number; accuracyGain: number; speedGain: number }[];
  /** Chest value of 30 WPM over 90 WPM in the same minutes, per accuracy and run length. */
  fair: { accuracy: number; seconds: number; share: number }[];
  mash: { ink: number; chest: number }[];
}

export function measure(seconds = 60, runs = 20): Report {
  const table = SPEEDS.flatMap((wpm) => ACCURACIES.map((accuracy) => cell(wpm, accuracy, usualOf(wpm, accuracy, seconds), seconds, runs)));
  const care = SPEEDS.map((wpm) => {
    const usual = usualOf(wpm, 90, seconds);
    const base = cell(wpm, 90, usual, seconds, runs).ink;
    return { wpm, accuracyGain: cell(wpm, 98, usual, seconds, runs).ink / base, speedGain: cell(wpm * 1.1, 90, usual, seconds, runs).ink / base };
  });
  const fair = [60, 120].flatMap((length) => [90, 96, 99].map((accuracy) => {
    const slow = cell(30, accuracy, usualOf(30, accuracy, length), length, runs).chest;
    const fast = cell(90, accuracy, usualOf(90, accuracy, length), length, runs).chest;
    return { accuracy, seconds: length, share: fast === 0 ? 1 : slow / fast };
  }));
  const mash = Array.from({ length: 30 }, (_, i) => { const run = mashRun(config(i, seconds, null), i); return { ink: run.ink, chest: run.chest }; });
  return { table, care, fair, mash };
}
