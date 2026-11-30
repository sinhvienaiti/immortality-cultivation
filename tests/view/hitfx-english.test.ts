import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { IC_NUMBERS } from "../../src/view/hitfx";
import { IC_FEEDBACK_PROFILE, feedbackFor } from "../../src/view/feedback-profile";

function sources(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? sources(join(folder, entry.name)) : entry.name.endsWith(".ts") ? [join(folder, entry.name)] : []);
}

describe("557b: English perfect feedback", () => {
  it("uses the game's English profile for actual damage-number labels", () => {
    expect(IC_NUMBERS.numbers.label).toBe("PERFECT");
    expect(IC_NUMBERS.numbers.label).toBe(IC_FEEDBACK_PROFILE.numbers.label);
    expect(IC_NUMBERS.numbers.mergeS).toBe(.25);
    expect(feedbackFor(true).numbers.label).toBe("PERFECT");
  });
  it("keeps the old perfect label out of game UI and the active feedback profile", () => {
    for (const file of [...sources("src/ui"), "src/view/feedback-profile.ts", "src/view/hitfx.ts"]) {
      expect(readFileSync(file, "utf8"), file).not.toContain("HOÀN HẢO");
    }
    // Learning glosses remain Vietnamese, independently of interface language.
    expect(readFileSync("src/ui/run-cards.ts", "utf8")).toContain("options.gloss(word.wordId)?.vi");
  });
});
