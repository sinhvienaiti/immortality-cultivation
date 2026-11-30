/** Ticket 622: read-only invariant/provenance audit; JSON is written by the caller. */
import { readFile, access } from "node:fs/promises";
import { createHash } from "node:crypto";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { TALISMAN_RULES } from "../../src/content/rules";
import { createLocal } from "../../src/local/index";
import { hashWorldHex, hashLocalHex } from "../../src/sim/hash";
import { createWorld, stepMatch } from "../../src/sim/world";
import { runSurvival, survivalHeader } from "./survival-bot";
import { testHeader } from "../../tests/local/fakes";
import { coldDeck } from "../../tests/typing/world-fixture";

const pins = [];
for (const mode of ["heart", "survival"] as const) for (const skillMode of [undefined, "slots"] as const) {
  const header = testHeader({ mode, skillMode, deck: coldDeck(), newWordAllowance: 8 });
  const world = createWorld(stage, header.seed, header), local = createLocal(0, stage, world.gPm, mode);
  for (let tick = 0; tick < 600; tick++) stepMatch(world, local, tick === 0 ? [{ type: "arrows", mask: 8 }] : [], tick === 0 ? [{ type: "start" }] : []);
  pins.push({ mode, skillMode: skillMode ?? "omitted", world: hashWorldHex(world), local: hashLocalHex(local), noState: !Object.hasOwn(world, "stillMind") });
}
const header = survivalHeader({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", skillMode: "talisman" });
const world = createWorld(stage, header.seed, header), local = createLocal(0, stage, world.gPm, "survival");
for (let tick = 0; tick < 600; tick++) stepMatch(world, local, [], tick === 0 ? [{ type: "start" }] : []);
const unchanged = [
  ["tests/sim/talisman-invariants.test.ts", "c8a4fd4efa104e2011691b0a3548f85d1ccd8127edd6b4b75b4ffb54f1cea9b7"],
  ["tests/sim/fixtures/survival-golden.json", "28132c2f9964c7f4d5c0fcffa931c7183c9a7fc8084c88a9e02d919721b246d5"],
  ["../../docs/codex-queue/578-baseline-slots.json", "8f1d8d6ee0b673e13b8a1571e4271b39d00993b0cad7df9c9f505bf17ebee864"],
];
const hashes = [];
for (const [path, expected] of unchanged) {
  const actual = createHash("sha256").update(await readFile(path!)).digest("hex");
  hashes.push({ path, expected, actual, same: actual === expected });
}
const baseline = JSON.parse(await readFile("scripts/balance/614-logs/invariants.json", "utf8"));
const { stillMind: legacyStillMind, ...legacyRules } = baseline.rules;
const { stillMind: currentStillMind, ...currentRules } = TALISMAN_RULES;
const otherRulesUnchanged = JSON.stringify(currentRules) === JSON.stringify(legacyRules);
const challengeRulesUnchanged = JSON.stringify(currentStillMind.reductionPm.challenge) === JSON.stringify(legacyStillMind.reductionPm)
  && currentStillMind.pulseTicks.challenge === legacyStillMind.pulseTicks;
const reference = JSON.parse(await readFile("scripts/balance/614b-baseline.json", "utf8"));
const { header: challengeHeader, timing, ...challengeResult } = runSurvival(reference.options);
const { rulesHash: oldHash, ...oldHeader } = reference.header;
const { rulesHash: newHash, ...newHeader } = challengeHeader;
const challengeMatchUnchanged = JSON.stringify(challengeResult) === JSON.stringify(reference.result)
  && JSON.stringify(oldHeader) === JSON.stringify(newHeader);
const prior = JSON.parse(await readFile("scripts/balance/614b-logs/invariants.json", "utf8"));
const stripBalanced = (rules: typeof TALISMAN_RULES.stillMind) => ({ ...rules,
  reductionPm: { challenge: rules.reductionPm.challenge }, pulseTicks: { challenge: rules.pulseTicks.challenge } });
const fixedStillMindUnchanged = JSON.stringify(stripBalanced(currentStillMind)) === JSON.stringify(stripBalanced(prior.rules.stillMind));
const talisman = { headerSha256: createHash("sha256").update(JSON.stringify(header)).digest("hex"), rulesHash: header.rulesHash,
  tick600: { world: hashWorldHex(world), local: hashLocalHex(local) } };
let configurationPinned = true;
try { await access("scripts/balance/622-baseline.json");
  const pin = JSON.parse(await readFile("scripts/balance/622-baseline.json", "utf8"));
  configurationPinned = JSON.stringify(pin.rules) === JSON.stringify(TALISMAN_RULES)
    && JSON.stringify(pin.talisman) === JSON.stringify(talisman);
} catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
const audit = { pins, rules: TALISMAN_RULES, otherRulesUnchanged, challengeRulesUnchanged, fixedStillMindUnchanged,
  challengeMatchUnchanged, challengeResultSha256: createHash("sha256").update(JSON.stringify(challengeResult)).digest("hex"),
  configurationPinned, talisman, hashes };
console.log(JSON.stringify(audit, null, 2));
const expected = { heart: ["8ec23f68", "725f950c"], survival: ["2336843c", "51e2051b"] };
if (!otherRulesUnchanged || !challengeRulesUnchanged || !fixedStillMindUnchanged || !challengeMatchUnchanged || !configurationPinned
  || hashes.some(h => !h.same) || pins.some(p => !p.noState || p.world !== expected[p.mode][0] || p.local !== expected[p.mode][1])) process.exitCode = 1;
