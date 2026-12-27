import { afterEach, describe, expect, it } from "vitest";
import type { ReplayHeader } from "../../src/content/types";
import { HASH_SKIP, hashLocalHex, hashWorldHex, hashedFloats } from "../../src/sim/hash";
import { runLog } from "../../src/sim/world";
import { createMatchRunner, rebuild } from "../../src/app/match";
import { runSurvival, rebuildSurvival } from "../../scripts/balance/survival-bot";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";

const header = (extra: Partial<ReplayHeader> = {}) => testHeader({ mode: "survival", arena: "open", deck: coldDeck(), ...extra });
describe("602b open arena", () => {
  afterEach(() => new Promise<void>(resolve => setImmediate(resolve)));
  it.each([undefined,"talisman"] as const)("replays live/runLog/rebuild for %s", skillMode => {
    const h=header({skillMode}), live=createMatchRunner(h);live.send({type:"start"});
    for(let i=0;i<1200;i++){if(i%100===0)live.input({type:"arrows",mask:[1,8,4,2][Math.floor(i/100)%4]!});live.tick();}
    const replay=runLog(h,live.log,1200),copy=rebuild(h,live.log,1200,false);
    expect(copy.hashes()).toEqual(live.hashes());expect({world:hashWorldHex(replay.world),local:hashLocalHex(replay.local)}).toEqual(live.hashes());
    expect(live.world.arena).toBe("open");expect(hashedFloats(live.world,HASH_SKIP)).toEqual([]);
  });
  it.each([undefined,"talisman"] as const)("replays a full open match with generals/boss/formation for %s", skillMode => {
    let general=false,boss=false,formation=false,pearl=false;
    // xa166 changes loot timing; seed 1 exercises Formation in talisman mode.
    const run=runSurvival({seed:skillMode === "talisman" ? 1 : 10,preset:"balanced",bot:"fast",policy:"stand",arena:"open",skillMode,recordLog:true,...(skillMode === undefined ? {swordKey2:"twin-pearl" as const} : {})},w=> {
      general ||= w.beasts.list.some(b=>b.general); boss ||= w.beasts.list.some(b=>b.boss);
      formation ||= w.skills.zones.length>0; pearl ||= (w.skills.twinPearl?.casts.length??0)>0;
      return false;
    });
    expect(general).toBe(true);expect(boss).toBe(true);expect(formation).toBe(true);
    if(skillMode===undefined)expect(pearl).toBe(true);
    const expected={world:run.checkpoints.at(-1)!.world,local:run.checkpoints.at(-1)!.local};
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
    const replay=runLog(run.header,run.log!,run.endTick);
    expect({world:hashWorldHex(replay.world),local:hashLocalHex(replay.local)}).toEqual(expected);
    expect(rebuild(run.header,run.log!,run.endTick,false).hashes()).toEqual(expected);
    expect(hashedFloats(replay.world,HASH_SKIP)).toEqual([]);
  });
});
