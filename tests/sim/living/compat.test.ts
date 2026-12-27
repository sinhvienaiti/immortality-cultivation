import { expect, it } from "vitest";
import { livingHeader } from "../../../src/sim/living/common";

it("pins xg07 replay fingerprints for each living activity", () => {
  const groups = [25,35,70].map(speed => [
    livingHeader("word-dragon",1,speed), livingHeader("echo-forge",1,speed,true),
    livingHeader("echo-forge",1,speed), livingHeader("runaway-words",1,speed),
  ].map(h => h.rulesHash));
  expect(groups).toEqual([
    ["1fae4de3","327bd5be","acaedc93","10911f76"],
    ["c9673228","92a91173","e45c8378","4911021d"],
    ["05e43975","9e5ee6c4","33481121","6a10bbd0"],
  ]);
});
