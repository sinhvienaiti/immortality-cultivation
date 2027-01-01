import { expect, it } from "vitest";
import { matchRulesHash } from "../../../src/content/match-rules";
import { THANH_THACH_AI } from "../../../src/content/data/stage-m0a";

// Pin live combat fingerprints (2026-12-27) independently of the large combat replays.
it("preserves eighty combat variants outside living modes", () => {
  const hashes = [];
  for (const mode of [{mode:"heart"}, {mode:"survival"}, {mode:"survival",arena:"open"},
    {mode:"survival",arena:"fan"}, {mode:"survival",arena:"open",skillMode:"talisman"}] as const)
    for (const fourSkills of [undefined,true] as const) for (const spacedPractice of [undefined,[0]] as const)
      for (const foes of [undefined,2] as const) for (const path of [undefined,"sword"] as const) {
        hashes.push(matchRulesHash(THANH_THACH_AI,{...mode,fourSkills,spacedPractice,foes,path}));
      }
  expect(hashes).toHaveLength(80);
  expect(hashes).toEqual([
    "6b6e80f0 56bcdcb3 51362cbf a1a5745c 28510307 5f3167c4 a9cc14c2 0c599ed9",
    "68595956 7b918955 6d9a4179 0c5b61c2 c09a9bb1 265832da 7f4d6a68 1fb35c4b",
    "60619d38 e2eb2a1b a8379967 854ba5a4 87f4607f 3444499c 410e65da b7a073f1",
    "7e86c74e e6be48ad edb718b1 015b0fda 069f8c19 1920dee2 7f213ab0 256424f3",
    "6d37353d 0b4f132e 935a55a8 4363d80b 61c73144 f2785d3f 9e1f528f b9c1eb6c",
    "00d8833b 82056640 e39ee99a 582a8931 bb03c406 e54ab6c5 fb6fd42d 0b9a22de",
    "5e0bad38 aa333a1b dd484967 67e655a4 a13a107f fa73f99c c042f5da 322303f1",
    "731b574e 6aa0d8ad d82b48b1 4de93fda b110bc19 9c0c0ee2 34a44ab0 a76534f3",
    "820a3800 91a76343 366b548f cee9ad6c 370072f7 cb492bb4 1c481c72 bb869d49",
    "3bd8c046 57e99d85 21d63c69 a783e0f2 0aa9fec1 d5b76caa ce84e4b8 63fe819b",
  ].join(" ").split(" "));
});
