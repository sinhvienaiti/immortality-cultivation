// xa87: rebaseline after the approved 6 m -> 11 m radius in 0c5514c; see ../xa87-evidence.md.
import { botParams } from "../../src/kit/balance/typist";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { createWorld, allocBeast } from "../../src/sim/world";
import { createLocal } from "../../src/local/index";
import { hashWorldHex } from "../../src/sim/hash";
import { buildTrial } from "../../src/app/trial-build";
import { scoreTrial } from "../../src/app/trial-score";
import { rebuild } from "../../src/app/match";
import { dropTalisman, onTalismanKill, stepTalismans, startRealmCooldown } from "../../src/sim/talismans";
import { stepWords } from "../../src/sim/words";
import { TALISMAN_RULES, SIM } from "../../src/content/rules";
import { BotTrial, trialSources, talismanReady, pickupInput, TalismanMeter } from "../../scripts/balance/survival-trial";
import { chooseWord, runSurvival, survivalHeader, rebuildSurvival, type SurvivalRun } from "../../scripts/balance/survival-bot";
import { key, matrix, talismanMatrix, evaluateTalismans } from "../../scripts/balance/survival-gates";

const base = { seed: 1, preset: "balanced", bot: "standard", policy: "stand" } as const;
const opts = { ...base, skillMode: "talisman", botAsHuman: true } as const;
const setup = () => {
  const world = createWorld(THANH_THACH_AI, 1, survivalHeader(opts));
  const local = createLocal(0, THANH_THACH_AI, world.gPm, "survival");
  return { world, local };
};

describe("T8 trial hand and unchanged slots", () => {
  it.each([["standard", 0.03], ["child", 0.07]] as const)("583d audits %s per-key error rate and trial speed noise", (bot, expectedError) => {
    const hand = new BotTrial(583, bot), text = "water earth wind cloud fire water earth wind";
    const sheet = { kind: "scripture", items: [{ prompt: "Copy", answer: text }], limitMs: 100000, expectedMs: 10000, allowedSlips: 3 } as const;
    let wrong = 0, total = 0;
    const logs: number[] = [];
    for (let i = 0; i < 1000; i++) {
      const answer = hand.answer(sheet, []);
      let cursor = 0;
      answer.keys.forEach((k, j) => {
        if (k.key === "Backspace") {
          cursor--;
          const gap = k.atMs! - answer.keys[j-1]!.atMs!;
          const expectedGap = 12000/answer.sampledWpm! + (answer.keys[j-1]!.key === "Backspace" ? 0 : 250);
          expect(Math.abs(gap-expectedGap)).toBeLessThanOrEqual(1);
        } else { total++; if (k.key !== text[cursor]) wrong++; cursor++; }
      });
      expect(cursor).toBe(text.length);
      const wpm = answer.sampledWpm!;
      logs.push(Math.log(wpm / botParams(bot).wpm));
    }
    expect(Math.abs(wrong / total - expectedError)).toBeLessThan(0.005);
    const mean = logs.reduce((a, b) => a + b, 0) / logs.length;
    const sigma = Math.sqrt(logs.reduce((a, b) => a + (b - mean) ** 2, 0) / logs.length);
    expect(Math.abs(mean)).toBeLessThan(0.025);
    expect(Math.abs(sigma - 0.15)).toBeLessThan(0.02);
  });

  it("draws deterministic independent hands and scores the actual integer timed keys", () => {
    const sheet = { kind: "question", items: [{ answer: "water", wordId: "water", prompt: "Meaning" }], limitMs: 20000, expectedMs: 4000, allowedSlips: 0 } as const;
    const a = new BotTrial(7, "standard"), b = new BotTrial(7, "standard");
    const deck = [{ wordId: "water", text: "water", level: 1, group: "known", mastery: 100, recalls: 5, assumed: false }] as const;
    const draws = Array.from({ length: 50 }, () => a.answer(sheet, deck));
    expect(draws).toEqual(Array.from({ length: 50 }, () => b.answer(sheet, deck)));
    expect(new BotTrial(7, "child").answer(sheet, deck)).not.toEqual(draws[0]);
    expect(new BotTrial(7, "standard", 1).answer(sheet, deck)).not.toEqual(draws[0]);
    for (const d of draws) {
      expect(d.score).toEqual(scoreTrial(sheet, d.keys, d.elapsedMs));
      expect(Number.isInteger(d.elapsedMs)).toBe(true);
      expect(d.keys.every(k => Number.isInteger(k.atMs))).toBe(true);
    }
  });

  it("uses group recall probabilities, child errors and item thinking time", () => {
    const a = new BotTrial(1, "standard"), b = new BotTrial(1, "child");
    expect([a.recallChance({ group: "known", assumed: false }), a.recallChance({ group: "due", assumed: false }), a.recallChance({ group: "weak", assumed: false }), a.recallChance({ group: "learning", assumed: false }), a.recallChance({ group: "new", assumed: true })]).toEqual([9500,8500,8500,7000,9500]);
    expect([a.errorBps, b.errorBps]).toEqual([300,700]);
    const sheet = { kind: "truth", items: [{ answer: "water", wordId: "water", prompt: "restore" }], expectedMs: 4000, limitMs: 20000, allowedSlips: 0 } as const;
    const deck=[{wordId:"water",text:"water",level:1,group:"due",mastery:50,recalls:2,assumed:false}] as const;
    const truth=new BotTrial(18,"standard").answer(sheet,deck);
    const question=new BotTrial(18,"standard").answer({...sheet,kind:"question"},deck);
    expect(truth.elapsedMs-question.elapsedMs).toBe(0);
  });

  it("599 activates every tier with no beasts or HP gate, respecting each team clock", () => {
    const { world, local } = setup();
    for (const id of ["sword-ward", "cloudpiercer", "swordfall-formation"] as const) expect(talismanReady(world, local, id)).toBe(true);
    world.talismans!.realmCooldownUntil = 1;
    expect(talismanReady(world, local, "swordfall-formation")).toBe(false);
    expect(talismanReady(world, local, "sword-ward")).toBe(true);
    world.talismans!.quickCooldownUntil = 1; expect(talismanReady(world, local, "sword-ward")).toBe(false);
    local.hp = 1; expect(talismanReady(world, local, "sword-ward")).toBe(false);
  });

  it("walks to a visible drop only within 3.5 m and outside an encirclement", () => {
    const { world, local } = setup();
    dropTalisman(world, "cloudpiercer", local.x+3*SIM.uPerM, local.z, "small");
    expect(pickupInput(world, local)).toMatchObject({ type: "move-to" });
    world.talismans!.ground[0]!.x=local.x+3.5*SIM.uPerM+1;
    expect(pickupInput(world, local)).toBeUndefined();
    world.talismans!.ground[0]!.x=local.x+3*SIM.uPerM;
    for(let i=0;i<4;i++){ const b=allocBeast(world); b.x=local.x; b.z=local.z; }
    expect(pickupInput(world, local)).toBeUndefined();
  });

  it("599 prioritizes unlocking over upgrades, including a partial pouch", () => {
    const { world, local } = setup(); world.phase = "wave";
    Object.assign(world.heroes![0]!, { x: local.x, z: local.z }); stepWords(world);
    for (const id of ["cloudpiercer", "swordfall-formation", "sword-ward"] as const) {
      dropTalisman(world, id, local.x, local.z, "elite"); stepTalismans(world); stepWords(world);
    }
    const oldest = world.talismans!.pouch[0]![0]!;
    const unlock = world.talismans!.pouch[0]![1]!;
    expect(world.talismans!.pouch[0]).toHaveLength(3);
    expect(talismanReady(world, local, oldest.talisman)).toBe(true);
    expect(chooseWord(world, 0, undefined, local)?.index).toBe(unlock.wordIndex);
    startRealmCooldown(world, false); startRealmCooldown(world, true);
    expect(chooseWord(world, 0, undefined, local)?.slot).toBe(2);
    world.tick = world.talismans!.realmCooldownUntil; stepWords(world);
    expect(chooseWord(world, 0, undefined, local)?.index).toBe(unlock.wordIndex);
    world.talismans!.pouch[0]!.pop();
    expect(chooseWord(world, 0, undefined, local)?.index).toBe(unlock.wordIndex);
  });

  it("reads guarantee provenance before the kill increment, including two kills in a tick", () => {
    const { world } = setup(); const meter = new TalismanMeter(world);
    world.talismans!.pityHalf=TALISMAN_RULES.pity.maxHalfPoints; meter.beforeStep();
    const before=hashWorldHex(world);
    expect(new TalismanMeter(world)).toBeDefined();
    expect(hashWorldHex(world)).toBe(before);
    const b=allocBeast(world); b.tier="small"; b.killedBySeat=0;
    onTalismanKill(world,b);
    expect(meter.guaranteeDrops.size).toBe(1);
    world.talismans!.pityHalf=TALISMAN_RULES.pity.maxHalfPoints-1; meter.beforeStep();
    onTalismanKill(world,b);
    expect(meter.guaranteeDrops.size).toBe(1);
    expect(before).not.toBe(hashWorldHex(world));
  });

  it.each([1,2] as const)("runs %i seat(s) through actual trials and rebuilds identical hashes", seats => {
    const o={ ...opts, seats, maxTicks: 20000, recordLog: true };
    let realSheet=false;
    const a=runSurvival(o,(world)=>{
      if(world.talismans?.realm){ const s=trialSources(); expect(buildTrial(world.talismans.realm,world.header.deck,s.vocab,s.passages).items.length).toBeGreaterThan(0); realSheet=true; }
      return (world.tick>=3000 && (world.talismans?.realm===undefined) && realSheet);
    });
    expect(realSheet).toBe(true);
    expect(a.grades!.length).toBeGreaterThan(0);
    expect(a.stats.rejected).toEqual({});
    expect(a.realTimeMs).toBe(a.endTick*1000/60+a.trialMs!);
    const replay=rebuildSurvival(a);
    expect(replay).toEqual(a.checkpoints.at(-1));
    if(seats===1) expect(rebuild(a.header,a.log!,a.endTick,false).hashes()).toEqual({world:replay.world,local:replay.local});
    const results=a.log!.filter(e=>'command' in e && e.command.type==='trial-result');
    expect(new Set(results.map(e=>'command' in e && e.command.type==='trial-result' ? e.command.seat : -1)).size).toBe(seats);
    expect(new Set(results.slice(0,seats).map(e=>e.tick)).size).toBe(1);
    expect(runSurvival(o,w=>w.tick===a.endTick).checkpoints).toEqual(a.checkpoints);
  });

  it("finishes a full solo match and rebuilds its terminal state", () => {
    const run=runSurvival({...opts,recordLog:true});
    expect(run.outcome).not.toBe("timeout");
    expect(run.grades!.length).toBeGreaterThan(0);
    expect(run.fires).toBe(run.uniqueFires);
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
    expect(rebuild(run.header,run.log!,run.endTick,false).hashes()).toEqual({world:run.checkpoints.at(-1)!.world,local:run.checkpoints.at(-1)!.local});
  });

  it("retains option keys and pins the deliberate xa90 header/results when options are absent", async () => {
    const saved=JSON.parse(readFileSync(new URL("./fixtures/xa52-slots.json",import.meta.url),"utf8"));
    const balanced = matrix(2).filter(o => o.preset === "balanced");
    expect(saved.complete).toBe(true); expect(saved.runs).toHaveLength(balanced.length);
    expect(key(base)).toBe("lac-kiem-tran:balanced:standard:stand:greedy-damage:1");
    expect(key({...base,skillMode:undefined,botAsHuman:undefined,seats:undefined})).toBe(key(base));
    expect(new Set([base,{...base,skillMode:"talisman" as const},{...base,botAsHuman:true},{...base,seats:2 as const}].map(key)).size).toBe(4);
    const signature=createHash("sha256").update(JSON.stringify(matrix().map(survivalHeader))).digest("hex");
    expect(signature).toBe(saved.headerSignature);
    for (const o of balanced) {
      await new Promise<void>(resolve => setImmediate(resolve));
      const expected=saved.runs.find((r:SurvivalRun)=>key(r)===key(o));
      const actual=runSurvival(o);
      for(const field of ["seed","outcome","endTick","damage","checkpoints"] as const) expect(actual[field]).toEqual(expected[field]);
    }
  });

  it("covers solo, idle, relax child and co-op; empty samples cannot pass", () => {
    const m=talismanMatrix(2);
    expect(m.every(o=>o.skillMode==="talisman" && o.botAsHuman)).toBe(true);
    expect(m.some(o=>o.bot==="child" && o.preset==="relax")).toBe(true);
    expect(m.some(o=>o.seats===2)).toBe(true);
    expect(evaluateTalismans([],2).every(g=>!g.pass)).toBe(true);
    expect(survivalHeader({...opts,seats:2}).rulesHash).toBe(survivalHeader(opts).rulesHash);
  });

  it("583c removes CB3 in talisman mode", () => {
    expect(evaluateTalismans([], 1).some(g => g.id === "CB3")).toBe(false);
  });
});
