/**
 * Stylesheet of the panel ornaments, added on the first mount. Only transform,
 * rotate, scale and opacity move, so the compositor runs every loop. With
 * html[data-motion="reduce"] each layer stands at its written place.
 */
const SINE = "cubic-bezier(.37,0,.63,1)";

const fade = (name: string, inAt: number): string => `@keyframes ${name} {
  0% { opacity:0; transform:rotate(var(--o-r0)) scaleY(var(--o-sy)); }
  ${inAt}%, ${100 - inAt}% { opacity:var(--o-op); }
  100% { opacity:0; transform:translate(var(--o-x1),var(--o-y1)) rotate(var(--o-r1)) scaleY(var(--o-sy)); }
}`;

export const ORNAMENT_CSS = `
.ic-orn { position:absolute; inset:0; overflow:clip; pointer-events:none; user-select:none; opacity:0; contain:strict; }
/* In the panel: over its background, under its content, inside its 7 px by 9 px frame. */
.ic-orn[data-side="inside"] { inset:calc(7px * var(--ui, 1)) calc(9px * var(--ui, 1)); z-index:-1; }
/* The elder's hem dissolves where the skill bar begins; the bar grows with the text. */
.ic-orn[data-screen="review"][data-side="front"] { mask-image:linear-gradient(#000 calc(var(--bar-top) - 36px * var(--ui, 1)), transparent var(--bar-top)); }
[data-theme-art="panel"]:has(> .ic-orn) { position:relative; isolation:isolate; }
.ic-orn[data-ready] { opacity:1; transition:opacity .45s ease-out; }
.ic-orn > *, .ic-orn__with > * { position:absolute; max-width:none; opacity:var(--o-op,1); transform:rotate(var(--o-r0,0deg)) scaleY(var(--o-sy,1)); pointer-events:none; }
.ic-orn img:not([hidden]) { display:block; }
.ic-orn__scrim { inset:0; }
.ic-orn__with > img:first-child { inset:0; width:100%; height:100%; opacity:1; transform:none; }
.ic-orn [data-move] { will-change:transform,opacity; }
.ic-orn [data-move="breathe"] { animation:ic-orn-breathe var(--o-t) ${SINE} infinite alternate; }
.ic-orn [data-move="sway"] { animation:ic-orn-breathe var(--o-t) ${SINE} infinite alternate, ic-orn-sway var(--o-t2) ${SINE} infinite alternate; }
.ic-orn [data-move="spin"] { animation:ic-orn-breathe var(--o-t) ${SINE} infinite alternate, ic-orn-spin var(--o-t2) linear infinite; }
.ic-orn [data-move="float"] { animation:ic-orn-float var(--o-t) ${SINE} infinite alternate; }
.ic-orn [data-move="drift"] { animation:ic-orn-drift var(--o-t) linear var(--o-d) infinite; }
.ic-orn [data-move="puff"] { animation:ic-orn-puff var(--o-t) linear var(--o-d) infinite; }
.ic-orn [data-move="scroll"] { animation:ic-orn-scroll var(--o-t) linear infinite; }
.ic-orn [data-move="twinkle"] { animation:ic-orn-twinkle var(--o-t) ${SINE} var(--o-d) infinite; }
@keyframes ic-orn-breathe { from { opacity:var(--o-lo); } to { opacity:var(--o-hi); } }
@keyframes ic-orn-sway { from { rotate:calc(-1 * var(--o-sway)); } to { rotate:var(--o-sway); } }
@keyframes ic-orn-spin { to { rotate:360deg; } }
@keyframes ic-orn-float {
  from { transform:translate(var(--o-x0),var(--o-y0)) rotate(var(--o-r0)); }
  to { transform:translate(var(--o-x1),var(--o-y1)) rotate(var(--o-r1)); }
}
@keyframes ic-orn-scroll { from { transform:translateX(var(--o-x0)); } to { transform:translateX(var(--o-x1)); } }
@keyframes ic-orn-twinkle {
  0%, 52%, 100% { opacity:var(--o-lo); scale:var(--o-s0); }
  76% { opacity:var(--o-hi); scale:var(--o-s1); }
}
${fade("ic-orn-drift", 18)}
${fade("ic-orn-puff", 45)}
html[data-motion="reduce"] .ic-orn, html[data-motion="reduce"] .ic-orn * { animation:none !important; transition:none !important; }
/* A mechanism waits for its slot: the field comes first, so the art steps back. */
.ic-overlay:has(.ic-shop:not([hidden]) [data-target]) .ic-orn[data-dims][data-ready] { opacity:.5; transition-duration:.18s; }
.ic-overlay:has(.ic-shop:not([hidden]) [data-target]) .ic-orn[data-dims] * { animation-play-state:paused; }
/* The skill button would show half cut behind the figure. */
.ic-overlay:has(.ic-orn:is([data-screen="pause"], [data-screen="results"], [data-screen="loss"])) .ic-change-skill { visibility:hidden; }
/* The notices stand beside the open shop: they make way for the mirror. */
.ic-overlay:has(.ic-orn[data-screen="shop"]) .ic-notices.ic-notices { right:calc(8px + var(--drawer-w) + var(--ic-orn-reach)); max-width:min(520px, calc(100vw - var(--drawer-w) - var(--ic-orn-reach) - var(--hud-width) - 32px)); }
/* The Meditation list and its intro stand centred in the room left of the figure. */
.tt-app:has(.ic-orn[data-screen="hall"]) { position:relative; isolation:isolate; }
.tt-app:has(.ic-orn[data-screen="hall"]) .tt-home { --orn-room:calc(var(--ic-orn-keep) - 1.4rem - 3%); --orn-side:max(0px, (100% - var(--orn-room) - 72rem) / 2); }
.tt-app:has(.ic-orn[data-screen="hall"]) .tt-home :is(p, .tt-rows) { margin-inline-start:var(--orn-side); }
.tt-app:has(.ic-orn[data-screen="hall"]) .tt-home .tt-rows { width:auto; margin-inline-end:calc(var(--orn-room) + var(--orn-side)); }
/* The veil hides the word band, so a long word list may use its room. A panel that fits stays where it is. */
.ic-overlay:has(.ic-orn:is([data-screen="results"], [data-screen="loss"])) .ic-results:not(.ic-results--art) { max-height:calc(100vh - 34px); translate:-50% max(-50%, calc(8px - var(--bar-top) / 2)); }
`;
