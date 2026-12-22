import { WINGS_ART } from "../talisman-pouch";

export const HUD_WINGS_CSS = `
.ic-bq.ic-hud-wings {
  --hud-ink: var(--th-hud-ink);
  inset: 0; padding: 0; min-height: 0; display: block; overflow: visible;
  background: none; border: 0; border-radius: 0; pointer-events: none;
}
.ic-hud-wings .ic-bq__items, .ic-hud-wings .ic-bq__cell[hidden] { display: none; }
.ic-hud-wings .ic-bq__cell {
  position: absolute; display: block; padding: 0; border: 0; border-radius: 0; background: none;
  text-align: center; box-shadow: none; pointer-events: none; overflow: visible;
}
.ic-hud-wings .ic-bq__cell:not(.ic-wing-slot):not(.ic-pouch-cell) { left: 8px; bottom: 10%; width: 180px; }
.ic-bq.ic-hud-wings.is-dim .ic-bq__cell { opacity: 1; }
.ic-hud-wings .ic-bq__name, .ic-hud-wings .ic-bq__badge, .ic-hud-wings .ic-bq__ring, .ic-hud-wings .ic-bq__ready,
.ic-hud-wings .ic-slot-aura { display: none; }
.ic-hud-wings .ic-wing-slot > canvas { display: none !important; }
.ic-hud-wings .ic-bq__word-float { position: absolute; left: 0; top: calc(var(--icon-size) + 8px); width: 100%; z-index: 3; }
.ic-hud-wings .ic-bq__word {
  font-size: calc(var(--wing-font, 28px) * var(--ic-text-scale, 1)); color: var(--gold-imperial);
  text-shadow: 0 0 3px var(--hud-ink), 0 2px 5px var(--hud-ink); line-height: 1.1;
}
/* An opaque glyph contour stays readable over stone and ice without a panel. */
.ic-hud-wings .ic-bq__word, .ic-hud-wings .ic-bq__letter,
.ic-pouch-count, .ic-pouch-action, .ic-pouch-quantity, .ic-hud-wings .ic-bq__note {
  -webkit-text-stroke: 3px var(--hud-ink); paint-order: stroke fill;
}
.ic-hud-wings .ic-bq__letter { opacity: 1 !important; }
.ic-hud-wings .ic-bq__cell.is-preview .ic-bq__word,
.ic-hud-wings .ic-bq__cell.is-held .ic-bq__word { opacity: 1; }
.ic-hud-wings .ic-bq__note { font-size: max(14px, calc(14px * var(--ic-text-scale, 1))); color: var(--th-hud-note);
  position: absolute; top: calc(var(--icon-size) + 46px); width: 100%; z-index: 3; text-shadow: 0 2px 6px var(--th-hud-note-shadow); }
.ic-hud-wings .ic-wing-slot .ic-bq__note { top: calc(var(--icon-size) + 14px + var(--wing-font) * var(--ic-text-scale, 1) * 1.1); }
.ic-hud-wings .ic-wing-slot[data-unlocked="false"] .ic-bq__word-float,
.ic-hud-wings .ic-wing-slot[data-unlocked="false"] .ic-bq__note { visibility: hidden; }
.ic-wing-strip { position: absolute; object-fit: fill; opacity: .3; z-index: -1; pointer-events: none; }
.ic-wing-icon, .ic-wing-edge, .ic-wing-cooldown {
  position: absolute; left: calc(50% - var(--icon-size) / 2); top: 0; width: var(--icon-size); height: var(--icon-size); object-fit: contain;
}
.ic-wing-icon, .ic-wing-edge { opacity: var(--slot-opacity, 1); }
.ic-wing-edge { display: none; }
.ic-wing-cooldown { z-index: 2; opacity: .9; will-change: transform; }
.ic-wing-shadow { display: none; }
.ic-wing-grade { position: absolute; width: 10px; height: 10px; top: calc(var(--icon-size) - 5px); z-index: 3; }
.ic-hud-wings [data-flash="true"] .ic-wing-icon, .ic-hud-wings [data-flash="true"] .ic-wing-edge { filter: brightness(1.65); }
.ic-pouch-cell { --icon-size: 64px; --wing-font: 28px; }
.ic-hud-wings .ic-pouch-cell { opacity: 1; }
.ic-pouch-icon, .ic-pouch-edge { opacity: var(--pouch-opacity, 1); }
.ic-hud-wings .ic-pouch-cell .ic-bq__word-float { top: calc(var(--pouch-frame) + 5px); }
.ic-hud-wings .ic-pouch-cell .ic-bq__word { font-size: calc(var(--pouch-font) * var(--ic-text-scale, 1)); }
.ic-hud-wings .ic-pouch-cell .ic-bq__note { display: none; }
.ic-pouch-icon, .ic-pouch-edge, .ic-pouch-seal, .ic-pouch-halo { position: absolute; left: calc(50% - var(--pouch-frame) / 2); top: 0; width: var(--pouch-frame); height: var(--pouch-frame); object-fit: contain; }
.ic-pouch-icon { width: var(--pouch-art-size); height: var(--pouch-art-size); top: calc((var(--pouch-frame) - var(--pouch-art-size)) / 2); left: calc(50% - var(--pouch-art-size) / 2); z-index: 1; }
.ic-pouch-edge { z-index: 2; }
.ic-pouch-edge { filter: drop-shadow(1px 0 1px var(--tier-color)) drop-shadow(-1px 0 1px var(--tier-color)) drop-shadow(0 0 4px var(--tier-color)); }
.ic-pouch-cell[data-incoming="true"] .ic-pouch-icon { opacity: .2; }
.ic-pouch-cell[data-arrival="true"] .ic-pouch-edge { transform: scale(1.15); filter: brightness(1.6) drop-shadow(0 0 7px var(--tier-color)); }
.ic-pouch-cell[data-arrival="true"] .ic-pouch-halo { opacity: .9; }

.ic-pouch-count { position: absolute; font-size: 14px; line-height: 20px; font-weight: 700; color: var(--th-pouch-count); text-shadow: 0 2px 5px var(--th-hud-ink); }
.ic-pouch-action { position: absolute; left: 0; top: calc(var(--pouch-frame) - 14px); width: 100%; font-size: 14px; line-height: 1; letter-spacing: .12em; color: var(--tier-color); text-shadow: 0 2px 5px var(--th-hud-ink); }
.ic-pouch-quantity { position: absolute; left: calc(50% + var(--pouch-frame) * .38); top: calc(var(--pouch-frame) * .58); z-index: 4; font-size: 15px; font-weight: 800; color: var(--th-pouch-quantity); text-shadow: 0 1px 3px var(--th-hud-ink), 1px 0 3px var(--th-hud-ink); }
.ic-pouch-seal { z-index: 3; opacity: calc(.65 * var(--pouch-opacity, 1)); }
.ic-pouch-halo { left: calc(50% - var(--pouch-frame) * .7); top: calc(var(--pouch-frame) * -.2); width: calc(var(--pouch-frame) * 1.4); height: calc(var(--pouch-frame) * 1.4); opacity: calc(.3 * var(--pouch-opacity, 1)); }
[data-tier="spirit"] .ic-pouch-halo { opacity: calc(.55 * var(--pouch-opacity, 1)); }
[data-tier="heaven"] .ic-pouch-halo { opacity: calc(.75 * var(--pouch-opacity, 1)); }
.ic-pouch-wisp { will-change: transform, opacity; position: absolute; left: calc(50% - 38px); top: 8px; width: 76px; height: 64px; background-image: url("${WINGS_ART}wisps-mortal.png"); background-size: 400% 400%; opacity: calc(.2 * var(--wisp-alpha, 1) * var(--pouch-opacity, 1)); z-index: 0; }
[data-tier="spirit"] .ic-pouch-wisp { background-image: url("${WINGS_ART}wisps-spirit.png"); opacity: calc(.4 * var(--wisp-alpha, 1) * var(--pouch-opacity, 1)); }
[data-tier="heaven"] .ic-pouch-wisp { background-image: url("${WINGS_ART}wisps-heaven.png"); opacity: calc(.5 * var(--wisp-alpha, 1) * var(--pouch-opacity, 1)); }
.ic-hud-wings img[hidden], .ic-hud-wings i[hidden] { display: none; }
`;
