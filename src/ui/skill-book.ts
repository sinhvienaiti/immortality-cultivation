import type { SkillEntry, SkillId } from "../content/types";

export const BOOK_ART = "/assets/immortality-cultivation/ui/slots/icons/xu28/";
export const elements = ["sword", "fire", "water", "thunder", "earth", "poison", "moon", "spirit"] as const;
export type ElementKey = typeof elements[number];
export type SkillElements = Partial<Record<SkillId, ElementKey>>;

// Browsing categories only. They do not imply elemental damage or resistance.
export const skillElements: SkillElements = {
  "nhat-tuyen-xuyen-van": "sword",
  "lac-kiem-tran": "sword",
  "thien-ha-kiem-vu": "sword",
  "nguyet-nhan-lien-hoan": "moon",
  "hoi-kiem-ho-than": "sword",
  "frost-lance": "water",
  "van-kiem": "sword",
  "ngu-kiem-giang": "fire",
  "phi-kiem-tran": "sword",
  "nhat-tuyen-khai-son": "sword",
  "nguyet-nhan-man-nguyet": "moon",
  "thien-ha-tinh-ha": "sword",
  "phan-than": "spirit",
  "hoa-long": "fire",
  "loi-long": "thunder",
  "thuy-long": "water",
  "doc-long": "poison",
  "tho-long": "earth",
  "phi-kinh": "water",
  "thien-thach": "fire",
  "kiem-khong": "sword",
  "chuong-ho-the": "spirit",
  "kiem-tho": "earth",
  "kiem-thuy": "water",
  "hoa-hai": "fire",
  "hoa-tu-quyet": "fire",
  "nhat-niem": "sword",
  "mua-kiem": "sword",
  "van-phong-van": "spirit",
  "tram-huyet-nguyet": "moon",
};

// These clips and their stills share a filename stem.
const pairedPreviews = {
  "nhat-niem": "one-thought",
  "van-phong-van": "tempest-palms",
  "mua-kiem": "sword-rain",
  "tram-huyet-nguyet": "blood-moon",
  "chuong-ho-the": "heaven-bell",
  "kiem-tho": "earthsplitter",
  "hoa-hai": "fire-sea",
  "kiem-thuy": "tidebreaker",
  "nhat-tuyen-xuyen-van": "cloudpiercer",
  "lac-kiem-tran": "sword-array",
  "nguyet-nhan-lien-hoan": "crescents",
  "hoi-kiem-ho-than": "returning-guard",
  "frost-lance": "ice-lotus",
  "van-kiem": "myriad-swords",
  "ngu-kiem-giang": "bladefall",
  "phi-kiem-tran": "sword-flock",
  "nhat-tuyen-khai-son": "skycleaver",
  "nguyet-nhan-man-nguyet": "full-moon",
  "thien-ha-tinh-ha": "starfall",
  "phan-than": "mirror-selves",
  "hoa-long": "ember-dragon",
  "loi-long": "thunder-dragon",
  "thuy-long": "tide-dragon",
  "doc-long": "venom-dragon",
  "tho-long": "stone-dragon",
  "phi-kinh": "sky-whale",
} satisfies Partial<Record<SkillId, string>>;

// Only frames from approved films. Other skills show their registry icon.
const stills: Partial<Record<SkillId, string>> = {
  "thien-thach": "meteor-fall",
  ...pairedPreviews,
  "kiem-khong": "sword-space",
};

const films: Partial<Record<SkillId, string>> = {
  "thien-thach": "meteor-fall",
  ...pairedPreviews,
  "kiem-khong": "void-sword",
};

export function previewFilm(id: SkillId): string | undefined {
  const file = films[id];
  return file && BOOK_ART + "previews/" + file + ".webm";
}

export function previewStill(id: SkillId): string | undefined {
  const file = stills[id];
  return file && BOOK_ART + "stills/" + file + ".webp";
}

const descriptions: Partial<Record<SkillId, string>> = {
  "nguyet-nhan-lien-hoan": "Sweep the field with six crescents, ending with a giant arc.",
  "nguyet-nhan-man-nguyet": "Send out five crescents, then launch a full moon across the field.",
  "phi-kiem-tran": "One sword splits into eighteen blades that hunt foes and strike together.",
};

export function skillDescription(entry: SkillEntry): string {
  return descriptions[entry.id] ?? entry.blurb;
}
