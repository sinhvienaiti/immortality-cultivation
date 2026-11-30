/** Exactly one approved extra point, sharing the full 240-run population with the main gates. */
import { spawn } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { evaluateTalismans, gateSignature, key, talismanMatrix, type GateLine, type GateReport } from "./survival-gates";
import type { SurvivalRun } from "./survival-bot";
interface Extra { dropScale: 1; signature: string; complete: boolean; runs: SurvivalRun[]; gates: GateLine[]; elapsedSeconds: number }
export async function main() {
  const path=new URL("../../../../docs/codex-queue/583c-gates.json",import.meta.url);
  const report=JSON.parse(await readFile(path,"utf8")) as GateReport & { extraDropPoint?: Extra };
  if(!report.complete || report.ticket!=="583c") throw new Error("583c main population must finish first");
  const tasks=talismanMatrix(), signature=await gateSignature(tasks,true);
  if(report.signature!==signature) throw new Error("583c source changed since main gates");
  const extra=report.extraDropPoint?.signature===signature ? report.extraDropPoint
    : {dropScale:1 as const, signature, complete:false, runs:[], gates:[], elapsedSeconds:0};
  report.extraDropPoint=extra;
  const pending=tasks.filter(o=>!extra.runs.some(r=>key(o)===key(r)));
  const started=performance.now(),prior=extra.elapsedSeconds;
  let next=0, writes=Promise.resolve();
  const save=async()=>{ extra.elapsedSeconds=prior+(performance.now()-started)/1000; await writeFile(path,JSON.stringify(report,null,2)+"\n"); };
  await Promise.all(Array.from({length:4},async()=>{
    while(next<pending.length){
      const options=pending[next++]!;
      const run=await new Promise<SurvivalRun>((resolve,reject)=>{
        const p=spawn(process.execPath,["--import","tsx",fileURLToPath(new URL("./583c-worker.ts",import.meta.url)),JSON.stringify({options,dropScale:1})],{stdio:["ignore","pipe","pipe"]});
        let out="",err="";p.stdout.on("data",v=>out+=v);p.stderr.on("data",v=>err+=v);p.once("error",reject);
        p.once("close",code=>{if(code) reject(new Error(err));else try{resolve(JSON.parse(out).run);}catch(e){reject(e);}});
      });
      extra.runs.push(run);
      // A single write queue avoids stale interleaved report snapshots.
      writes=writes.then(save); await writes;
      if(extra.runs.length%20===0) process.stdout.write(`Rơi ×1,0: ${extra.runs.length}/240\n`);
    }
  }));
  extra.runs.sort((a,b)=>key(a).localeCompare(key(b),"en"));
  extra.gates=evaluateTalismans(extra.runs);extra.complete=extra.runs.length===240;
  await save();
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url) await main();
