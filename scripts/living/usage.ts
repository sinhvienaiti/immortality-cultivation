// Count actual local casts in the four-slot golden scenarios, including the base word.
import { strict as assert } from "node:assert";
import { FOUR_CASES, LOTUS_CASES } from "../balance/four-skills-golden";
import { runSurvival } from "../balance/survival-bot";
import { skillIn } from "../../src/content/data/skill-registry";

assert(process.argv.includes("--jobs=2"));
const counts = new Map<string,number>();
for (const options of [...FOUR_CASES,...LOTUS_CASES]) {
  const seen = new Set<number>();
  runSurvival({...options, xd01:{
    release:()=>true, choose:(_,w)=>w,
    observe(w) {
      for (const e of w.events.lastTick()) {
        if (e.type!=="cast" || e.seat!==0 || e.state!=="resolved" || seen.has(e.actionId)) continue;
        const id = e.skill ?? (typeof e.slot === "number" ? skillIn(w.header.loadout,e.slot).id : null);
        if (!id || id==="phi-kiem") continue;
        seen.add(e.actionId);
        counts.set(id,(counts.get(id)??0)+1);
      }
    },
  }});
}
console.log([...counts].sort((a,b)=>b[1]-a[1]));
