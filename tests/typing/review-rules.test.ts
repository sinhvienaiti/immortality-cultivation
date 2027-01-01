import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/sim/world";
import { dealSlotWord, slotEntry, stepWords } from "../../src/sim/words";
import { reviewDebt } from "../../src/typing/practice";
import { testHeader } from "../local/fakes";
import { THANH_THACH_AI } from "../sim/combat-fixture";
import { coldDeck } from "./world-fixture";

function setup(retries: number[] = [0]) {
  const header = testHeader({
    mode: "survival", loadout: { guard: "ward", tamPhap: "kiem-tam", skills: ["nhat-tuyen-xuyen-van", "hoi-kiem-ho-than", "frost-lance", "van-kiem"] },
    deck: coldDeck(0), spacedPractice: retries,
  });
  const world = createWorld(THANH_THACH_AI, header.seed, header);
  world.phase = "wave";
  world.waves.index = 1;
  world.waves.startedAt = 0;
  world.beasts.live = 9;
  return world;
}

describe("Survival review rules", () => {
  it("prefers a shorter guard below 45 WPM only while the deck has mistakes", () => {
    function guard(wpm: number, retries: number[]) {
      const w = setup(retries);
      w.words.wpm[0] = wpm;
      w.words.awake[0] = true;
      const entry = slotEntry(w, 0, 3)!;
      entry.state = "cooldown";
      entry.next = 5; // bread is legal at both speeds
      dealSlotWord(w, 0, 3);
      return entry.text;
    }
    expect(guard(44, [0])).toMatch(/^[a-z]{3,4}$/);
    expect(guard(45, [0])).toBe("bread");
    expect(guard(44, [])).toBe("bread");
  });

  it("keeps a short guard available and charges excess at the actual deal", () => {
    const w = setup();
    w.words.awake[0] = true;
    const attack = slotEntry(w, 0, 2)!;
    attack.state = "cooldown";
    attack.next = 0;
    dealSlotWord(w, 0, 2);
    expect(attack.text).toBe("apple");
    expect(w.words.reviewDebt).toEqual([5]);
    const guard = slotEntry(w, 0, 3)!;
    guard.state = "cooldown";
    guard.next = 5; // bread, too long for the outstanding half-letter
    dealSlotWord(w, 0, 3);
    expect(guard.text.length).toBeGreaterThanOrEqual(3);
    expect(guard.text.length).toBeLessThanOrEqual(4);
    expect(w.words.reviewDebt).toEqual([0]);
  });

  it("uses only excess review letters and repays them without banking credit", () => {
    expect(reviewDebt(0,25,6,false)).toBe(0);
    expect(reviewDebt(0,25,6,true)).toBe(15);
    expect(reviewDebt(15,25,4,false)).toBe(10);
    expect(reviewDebt(10,25,3,false)).toBe(0);
    expect(reviewDebt(0,70,6,true)).toBe(0);
    const w = setup();
    w.words.reviewDebt = [15];
    stepWords(w);
    expect(slotEntry(w,0,3)!.text).toHaveLength(3);
  });
});
