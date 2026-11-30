/** 647: đối chứng 200 ô + 200 quạt, không cần khởi tạo sân mở đang chờ nới heap. */
import { writeFileSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { matrix, key, fanGateMarkdown } from "./survival-gates";
import type { SurvivalOptions, SurvivalRun } from "./survival-bot";
const baseline=JSON.parse(readFileSync("../../docs/codex-queue/578-baseline-slots.json","utf8")) as {runs:SurvivalRun[]};
const options=matrix().flatMap(o=>[{...o,measureArena:true},{...o,arena:"fan" as const,measureArena:true}]);
const runs:SurvivalRun[]=[];
const stem=process.argv[2]??"647-controls";
if(!/^647-[a-zA-Z0-9-]+$/.test(stem))throw new Error("Tên kết quả phải thuộc 647-*");
let next=0;
const worker=(o:SurvivalOptions):Promise<SurvivalRun>=>new Promise((resolve,reject)=>{
 const child=spawn(process.execPath,["--import","tsx","scripts/balance/survival-bot.ts",JSON.stringify(o)],{stdio:["ignore","pipe","pipe"]});
 let stdout="",stderr="";
 child.stdout.on("data",b=>stdout+=b);child.stderr.on("data",b=>stderr+=b);child.on("error",reject);
 child.on("close",code=>{if(code)reject(new Error(stderr));else{try{resolve(JSON.parse(stdout));}catch(e){reject(e);}}});
});
await Promise.all(Array.from({length:4},async()=>{while(next<options.length){runs.push(await worker(options[next++]!));if(runs.length%20===0)console.log(`${runs.length}/${options.length}`);}}));
const old=runs.filter(r=>!r.arena),fan=runs.filter(r=>r.arena==="fan"),mismatches:string[]=[];
for(const r of old){const expected=baseline.runs.find(e=>key(e)===key(r));for(const field of ["seed","checkpoints","outcome","endTick","damage"] as const)if(JSON.stringify(r[field])!==JSON.stringify(expected?.[field]))mismatches.push(`${key(r)}:${field}`);}
const prior=readFileSync("../../docs/codex-queue/602-gates.md","utf8");
const fanMismatches=fanGateMarkdown(old,fan,[],[],4,0).split("\n").filter(l=>/^\| (CB|Tới|Thú)/.test(l)&&!prior.split("\n").includes(l));
const result={legacyMatches:old.length,mismatches,fanMatches:fan.length,fanMismatches};
writeFileSync(`scripts/balance/${stem}.json`,JSON.stringify({runs,...result})+"\n");
writeFileSync(`scripts/balance/${stem}-summary.json`,JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result));if(mismatches.length||fanMismatches.length)process.exitCode=1;
