import { waveMetrics } from "./xa84-observe";
/** Exact script-only hooks: telemetry must not alter production input, timing, RNG or damage. */
import { readFileSync } from "node:fs";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { fileURLToPath } from "node:url";
import { configure, finish, sample, type Boss } from "../../scripts/balance/xa45-observe";
import type { SurvivalOptions } from "../../scripts/balance/survival-bot";

const job = JSON.parse(process.argv[2]!) as { boss: Boss | null; options: SurvivalOptions; parity?: boolean };
configure(job.boss);
function swap(source: string, anchor: string, replacement: string): string {
  if (source.split(anchor).length !== 2) throw new Error("xa45: source anchor changed: " + anchor);
  return source.replace(anchor, replacement);
}
const hook = registerHooks({ load(url, context, next) {
  if (!url.endsWith("/scripts/balance/survival-bot.ts") && !url.endsWith("/src/local/zones.ts")) return next(url, context);
  let source = readFileSync(fileURLToPath(url), "utf8");
  if (url.endsWith("/survival-bot.ts")) {
    source = 'import { attachWaves } from "../../tests/balance/xa84-observe";\nimport { attach } from "../../scripts/balance/xa45-observe";\n' + source;
    source = swap(source, '  const local = createLocal(0, world.stage, world.gPm, "survival");',
      '  attach(world); attachWaves(world);\n  const local = createLocal(0, world.stage, world.gPm, "survival");');
  } else {
    source = 'import { noteIncoming } from "../../scripts/balance/xa45-observe";\n' + source;
    source = swap(source, '    damagePlayer(local, base, world, event.strikeTick, halved && !!world.talismans);',
      '    const xa45Hp = local.hp, xa45Shield = local.shield;\n    damagePlayer(local, base, world, event.strikeTick, halved && !!world.talismans);\n    noteIncoming(world, local, event.def, xa45Hp, xa45Shield);');
  }
  return { format: "module", source: stripTypeScriptTypes(source, { mode: "transform" }), shortCircuit: true };
} });
try {
  const { runSurvival } = await import("../../scripts/balance/survival-bot");
  const run = runSurvival(job.options, sample);
  process.stdout.write(JSON.stringify({ run, ...finish(run.outcome), waves: waveMetrics }) + "\n");
} finally { hook.deregister(); }
