import type { SkillId } from "../types";

/** Inclusive ticks since the real cast. A cut can still have a camera journey home. */
export const FILM_GRACE = 30;
export const FILM_SPREAD = 60;
export interface SkillFilm {
  readonly first: number;
  readonly last: number;
  readonly home: number;
  readonly kind: "camera" | "screen";
}

function camera(last: number, home = 0): SkillFilm { return { first: 0, last, home, kind: "camera" }; }
function screen(last: number): SkillFilm { return { first: 0, last, home: 0, kind: "screen" }; }

// An explicit null is a reviewed arena effect. Missing rows must fail the registry check.
export const SKILL_FILMS: Readonly<Record<SkillId, SkillFilm | null>> = {
  "nhat-tuyen-xuyen-van": null, "lac-kiem-tran": null, "thien-ha-kiem-vu": null,
  "luu-quang-bo": null, "nguyet-nhan-lien-hoan": null, "hoi-kiem-ho-than": null,
  "frost-lance": null, "van-kiem": camera(474, 16),
  "ngu-kiem-giang": null, "phi-kiem-tran": null, "nhat-tuyen-khai-son": null,
  "nguyet-nhan-man-nguyet": null, "thien-ha-tinh-ha": camera(576), "phan-than": null,
  "hoa-long": null, "loi-long": null, "thuy-long": null, "doc-long": null, "tho-long": null,
  "phi-kinh": null, "thien-thach": screen(885), "kiem-khong": screen(577),
  "chuong-ho-the": null, "kiem-tho": null, "kiem-thuy": screen(492), "hoa-hai": screen(540),
  "tram-huyet-nguyet": screen(546), "hoa-tu-quyet": screen(640), "nhat-niem": camera(912),
  "mua-kiem": screen(723), "van-phong-van": camera(855, 234), "nhu-lai": camera(846),
};
