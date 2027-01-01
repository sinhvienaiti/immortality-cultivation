import { expect, it } from "vitest"
// @ts-ignore The same ES module runs standalone in Node.
import { check } from "../../scripts/scripture/swordsman/vfx/check.mjs"

it("keeps the sword, lanterns and fire deterministic at three frame rates", () => {
  expect(check()).toHaveLength(12)
})
