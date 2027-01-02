import { expect, it } from "vitest";
import { BACKUP, dayOf, freshSave, KEY, loadSave, playedOnce, repeatAt, takeOptions, upgrade, writeSave } from "../../src/scripture/store";

it("refuses empty or unrecognisable imports without resetting the player's choices", () => {
  const save = freshSave();
  save.options.theme = "night";
  for (const options of [{}, { unknown: 1 }, { place: "sea", mode: "bogus" }]) {
    expect(takeOptions(save, JSON.stringify({ scripture: 1, options }))).toBe(false);
    expect(save.options.theme).toBe("night");
  }
});

it("keeps an unusable custom text for editing without opening a zero-word page", () => {
  for (const textLanguage of ["en", "vi"]) {
    const save = upgrade({ v: 1, text: "🌙", options: { mode: "custom", textLanguage } })!;
    expect([save.options.mode, save.text]).toEqual(["time", "🌙"]);
  }
});

it("discards fractional array indices from saves and keeps valid progress", () => {
  const now = new Date(2027, 0, 2, 12).getTime();
  const save = upgrade({ v: 1, lessons: { 1: 1.5, 2: 2 }, repeats: { day: dayOf(now), played: { page: 0.5 } } })!;
  expect(repeatAt(save, "page", now)).toBe(1);
  expect(save.lessons).toEqual({ 2: 2 });
  playedOnce(save, "page", now);
  playedOnce(save, "page", new Date(2027, 0, 3).getTime());
  expect(save.repeats.played).toEqual({ page: 1 });
});

it("a version tag alone cannot displace a readable backup", () => {
  const backup = JSON.stringify({ v: 1, lifetime: 322 });
  const data = new Map([[KEY, '{"v":1}'], [BACKUP, backup]]);
  const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); return true; } };
  const save = loadSave(store);
  expect(save.lifetime).toBe(322);
  writeSave(save, store);
  expect(data.get(BACKUP)).toBe(backup);
});
