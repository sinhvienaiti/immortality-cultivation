import { expect, it, vi } from "vitest";
import { freshProgress } from "../../src/app/progress";
import { exitRewards, newRewards } from "../../src/app/progress-screens";
import { recoverGoals } from "../../src/app/goals";
import { recoverRewards } from "../../src/app/rewards";

it("diffs the saved gallery, ignoring the record, duplicate gifts and currency", () => {
  const save = freshProgress();
  const before = { ...save, rewards: recoverRewards({ owned: ["clean"] }) };
  const goals = recoverGoals({ day: 1, weeks: 1, marks: 1, rows: Object.fromEntries(["A01","A02","A09"].map(id =>
    [id, { value: 5, earnedMs: 1, seen: false }])) });
  const after = { ...before, goals, rewards: recoverRewards({ owned: ["clean","return","rescue","set-fire"], count: 3 }) };
  expect(newRewards(before, after).map(i => i.id)).toEqual(["set-fire","A02","A09","A01","weekly","rescue","return","practice"]);
  expect(newRewards(after, after)).toEqual([]);
  expect(newRewards(save, { ...save, rewards: recoverRewards({ count: 1, raw: 45, owned: [] }) })).toEqual([]);
});

it("does not hold the chosen exit on a slow or failed write", async () => {
  vi.useFakeTimers();
  try {
    const slow = exitRewards(new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(1000);
    expect(await slow).toEqual([]);
    expect(await exitRewards(Promise.reject(Error()))).toEqual([]);
  } finally { vi.useRealTimers(); }
});
