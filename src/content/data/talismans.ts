/** NGO_DAO_CANH §1.1, §2.3–2.4: opt-in survival content; all numbers are integers. */
import type { GradeDef, GradeId, TalismanDef, TalismanId, TrialDef, TrialKind } from "../types";

export const TALISMANS: Readonly<Record<TalismanId, TalismanDef>> = {
  cloudpiercer: {
    id: "cloudpiercer", name: "Cloudpiercer", tier: "mortal", kind: "attack", skillId: "nhat-tuyen-xuyen-van", quick: false,
  },
  "sword-ward": {
    id: "sword-ward", name: "Sword Ward", tier: "mortal", kind: "guard", skillId: "hoi-kiem-ho-than", quick: true,
  },
  "radiant-step": {
    id: "radiant-step", name: "Radiant Step", tier: "mortal", kind: "guard", skillId: "luu-quang-bo", quick: true,
  },
  "swordfall-formation": {
    id: "swordfall-formation", name: "Swordfall Formation", tier: "spirit", kind: "attack", skillId: "lac-kiem-tran", quick: false,
  },
  "crescent-barrage": {
    id: "crescent-barrage", name: "Crescent Barrage", tier: "spirit", kind: "attack", skillId: "nguyet-nhan-lien-hoan", quick: false,
  },
  "celestial-sword-rain": {
    id: "celestial-sword-rain", name: "Celestial Sword Rain", tier: "heaven", kind: "attack", skillId: "thien-ha-kiem-vu", quick: false,
  },
};

/** §2.3: counts are words, blanks or questions; zero letter bounds leave vocabulary unrestricted. */
export const TRIALS: Readonly<Record<TrialKind, TrialDef & { readonly name: string }>> = {
  scripture: {
    kind: "scripture", name: "Scripture Copying",
    tiers: {
      mortal: { countMin: 6, countMax: 8, letterMin: 0, letterMax: 0, slips: 1 }, // §2.3, Phàm.
      spirit: { countMin: 10, countMax: 12, letterMin: 0, letterMax: 0, slips: 2 }, // §2.3, Linh.
      heaven: { countMin: 16, countMax: 18, letterMin: 0, letterMax: 0, slips: 3 }, // §2.3, Thiên.
    },
    msPerItem: 0, // §2.3: letters × the header's expected time per letter.
  },
  mend: {
    kind: "mend", name: "Mend the Verse",
    tiers: {
      mortal: { countMin: 2, countMax: 2, letterMin: 0, letterMax: 0, slips: 0 }, // §2.3, Phàm.
      spirit: { countMin: 3, countMax: 3, letterMin: 0, letterMax: 0, slips: 1 }, // §2.3, Linh.
      heaven: { countMin: 4, countMax: 4, letterMin: 0, letterMax: 0, slips: 1 }, // §2.3, Thiên.
    },
    msPerItem: 5000, // §2.3: expected time per question before profile scaling.
  },
  question: {
    kind: "question", name: "Heart's Question",
    tiers: {
      mortal: { countMin: 2, countMax: 2, letterMin: 0, letterMax: 0, slips: 0 }, // §2.3, Phàm.
      spirit: { countMin: 3, countMax: 3, letterMin: 0, letterMax: 0, slips: 1 }, // §2.3, Linh.
      heaven: { countMin: 4, countMax: 4, letterMin: 0, letterMax: 0, slips: 1 }, // §2.3, Thiên.
    },
    msPerItem: 5000, // §2.3: expected time per question before profile scaling.
  },
  truth: {
    kind: "truth", name: "Return to Truth",
    tiers: {
      mortal: { countMin: 2, countMax: 2, letterMin: 4, letterMax: 5, slips: 1 }, // §2.3, Phàm.
      spirit: { countMin: 3, countMax: 3, letterMin: 5, letterMax: 6, slips: 1 }, // §2.3, Linh.
      heaven: { countMin: 4, countMax: 4, letterMin: 6, letterMax: 8, slips: 1 }, // §2.3: anchor both ends for 7–8 letters.
    },
    msPerItem: 6000, // §2.3: expected time per word before profile scaling.
  },
};

/** §2.4: novice/backlash thresholds are sentinels; slips, timeout and Esc decide failure first. */
export const GRADES: Readonly<Record<GradeId, GradeDef>> = {
  "heaven-sent": {
    id: "heaven-sent", name: "Heaven-Sent", accBps: 9800, speedBps: 11_500, damagePm: 1500, sizePm: 1300, cutInMs: 1600, needsZeroQuestionErrors: true, // §2.4.
  },
  mastery: {
    id: "mastery", name: "Mastery", accBps: 9500, speedBps: 9500, damagePm: 1250, sizePm: 1150, cutInMs: 1000, needsZeroQuestionErrors: false, // §2.4.
  },
  adept: {
    id: "adept", name: "Adept", accBps: 9000, speedBps: 7500, damagePm: 1000, sizePm: 1000, cutInMs: 600, needsZeroQuestionErrors: false, // §2.4.
  },
  novice: {
    id: "novice", name: "Novice", accBps: 0, speedBps: 0, damagePm: 800, sizePm: 900, cutInMs: 0, needsZeroQuestionErrors: false, // §2.4.
  },
  backlash: {
    id: "backlash", name: "Backlash", accBps: 0, speedBps: 0, damagePm: 0, sizePm: 0, cutInMs: 0, needsZeroQuestionErrors: false, // §2.4.
  },
};
