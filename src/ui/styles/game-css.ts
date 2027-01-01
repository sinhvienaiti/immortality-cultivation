import { CHARACTER_CSS } from "./character";
import { PAPER_PAGES_CSS } from "./paper-pages";
import { PAPER_INK_CSS } from "./paper-ink";
import { CLOUD_GLASS_CSS } from "./cloud-glass";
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
import { ZONE_PX } from "../zone-metrics";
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
  color:var(--hud-ivory); --rim-inset:0; position:absolute; translate:-50% 0; z-index:37; display:flex; align-items:center; justify-content:center; gap:4px;
  font:700 max(14px,${t(12)})/1.15 var(--kit-font-battle); padding:6px 12px; min-height:44px; pointer-events:auto;
  width:max-content; flex-wrap:wrap; box-sizing:border-box; background:transparent; box-shadow:none; border:1px solid var(--th-edge-dim);
  -webkit-text-stroke:var(--hud-stroke); paint-order:stroke fill; text-shadow:var(--hud-shadow);
  & .ic-loadout__new { padding:0 .25em; color:var(--hud-jade); background:transparent; font-size:.88em; }
  &:is(:hover,:focus-visible,[aria-expanded="true"]) { outline: 2px solid var(--th-accent); }
}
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
/* The picker grid and keyboard navigator share --loadout-cols. */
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
    &[aria-pressed=true] { color:var(--th-accent); }
    &.ic-loadout__recent { min-width:max-content; padding-inline:${u(10)}; }
  }
}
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
  & .ic-bq__letter:not(.is-next,.is-lead,.is-error,.is-done) { color:var(--th-text-title) !important; }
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

/* Forecast. Only this panel uses Lexend. The two subsets cover English and the Wolf King's name. */
@font-face {
  font-family:"Lexend"; font-style:normal; font-weight:100 900; font-display:swap;
  src:local("Lexend"), url("/assets/immortality-cultivation/ui/fonts/lexend-latin.v26.woff2") format("woff2");
  unicode-range:U+0000-00FF,U+2000-206F;
}
@font-face {
  font-family:"Lexend"; font-style:normal; font-weight:100 900; font-display:swap;
  src:local("Lexend"), url("/assets/immortality-cultivation/ui/fonts/lexend-vietnamese.v26.woff2") format("woff2");
  unicode-range:U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9;
}
.ic-overlay .ic-wave[data-theme-art] {
  --wave-pad:calc(14px * var(--ui)); --wave-gap:calc(10px * var(--ui));
  --wave-portrait:calc(62px * var(--ui));
  --wave-tint:color-mix(in srgb,var(--scene-stroke) 36%,transparent);
  --wave-edge:color-mix(in srgb,var(--vien) 66%,transparent);
  position:absolute; left:8px; display:flex; flex-direction:column;
  width:min(calc(390px * var(--ui)),calc(25vw - 8px)); max-height:var(--wave-room);
  box-sizing:border-box; gap:var(--wave-gap); padding:var(--wave-pad); pointer-events:none;
  color:var(--th-contrast-ink); border:1px solid var(--wave-edge); border-radius:16px;
  background:linear-gradient(150deg,color-mix(in srgb,var(--nhan-sang) 26%,transparent),transparent 60%),var(--wave-tint);
  box-shadow:var(--bong); font-family:"Lexend","Be Vietnam Pro",sans-serif;
  font-size:max(14px,calc(var(--th-fs-caption) * var(--ic-text-scale, 1)));
  line-height:1.2; font-weight:500; font-variant-numeric:lining-nums tabular-nums;
  -webkit-text-stroke:2px var(--hud-outline); paint-order:stroke fill; text-shadow:var(--hud-shadow);
  transition:opacity var(--th-t-med),translate var(--th-t-med) var(--th-ease-in),display var(--th-t-med) allow-discrete;
}
.ic-wave[hidden] { opacity:0; translate:0 -6px; }
.ic-wave[hidden] * { pointer-events:none !important; }
@starting-style {
  .ic-overlay .ic-wave[data-theme-art] { opacity:0; translate:0 6px; }
}
.ic-wave__title {
  display:flex; justify-content:center; align-items:center; gap:.22em; white-space:nowrap;
  font-size:calc(var(--th-fs-title) * var(--ic-text-scale, 1)); font-weight:600;
  -webkit-text-stroke:var(--hud-stroke);
}
.ic-wave__num, .ic-wave__of, .ic-wave[data-kind=boss] .ic-wave__title { color:var(--hud-gold); font-weight:700; }
.ic-wave:not([hidden]) .ic-wave__num { animation:ic-wave-arrive var(--th-t-slow) var(--th-ease-in); }
@keyframes ic-wave-arrive { from { transform:scale(.88); opacity:.45; } }
.ic-wave__gates {
  min-height:0; display:flex; flex-direction:column; gap:var(--wave-gap);
  overflow:auto; scrollbar-width:thin; overscroll-behavior:contain; pointer-events:auto;
}
.ic-wave__gate { flex:none; }
.ic-wave__gate-name {
  display:flex; gap:.45em; align-items:center; font-weight:600; margin-bottom:3px;
}
.ic-wave__gate-name::after { content:""; flex:1; height:1px; background:var(--wave-edge); }
.ic-wave__gate-name > span:last-child { color:var(--hud-gold); }
.ic-wave__chips {
  display:grid; grid-template-columns:repeat(var(--wave-cols),minmax(max-content,1fr));
  gap:var(--wave-gap) 2px; text-align:center; align-items:center;
}
.ic-wave__foe { display:grid; justify-items:center; font-weight:600; gap:2px; }
.ic-wave__frame {
  display:grid; place-items:center; position:relative; width:var(--wave-portrait); height:var(--wave-portrait);
}
.ic-wave__frame > img { position:absolute; inset:0; width:100%; height:100%; object-fit:contain; }
.ic-wave__elite .ic-wave__frame::after {
  content:""; position:absolute; inset:0; background:var(--hud-ring) center/contain no-repeat;
  filter:drop-shadow(0 1px 1px var(--hud-outline));
}
.ic-wave__signs { display:flex; position:absolute; right:0; bottom:0; z-index:1; }
.ic-wave__signs img { width:clamp(16px,calc(var(--wave-portrait) * .4),24px); height:auto; }
.ic-wave__count, .ic-wave__boss-name {
  font-size:max(18px,calc(var(--th-fs-body) * var(--ic-text-scale, 1))); font-weight:700; white-space:nowrap;
}
.ic-wave__more { min-width:0; max-width:4em; justify-self:center; cursor:help; }
.ic-wave__legend, .ic-wave__foot {
  display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:4px 10px;
}
.ic-wave__legend > span { display:flex; align-items:center; gap:4px; }
.ic-wave__legend img, .ic-wave__legend .ic-wave__frame { width:1.15em; height:1.15em; }
.ic-wave__foot { border-top:1px solid var(--wave-edge); padding-top:var(--wave-gap); }
.ic-wave__when { text-align:center; text-wrap:balance; }
.ic-wave__when:empty { display:none; }
.ic-wave__foot:has(.ic-wave__enter:not([hidden])) .ic-wave__when { flex:1 1 7em; }
html[data-theme] body .ic-overlay .ic-wave button.ic-btn {
  display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:.45em;
  max-width:100%; min-height:44px; padding:6px 12px; border-radius:12px;
  font:inherit; font-weight:600; color:inherit; text-shadow:inherit; paint-order:stroke fill;
  background:var(--wave-tint); border:1px solid var(--wave-edge); white-space:normal;
  &:enabled:is(:hover,:focus-visible) { outline:2px solid var(--hud-gold); outline-offset:-2px; filter:brightness(1.08); }
  &:enabled:active { filter:brightness(.9); }
  &:disabled { opacity:.65; }
  &.ic-wave__enter {
    flex:1 1 auto; isolation:isolate; font-weight:700; border-radius:999px; white-space:normal;
    background:var(--scene-stroke); box-shadow:0 2px 6px var(--to);
    &::before {
      content:""; position:absolute; inset:0; z-index:-1; opacity:.28;
      background:var(--nut-chinh) center/100% 100% no-repeat; border-radius:inherit;
    }
  }
}
.ic-wave__enter kbd {
  font:inherit; color:var(--hud-gold); border:1px solid currentColor; border-radius:6px;
  padding:.1em .35em; overflow-wrap:anywhere; background:var(--wave-tint);
}
.ic-wave[data-kind=boss][data-theme-art] { border-color:var(--hud-gold); }
.ic-wave__boss { display:flex; align-items:center; justify-content:center; gap:var(--wave-gap); }
.ic-wave__boss img { width:30%; object-fit:contain; }
.ic-wave__boss-name { white-space:normal; text-align:center; text-wrap:balance; }
/* The crowded gates keep the same portrait size across every row. */
.ic-overlay .ic-wave[data-theme-art]:has(.ic-wave__gate-name) { --wave-portrait:calc(48px * var(--ui)); }
.ic-overlay .ic-wave[data-theme-art][data-compact]:not([data-compact="0"]) { --wave-gap:5px; --wave-pad:8px; }
.ic-overlay .ic-wave[data-theme-art]:is([data-compact="2"],[data-compact="3"]) { --wave-portrait:36px; }
.ic-overlay .ic-wave[data-theme-art]:is([data-compact="4"],[data-compact="5"]) {
  --wave-portrait:30px; --wave-gap:3px; --wave-pad:6px;
}
.ic-wave:is([data-compact="3"],[data-compact="4"],[data-compact="5"]) .ic-wave__foe { gap:0; }
.ic-wave__gate:has(.ic-wave__gate-name):has(.ic-wave__foe:only-child) {
  display:flex; align-items:center; gap:var(--wave-gap);
  & .ic-wave__gate-name { flex:1; margin:0; }
  & .ic-wave__chips { display:block; }
  & .ic-wave__foe { display:flex; align-items:center; gap:.4em; }
}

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
${CLOUD_GLASS_CSS}
${PAPER_INK_CSS}
${PAPER_PAGES_CSS}
${CHARACTER_CSS}
`;
