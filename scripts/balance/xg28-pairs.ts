import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { runSurvival } from "./survival-bot";

// xg27's normal card policy. Run before and after with the same seed and profile.
const version = process.argv[2];
if (version !== "before" && version !== "after") throw Error("before|after");
const file = ".xg28-" + version + ".jsonl";
const done = new Set(existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line).key) : []);
for (let seed = 1; seed <= 200; seed++) {
  for (const [wpm, bot] of [[20, "novice"], [35, "standard"], [60, "fast"]] as const) {
    const key = wpm + "-" + seed;
    if (done.has(key)) continue;
    const run = runSurvival({seed, bot, wpm, policy:"stand", arena:"open", skills:DEFAULT_SKILLS, preset:"balanced", iceRain:"lotus",
      evenHits: 1, ...(version === "after" ? { hitArea: 1 as const } : {})});
    if (run.header.seats[0]!.profile.e !== wpm || run.header.evenHits !== 1 ||
        run.header.hitArea !== (version === "after" ? 1 : undefined)) throw Error(key);
    appendFileSync(file, JSON.stringify({key, outcome:run.outcome, win:Number(run.outcome === "victory"), tick:run.endTick,
      hash:run.header.rulesHash, last:run.checkpoints.at(-1)})+"\n");
  }
}

if (existsSync(".xg28-before.jsonl") && existsSync(".xg28-after.jsonl")) {
  const read = (v:string) => {
    const rows = new Map<string,number>();
    for (const line of readFileSync(".xg28-"+v+".jsonl","utf8").trim().split("\n").filter(Boolean)) {
      const {key,win}=JSON.parse(line);
      if(rows.has(key) || ![0,1].includes(win)) throw Error(key);
      rows.set(key,win);
    }
    return rows;
  };
  const a=read("before"), b=read("after");
  if(a.size===600 && b.size===600) for(const wpm of [20,35,60]) {
    let before=0, after=0, up=0, down=0;
    const n=200;
    for(let seed=1;seed<=n;seed++) {
      const key=wpm+"-"+seed, x=a.get(key), y=b.get(key);
      if(x===undefined || y===undefined) throw Error(key);
      before+=x; after+=y; up+=Number(y>x); down+=Number(y<x);
    }
    // Paired t interval (df=199), one signed difference per seed, in percentage points.
    const delta=100*(up-down)/n;
    // No discordant pairs: bound the absolute difference by the exact
    // one-sided 95% upper bound on the probability of discordance.
    const half=up+down===0 ? 100*(1-.05**(1/n)) : 100*1.9719565*Math.sqrt((up+down-(up-down)**2/n)/(n*(n-1)));
    console.log(JSON.stringify({wpm,before,after,up,down,delta,ci:[delta-half,delta+half],
      alert:Math.abs(delta)>3 && Math.abs(delta)>half}));
  }
}
