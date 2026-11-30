/** C2: inspect the real M0a deck and standard hands at the first wave-end boundary. */
import { CARDS_RULES } from "../../src/content/rules";
import { runSurvival, type SurvivalOptions } from "./survival-bot";

const cases: readonly SurvivalOptions[] = [
  { seed: 1, preset: "balanced", bot: "standard", policy: "stand" },
  { seed: 2, preset: "balanced", bot: "standard", policy: "mobile" },
  { seed: 7, preset: "balanced", bot: "standard", policy: "mobile" },
];

const rows = cases.map((options) => {
  let boundary: Record<string, unknown> | null = null;
  const run = runSurvival(options, (world) => {
    if (world.waves.endedThrough < 1) return false;
    const seen = world.cards!.seenWords.filter((word) => word.seat === 0);
    const eligible = world.header.deck.filter((word) => /^[a-z]+$/.test(word.text)
      && word.text.length >= CARDS_RULES.wordMinLetters && word.text.length <= CARDS_RULES.wordMaxLetters
      && seen.some((entry) => entry.wordId === word.wordId));
    boundary = {
      tick: world.tick, phase: world.phase, endedThrough: world.waves.endedThrough,
      deckSize: world.header.deck.length, seenCount: seen.length,
      eligibleCount: eligible.length, eligible: eligible.map((word) => word.text),
      prefixCount: new Set(eligible.map((word) => word.text.slice(0, 2))).size,
      offer: world.cardOffer ? { pick: world.cardOffer.pick, words: world.cardOffer.words } : null,
    };
    return true;
  });
  return { options, reachedWave1: boundary !== null, boundary, endTick: run.endTick };
});

process.stdout.write(JSON.stringify(rows, null, 2) + "\n");
if (rows.some((row) => !row.reachedWave1)) process.exitCode = 1;
