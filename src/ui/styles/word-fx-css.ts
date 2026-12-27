import { WORD_FX } from "../word-fx";
import { TYPING_FX_ART } from "../typing-fx-sprites";
import { TYPING_PALETTE } from "../palette";

// Existing painted, straight-alpha ingredient from the game's ice kit; no new media.
export const WORD_GLINT_URL = TYPING_FX_ART.glint;
export const WORD_GLINT_COLOR = TYPING_PALETTE["gold-radiance"];

export const WORD_FX_CSS = `
.ic-bq { overflow: hidden; will-change: transform; }
.ic-bq__cell:not(.ic-bq__item) { overflow: visible; isolation: isolate; }
/* Cache the painted glyphs and masks; their motion must not re-raster the viewport over WebGL. */
.ic-bq__cell, .ic-bq__word-float, .ic-bq__letter, .ic-typing-idle, .ic-typing-fx { will-change: transform, opacity; }
.ic-word-flight { position: fixed; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 46; }
/* Same level as the bar and earlier in the page: under every letter, over the field. */
.ic-letter-strike { position: fixed; left: 0; top: 0; pointer-events: none; z-index: 45; will-change: transform; }
.ic-quyet.is-hushed :is(.ic-word-flight, .ic-letter-strike) { visibility: hidden; }
.ic-bq__word { position: relative; font-variant-ligatures: none; font-feature-settings: "liga" 0, "clig" 0; }
.ic-bq__word-float { position: relative; display: inline-block; }
.ic-bq__word-float .ic-bq__word { display: inline-block; }
.ic-typing-idle { position: absolute; pointer-events: none; opacity: 0; font-style: normal; }
.ic-typing-idle--cursor { width: 14px; height: 8px; background: var(--jade-celadon); mask: url("${TYPING_FX_ART.cursor}") center / contain no-repeat; }
.ic-typing-idle--hint { width: 64px; height: 64px; transform: translate(-50%, -50%); background: var(--gold-radiance); mask: url("${TYPING_FX_ART.halo}") center / contain no-repeat; }
.ic-bq__word-float:has(.is-lead) .ic-typing-idle--hint { visibility: hidden; }
.ic-typing-idle--clip { overflow: hidden; z-index: 2; }
.ic-typing-idle--sweep { left: 0; top: 0; width: 32px; height: 100%; background: var(--gold-radiance); mask: url("${TYPING_FX_ART.glint}") center / contain no-repeat; mix-blend-mode: screen; }
.ic-bq__letter { display: inline-block; position: relative; transform-origin: 50% 50%; z-index: 1; }
.ic-bq__letter[hidden] { display: none; }
.ic-bq__letter.is-done { color: var(--gold-imperial); }
.ic-bq__letter.is-lead { color: var(--paper-ivory); }
.ic-bq__letter.is-next { text-decoration: underline; text-decoration-color: currentColor; text-decoration-thickness: 1px; text-underline-offset: 4px; }
.ic-typing-fx { position: absolute; pointer-events: none; opacity: 0; transform-origin: center; z-index: 0; }
.ic-typing-fx--halo { background: var(--gold-radiance); mask: url("${TYPING_FX_ART.halo}") center / contain no-repeat; }
.ic-typing-fx--ray { background: var(--gold-imperial); mask: url("${TYPING_FX_ART.ray}") center / contain no-repeat; }
.ic-typing-fx--error { background: var(--cinnabar); mask: url("${TYPING_FX_ART.error}") center / contain no-repeat; }
.ic-typing-fx--mark::before, .ic-typing-fx--mark::after {
  content: ''; position: absolute; top: 0; width: 10px; height: 8px; background: var(--cinnabar);
  mask: url("${TYPING_FX_ART.mark}") center / contain no-repeat;
}
.ic-typing-fx--mark::before { left: 0; transform: rotate(18deg); }
.ic-typing-fx--mark::after { right: 0; transform: rotate(-18deg); }
.ic-typing-fx--echo { color: var(--cinnabar); font: inherit; font-size: calc(clamp(28px, 30px * var(--ui, 1), 32px) * var(--ic-text-scale, 1)); font-weight: 700; font-style: normal; line-height: 1.1; }
.ic-bq__mote {
  position: absolute; left: calc(50% - ${WORD_FX.motePx / 2}px); top: calc(50% - ${WORD_FX.motePx / 2}px); width: ${WORD_FX.motePx}px; height: ${WORD_FX.motePx}px;
  pointer-events: none; opacity: 0; background: ${WORD_GLINT_COLOR};
  mask: url("${WORD_GLINT_URL}") center / contain no-repeat;
}
.ic-bq__cell.is-preview .ic-bq__letter.is-next { text-decoration: none; }
`;
