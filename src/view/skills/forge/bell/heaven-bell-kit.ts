// Source: games/.wt-ic-lab-bell/src/lab/heaven-bell-kit.ts sha256 be2d80137958 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise; in the game: only the atlas).
/** Of the lab's heaven-bell-kit.ts only what round 14 uses, letter for letter: the atlas of characters and how one is read. */

/** Under the folder of the skills' art (`files` of view.ts). */
export const MARKS = "heaven-bell/bell-marks.png";
/** One sign of the atlas; `id` 0…15, f 0…1 with y up. R: the stroke, G: the soft light round it. */
export const SIGN = /* glsl */ `
  uniform sampler2D uMarks;
  vec2 glyph(float id, vec2 f, vec2 gx, vec2 gy) { vec2 c = vec2(mod(id, 8.), floor(id / 8.)); f = clamp(f, .02, .98); return textureGrad(uMarks, vec2((c.x + f.x) / 8., 1. - (c.y + 1. - f.y) / 8.), gx / 8., gy / 8.).rg; }`;
