import type { FormationElement } from "../fx/formation";

/** View-only inventory; `existing`: the skill draws its own array, no generic ring under the hero. Shape components (QiSlash/FlameSlash/SkyGate) use their parent cast's pool. */
export const HERO_FORMATION_TABLE = {
  "phi-kiem": { element: "sword", slot: 0 },
  "ngu-kiem-quyet": { element: "sword", slot: 1 },
  "nhat-tuyen-xuyen-van": { element: "sword", slot: 2 },
  "hoi-kiem-ho-than": { element: "sword", slot: 3, existing: true },
  "luu-quang-bo": { element: "sword", slot: 3 },
  "lac-kiem-tran": { element: "sword", slot: 4 },
  "nguyet-nhan-lien-hoan": { element: "sword", slot: 4 },
  "thien-ha-kiem-vu": { element: "sword", slot: 5 },
  "van-kiem": { element: "sword", slot: 5, existing: true },
  "flame-slash": { element: "fire", slot: 7 },
  "frost-lance": { element: "ice", slot: 4, existing: true },
} as const satisfies Record<string, { element: FormationElement; slot: number; existing?: boolean }>;
export type HeroFormationSkill = keyof typeof HERO_FORMATION_TABLE;
export const SWORD_FORMATION_SKILLS = {
  auto: "phi-kiem", k1: "ngu-kiem-quyet", k2: "nhat-tuyen-xuyen-van", guard: "hoi-kiem-ho-than",
  dash: "luu-quang-bo", k4: "lac-kiem-tran", k5: "thien-ha-kiem-vu",
} as const;
export function heroFormationSpec(skill: string, chargeSeconds = 0) {
  const spec = HERO_FORMATION_TABLE[skill as HeroFormationSkill];
  if (!spec || ("existing" in spec && spec.existing) || spec.slot === 0 || (spec.slot < 3 && chargeSeconds < 0.3)) return null;
  return { element: spec.element, radiusM: spec.slot >= 5 ? 5.5 : 3, slot: spec.slot };
}
