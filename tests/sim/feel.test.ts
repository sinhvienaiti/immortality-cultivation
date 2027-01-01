import { describe, expect, it } from "vitest";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import { optionsFromUrl } from "../../src/app/app";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { autoRange, campPick, counter, FEEL, feelKill, feelMask, feelWord } from "../../src/sim/feel";

const header = survivalHeader({seed:1, bot:"standard", policy:"stand", preset:"balanced", arena:"open", skills:DEFAULT_SKILLS, iceRain:"lotus"});
const match = () => createMatchRunner({...header, feel:feelMask(null)});

describe("feel=2 solo preview", () => {
  it("is dev only, opt in, independently switchable", () => {
    expect(optionsFromUrl("?feel=2", false).feel).toBeUndefined();
    expect(optionsFromUrl("?off=goal", true).feel).toBeUndefined();
    expect(optionsFromUrl("?feel=2&off=goal,camp", true).feel).toBe(feelMask(null) ^ FEEL.goal ^ FEEL.camp);
    expect(createMatchRunner(header).world).not.toHaveProperty("feel");
  });
  it("keeps the extra range inside waves and replays a real opening", () => {
    const r = match();
    r.send({type:"start"});
    while (r.world.tick < 1300) r.tick();
    expect(r.world.feel!.longShots).toBeGreaterThan(0);
    expect(replayCheck(r).same).toBe(true);
    r.world.feel!.quiet = 240;
    expect(autoRange(r.world,10000)).toBeGreaterThan(10000);
    r.world.phase = "break";
    expect(autoRange(r.world,10000)).toBe(10000);
  });
  it("requires three consecutive clean words and pays each goal once", () => {
    const w = match().world;
    w.phase = "wave"; w.waves.index = 1;
    feelWord(w,0,1); feelWord(w,1,2); feelWord(w,0,1); feelWord(w,0,2);
    expect(w.feel!.primed).toBe(false);
    feelWord(w,0,3);
    expect(w.feel!.primed).toBe(true);
    for (let i=0;i<6;i++) feelWord(w,0,1);
    expect(w.feel!.goals).toBe(1);
  });
  it("allows one optional resource pick without moving the deadline", () => {
    const w = match().world;
    const pick = {type:"camp",seat:0,reward:"qi"} as const;
    expect(campPick(w,pick)).toBe(false);
    w.phase = "break"; w.waves.index = 1; w.phaseEndsAt = 1234;
    expect(campPick(w,pick)).toBe(true);
    expect(w.seats[0]!.chanNguyenPm).toBe(12000);
    expect(campPick(w,{...pick,reward:"gold"})).toBe(false);
    expect(w.phaseEndsAt).toBe(1234);
  });
  it("keeps the skill and word cooldown in sync, throttling repeated blocks", () => {
    const w = match().world;
    const word = w.words.live.find(x=>x.slot===2)!;
    word.state="cooldown"; word.until=500;
    w.skills.seats[0]!.cooldownUntil[2]=500;
    counter(w); counter(w);
    expect(word.until).toBe(380);
    expect(w.skills.seats[0]!.cooldownUntil[2]).toBe(380);
  });
  it("uses a sliding five-second kill window", () => {
    const w = match().world;
    for (const t of [1, 299, 301, 302]) {w.tick=t; feelKill(w);}
    expect([w.feel!.best, w.feel!.bestTick]).toEqual([3,302]);
  });
});
