/** 583c replaces stale 583b source-patching probes with current event measurements. */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runSurvival } from "../../scripts/balance/survival-bot";
import type { Job } from "../../scripts/balance/583c-worker";
import { TALISMAN_RULES } from "../../src/content/rules";
const options={skillMode:"talisman",seed:1,preset:"balanced",bot:"standard",policy:"stand"} as const;
function child(job:Job):Promise<ReturnType<typeof import("../../scripts/balance/583c-worker").runJob>> {
  return new Promise((resolve,reject)=>{
    const p=spawn(process.execPath,["--import","tsx",fileURLToPath(new URL("../../scripts/balance/583c-worker.ts",import.meta.url)),JSON.stringify(job)],{stdio:["ignore","pipe","pipe"]});
    let out="",err="";p.stdout.on("data",v=>out+=v);p.stderr.on("data",v=>err+=v);p.on("error",reject);
    p.on("close",code=>code ? reject(new Error(err)) : resolve(JSON.parse(out)));
  });
}
describe("583c isolated measurements",()=>{
  it("does not rewrite any production source or install loader hooks",()=>{
    const source=readFileSync(new URL("../../scripts/balance/583c-worker.ts",import.meta.url),"utf8");
    expect(source).not.toMatch(/registerHooks|replaceOnce|583b-hooks/);
  });
  it("reproduces the current full seed with event meters",async()=>{
    const plain=runSurvival(options), measured=await child({options});
    expect(measured.run.checkpoints).toEqual(plain.checkpoints);
    for(const f of ["damage","outcome","endTick","drops","fires","grades"] as const) expect(measured.run[f]).toEqual(plain[f]);
  });
  it("rejects overrides for slots",async()=>{
    await expect(child({options:{...options,skillMode:"slots",maxTicks:60},dropScale:1})).rejects.toThrow("refuses overrides");
  });
  it("keeps the extra point out of parent rules, fresh children and source files",async()=>{
    const before=JSON.stringify(TALISMAN_RULES),path=new URL("../../src/content/rules.ts",import.meta.url);
    const hash=()=>createHash("sha256").update(readFileSync(path)).digest("hex"), original=hash();
    const extra=await child({options:{...options,maxTicks:600},dropScale:1});
    expect(extra.rules.drop.small.chanceBps).toBe(150);
    expect(extra.rules.cooldown.realmMs).toBe(TALISMAN_RULES.cooldown.realmMs); expect(extra.rules.damagePm.cloudpiercer).toBe(TALISMAN_RULES.damagePm.cloudpiercer);
    expect(JSON.stringify(TALISMAN_RULES)).toBe(before); expect(hash()).toBe(original);
    expect((await child({options:{...options,maxTicks:600}})).rules.drop.small.chanceBps).toBe(TALISMAN_RULES.drop.small.chanceBps);
  });
});
