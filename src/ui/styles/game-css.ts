import { SHOP_CSS } from "./shop";
import { WINDOW_CSS } from "./windows";
import { BATTLE_HUD_CSS } from "./battle-hud";
import { THEME_ART_CSS } from "../theme/art-css";
/**
 * The game stylesheet (canon §21.1, §24): HUD, wave card, shop strip and shop
 * mode, Thu Hoạch, pause menu, notices and Linh Sa motes. Be Vietnam Pro
 * (kit --kit-font-battle), Noto Sans for IPA (--kit-font-ipa), sizes × --ui
 * (kit uiScale) and × --ic-text-scale (settings 100 / 125 / 150 %). DOM parts
 * never shake and take no canvas effect; with reduced motion
 * (html[data-motion="reduce"]) only short fades remain. Installed by ui/skin.ts.
 * Owner: Lane 6.
 */
import { ZONE_PX } from "../screen-zones";
import { TYPING_PALETTE } from "../palette";
/** xa135: the panel art (xm93 v1). Swapping in another set copies its WebP + slice JSON here, same names. */
export const SLOT4_ART_BASE = "/assets/immortality-cultivation/ui/slot4-choice/";
/** 9-slice of slot4-panel-frame.webp, source px (slot4-panel-frame.slice.json). */
export const SLOT4_FRAME_SLICE = { left: 122, top: 86, right: 122, bottom: 86 } as const;
/** 3-slice of the option cards, source px (slot4-option.slice.json); `height` is the cards' source height. */
export const SLOT4_OPTION_SLICE = { left: 112, right: 112, height: 128 } as const;


const u = (px: number): string => "calc(" + px + "px * var(--ui, 1))";
const hud = (px: number): string => "calc(" + px + "px * var(--hud-scale))";
const t = (px: number): string => "calc(" + px + "px * var(--ui, 1) * var(--ic-text-scale, 1))";
export const IC_STYLE_ID = "ic-skin-style";

export const IC_CSS = `
:root {
${Object.keys(TYPING_PALETTE).map(name => `  --${name}: var(--th-typing-${name});`).join("\n")}
}
/* The Bàn Quyết band's height (screen-zones.ts quyetBand): panels sit above it. */
.ic-skin { --ic-quyet-h: calc((${ZONE_PX.quyet}px + ${ZONE_PX.quyetPerScale}px * (var(--ic-text-scale, 1) - 1)) * var(--ui, 1)); }
/* hidden always hides, whatever display a part's class sets. */
.ic-skin [hidden] { display: none !important; }
.ic-skin body { margin: 0; background: var(--th-bg-page); overflow: hidden; }
.ic-app { position: fixed; inset: 0; overflow: hidden; font-family: var(--kit-font-battle); color: var(--th-text); }
.ic-canvas { position: absolute; inset: 0; }
.ic-overlay { position: absolute; inset: 0; pointer-events: none; z-index: 20; }
/* Modal panels must clear the sibling skill HUD's stacking context. */
/* xn11: keep the whole settings dialog above the skill bar. */
.ic-overlay:has(.kit-qs__dialog:not([aria-hidden="true"])) { z-index: 80; }
.ic-overlay:has(.ic-shop:not([hidden]), .ic-results:not([hidden]), .ic-menu-veil:not([hidden]), .ic-lpanel:not([hidden])) { z-index: 60; }
/* Keep HUD raster surfaces separate from the continuously presented WebGL canvas. */
.ic-overlay, .ic-hud { will-change: transform; }
.ic-panel {
  background: var(--th-bg-panel); border: 1.5px solid var(--th-edge-dim); border-radius: ${u(12)}; color: var(--th-text);
  font-family: var(--kit-font-battle); box-sizing: border-box; transform: none; filter: none;
}
.ic-btn {
  font: inherit; color: inherit; background: var(--th-bg-row); border: 1.5px solid var(--th-edge-dim);
  border-radius: ${u(8)}; padding: ${u(4)} ${u(10)}; cursor: pointer; pointer-events: auto;
}
.ic-btn:hover { border-color: var(--th-button-hover-edge); }
.ic-btn:disabled { opacity: 0.45; cursor: default; }
.ic-btn.is-on { border-color: var(--th-text); background: var(--th-button-on-bg); }
.ic-slot4-choice { position:absolute; z-index:50; margin:0; padding:10px; display:grid; pointer-events:auto; font-size:max(14px,${t(13)}); }
html[data-theme] body .ic-overlay button.ic-change-skill[data-tier] {
  color:var(--th-text); --rim-inset:0; position:absolute; translate:-50% 0; z-index:37; display:flex; align-items:center; justify-content:center; gap:4px;
  font:700 max(14px,${t(12)})/1.15 var(--kit-font-battle); padding:6px 12px; min-height:44px; pointer-events:auto;
  background: var(--th-bg-panel); border: 1px solid var(--th-edge-dim);
  &:is(:hover,:focus-visible,[aria-expanded="true"]) { outline: 2px solid var(--th-accent); }
}
.ic-change-skill img { width:${u(24)}; height:${u(24)}; }
.ic-slot4-choice[hidden] { display:none; }
.ic-slot4-choice.slot4-art { padding:${u(20)}; padding-top:${u(60)}; gap:${u(9)}; }
.ic-slot4-choice.slot4-art legend {
  position:absolute; top:${u(9)}; left:${u(18)}; right:${u(18)}; width:auto;
  font:700 max(14px,${t(16)})/1.15 var(--th-font-display); text-align:center; color:var(--th-text-title);
  padding:${u(11)} ${u(34)};
  border:1px solid var(--th-edge-dim); background:var(--th-bg-panel);
}
html[data-theme] body .ic-overlay .ic-slot4-choice button[data-tier] {
  --rim-inset:0; display:flex; align-items:center; gap:${u(12)}; padding:${u(10)} ${u(24)};
  width:100%; min-height:44px; text-align:left; white-space:nowrap; border:0;
  font:400 max(14px,${t(14)})/1.25 var(--kit-font-battle); color:var(--th-text); background:var(--th-bg-page);
  border:1px solid var(--th-edge-dim);
  &[aria-pressed=true] { border:1px solid var(--th-accent); }
  & kbd { font:800 1em var(--kit-font-battle); color:var(--th-text-title); min-width:1em; text-align:center; }
  & img { width:${u(42)}; height:${u(42)}; padding:${u(4)}; border:1px solid var(--th-edge-dim); }
  & strong { display:block; font-size:${t(18)}; font-weight:700; }
  & small { display:block; margin-top:${u(3)}; font-size:inherit; color:var(--th-text-muted); font-variant-numeric:tabular-nums; }
}
/* The four-slot picker (ui/skill-loadout.ts sets left, width, bottom, max-height and --loadout-cols). */
/* Leave the skill bar visible. Prep controls would cut across the book at 720p. */
.ic-app:has(.ic-loadout:not([hidden])) { overflow:clip; }
.ic-overlay:has(.ic-loadout:not([hidden])) :is(.kit-qs__bar,.ic-hud,.ic-wave,.ic-shop-handle,.ic-change-skill) {
  visibility:hidden;
}
.ic-overlay:has(.ic-loadout:not([hidden])) .ic-hud__money { visibility:hidden !important; }
.ic-loadout {
  position:absolute; z-index:50; display:flex; flex-direction:column; gap:${u(10)}; padding:${u(16)} ${u(24)};
  height:max(${u(730)}, 82vh); pointer-events:auto; font:400 max(14px,${t(15)})/1.35 var(--kit-font-battle); color:var(--th-text);
  & :is(h2,h3,p) { margin:0; }
  & strong { display:block; font-size:max(14px,${t(16)}); line-height:1.3; color:var(--th-text-title); }
  & small { font-size:inherit; font-variant-numeric:tabular-nums; }
  & .ic-key { font:inherit; }
}
.ic-loadout__head { display:flex; align-items:center; gap:${u(14)}; }
.ic-loadout__title {
  flex:none; box-sizing:border-box; text-align:center;
  font:700 ${t(21)}/1.2 var(--th-font-display); color:var(--th-text-title); padding:${u(9)} ${u(30)};
  border:1px solid var(--th-edge-dim); background:var(--th-bg-panel);
}
.ic-loadout__slots { flex:none; display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:${u(12)}; }
.ic-loadout__hint { flex:1; text-align:center; color:var(--th-text-title); }
.ic-loadout__hint.is-asking { color:var(--th-accent); font-weight:700; }
.ic-loadout__body { display:grid; grid-template-columns:minmax(0,63fr) minmax(0,37fr); grid-template-rows:minmax(0,1fr); gap:${u(14)}; min-height:0; flex:1; }
.ic-loadout__book { display:flex; flex-direction:column; gap:${u(8)}; min-height:0; }
.ic-loadout__filters { display:flex; align-items:center; gap:${u(10)}; padding:4px; }
.ic-loadout__total { margin-left:auto; white-space:nowrap; }
.ic-loadout__grid {
  flex:1; min-height:0; overflow:hidden auto; scrollbar-width:thin;
  --gutter:${u(5)}; padding:var(--gutter); scroll-padding-block:var(--gutter);
  scroll-snap-type:y mandatory;
  display:flex; flex-direction:column; gap:${u(10)}; scrollbar-color:var(--th-accent) transparent; overscroll-behavior:contain;
}
.ic-loadout__group {
  display:grid; grid-template-columns:max(76px,${t(84)}) repeat(var(--loadout-cols),minmax(0,1fr));
  grid-auto-rows:calc(var(--row-step, ${u(94)}) - 2 * var(--gutter));
  gap:${u(10)}; flex:none;
  & > h3 { grid-row:1 / span var(--rows); position:sticky; top:0; align-self:start; padding-top:${u(16)}; }
}
.ic-loadout__role { font:700 max(14px,${t(15)})/1.4 var(--th-font-display); color:var(--th-accent); }
.ic-loadout__details {
  display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center;
  gap:${u(6)}; padding:${u(14)} ${u(20)}; background:var(--th-bg-page);
  border:1px solid var(--th-edge-dim);
  & > :not(.ic-loadout__media) { flex:none; }
  & h3 { margin-top:3px; font:700 max(18px,${t(21)})/1.32 var(--kit-font-battle); color:var(--th-text-title); }
  & p { margin-block:${u(3)}; text-wrap:balance; }
}
.ic-loadout__media {
  position:relative; min-height:0; width:100%; max-width:480px; height:270px;
  & > :is(img,video) { position:absolute; inset:0; width:100%; height:100%; object-fit:contain; }
  &:has(img[hidden]):not(:has(video)) { display:none; }
}
.ic-loadout__summary {
  display:flex; align-items:center; gap:${u(14)}; text-align:left;
  & img { width:${u(76)}; height:${u(76)}; }
}
.ic-loadout__details:has(.ic-loadout__still[hidden]) .ic-loadout__summary {
  flex-direction:column; text-align:center; gap:${u(6)};
  & img { width:${u(140)}; height:${u(140)}; }
  & .ic-loadout__line { justify-content:center; }
}
.ic-loadout__action { font-weight:700; color:var(--th-accent); text-wrap:balance; }
@media (max-height: 800px) {
  .ic-loadout { gap:6px; padding-block:10px; }
  .ic-loadout__details { gap:3px; padding:8px 12px; }
  .ic-loadout__details p { margin:0; }
  .ic-loadout__summary img { width:52px; height:52px; }
  .ic-loadout__filters { gap:6px; }
}
html[data-theme] body .ic-overlay .ic-loadout button[data-tier="quiet"] {
  --rim-inset:0; display:flex; align-items:center; gap:${u(10)}; width:100%; min-width:0; min-height:44px; padding:${u(7)} ${u(14)};
  text-align:left; border:0; font:inherit; color:var(--th-text); background:var(--th-bg-page);
  border:1px solid var(--th-edge-dim);
  &[data-slot], &[aria-pressed=true] {
    border:1px solid var(--th-accent);
    background:color-mix(in srgb, var(--th-accent) 9%, var(--th-bg-page));
  }
  &[aria-pressed=true] { box-shadow:0 0 0 2px var(--th-accent), 0 0 ${u(12)} var(--th-edge-dim); }
  &:is(:hover,:focus,.is-focus):not(:disabled) { transform:none !important; }
  &:focus-visible { outline:2px solid var(--th-text-title); outline-offset:1px; }
  &.ic-loadout__skill { scroll-snap-align:start; scroll-margin:0; padding-block:${u(3)}; padding-inline:${u(10)}; }
  &.ic-loadout__skill > img { flex:none; width:${u(60)}; height:${u(60)}; }
  &.ic-loadout__filter {
    justify-content:center; padding:4px; gap:${u(8)}; min-width:44px; width:auto; font-weight:700;
    & img { width:max(34px,${u(36)}); height:max(34px,${u(36)}); }
    &[aria-pressed=true] { color:var(--th-accent); }
    &.ic-loadout__recent { min-width:max-content; padding-inline:${u(10)}; }
  }
}
.ic-loadout__filters:has(:nth-child(8)) button[aria-pressed=false]:not(.ic-loadout__recent) span { display:none; }
.ic-loadout__filters:not(:has(:nth-child(8))) .ic-loadout__filter[data-tier] { flex:auto; }
.ic-loadout__art { flex:none; width:${u(60)}; height:${u(56)}; display:grid; place-items:center; }
.ic-loadout__art > canvas { margin-inline:calc(-20px * var(--ui, 1)) !important; }
.ic-loadout__copy { min-width:0; flex:1; display:block; }
.ic-loadout__line { display:flex; flex-wrap:wrap; align-items:center; gap:0 ${u(10)}; font-weight:700; color:var(--th-accent); }
.ic-loadout__where:empty { display:none; }
.ic-loadout__new { flex:none; padding:0 ${u(6)}; border-radius:3px; text-transform:uppercase; font:800 max(14px,${t(13)})/1.3 var(--kit-font-battle); background:var(--jade-celadon); color:var(--lacquer); }
.ic-loadout__warning:empty { display:none; }
html[data-theme] body .ic-loadout .ic-loadout__done[data-tier] { font:700 max(14px,${t(15)})/1.4 var(--kit-font-battle); padding-block:${u(8)}; }
.ic-loadout__warning { flex:none; text-align:center; font-weight:700; color:var(--th-accent); }
.ic-overlay .ic-results:not(.ic-results--art) { width: min(max(740px, ${u(760)}), calc(100vw - 32px)); }
/* xn34: the regular overlay and the legacy btn-art host share the same art.
   The transparent gutters sit outside the hit box. Only the centre stretches. */
:is(.btn-art, .ic-overlay) .ic-results__foot {
  display: flex; flex-wrap: wrap; justify-content: center; gap: 12px;
}
html[data-theme] .ic-overlay .ic-menu__item { padding-block: 10px; }
.ic-overlay :is(.ic-menu__item, .ic-shopmode .ic-shop__item, .ic-shopmode .ic-shop__slot) {
  box-sizing: border-box; min-height: 44px; color: var(--th-text-title);
}


.kit-qs .kit-qs__panel .kit-qs__btn:is(.kit-qs__close, [data-action]):not(.has-icon):not(.kit-qs__close--icon) {
  padding-block: 10px;
}
.ic-key { display: inline-block; min-width: 1.2em; text-align: center; font-weight: 800; font-size: max(11px, ${u(12)}); border: 1px solid var(--th-key-edge); border-radius: 3px; padding: 0 4px; margin: 0 2px; }
.ic-icon { width: 1.25em; height: 1.25em; vertical-align: -0.22em; flex: none; }
.ic-muted { color: var(--th-text-muted); }

/* ── HUD (canon §6.6): Sinh lực + khiên, Chân Nguyên, Trận Lực, Thế; Linh Sa; notices ── */

/* Give Be Vietnam Pro's accents their actual line box, including at 150%. */
.ic-app .ic-bq__note, .ic-app .ic-bq__name { line-height: 1.4; }
.ic-bq:not(.ic-hud-wings) .ic-bq__word { line-height:1.3; min-height:1.3em; }
.ic-bq:not(.ic-hud-wings) .ic-bq__word-float { line-height:0; }
.ic-bq:not(.ic-hud-wings) .ic-bq__letter + .ic-bq__letter { margin-inline-start:.04em; }
.ic-rank {
  display:inline-block; width:32px; height:32px; flex:none; pointer-events:none;
  mask:var(--petals) center / contain no-repeat; background:var(--rank);
}
.ic-bq__cell > .ic-rank { position:absolute; left:6px; top:6px; }
.ic-hud-wings .ic-rank { display:none; }
.ic-run-cards__rarity .ic-rank { width:1.65em; height:1.65em; vertical-align:middle; margin-right:.45em; }
.ic-preview .ic-ranks-title { margin:1.1em 0 .35em; text-align:center; }
.ic-preview .ic-ranks { display:flex; justify-content:space-evenly; }
.ic-preview .ic-rank { width:min(20%, 48px); height:auto; aspect-ratio:1; }
html[data-word-contrast=high] .ic-bq {
  & .ic-bq__cell, & .ic-bq__word, & .ic-bq__letter { opacity:1 !important; }
  &:not(.ic-hud-wings) { --face:var(--battle-contrast); }
  & .ic-bq__word { color:var(--th-text-title); }
  & .ic-bq__letter { color:var(--th-text-title) !important; }
  & .ic-bq__letter:is(.is-next,.is-lead) { text-decoration:underline; text-underline-offset:.1em; }
  & .ic-bq__letter.is-error { color:var(--th-negative) !important; text-decoration:underline double; }
  & .ic-bq__cell.is-preview .ic-bq__letter { color:var(--th-text-muted) !important; }
  & .ic-bq__word.keeps-letters .is-done { color:var(--hud-ready) !important; }
  & .ic-bq__word-float :is(.ic-typing-idle,.ic-typing-fx) { visibility:hidden; }
}
html[data-key-hints=off] .ic-slot4-choice button { justify-content:flex-start; }
/* Left and right controls share the plaque centre. Keep the 8 px screen margin. */
.ic-overlay {
  --hud-scale:max(1, var(--ui, 1));
  --hud-width:${hud(ZONE_PX.heart.width)};
  --hud-text:max(1, calc(.8 * var(--ic-text-scale, 1)));
  --hud-font:calc(14px * var(--hud-scale) * var(--hud-text));
  --drawer-y:${hud(ZONE_PX.heart.y + ZONE_PX.heart.height + 8)};
  --drawer-w:clamp(260px,21vw,400px);
}
.ic-overlay .kit-qs__bar { right:8px !important; top:${hud(10)}; }
.ic-overlay .kit-qs__bar .kit-qs__corner { min-width:${hud(44)}; height:${hud(44)}; }
.ic-hud { position: absolute; inset: 0; pointer-events: none; z-index: 30; }
.ic-hud__left { position:absolute; left:${ZONE_PX.heart.x}px; top:${hud(ZONE_PX.heart.y)}; display:grid; gap:${hud(4)}; width:var(--hud-width); }
.ic-hud__self, .ic-hud__posture { padding:${hud(7)} ${hud(14)}; border-width:0; display:grid; gap:${hud(2)}; }
.ic-hud__self:has(.ic-hud__row + .ic-hud__row) { min-height:${hud(ZONE_PX.hud.minHeight)}; }
.ic-hud__row { display:grid; grid-template-columns:4em 1fr auto; align-items:center; gap:${hud(6)}; font-size:var(--hud-font); line-height:1.3; }
.ic-hud.is-minimal :is(.ic-hud__row span,.ic-hud__heart .ic-hud__num,.ic-hud__posture .ic-hud__label) { display:none; }
.ic-hud.is-minimal .ic-hud__row { grid-template-columns:1fr; min-height:${hud(18)}; }
.ic-hud.is-minimal .ic-notice:not(.is-warn) { display:none; }
.ic-hud__label { font-weight: 700; color: var(--th-text-title); white-space: nowrap; }
.ic-hud__num { color:var(--th-text-title); font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ic-bar { position: relative; height: ${hud(5)}; border-radius: ${hud(3)}; background: var(--th-bar-track); overflow: hidden; }
.ic-bar__fill { position: absolute; inset: 0 auto 0 0; width: calc(var(--v, 0) * 100%); background: var(--c, var(--th-text)); border-radius: inherit; }
.ic-bar__over { position: absolute; inset: 0 auto 0 0; width: calc(var(--s, 0) * 100%); background: var(--th-shield); }
.ic-hud__self.is-down { opacity: .6; }
.ic-hud__down { font-size: ${hud(14)}; color: var(--th-negative); white-space: nowrap; }
.ic-hud__down:empty { display: none; }
.ic-hud__money { color:var(--th-text-title); position:absolute; left:calc(8px + var(--hud-width) + ${hud(18)}); top:${hud(10)}; min-height:${hud(44)};
  padding:${hud(8)} ${hud(14)}; display:flex; align-items:center; gap:${hud(6)}; font-size:var(--hud-font); font-weight:700; font-variant-numeric:tabular-nums; }
.ic-hud__heart { height:${hud(ZONE_PX.heart.height)}; padding:0 ${hud(38)}; display:flex; align-items:center; gap:${hud(10)};
  border:1px solid var(--th-edge-dim); background:var(--th-bg-panel); }
.ic-hud__heart .ic-hud__head, .ic-hud__heart .ic-hud__row { display:contents; }
.ic-hud__heart :is(.ic-hud__label,.ic-hud__num) { font-size:calc(16px * var(--hud-scale) * var(--hud-text)); color:var(--th-text-title); }
.ic-hud__heart .ic-hud__num { order:2; }
.ic-hud__heart .ic-bar { flex:1; height:${hud(10)}; }
.ic-hud__heart.is-low .ic-hud__label { color:var(--kit-urgent); }
.ic-hud__posture .ic-hud__label { white-space:normal; }
.ic-hud__posture[hidden] { display: none; }
.ic-hud__posture.is-broken .ic-hud__label { color: var(--th-posture-broken); }
.ic-hud__posture.is-immune .ic-bar__fill { opacity: .45; }
.ic-hud__head { display: flex; justify-content: space-between; align-items: center; gap: ${hud(6)}; font-size: ${hud(14)}; line-height:1.2; }
.ic-hud__wave, html[data-theme] body .ic-overlay button.ic-shop-handle[data-tier] {
  position:absolute; right:calc(16px + ${hud(88)} + clamp(8px, 1.11111vh, 12px)); top:${hud(10)}; min-height:${hud(44)};
  --rim-inset:0; padding:${hud(8)} ${hud(16)}; font:800 var(--hud-font) var(--kit-font-battle); display:flex; align-items:center; gap:8px;
}
html[data-theme] body .ic-overlay button.ic-shop-handle[data-tier] {
  z-index:36; pointer-events:auto; border:1px solid var(--th-edge-dim); background:var(--th-bg-panel);
}
.ic-shop-handle kbd { font:inherit; color:var(--th-text-title); }
.ic-hud__cards { position: absolute; display: grid; gap: var(--card-gap); grid-auto-rows: var(--card-cell); overflow-y: auto; overflow-x: hidden; scrollbar-width: none; pointer-events: auto; }
.ic-hud__cards::-webkit-scrollbar { display: none; }
.ic-hud__card { position:relative; box-sizing:border-box; width:var(--card-cell); height:var(--card-cell); padding:5px;
  background:var(--th-bg-panel-solid); border:1px solid var(--th-edge-dim);
  cursor:pointer; color:var(--th-card-label); }
.ic-hud__card img { display:block; width:100%; height:100%; object-fit:contain; pointer-events:none; }
.ic-hud__card:focus-visible, .ic-hud__card:hover { outline:2px solid var(--th-accent); outline-offset:-2px; box-shadow:inset 0 0 6px var(--th-accent); }
.ic-hud__card-stack, .ic-hud__card-detail, .ic-notice {
  font-size:calc(max(14px, 14px * var(--ui, 1)) * var(--ic-text-scale, 1));
}
.ic-hud__card-stack { position:absolute; right:3px; bottom:3px; font-weight:700; line-height:1.1; background:var(--th-bg-panel-solid); padding:0 2px; }
.ic-hud__card-detail { position:absolute; z-index:1; width:min(${u(300)}, 100vw - 16px); padding:14px 18px; border:0; line-height:1.4; pointer-events:none; }
.ic-hud__card-detail strong { display:block; color:var(--th-text-title); margin-bottom:4px; }
.ic-hud__card-detail span { display:block; color:var(--th-text); }
.ic-notices { position:absolute; right:8px; top:var(--drawer-y); max-width:min(42vw,520px); display:grid; justify-items:end; gap:4px; }
.ic-overlay:has(.ic-shopmode:not([hidden])) { --drawer-w:min(26.75vw,514px); }
.ic-overlay:has(.ic-shop:not([hidden])) .ic-notices { right:calc(8px + var(--drawer-w) + ${u(10)}); max-width:min(520px,calc(100vw - var(--drawer-w) - var(--hud-width) - 48px)); }
.ic-notice { padding: ${u(8)} ${u(24)}; line-height:1.4; text-align:right; background:var(--th-bg-panel); border:0; border-radius:0;
  border:1px solid var(--th-edge-dim); }
.ic-notice.is-warn { color: var(--kit-urgent); }
.ic-notice.is-good { color: var(--th-positive); }
.ic-notice.is-soft { color: var(--th-text-muted); }

/* ── Wave card (canon §4.1, §13.3): per gate family icon and count; marks; peak strip ── */
.ic-wave {
  --wave-gait: calc(32px * var(--ui));
  --wave-gap: calc(7px * var(--ui));
  --wave-inset: max(21px, calc(20px * var(--ui)));
  --wave-pad: calc(11px * var(--ui));
  position: absolute; width: calc(380px * var(--ui)); pointer-events: none;
  display: grid; grid-template-columns: minmax(0, 1fr); row-gap: var(--wave-gap);
  padding: var(--wave-pad) var(--wave-inset); border-width: 0; border-radius: 0;
  font-variant-numeric: tabular-nums; line-height: 1.3;
  font-size: max(14px, calc(var(--th-fs-caption) * var(--ic-text-scale, 1)));
}
.ic-wave[data-kind="wave"] {
  --wave-pad: calc(12px * var(--ui)); --wave-inset: 14px; --wave-gap: calc(4.5px * var(--ui));
  --wave-portrait: clamp(28px, calc(27px * var(--ui)), 32px); line-height: 1.3;
}
.ic-wave[hidden] { display: none; }
.ic-wave__title {
  display: flex; align-items: center; justify-content: center; gap: calc(9px * var(--ui));
  margin-inline: calc(var(--wave-pad) - var(--wave-inset)); padding-block: calc(14px + 7px * var(--ui));
  color: var(--th-text-title); font-family: var(--th-font-display); font-weight: 700;
  font-size: max(14px, calc(var(--th-fs-section) * var(--ic-text-scale, 1)));
  white-space: nowrap; line-height: 1.35;
  border:1px solid var(--th-edge-dim); background:var(--th-bg-panel);
}
.ic-wave[data-kind="wave"] .ic-wave__title { margin: 0; padding: 0; border-image: none; line-height: 1.35; }
.ic-wave__label { text-transform: uppercase; letter-spacing: .08em; }
.ic-wave__num { color: var(--th-text); font-size: max(14px, calc(var(--th-fs-title) * var(--ic-text-scale, 1))); }
.ic-wave__divider {
  height: calc(5px * var(--ui));
  border-top:1px solid var(--th-edge-dim);
}
.ic-wave[data-kind="wave"] .ic-wave__gates {
  display: grid; grid-template-columns: max-content repeat(var(--wave-cols), auto); gap: var(--wave-gap) 3px;
}
.ic-wave__gate, .ic-wave__chips { display: grid; grid-template-columns: subgrid; align-items: center; }
.ic-wave__gate { grid-column: 1 / -1; }
.ic-wave[data-kind="wave"][data-stacked] {
  --wave-gap: 2.5px; --wave-inset: 12px; --wave-pad: calc(9px * var(--ui));
}
.ic-wave[data-stacked] .ic-wave__gates { grid-template-columns: repeat(var(--wave-cols), auto); }
/* Leave room for the top of each mark below the gate text. */
.ic-wave[data-stacked] .ic-wave__gate { row-gap: 5px; }
.ic-wave[data-stacked] .ic-wave__gate:has(.ic-wave__leader) { row-gap: 8px; }
.ic-wave[data-stacked] :is(.ic-wave__gate-name, .ic-wave__chips) { grid-column: 1 / -1; }
.ic-wave__gate-name { display: flex; gap: .4em; font-weight: 700; color: var(--th-text-muted); white-space: nowrap; }
.ic-wave__gate-name > span:last-child { color: var(--th-text-title); font-weight: 800; }
.ic-wave__chips { grid-column: 2 / -1; row-gap: 4px; }
.ic-wave__foe { display: flex; min-width: max-content; align-items: center; gap: 2px; }
.ic-wave__foe .ic-wave__frame { position: relative; width: var(--wave-portrait); aspect-ratio: 4 / 3; }
.ic-wave__foe .ic-wave__frame > img { display: block; width: 100%; height: 100%; object-fit: contain; }
.ic-wave__elite .ic-wave__frame::after {
  content: ""; position: absolute; inset: 0; border:1px solid var(--th-edge-dim);
}
.ic-wave__signs { display: flex; position: absolute; right: -2px; top: -4px; z-index: 1; }
.ic-wave__signs img, .ic-wave__legend img, .ic-wave__legend .ic-wave__frame { display: block; width: 16px; height: 16px; }
.ic-wave__legend .ic-wave__frame { border:1px solid var(--th-edge-dim); }
.ic-wave__count { color: var(--th-text-title); font-weight: 800; white-space: nowrap; word-spacing: -.16em; }
:is(.ic-wave__elite, .ic-wave__leader) .ic-wave__count { color: var(--th-accent); }
.ic-wave__leader .ic-wave__frame { width: calc(1.2 * var(--wave-portrait)); }
.ic-wave__leader .ic-wave__frame > img { filter: drop-shadow(0 0 1px var(--th-accent)); }
.ic-wave__leader .ic-wave__signs { left: -3px; right: auto; top: -7px; }
.ic-wave__leader .ic-wave__signs img { width: 20px; height: 20px; }
.ic-wave__more { align-self: center; text-align: center; color: var(--th-text-muted); }
.ic-wave__legend { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 3px 6px; }
.ic-wave__legend > span { display: flex; align-items: center; gap: 3px; white-space: nowrap; }
.ic-wave__foot {
  display: flex; flex-wrap: wrap; gap: calc(2px * var(--ui)) calc(6px * var(--ui));
  color: var(--th-text-muted); padding-bottom: calc(14px + 7px * var(--ui) - var(--wave-pad));
}
.ic-wave[data-kind="wave"] .ic-wave__foot { padding-bottom: 0; }
@media (max-height: 800px) {
  .ic-wave[data-stacked] .ic-wave__foe { gap: 1px; }
  .ic-wave[data-stacked] .ic-wave__count { word-spacing: -.18em; }
  .ic-wave[data-stacked] .ic-wave__chips { row-gap: 3px; }
  .ic-wave[data-kind="wave"] .ic-wave__foot { column-gap: 2.6em; row-gap: .2em; }
  .ic-wave__legend > span { min-width: 33%; }
  .ic-wave__legend > span:nth-child(even) { justify-content: end; }
}
.ic-wave__foot > span { white-space: nowrap; }
.ic-wave__foot .ic-key-hint { margin-left: auto; }
.ic-wave__foot kbd { font: 800 1em var(--kit-font-battle); color: var(--th-text-title); }
.ic-wave[data-kind="boss"] .ic-wave__label { color: var(--th-accent); }
.ic-wave__boss-name {
  grid-column: 1 / -1; text-wrap: balance; line-height: 1.36;
  display: block; color: var(--th-accent); font-family: var(--th-font-display);
  font-size: max(14px, calc(var(--th-fs-title) * var(--ic-text-scale, 1)));
}
.ic-wave__boss {
  --wave-gait: calc(72px * var(--ui));
  display: grid; grid-template-columns: 1fr 1fr; align-items: center; text-align: center;
  gap: calc(7px * var(--ui)); padding: calc(10px * var(--ui));
  border:1px solid var(--th-edge-dim);
}
.ic-wave__boss .ic-wave__frame { justify-self: end; display: grid; padding: 7px; border:1px solid var(--th-edge-dim); }
.ic-wave__boss .ic-wave__frame img { width: var(--wave-gait); height: var(--wave-gait); }
.ic-wave__boss .ic-wave__gate-name { font-size: max(14px, calc(var(--th-fs-section) * var(--ic-text-scale, 1))); }
.ic-wave__boss .ic-wave__legend img { width: calc(20px * var(--ui)); height: calc(20px * var(--ui)); }
.ic-wave__boss > div { justify-self: start; display: grid; gap: calc(4px * var(--ui)); }
.ic-wave[data-kind="boss"] .ic-wave__legend, .ic-wave[data-kind="boss"] .ic-wave__foot { justify-content: center; }
.ic-wave:is([data-compact="2"],[data-compact="3"],[data-compact="4"],[data-compact="5"]) {
  --wave-pad: calc(6px * var(--ui)); --wave-gap: calc(4px * var(--ui));
}
.ic-wave:is([data-compact="2"],[data-compact="3"],[data-compact="4"],[data-compact="5"]) .ic-wave__label {
  text-transform: none; letter-spacing: 0; font-family: var(--kit-font-battle);
}
.ic-wave:is([data-compact="2"],[data-compact="3"],[data-compact="4"],[data-compact="5"]) .ic-wave__chips { row-gap: 2px; }
.ic-wave:is([data-compact="3"],[data-compact="4"],[data-compact="5"]) { --wave-portrait: 28px; }
.ic-wave:is([data-compact="4"],[data-compact="5"]) { --wave-gap: 2px; }
.ic-wave[data-compact="5"] .ic-wave__divider { height: calc(2.5px * var(--ui)); }
.ic-strip { position: relative; height: ${u(10)}; border-radius: 3px; background: var(--th-strip-bg); overflow: hidden; }
.ic-strip__peak { position: absolute; top: 0; bottom: 0; background: var(--th-strip-peak); }
.ic-strip__beat { position: absolute; top: 3px; width: 3px; height: 4px; margin-left: -1px; background: var(--th-text); border-radius: 1px; }


/* ── Thu Hoạch (canon §17): learning and RPG lines apart; Sổ Từ ── */
.ic-results { position: absolute; left: 50%; top: calc((100vh - var(--ic-quyet-h)) / 2); translate: -50% -50%; width: min(${u(760)}, calc(100vw - 32px)); max-height: calc(100vh - var(--ic-quyet-h) - 32px); overflow: visible; padding: ${u(16)} ${u(20)}; display: grid; grid-template-rows:auto minmax(0,1fr) auto; gap: ${u(12)}; pointer-events: auto; z-index: 55; }
/* Both dialogs follow the measured top edge, including after a text resize. */
.ic-overlay:has(.ic-lpanel:not([hidden])) .ic-change-skill { visibility: hidden; }
.ic-overlay { --bar-top: var(--ic-quyet-top, calc(100vh - var(--ic-quyet-h))); }
.ic-results:not(.ic-results--art) {
  top: calc(var(--bar-top) / 2); max-height: calc(var(--bar-top) - 16px);
  gap: ${u(7)};
  & .ic-results__col { gap: ${u(3)}; }
  & .ic-results__col h3 { margin-bottom: 0; padding-bottom: ${u(7)}; }
  & .ic-results__line { padding-block: 0; line-height: 1.3; }
}
.ic-overlay :is(.ic-hud__left, .ic-hud__money, .ic-hud__cards) {
  transition: opacity var(--th-t-fast), visibility var(--th-t-fast);
}
.ic-overlay:has(.ic-results:not([hidden])) :is(.ic-hud__left, .ic-hud__money, .ic-hud__cards) {
  opacity: 0; visibility: hidden;
}
html[data-theme] body .ic-results .ic-results__body {
  overflow:auto; min-height:0; padding-block:2px max(12px, ${u(10)}); display:flex; flex-direction:column; gap:${u(8)};
  & > * { flex:none; }

}
.ic-results .is-waiting, .ic-results .is-waiting * { pointer-events:none !important; }
.ic-results__icon { width:${u(20)}; height:${u(20)}; vertical-align:middle; margin-right:${u(6)}; }
.ic-results__book p { margin:0; }
.ic-results__hint { font-size:max(14px,${t(14)}); line-height:1.5; padding-bottom:2px; }
.ic-results--art { grid-template-rows:auto auto minmax(0,1fr) auto; }
.ic-results[hidden] { display: none; }
.ic-results__title { margin: 0; font-size: ${t(26)}; font-weight: 800; }
.ic-results__stars:not([hidden]) { display: flex; justify-content: center; width: fit-content; margin-inline: auto; gap: ${u(8)}; }
.ic-results__lotus { width: ${u(40)}; height: ${u(40)}; }
.ic-results__cols { display: grid; grid-template-columns: 1fr 1fr; gap: ${u(14)}; }
.ic-results__col { display: grid; align-content: start; gap: ${u(4)}; }
.ic-results__col h3 {
  position: relative; margin: 0 0 ${u(4)}; padding-bottom: ${u(12)};
  font-size: calc(max(15px, 15px * var(--ui, 1)) * var(--ic-text-scale, 1));
  font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--th-text-title);
}
.ic-results__col h3::after {
  content: ""; position: absolute; inset: auto 0 0; height: ${u(6)};
  border-top:1px solid var(--th-edge-dim);
}
.ic-results__line { display: flex; justify-content: space-between; gap: ${u(10)}; font-size: max(14px, ${t(15)}); min-height: ${u(20)}; padding-block: ${u(4)}; }
.ic-results__line b { font-weight:800; font-variant-numeric: tabular-nums; }
.ic-results__foot { font-size: max(14px, ${t(13)}); color: var(--th-text-muted); }
/* xm78 preview only: artwork supplies the decoration; these rules arrange its layers. */
.ic-results--art { inset: 0; translate: none; width: 100%; height: 100%; max-height: none; overflow: hidden; padding: 2vh 24vw; align-content: center; gap: ${u(8)}; }
.ic-results--art > :not(.ic-results__background) { position: relative; z-index: 1; }
.ic-results--art .ic-results__background { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
.ic-results--art .ic-results__banner { width: min(100%, ${u(560)}); height: ${u(90)}; object-fit: contain; justify-self: center; }
.ic-results--art .ic-results__accessible-title { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); }
.ic-results--art .ic-results__stars { text-align: center; }
.ic-results--art .ic-results__cols { row-gap: 0; }
.ic-results--art .ic-results__col:first-child { display: contents; }
.ic-results--art .ic-results__col:first-child > :not(.ic-results__reward) { grid-column: 1; }
.ic-results--art .ic-results__col:last-child { grid-column: 2; grid-row: 1 / 5; }
.ic-results--art .ic-results__reward { grid-column: 1 / -1; position: relative; min-height: ${u(200)}; align-items: center; padding: 0; }
.ic-results--art .ic-results__reward span { position: absolute; left: 43%; top: 51%; translate: 0 -50%; width: 19%; line-height: 1; white-space: pre-line; text-align: center; }
.ic-results--art .ic-results__reward b { position: absolute; left: 68%; top: 52%; translate: 0 -50%; width: 16%; text-align: center; }
.ic-results--art .ic-results__reward-art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: fill; pointer-events: none; }
.ic-results--art .ic-results__reward-icon { position: absolute; left: 13%; width: 23%; height: 64%; object-fit: contain; }
.ic-results--art .ic-results__foot { display: flex; justify-content: center; gap: ${u(12)}; }
.ic-results--art .ic-results__book p { margin: 0; }
.ic-results--art .ic-results__book:empty { display: none; }


/* ── Pause menu (canon §4.1, §5.1, §24) ── */
.ic-menu-veil { position: absolute; inset: 0; background: var(--th-menu-veil); pointer-events: auto; z-index: 60; display: grid; place-items: center; }
.ic-menu-veil[hidden] { display: none; }
.ic-menu__title { margin: 0 0 ${u(6)}; font-size: ${t(22)}; font-weight: 800; }
.ic-menu__item { display: flex; justify-content: space-between; align-items: center; gap: ${u(10)}; width: 100%; padding: ${u(8)} ${u(12)}; font-size: ${t(16)}; text-align: left; }
.ic-menu__hint { font-size: max(14px, ${t(13)}); color: var(--th-text-muted); min-height: 1.2em; }
.ic-menu__hint.is-confirm { color: var(--kit-urgent); font-weight: 700; }

/* ── Linh Sa motes flying to the HUD (visual only, D34) ── */
.ic-motes { position: absolute; inset: 0; pointer-events: none; z-index: 31; }
.ic-mote { position: absolute; left: 0; top: 0; width: ${u(8)}; height: ${u(8)}; margin: ${u(-4)} 0 0 ${u(-4)}; border-radius: 50%; background: var(--kit-money); box-shadow: 0 0 ${u(6)} var(--th-money-glow); will-change: transform; }
.ic-mote[hidden] { display: none; }

/* ── Reduced motion (canon §24): only opt-in fades in the DOM ── */
html[data-motion="reduce"] .ic-app *, html[data-motion="reduce"] .ic-app *::before, html[data-motion="reduce"] .ic-app *::after { transition: none !important; animation: none !important; }

${THEME_ART_CSS}

[data-theme] .ic-menu.ic-panel { padding: calc(17px * var(--ui, 1)) calc(21px * var(--ui, 1)); }
/* Retire the brass instrument and shop medallion with the old frames. */
.ic-orn:is([data-screen="settings"],[data-screen="shop"]) { display:none; }
.ic-themes { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,9em),1fr)); gap: .6em; padding: 5px; }
.ic-follow-path { grid-column: 1 / -1; align-items: center; }
.ic-themes label {
  position: relative; display: grid; gap: .3em; align-content: start; text-align: center;
  padding: .5em; border: 1px solid var(--th-edge-dim); background: var(--th-bg-row);
  color: var(--th-text); cursor: pointer; overflow-wrap: anywhere;
}
.ic-themes label:has(:disabled) { cursor: default; }
.ic-themes input { position: absolute; opacity: 0; width: 100%; height: 100%; margin: 0; cursor: inherit; }
.ic-themes span { color: var(--th-text-muted); }
.ic-theme-preview {
  font-weight: 800; display: grid; place-items: center; min-height: .5em; border-radius: 8px; pointer-events:none;
  background-size: 76% auto, 100% 100%;
}

/* UI-08. The dialog and navigation stay fixed while the middle column scrolls. */
html[data-theme] body .kit-qs:has(.kit-qs__dialog[data-panel="settings"]:not([aria-hidden="true"])) .kit-qs__bar {visibility:hidden;}
html[data-theme] :is(.ic-boot,.ic-veil__text) {
  padding-inline: max(36px, 2.2em);
  border:1px solid var(--th-edge-dim); background:var(--th-bg-panel);
}
:is(.ic-menu,.ic-settings,.ic-lpanel) kbd { display:inline-block; min-width:1.6em; padding:0 .35em; margin:0 .15em;
  color:var(--th-text-title);
  font:600 max(14px,.9em)/1.5 "Be Vietnam Pro",system-ui,sans-serif; text-align:center; }
${BATTLE_HUD_CSS}
${WINDOW_CSS}
${SHOP_CSS}
`;
