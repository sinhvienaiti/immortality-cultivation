import { expect, it } from "vitest";
import { measure } from "../../scripts/scripture/measure";

const report = measure(60, 12);

it("A: going from 90 to 98 % accuracy pays more than typing 10 % faster", () => {
  for (const row of report.care) expect(row.accuracyGain, row.wpm + " WPM").toBeGreaterThan(row.speedGain);
});
it("B: a 30 WPM player gets at least 60 % of the chest value of a 90 WPM player", () => {
  for (const row of report.fair) expect(row.share, JSON.stringify(row)).toBeGreaterThanOrEqual(0.6);
});
it("C: mashing always loses", () => {
  for (const run of report.mash) expect(run).toEqual({ ink: 0, chest: 0 });
});
it("the same player always earns more by typing more carefully", () => {
  for (const wpm of [20, 30, 40, 60, 90, 120]) {
    const inks = report.table.filter((row) => row.wpm === wpm).map((row) => row.ink);
    expect(inks).toEqual([...inks].sort((a, b) => a - b));
  }
});
