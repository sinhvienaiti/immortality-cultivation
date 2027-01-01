import type { SkillId, BaseSkillId } from "./types";

/** Largest even fraction passing the 20-seed wave sweep. Only applies to capped pools. */
export const EVEN_HITS = {
  defaultPct: 30,
  bySkill: {
    "lac-kiem-tran": 5,
    "nguyet-nhan-lien-hoan": 25,
    "nguyet-nhan-man-nguyet": 25,
    "thien-ha-kiem-vu": 25,
    "hoi-kiem-ho-than": 5,
    "frost-lance": 10,
    "ngu-kiem-giang": 5,
    "nhat-tuyen-khai-son": 5,
    "hoa-long": 5,
    "loi-long": 25,
    "thuy-long": 25,
    "doc-long": 25,
    "tho-long": 25,
    "phi-kinh": 5,
    "thien-thach": 5,
    "chuong-ho-the": 5,
    "kiem-tho": 5,
    "tram-huyet-nguyet": 20,
    "nhat-niem": 10,
    "van-phong-van": 15,
  } as Partial<Record<SkillId | BaseSkillId, number>>,
};

/** Buddha Palm premiered with guaranteed contacts, including on a bar without the rollout flag. */
export function evenContacts(flag: 1 | undefined, skill: SkillId | BaseSkillId | undefined): boolean {
  return flag === 1 || skill === "nhu-lai";
}

export function spreadPct(id: SkillId | BaseSkillId): number {
  return EVEN_HITS.bySkill[id] ?? EVEN_HITS.defaultPct;
}
