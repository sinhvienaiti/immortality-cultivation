import { existsSync } from "node:fs";
import { it } from "vitest"
// @ts-ignore Also runs without Vitest, directly in Node.
import { layers, diversity, chroma, road, duel, traps, bandit, gifts, cuts, recipes, deterministic } from "../../scripts/scripture/swordsman/world/check.mjs"

it("seeks to the same forest at any frame rate", layers)
it("keeps ten minutes of scenery distinct at 100 WPM", () => diversity())
it("separates green-backed components, measures feet and removes spill", chroma)
it("lays obstacles ahead of the runner; they never pop in and are never run through", road)
it("brings a foe to its red word, fights it there and lets plants be", duel)
it.skipIf(!existsSync("public/assets/scripture/swordsman/frames.json"))("lays traps out of sight, meets them on time and throws him back once", traps)
it("lets the bandit run on while the swordsman is down, and never slides him back", bandit)
it.skipIf(!existsSync("public/assets/scripture/swordsman/frames.json"))("throws or lays one present a golden word, there when the word is done", gifts)
it("conserves area through rotated cuts, bounces once and caps debris", cuts)
it("emits only the available material sprites", recipes)
it("replays the same impacts at 30, 60 and 240 Hz", deterministic)
