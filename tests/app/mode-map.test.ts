import { it, expect } from "vitest";
import { destinations, modeRecord, route } from "../../src/ui/mode-map";
import { MODES, selectMode } from "../../src/content/data/stage-m0a";
import { freshProgress } from "../../src/app/progress";
import { optionsFromUrl } from "../../src/app/app";

it("routes every title to its existing mode, with Classic first", () => {
  expect(route).toEqual(["survival", "king-hunt", "daily-trial", "word-garden", "twin-tide", "hidden-paths"]);
  expect(new Set([...route, "heart"])).toEqual(new Set(MODES.filter(m => !m.hidden).map(m => m.id)));
  for (const { id, hidden } of MODES) {
    if (hidden) { expect(selectMode(id).id).not.toBe(id); continue; }
    expect(selectMode(optionsFromUrl("?mode=" + id, false).mode).id).toBe(id);
    expect(destinations[id].goal.split(/\s+/).length).toBeLessThanOrEqual(9);
    expect(modeRecord(freshProgress(), id)).toBe("");
  }
});

it("keeps stars, waves, seals and skill slots separate", () => {
  const row = { played: 1, won: 0, bestStars: 0, bestWaves: 4, bestKills: 40 };
  const save = { ...freshProgress(), records: { survival: row, heart: { ...row, bestStars: 1 } },
    short: { lastDay: 0, stamps: [], daily: { a: { passed: true, seals: 3, good: 12, total: 13 } }, twin: { learn: 5 } } };
  expect(modeRecord(save, "heart")).toBe("Best 1 star");
  expect(modeRecord(save, "survival")).toBe("Old Classic · Best 4 waves");
  expect(modeRecord({ ...save, records: { ...save.records, "survival-souls": { ...row, bestStars: 2 } } }, "survival"))
    .toBe("Best 2 stars  /  Old Classic · Best 4 waves");
  expect(modeRecord(save, "daily-trial")).toBe("Best 3 seals");
  expect(modeRecord(save, "twin-tide")).toBe("Best 5 skill slots");
  expect(modeRecord(save, "word-garden")).toBe("");
});
