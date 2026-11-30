/** Exact, fail-closed script hooks; production files are never written. */
import { readFileSync } from "node:fs";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
import { replaceOnce } from "./583b-hooks";
export function installFunnelHooks() {
  return registerHooks({ load(url, context, next) {
    if (!url.endsWith("/src/sim/combat.ts") && !url.endsWith("/scripts/balance/survival-bot.ts")) return next(url, context);
    let source = readFileSync(fileURLToPath(url), "utf8");
    if (url.endsWith("/combat.ts")) {
      source = 'import { recordHit } from "../../scripts/balance/583e-observe";\n' + source;
      source = replaceOnce(source, '  beast.hp -= d;', '  recordHit(world, beast, d, by);\n  beast.hp -= d;');
    } else {
      source = 'import { attachFunnel, sampleFunnel, finishFunnel } from "./583e-observe";\n' + source;
      source = replaceOnce(source, '  const trials: NonNullable<SurvivalRun["trials"]>=[];', '  if(world.talismans)attachFunnel(world);\n  const trials: NonNullable<SurvivalRun["trials"]>=[];');
      source = replaceOnce(source, '    meter?.beforeStep();', '    if(meter)sampleFunnel(world,local,id=>talismanReady(world,local,id));\n    meter?.beforeStep();');
      source = replaceOnce(source, '    ...(meter ? {skillMode:options.skillMode,botAsHuman:true,', '    ...(meter ? {funnel583e:finishFunnel(world)} : {}),\n    ...(meter ? {skillMode:options.skillMode,botAsHuman:true,');
    }
    return { format: "module", source: stripTypeScriptTypes(source, { mode: "transform" }), shortCircuit: true };
  } });
}
