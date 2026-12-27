/** CHE_DO_VAN_HANH §5.4. HP scales after preset and seat count, never summon weights. */
export const KING_HUNT = {
  id: "king-hunt", v: 1,
  legs: [
    { stageId: "hunt-xiangliu-v1", waves: [2, 3], spawn: "front", boss: "tuong-lieu", seedOffset: 100, hpPm: 1000, damagePm: 1000 },
    { stageId: "hunt-wolf-v1", waves: [1, 2], spawn: "ring", boss: "thiet-boi-lang-vuong", seedOffset: 0, hpPm: 1000, damagePm: 650 },
  ],
  text: {
    name: "King Hunt", goal: "Defeat both kings.", title: "Unbroken Hunt",
    bonus: "Defeat both kings on your first attempt.", kings: ["Xiangliu", "Thiết Bối Lang Vương"],
    tips: ["Watch for the bite and move out of the marked circle.", "Dodge the charge and break the king’s stance."],
    next: "Continue hunt", retry: "Retry this king", practice: "Practice on Relax", restart: "Start a new hunt",
    fresh: "Fresh start with full health and a new hand.", passed: "Both kings defeated", cleared: "King defeated",
    attacks: {
      "vuong-vo-xe": "Rending Claws", "vuong-thiet-boi-xung": "Ironback Charge",
      "tuong-lieu-cuu-dau-kich": "Nine-Headed Bite", "tuong-lieu-doc-cau": "Venom Orb",
    },
    beastHit: "Beast attack", review: "Review mistakes", lastHit: "Final blow", unfinished: "Unfinished word", unsaved: "Session only",
  },
} as const;

export type HuntLeg = 0 | 1;
export interface HuntActivity {
  readonly id: "king-hunt";
  readonly v: 1;
  readonly runId: string;
  readonly runSeed: number;
  readonly leg: HuntLeg;
  readonly attempt: number;
}

export function huntSession(runId: string, runSeed: number, leg: HuntLeg, attempt: number) {
  const activity: HuntActivity = { id: KING_HUNT.id, v: KING_HUNT.v, runId, runSeed: runSeed >>> 0, leg, attempt };
  const plan = KING_HUNT.legs[leg];
  return { activity, spawn: plan.spawn, seed: (runSeed + plan.seedOffset) >>> 0 };
}
