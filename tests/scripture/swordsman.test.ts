import { expect, it } from "vitest";
// @ts-ignore The standalone Node lab uses plain ES modules.
import { check } from "../../scripts/scripture/swordsman/check.mjs";

it("checks continuity, cadence, recovery and repeatability at four typing speeds and three frame steps", () => {
  expect(check()).toHaveLength(12);
});
