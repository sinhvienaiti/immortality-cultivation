import { expect, it } from "vitest";
import { quitAction } from "../../src/app/app";

it.each([
  [true, false, "play", "retreat"],
  [false, false, "play", "title"],
  [true, true, "play", "title"],
  [true, false, "title", "title"],
] as const)("routes quit with match=%s finished=%s context=%s to %s", (hasMatch, finished, context, expected) => {
  expect(quitAction({ hasMatch, finished, context })).toBe(expected);
});
