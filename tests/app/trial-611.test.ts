import { describe, expect, it } from "vitest";
import { readProgress, liveAccuracy } from "../../src/ui/realm/session";
import { scoreTrial } from "../../src/app/trial-score";
import { gradeTrial } from "../../src/sim/realm";
import { BotTrial } from "../../scripts/balance/survival-trial";
import type { TrialSheet } from "../../src/app/trial-build";
const sheet = (kind: TrialSheet["kind"] = "scripture"): TrialSheet => ({kind, limitMs: 20000, expectedMs: 6000, allowedSlips: 1,
  items: kind === "scripture" ? [{prompt: "Copy", answer: "cat dog"}] : [{prompt: "Choose", answer: "cat", choices: ["cat", "dog", "ant", "bird"]}]});
const keys = (raw: string[]) => raw.map((key, i) => ({key, atMs: (i+1)*100}));
describe("611 final-string scoring", () => {
  it("repairs the active item, counts fixed keys and never erases a submitted word", () => {
    const raw = keys([..."cax", "Backspace", ..."t dog"]);
    expect(scoreTrial(sheet(), raw, 6000)).toMatchObject({slips: 0, corrected: 1, accBps: 10000});
    expect(readProgress(sheet(), keys([..."cat ", "Backspace"]))).toMatchObject({item: 1, current: ""});
    expect(scoreTrial(sheet(), keys([..."cxx dog"]), 6000)).toMatchObject({slips: 1, accBps: 7142});
  });
  it("does not award an untyped separator when a scripture log ends mid-sentence", () => {
    expect(scoreTrial(sheet(),keys([..."cat"]),20000)).toMatchObject({accBps:4285,slips:1,timedOut:true});
  });
  it("retains scripture submission at the exact deadline with a permitted final slip", () => {
    expect(scoreTrial(sheet(),keys([..."cat dig"]),20000)).toMatchObject({accBps:8571,slips:1,timedOut:false});
  });
  it("restores live jade after deleting a wrong letter", () => {
    expect(readProgress(sheet(), keys([..."cax"])).slips).toBe(1);
    const p = readProgress(sheet(), keys([..."cax", "Backspace"]));
    expect(p.slips).toBe(0); expect(liveAccuracy(sheet(), p)).toBe(100);
  });
  it.each(["question", "mend"] as const)("%s permits editing a prefix and submits only a whole choice or Enter", kind => {
    const s = sheet(kind);
    expect(readProgress(s, keys([..."do"]))).toMatchObject({item: 0, complete: false});
    expect(readProgress(s, keys([..."do", "Backspace", "Backspace", ..."cat"]))).toMatchObject({item: 1, complete: true});
    expect(scoreTrial(s, keys([..."ca", "Enter"]), 6000)).toMatchObject({slips: 1, questionErrors: 1, accBps: 6666});
  });
  it.each(["scripture", "question", "mend", "truth"] as const)("%s view and scorer agree on submitted strings", kind => {
    const s = sheet(kind), raw = keys(kind === "scripture" ? [..."cax", "Backspace", ..."t dog", "Enter"] : [..."cax", "Backspace", "t", "Enter"]);
    const p = readProgress(s, raw), result = scoreTrial(s, raw, 6000);
    expect(p.complete).toBe(true); expect(p.slips).toBe(result.slips);
    expect(Math.floor(liveAccuracy(s,p)*100)).toBe(result.accBps);
    expect(result.corrected).toBe(1);
    expect(gradeTrial([{type: "trial-result", seat: 0, uid: 1, ...result, quit: false}], {kind, tier: "mortal", allowedSlips: 0}).grade).toBe("mastery");
  });
  it("retains 65% child recognition", () => {
    const bot=new BotTrial(611,"child");
    const noticed=Array.from({length:2000},()=>bot.correctionDelay()).filter(d=>d!==null);
    expect(noticed.length/2000).toBeGreaterThanOrEqual(.60); expect(noticed.length/2000).toBeLessThanOrEqual(.70);

  });
  it("recognizes standard errors at 85% ±5% on 2000 seeded errors", () => {
    const bot = new BotTrial(611, "standard");
    const delays = Array.from({length: 2000}, () => bot.correctionDelay());
    const noticed = delays.filter(d => d !== null);
    expect(noticed.length/2000).toBeGreaterThanOrEqual(.80); expect(noticed.length/2000).toBeLessThanOrEqual(.90);
    expect(new Set(noticed)).toEqual(new Set([0,1,2]));
    for (const mode of ["always-novice", "always-heaven"] as const) expect(new BotTrial(611,"standard",0,mode).answer(sheet(),[]).keys.some(k=>k.key==="Backspace")).toBe(false);
  });
});
