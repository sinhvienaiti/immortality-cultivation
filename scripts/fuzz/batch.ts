import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { play, scenario } from "./match";
import type { SkillId } from "../../src/content/types";

const lane = Number(process.argv[2]);
const root = process.env.OUT!;
if (!root || ![0,1].includes(lane)) throw Error("Set OUT and lane 0/1");
const start = Number(process.argv[3] ?? 0);
const stop = Number(process.argv[4] ?? 3000);
const targets: SkillId[][] = process.argv[5] ? JSON.parse(readFileSync(process.argv[5], "utf8")) : [];
for (let i=start+lane*25;i<stop;i+=50) {
  const file = root + "/lot-" + i + ".json";
  const rows: ReturnType<typeof play>[] = existsSync(file) ? JSON.parse(readFileSync(file,"utf8")) : [];
  const t = Date.now();
  for (let j=i;j<Math.min(stop,i+25);j++) {
    if (rows.some(v=>v.index === j && v.bySeat &&
      // Recheck old rows affected by the Heart hand or co-op targeting change.
      (v.revision === 2 || (v.mode !== "heart" && (v.seats === 1 || (!v.dead && v.end === "victory")))) && v.noise * 20 >= v.total && v.noise * 10 <= v.total * 3)) continue;
    try {
      const c = scenario(j,targets[j-start]);
      const row = play(c, "scripts/fuzz/trace-"+j+".json");
      const old = rows.findIndex(v=>v.index === j);
      if (old >= 0) rows[old] = row;
      else rows.push(row);
      writeFileSync(file+".part", JSON.stringify(rows));
      renameSync(file+".part",file);
    } catch(e) {
      console.error(String(e));
      process.exitCode = 1;
      if (j-i+1-rows.length >= 5) throw e;
    }
  }
  console.log(i, rows.length, rows.filter(r=>r.boss).length, rows.filter(r=>r.end==="victory").length, Date.now()-t);
}
