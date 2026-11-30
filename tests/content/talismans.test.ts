import { describe, expect, it } from "vitest";
import { SCHOOL_KIEM } from "../../src/content/data/school-kiem";
import { GRADES, TALISMANS, TRIALS } from "../../src/content/data/talismans";
import { RULES, TALISMAN_RULES } from "../../src/content/rules";
import type { GradeId, TalismanTier, TrialKind } from "../../src/content/types";

const TIERS: readonly TalismanTier[] = ["mortal", "spirit", "heaven"];
const KINDS: readonly TrialKind[] = ["scripture", "mend", "question", "truth"];
const ORDER: readonly GradeId[] = ["heaven-sent", "mastery", "adept", "novice", "backlash"];

describe("Realm of Insight content (NGO_DAO_CANH §1–2, §5.1)", () => {
  it("defines the six approved English talismans, tiers, kinds and existing skills", () => {
    expect(Object.values(TALISMANS).map(t => [t.id, t.name, t.tier, t.kind, t.skillId, t.quick])).toEqual([
      ["cloudpiercer", "Cloudpiercer", "mortal", "attack", "nhat-tuyen-xuyen-van", false],
      ["sword-ward", "Sword Ward", "mortal", "guard", "hoi-kiem-ho-than", true],
      ["radiant-step", "Radiant Step", "mortal", "guard", "luu-quang-bo", true],
      ["swordfall-formation", "Swordfall Formation", "spirit", "attack", "lac-kiem-tran", false],
      ["crescent-barrage", "Crescent Barrage", "spirit", "attack", "nguyet-nhan-lien-hoan", false],
      ["celestial-sword-rain", "Celestial Sword Rain", "heaven", "attack", "thien-ha-kiem-vu", false],
    ]);
    for (const [id, talisman] of Object.entries(TALISMANS)) {
      expect(talisman.id).toBe(id);
      expect(SCHOOL_KIEM.some(s => s.id === talisman.skillId)).toBe(true);
    }
  });

  it("covers all four trials and three tiers with the approved counts and slip limits", () => {
    expect(Object.keys(TRIALS)).toEqual(KINDS);
    expect(Object.values(TRIALS).map(t => t.name)).toEqual(["Scripture Copying", "Mend the Verse", "Heart's Question", "Return to Truth"]);
    const expected = {
      scripture: [[6, 8, 1], [10, 12, 2], [16, 18, 3]],
      mend: [[2, 2, 0], [3, 3, 1], [4, 4, 1]],
      question: [[2, 2, 0], [3, 3, 1], [4, 4, 1]],
      truth: [[2, 2, 1], [3, 3, 1], [4, 4, 1]],
    };
    for (const kind of KINDS) {
      const trial = TRIALS[kind];
      expect(trial.kind).toBe(kind);
      expect(Object.keys(trial.tiers)).toEqual(TIERS);
      expect(TIERS.map(t => [trial.tiers[t].countMin, trial.tiers[t].countMax, trial.tiers[t].slips])).toEqual(expected[kind]);
      for (const tier of TIERS) {
        expect(trial.tiers[tier].letterMin).toBeLessThanOrEqual(trial.tiers[tier].letterMax);
      }
    }
    expect(TIERS.map(t => [TRIALS.truth.tiers[t].letterMin, TRIALS.truth.tiers[t].letterMax])).toEqual([[4, 5], [5, 6], [6, 8]]);
    expect(KINDS.map(k => TRIALS[k].msPerItem)).toEqual([0, 5000, 5000, 6000]);
    expect(TALISMAN_RULES.trial).toMatchObject({ readMs: 2000, limitPm: 1600, maxMs: 28_000, slowBelowWpm: 25, slowScriptureCountPm: 600, minScriptureWords: 4, extraSlips: 1, truthAnchorFromLetters: 7 });
    expect(TALISMAN_RULES.quick).toEqual({ kinds: ["question", "truth"], count: 1, maxMs: 12000 });
  });

  it("keeps grade thresholds and bonuses monotone with exact English names", () => {
    expect(Object.keys(GRADES)).toEqual(ORDER);
    expect(ORDER.map(id => [GRADES[id].id, GRADES[id].name, GRADES[id].accBps, GRADES[id].speedBps, GRADES[id].damagePm, GRADES[id].sizePm, GRADES[id].cutInMs, GRADES[id].needsZeroQuestionErrors])).toEqual([
      ["heaven-sent", "Heaven-Sent", 9800, 11_500, 1500, 1300, 1600, true],
      ["mastery", "Mastery", 9500, 9500, 1250, 1150, 1000, false],
      ["adept", "Adept", 9000, 7500, 1000, 1000, 600, false],
      ["novice", "Novice", 0, 0, 800, 900, 0, false],
      ["backlash", "Backlash", 0, 0, 0, 0, 0, false],
    ]);
    for (let index = 1; index < ORDER.length; index += 1) {
      const higher = GRADES[ORDER[index - 1]!], lower = GRADES[ORDER[index]!];
      for (const key of ["accBps", "speedBps", "damagePm", "sizePm", "cutInMs"] as const) expect(higher[key]).toBeGreaterThanOrEqual(lower[key]);
    }
    expect(ORDER.map(id => TALISMAN_RULES.guard.swordWardBlocks[id])).toEqual([6, 5, 4, 3, 0]);
    expect(ORDER.map(id => TALISMAN_RULES.guard.radiantStepMm[id])).toEqual([7000, 6000, 5000, 4000, 0]);
  });

  it("stores the drop probabilities in bps and tier weights sum to 10000 per source", () => {
    expect(Object.values(TALISMAN_RULES.drop).map(source => source.chanceBps)).toEqual([24, 120, 320, 10_000, 10_000]);
    expect(Object.values(TALISMAN_RULES.drop).map(source => TIERS.map(tier => source.tierWeightsBps[tier]))).toEqual([
      [8000, 2000, 0], [7000, 2700, 300], [5500, 3800, 700], [4000, 5000, 1000], [0, 7000, 3000],
    ]);
    for (const source of Object.values(TALISMAN_RULES.drop)) expect(Object.values(source.tierWeightsBps).reduce<number>((a, b) => a + b, 0)).toBe(10_000);
    expect(TALISMAN_RULES.bossDrops).toEqual([{ hpPm: 660, tier: "spirit" }, { hpPm: 330, tier: "heaven" }]);
    expect(TALISMAN_RULES.pity).toEqual({ maxHalfPoints: 400, cleanWordHalfPoints: 2, killHalfPoints: 1, resetOnDrop: "random-or-pity" });
    expect(TALISMAN_RULES.lowHp).toEqual({ guardBelowPm: 400, guardWeightMultiplier: 3, guaranteedGuardBelowPm: 250, guaranteedGuardsPerWave: 1 });
  });

  it("stores pickup, pouch, cooldown, trial-word and team rules in canonical integer units", () => {
    expect(TALISMAN_RULES.ground).toEqual({ max: 3, lifetimeMs: { mortal: 30_000, spirit: 30_000, heaven: 45_000 }, blinkMs: 5000 });
    expect(TALISMAN_RULES.pickup).toEqual({ rangeMm: 2200, attractMm: 3500, attractMs: 250, autoMagnetMs: 1500, swapMinLifetimeMs: 10_000 });
    expect(TALISMAN_RULES.pouch).toEqual({ max: 3, heavenMax: 1, wordMinLetters: 3, wordMaxLetters: 5 });
    expect(TALISMAN_RULES.cooldown).toEqual({ realmMs: 36_000, quickMs: 12_000 });
    expect(TALISMAN_RULES.aftermath).toEqual({ invulnerableMs: 600, backlashSlowPm: 300, backlashSlowMs: 1500, backlashesBeforeDissolve: 2 });
    expect(TALISMAN_RULES.trial.words).toEqual({ sourceWeightsBps: { due: 5000, learning: 3500, known: 1500 }, maxRepeats: 2, minRelationPairs: 20 });
    expect(TALISMAN_RULES.team).toEqual({ waitExtraMs: 2000, backlashShareNumerator: 1, backlashShareDenominator: 2, backlashStrictMajority: true });
    expect(TALISMAN_RULES.damagePm).toEqual({ cloudpiercer: 4000, "sword-ward": 1000, "radiant-step": 1000, "swordfall-formation": 4000, "crescent-barrage": 4000, "celestial-sword-rain": 4000 });
    expect(TALISMAN_RULES.swordfallCapW100).toBe(2000);
    expect(TALISMAN_RULES.celestialCapW100).toBe(1400);
    expect(SCHOOL_KIEM.find(s => s.id === "lac-kiem-tran")?.effect).toMatchObject({ capW100: 1600 });
    expect(SCHOOL_KIEM.find(s => s.id === "thien-ha-kiem-vu")?.effect).toMatchObject({ totalW100: 1000 });
  });

  it("contains only finite integer numbers and stays outside legacy RULES", () => {
    const visit = (value: unknown, path: string): void => {
      if (typeof value === "number") expect(Number.isSafeInteger(value), path).toBe(true);
      else if (value !== null && typeof value === "object") for (const [key, child] of Object.entries(value)) visit(child, path + "." + key);
    };
    for (const [name, table] of Object.entries({ TALISMANS, TRIALS, GRADES, TALISMAN_RULES })) visit(table, name);
    expect(RULES).not.toHaveProperty("TALISMAN_RULES");
    expect(Object.values(RULES)).not.toContain(TALISMAN_RULES);
  });
});
