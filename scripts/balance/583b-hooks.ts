/** Exact source anchors fail closed if the sim changes during the measurement. */
import { readFileSync } from "node:fs";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
export function replaceOnce(source:string,anchor:string,replacement:string):string {
  if(source.split(anchor).length!==2)throw new Error(`583b: anchor changed: ${anchor}`);
  return source.replace(anchor,replacement);
}
export function installProbeHooks(attackMin?:number,noCluster=false,trialTimeScale=1,timingOnly=false){
  return registerHooks({load(url,context,next){
    const names=["/src/sim/combat.ts","/src/sim/skills.ts","/src/sim/talismans.ts","/src/sim/crescent-barrage.ts","/src/sim/targeting.ts","/src/sim/realm.ts","/scripts/balance/survival-bot.ts","/scripts/balance/survival-trial.ts"];
    // Timing probes need only trial speed/scoring and its optional time scale;
    // never load the historical combat/drop probes for this measurement.
    const name=names.find(n=>url.endsWith(n) && (!timingOnly || n.endsWith("/survival-trial.ts") || n.endsWith("/realm.ts")));if(!name)return next(url,context);
    let s=readFileSync(fileURLToPath(url),"utf8");
    const swap=(a:string,b:string)=>{s=replaceOnce(s,a,b);};
    if(name.endsWith("combat.ts")){
      s='import { damageProbe, takeCeiling } from "../../scripts/balance/583b-observe";\n'+s;
      swap('export function damageBeast(world: World, beast: BeastState, amount: number, type: DamageType, by: HitBy): number {','export function damageBeast(world: World, beast: BeastState, amount: number, type: DamageType, by: HitBy): number {\n  let raw583b = takeCeiling();');
      swap('  const factor = by.factorPm ?? 1000;','  const factor = by.factorPm ?? 1000;\n  if(raw583b !== undefined && factor !== 1000) raw583b = mulDiv(raw583b,factor,1000);');
      swap('  if (vulnerable > 0) d = mulDiv(d, 1000 + vulnerable, 1000);','  if (vulnerable > 0) { d = mulDiv(d, 1000 + vulnerable, 1000); if(raw583b !== undefined) raw583b=mulDiv(raw583b,1000+vulnerable,1000); }');
      swap('  const area = by.area ?? null;','  damageProbe(world, beast, d, by, "before",raw583b);\n  const area = by.area ?? null;');
      if(noCluster)swap('    const left = clusterLeft(world, area, beast.cluster);','    const left = world.talismans && (by.source === "slot2" || by.source === "slot4" || by.source === "slot5") ? Number.MAX_SAFE_INTEGER : clusterLeft(world, area, beast.cluster);');
      swap('  if (d <= 0) return 0;' ,'  damageProbe(world, beast, d, by, "after");\n  if (d <= 0) return 0;');
    }
    if(name.endsWith("skills.ts")){
      s='import { castProbe, noteCeiling } from "../../scripts/balance/583b-observe";\n'+s;
      swap('export function resolveCast(world: World, cast: Cast): boolean {','export function resolveCast(world: World, cast: Cast): boolean {\n  castProbe(world,cast);');
      swap('      damageBeast(world, beast, Math.min(amount, ceiling),','      noteCeiling(amount);\n      damageBeast(world, beast, Math.min(amount, ceiling),');
      // Keep the same zero damage after the cast budget, while observing suppressed contacts.
      swap('        if (left <= 0) break;','        if (left <= 0) { damageBeast(world, beast, zone.beatHp, "typed", { seat: zone.seat, source: "slot4", grade: zone.grade, limit: 0, card: zone.card }); continue; }');
    }
    if(name.endsWith("crescent-barrage.ts")){
      s='import { noteBudget } from "../../scripts/balance/583b-observe";\n'+s;
      swap('        const left = Math.min(castCap - state.dealt, beastCap - state.beastHp[index]!);','        noteBudget(beast.serial,castCap-state.dealt,beastCap-state.beastHp[index]!);\n        const left = Math.min(castCap - state.dealt, beastCap - state.beastHp[index]!);');
    }
    if(name.endsWith("targeting.ts") && noCluster){
      swap('  area.left.push(mulDiv(Math.floor(hp * DAMAGE.clusterCapPct / 100), damagePm, 1000));','  area.left.push(Number.MAX_SAFE_INTEGER);');
    }
    if(name.endsWith("realm.ts") && trialTimeScale!==1){
      // 583e: expectedMs includes thinking once; quick is capped at 12s before any diagnostic scaling.
      swap('  const limitMs = Math.min(quick ? TALISMAN_RULES.quick.maxMs : rule.maxMs, limitFor(expectedMs));',`  const baseLimitMs = Math.min(quick ? TALISMAN_RULES.quick.maxMs : rule.maxMs, limitFor(expectedMs));\n  const limitMs = quick ? baseLimitMs : Math.floor(baseLimitMs * ${trialTimeScale});`);
    }
    if(name.endsWith("talismans.ts")){
      s='import { pityProbe, resetProbe } from "../../scripts/balance/583b-observe";\n'+s;
      swap('  state.pityHalf = 0;','  resetProbe(world,source);\n  state.pityHalf = 0;');
      swap('  world.talismans.pityHalf = Math.min(TALISMAN_RULES.pity.maxHalfPoints, Math.max(0, world.talismans.pityHalf + half));','  world.talismans.pityHalf = Math.min(TALISMAN_RULES.pity.maxHalfPoints, Math.max(0, world.talismans.pityHalf + half));\n  pityProbe(world);');
    }
    if(name.endsWith("survival-bot.ts")){
      s='import { attachProbe, sampleProbe } from "./583b-observe";\n'+s;
      swap('  const trials: NonNullable<SurvivalRun["trials"]>=[];','  if(world.talismans)attachProbe(world);\n  const trials: NonNullable<SurvivalRun["trials"]>=[];');
      if(attackMin!==undefined)swap('pouch.length >= state.pouchSize[seat]! && world.tick >= state.realmCooldownUntil','false && pouch.length >= state.pouchSize[seat]! && world.tick >= state.realmCooldownUntil');
      swap('    meter?.beforeStep();' ,'    if(meter)sampleProbe(world,local,commands,target,menuAt,id=>talismanReady(world,local,id));\n    meter?.beforeStep();');
    }
    if(name.endsWith("survival-trial.ts")){
      s='import { trialProbe, probeWpm } from "./583b-observe";\n'+s;
      if(attackMin!==undefined){
        if(s.split('length>=6').length!==3)throw new Error('583b crowd anchors changed');
        s=s.replaceAll('length>=6',`length>=${attackMin}`);
        if(attackMin===0)swap('  if(def.kind==="guard") return local.hp*1000<local.hpMax*400;','  if(def.kind==="guard") return local.hp*1000<local.hpMax*400;\n  if(def.kind==="attack")return true;');
      }
      swap('botParams(this.bot).wpm * Math.exp' ,'probeWpm(botParams(this.bot).wpm) * Math.exp');
      swap('    return {keys,elapsedMs,score:scoreTrial(sheet,keys,elapsedMs),items:sheet.items.length,chars:sheet.items.map(i=>i.answer).join(" ").length,limitMs:sheet.limitMs,expectedMs:sheet.expectedMs,allowedSlips:sheet.allowedSlips,sampledWpm:wpm,readThinkMs:TALISMAN_RULES.trial.readMs+(sheet.kind==="scripture"?0:sheet.items.length*TALISMAN_RULES.trial.thinkMsPerItem),plannedElapsedMs:Math.round(elapsed)};','    const score=scoreTrial(sheet,keys,elapsedMs);\n    trialProbe(sheet,elapsed,wpm,elapsedMs,keys.length,score);\n    return {keys,elapsedMs,score,items:sheet.items.length,chars:sheet.items.map(i=>i.answer).join(" ").length,limitMs:sheet.limitMs,expectedMs:sheet.expectedMs,allowedSlips:sheet.allowedSlips,sampledWpm:wpm,readThinkMs:TALISMAN_RULES.trial.readMs+(sheet.kind==="scripture"?0:sheet.items.length*TALISMAN_RULES.trial.thinkMsPerItem),plannedElapsedMs:Math.round(elapsed)};');
    }
    return {format:"module",source:stripTypeScriptTypes(s,{mode:"transform"}),shortCircuit:true};
  }});
}
