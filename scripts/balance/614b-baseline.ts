/** Ticket 614b: save a real challenge match before changing the configuration. */
import { writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { runSurvival } from "./survival-bot";
const path = new URL("./614b-baseline.json", import.meta.url);
if (existsSync(path)) throw new Error("Mốc đã tồn tại; không ghi đè bằng luật mới.");
const options = { seed: 1, preset: "challenge", bot: "standard", policy: "stand", skillMode: "talisman" } as const;
const { header, timing, ...result } = runSurvival(options);
const baseline = { options, header, result, resultSha256: createHash("sha256").update(JSON.stringify(result)).digest("hex") };
writeFileSync(path, JSON.stringify(baseline, null, 2) + "\n");
console.log(JSON.stringify({ checkpoints: result.checkpoints.length, final: result.checkpoints.at(-1), outcome: result.outcome, resultSha256: baseline.resultSha256, rulesHash: header.rulesHash }));
