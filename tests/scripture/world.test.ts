import { it } from "vitest"
// @ts-ignore Also runs without Vitest, directly in Node.
import { layers, diversity, chroma, timing, cuts, recipes, deterministic } from "../../scripts/scripture/swordsman/world/check.mjs"

it("seeks to the same forest at any frame rate", layers)
it("keeps ten minutes of scenery distinct at 100 WPM", () => diversity())
it("separates green-backed components, measures feet and removes spill", chroma)
it("targets lanes without snapping or exceeding the speed limit", timing)
it("conserves area through rotated cuts, bounces once and caps debris", cuts)
it("emits only the available material sprites", recipes)
it("replays the same impacts at 30, 60 and 240 Hz", deterministic)
