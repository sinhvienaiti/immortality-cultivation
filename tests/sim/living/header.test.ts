import { expect, it } from "vitest";
import { checkActivity, matchRulesHash } from "../../../src/content/match-rules";
import { THANH_THACH_AI } from "../../../src/content/data/stage-m0a";
import { livingHeader } from "../../../src/sim/living/common";
import { createDragon } from "../../../src/sim/living/dragon";
import { createEcho } from "../../../src/sim/living/echo";
import { createRunaway } from "../../../src/sim/living/runaway";

it("selects a band once, binds its rules to the activity and rejects forged headers", () => {
  const h = livingHeader("echo-forge", 12, 53, true);
  expect([12, 29, 30, 52, 53, 120].map(w => livingHeader("word-dragon", 0, w).activity.band))
    .toEqual([25, 25, 35, 35, 70, 70]);
  expect(createEcho(JSON.parse(JSON.stringify(h)))).toEqual(createEcho(h));
  expect(() => createRunaway(h)).toThrow();
  expect(() => createDragon(h)).toThrow();
  for (const update of [{ seed: -1 }, { stageId: "other" }, { activity: { ...h.activity, band: 25 } },
    { activity: { ...h.activity, v: 2 } }, { activity: { ...h.activity, id: "word-dragon" } }]) {
    expect(() => checkActivity({ ...h, ...update } as typeof h)).toThrow();
  }
  const activities = [livingHeader("word-dragon", 1, 25), livingHeader("runaway-words", 1, 25),
    livingHeader("echo-forge", 1, 25), livingHeader("echo-forge", 1, 25, true)];
  expect(new Set(activities.map(a => a.rulesHash)).size).toBe(4);
  for (const a of activities) {
    expect(matchRulesHash(THANH_THACH_AI, a)).toBe(a.rulesHash);
    expect(a.rulesHash).not.toBe(matchRulesHash(THANH_THACH_AI));
  }
});

it("binds only Runaway to integer WPM and rejects a rehashed mixed header", () => {
  const h = livingHeader("runaway-words",1,30);
  expect(h.activity).toEqual({id:"runaway-words",v:1,wpm:30,voice:false});
  expect(h.rulesHash).not.toBe(livingHeader("runaway-words",1,31).rulesHash);
  for (const change of [{band:35},{wpm:30.1},{wpm:0},{wpm:151},{wpm:undefined}]) {
    const activity = {...h.activity,...change} as typeof h.activity;
    expect(() => checkActivity({...h,activity,rulesHash:matchRulesHash(THANH_THACH_AI,{activity})})).toThrow();
  }
  const d = livingHeader("word-dragon",2,30);
  expect(() => checkActivity({...d,activity:{...d.activity,wpm:30}} as typeof d)).toThrow();
  const periods = Array.from({length:16},(_,i)=>createRunaway(livingHeader("runaway-words",1,i+20)).interval);
  expect(new Set(periods).size).toBeGreaterThan(12);
});
