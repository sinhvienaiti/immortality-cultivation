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
  "nhu-lai": "spirit",
  "tram-huyet-nguyet": "moon",
};

// These clips and their stills share a filename stem.
const pairedPreviews = {
  "nhat-niem": "one-thought",
  "van-phong-van": "tempest-palms",
  "nhu-lai": "buddha-palm",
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
  "nhat-tuyen-xuyen-van": "Send a line of swords through beasts and push them aside.",
  "lac-kiem-tran": "Six swords slow and strike beasts inside a wide circle.",
  "frost-lance": "Ice flowers hit the crowd. Four larger flowers freeze beasts.",
  "van-kiem": "Flying swords hunt beasts and join into one giant blade.",
  "ngu-kiem-giang": "Four swords strike. A fifth pushes beasts away.",
  "thien-ha-tinh-ha": "Swords rain down. One giant blade pushes beasts back.",
  "phan-than": "Three copies repeat some attacks for 12 s. Each deals half damage.",
  "hoa-long": "A fire dragon circles, then dives and pushes beasts back.",
  "loi-long": "A storm dragon dives and briefly stuns nearby beasts.",
  "thuy-long": "A water dragon dives and slows nearby beasts.",
  "doc-long": "A venom dragon dives and slows nearby beasts.",
  "tho-long": "A stone dragon circles, then dives and throws beasts back.",
  "phi-kinh": "A whale strikes. Two smaller whales push beasts back.",
  "thien-thach": "Burning rocks fall in a line. The largest breaks the ground.",
  "kiem-khong": "A sword pulls beasts in. A blast pushes them back.",
  "chuong-ho-the": "A golden bell shields you and pushes beasts back before bursting.",
  "kiem-tho": "A sword splits the ground. A stone dome bursts into lava.",
  "kiem-thuy": "A whirlpool pulls beasts in. A wave sweeps them away.",
  "hoa-hai": "A fireball hits the ground. Hot rocks rain down.",
  "tram-huyet-nguyet": "A red moon bursts into spears that strike beasts.",
  "hoa-tu-quyet": "Four sword marks burst into flames. Fire sweeps beasts away.",
  "nhat-niem": "Eight cuts land together. A shock wave pushes beasts away.",
  "mua-kiem": "Three waves of swords strike. Lightning hits the largest blade.",
  "nhu-lai": "A golden palm pins beasts, strikes and presses down again.",
  "van-phong-van": "Golden palms rain down. Two giant hands strike twice.",
  "nguyet-nhan-lien-hoan": "Sweep the field with six crescents, ending with a giant arc.",
  "nguyet-nhan-man-nguyet": "Send out five crescents, then launch a full moon across the field.",
  "phi-kiem-tran": "One sword splits into eighteen blades. They chase beasts and strike together.",
};

export function skillDescription(entry: SkillEntry): string {
  return descriptions[entry.id] ?? entry.blurb;
}
