/** xa91: regenerate deterministic fixtures using the production runners. */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { runSurvival, survivalHeader } from "../scripts/balance/survival-bot";
import { matrix } from "../scripts/balance/survival-gates";
const base = new URL('./sim/fixtures/', import.meta.url);
const slots = { complete: true, headerSignature: createHash('sha256').update(JSON.stringify(matrix().map(survivalHeader))).digest('hex'), runs: matrix(2).filter(o => o.preset === 'balanced').map(o => { const { timing, ...run } = runSurvival(o); return run; }) };
writeFileSync(new URL('xa52-slots.json', base), JSON.stringify(slots, null, 2) + '\n');
const path = new URL('xa52-still-mind.json', base);
const old = JSON.parse(readFileSync(path, 'utf8'));
const { header, timing, ...result } = runSurvival(old.options);
writeFileSync(path, JSON.stringify({ ...old, header, result, resultSha256: createHash('sha256').update(JSON.stringify(result)).digest('hex') }, null, 2) + '\n');
