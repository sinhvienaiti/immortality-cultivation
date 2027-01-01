import { existsSync } from "node:fs";
import { it } from "vitest"
// @ts-ignore Also runs without Vitest, directly in Node.
import { layers, diversity, chroma, road, duel, traps, cuts, recipes, deterministic } from "../../scripts/scripture/swordsman/world/check.mjs"

it("seeks to the same forest at any frame rate", layers)
it("keeps ten minutes of scenery distinct at 100 WPM", () => diversity())
it("separates green-backed components, measures feet and removes spill", chroma)
it("lays obstacles ahead of the runner; they never pop in and are never run through", road)
it("brings a foe to its yellow word, fights it there and lets plants be", duel)
it.skipIf(!existsSync("public/assets/scripture/swordsman/frames.json"))("lays traps out of sight, meets them on time and throws him back once", traps)
it("conserves area through rotated cuts, bounces once and caps debris", cuts)
it("emits only the available material sprites", recipes)
it("replays the same impacts at 30, 60 and 240 Hz", deterministic)
