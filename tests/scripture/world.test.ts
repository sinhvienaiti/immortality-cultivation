import { it } from "vitest"
// @ts-ignore Also runs without Vitest, directly in Node.
import { layers, timing, cuts, recipes, deterministic } from "../../scripts/scripture/swordsman/world/check.mjs"

it("wraps forest layers at their own travel rates", layers)
it("targets lanes without snapping or exceeding the speed limit", timing)
it("conserves area through rotated cuts, bounces once and caps debris", cuts)
it("emits only the available material sprites", recipes)
it("replays the same impacts at 30, 60 and 240 Hz", deterministic)
