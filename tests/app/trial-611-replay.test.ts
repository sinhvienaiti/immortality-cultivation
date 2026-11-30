import { expect, it } from "vitest";
import { createMatchRunner, rebuild, replayCheck } from "../../src/app/match";
import { scoreTrial, trialKeysDigest } from "../../src/app/trial-score";
import { buildTrial } from "../../src/app/trial-build";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import { BotTrial, trialSources } from "../../scripts/balance/survival-trial";
import { liveWords } from "../../src/sim/words";
import { gradeTrial } from "../../src/sim/realm";

it("611 exports Backspace in trial-keys, reproduces scoring and rebuilds the real closing grade", () => {
  const runner = createMatchRunner(survivalHeader({seed: 2, preset: "relax", bot: "standard", policy: "stand", skillMode: "talisman"}));
  runner.send({type: "start"});
  for (let frame=0;frame<14000 && !runner.finished;frame++) {
    const w=runner.world;
    if (w.cardOffer) runner.send({type: "card", seat: 0, pick: w.cardOffer.pick, choice: "pass"});
    const realm=w.talismans!.realm;
    if (realm) {
      const sources=trialSources(), sheet=buildTrial(realm,w.header.deck,sources.vocab,sources.passages);
      const answer=new BotTrial(611,"standard",0,"always-heaven").answer(sheet,w.header.deck);
      const names=["x","Backspace",...answer.keys.map(k=>k.key)];
      const keys=names.map((key,i)=>({key,atMs:Math.floor(answer.elapsedMs*(i+1)/names.length)}));
      const scored=scoreTrial(sheet,keys,answer.elapsedMs), {corrected,...score}=scored;
      expect(corrected).toBe(1); expect(score.slips).toBe(0);
      const before=runner.hashes();
      runner.recordTrialKeys({seat: 0,uid:realm.uid,keys,vocabVersion:sources.versions.vocabulary,textsVersion:sources.versions.typingTexts});
      expect(runner.hashes()).toEqual(before);
      expect(runner.send({type: "trial-result",seat:0,uid:realm.uid,...score,quit:false})).toBe(true);
      runner.tick();
      const close=runner.drain().find(e=>e.type==="realm-close");
      expect(close).toMatchObject({grade:gradeTrial([{type:"trial-result",seat:0,uid:realm.uid,...score,quit:false}],realm).grade});
      const replay=JSON.parse(JSON.stringify(runner.replay()));
      const saved=replay.trialKeys[0].keys;
      expect(saved).toContainEqual(expect.objectContaining({key:"Backspace"}));
      expect(scoreTrial(sheet,saved,answer.elapsedMs)).toEqual(scored);
      expect(trialKeysDigest(saved)).toBe(score.keysDigest);
      const command=replay.body.find((e:any)=>e.command?.type==="trial-result").command;
      expect(command.keysDigest).toBe(score.keysDigest); expect(command).not.toHaveProperty("corrected");
      const rebuilt=rebuild(runner.header,replay.body,runner.world.tick,runner.localStepped);
      expect(rebuilt.hashes()).toEqual(runner.hashes());
      expect(rebuilt.drain().filter(e=>e.type==="realm-close").at(-1)).toMatchObject({grade:close!.grade});
      expect(replayCheck(runner).same).toBe(true); runner.stop(); return;
    }
    const ground=w.talismans!.ground[0]; if(ground) runner.input({type:"move-to",point:{x:ground.x,z:ground.z}});
    const locked=w.words.seats[0]!.locked;
    const word=locked>=0?w.words.live[locked]:liveWords(w,0).find(e=>e.slot!==1)??liveWords(w,0)[0];
    if(word) runner.send({type:"key",seat:0,letter:word.text.charCodeAt(word.typed)-97,ms:w.tick*17,origin:{x:runner.local.x,z:runner.local.z},aim:word.slot===1?null:{x:0,z:0}});
    if(w.phase==="break") runner.send({type:"continue"});
    runner.tick(); runner.drain();
  }
  throw new Error("No real realm opened");
},30000);
