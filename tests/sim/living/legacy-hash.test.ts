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
    "426ddaaf b4a8588c c69c606e 0fdf604d a0acb092 500ceb69 ccfced39 870c9b02",
    "60619d38 e2eb2a1b a8379967 854ba5a4 87f4607f 3444499c 410e65da b7a073f1",
    "2bac7367 1f513fa4 78f8b666 9816a325 7a9d23da c77b71f1 b288c3e1 1ebd7b4a",
    "6d37353d 0b4f132e 935a55a8 4363d80b 61c73144 f2785d3f 9e1f528f b9c1eb6c",
    "c25f543e fb44935d 49307961 358b80ca e81dd0e9 6507e572 5c9c6400 71dc0f43",
    "5e0bad38 aa333a1b dd484967 67e655a4 a13a107f fa73f99c c042f5da 322303f1",
    "c3530367 2005cfa4 7772e666 8bead325 e0b453da 654ca1f1 7cedd3e1 b5608b4a",
    "820a3800 91a76343 366b548f cee9ad6c 370072f7 cb492bb4 1c481c72 bb869d49",
    "499807ff 4a0c011c c3462dbe 28e53cdd 5b951b82 3a87bb19 f57dd169 bdfed5f2",
  ].join(" ").split(" "));
});
