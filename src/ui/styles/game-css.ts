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
const t = (px: number): string => "calc(" + px + "px * var(--ui, 1) * var(--ic-text-scale, 1))";
// Keep the xu09 trigger caps.
const s4o = SLOT4_OPTION_SLICE;
const s4cap = (img: string): string => `url("${SLOT4_ART_BASE}${img}.webp")`;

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
.ic-overlay:has(.ic-shopmode:not([hidden]), .ic-results:not([hidden]), .ic-menu-veil:not([hidden]), .ic-lpanel:not([hidden])) { z-index: 60; }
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
  color:var(--th-contrast-ink); --rim-inset:0; position:absolute; translate:-50% 0; z-index:37; display:flex; align-items:center; justify-content:center; gap:4px;
  font:700 max(14px,${t(12)})/1.15 var(--kit-font-battle); padding:6px 12px; min-height:44px; pointer-events:auto;
  background:none; border:0; border-image:${s4cap("slot4-option-normal")} 0 ${s4o.right} 0 ${s4o.left} fill / 0 30px;
  &:is(:hover,:focus-visible) { border-image-source:${s4cap("slot4-option-hover")}; }
  &[aria-expanded="true"] { border-image-source:${s4cap("slot4-option-selected")}; }
}
.ic-change-skill img { width:${u(24)}; height:${u(24)}; }
.ic-slot4-choice[hidden] { display:none; }
.ic-slot4-choice.slot4-art { padding:${u(20)}; padding-top:${u(60)}; gap:${u(9)}; }
.ic-slot4-choice.slot4-art legend {
  position:absolute; top:${u(9)}; left:${u(18)}; right:${u(18)}; width:auto;
  font:700 ${t(16)}/1.15 var(--th-font-display); text-align:center; color:var(--th-text-title);
  padding:${u(11)} ${u(34)};
  border-image:var(--th-plaque-img) var(--th-plaque-slice) fill / ${u(7)} ${u(24)};
}
html[data-theme] body .ic-overlay .ic-slot4-choice button[data-tier] {
  --rim-inset:0; display:flex; align-items:center; gap:${u(12)}; padding:${u(10)} ${u(24)};
  width:100%; min-height:44px; text-align:left; white-space:nowrap; border:0;
  font:400 ${t(14)}/1.25 var(--kit-font-battle); color:var(--th-text); background:var(--th-bg-page);
  border-image:var(--th-row-img) var(--th-row-slice) / 4px 8px;
  &[aria-pressed=true] { border-image:var(--th-row-selected-img) var(--th-row-selected-slice) / 4px 8px; }
  & kbd { font:800 1em var(--kit-font-battle); color:var(--th-text-title); min-width:1em; text-align:center; }
  & img { width:${u(42)}; height:${u(42)}; padding:${u(4)}; border-image:var(--th-icon-frame-img) var(--th-icon-frame-slice) / 5px; }
  & strong { display:block; font-size:${t(18)}; font-weight:700; }
  & small { display:block; margin-top:${u(3)}; font-size:${t(14)}; color:var(--th-text-muted); font-variant-numeric:tabular-nums; }
}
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
.ic-overlay .ic-shopmode.ic-shop {
  width: 26.75vw; max-width: 514px; gap: 3px; padding-top: 5px;
  font-size: ${t(13)};
}
.ic-key { display: inline-block; min-width: 1.2em; text-align: center; font-weight: 800; font-size: max(11px, ${u(12)}); border: 1px solid var(--th-key-edge); border-radius: 3px; padding: 0 4px; margin: 0 2px; }
.ic-icon { width: 1.25em; height: 1.25em; vertical-align: -0.22em; flex: none; }
.ic-muted { color: var(--th-text-muted); }

/* ── HUD (canon §6.6): Sinh lực + khiên, Chân Nguyên, Trận Lực, Thế; Linh Sa; notices ── */

/* Group opacity also dims the captions. Keep the original effective alpha on
   the artwork and idle chrome, leaving active words and wing mode alone. */
[data-theme] .ic-bq:not(.ic-hud-wings) {
  &.is-dim .ic-bq__words > .ic-bq__cell:not(:has(.ic-bq__letter:not([hidden]))) {
    --idle-alpha: .42;
    & > :not(.ic-bq__name, .ic-bq__note) { opacity: var(--idle-alpha); }
    & > :is(.ic-bq__name, .ic-bq__note) { color: var(--th-text-muted); }
  }
  & .ic-bq__item.is-empty {
    --idle-alpha: .4;
    & .ic-bq__word { color: var(--th-text-muted); }
    & .ic-bq__key { color: var(--th-text-title); }
    & .ic-bq__key { border-color: color-mix(in srgb, var(--paper-ivory) 20%, transparent); }
  }
  &.is-dim .ic-bq__words > .ic-bq__cell:not(:has(.ic-bq__letter:not([hidden]))),
  & .ic-bq__item.is-empty {
    opacity: 1;
    background-color: color-mix(in srgb, var(--paper-ivory) calc(4% * var(--idle-alpha)), transparent);
    border-color: color-mix(in srgb, var(--paper-ivory) calc(22% * var(--idle-alpha)), transparent);
  }
}
/* Give Be Vietnam Pro's accents their actual line box, including at 150%. */
.ic-app .ic-bq__note, .ic-app .ic-bq__name { line-height: 1.4; }
.ic-bq:not(.ic-hud-wings) .ic-bq__word { line-height:1.4; }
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
  & .ic-bq__cell { background:var(--th-bg-page); }
  & .ic-bq__word { color:var(--th-text-title); }
  & .ic-bq__letter { color:var(--th-text-title) !important; }
  & .ic-bq__letter:is(.is-next,.is-lead) { text-decoration:underline; text-underline-offset:.1em; }
  & .ic-bq__letter.is-error { color:var(--th-negative) !important; text-decoration:underline double; }
  & .ic-bq__cell.is-preview .ic-bq__letter { color:var(--th-text-muted) !important; }
  & .ic-bq__word-float :is(.ic-typing-idle,.ic-typing-fx) { visibility:hidden; }
}
html[data-key-hints=off] .ic-slot4-choice button { justify-content:flex-start; }
.ic-overlay .kit-qs__bar .kit-qs__corner { min-width:44px; min-height:44px; }
.ic-hud { position: absolute; inset: 0; pointer-events: none; z-index: 30; }
/* A thin edge HUD. The renderer reserves this top band for gates and warnings. */
.ic-overlay .kit-qs__bar { right:8px !important; top:calc(32px - clamp(16px, 2.22222vh, 24px)); }
.ic-overlay { --hud-width:${ZONE_PX.heart.width}px; --drawer-y:calc(60px + ${u(8)}); --drawer-w:clamp(260px,21vw,400px); }
.ic-hud__left { position:absolute; left:8px; top:4px; display:grid; gap:4px; width:var(--hud-width); }
.ic-hud__self, .ic-hud__posture { padding:7px 14px; display:grid; gap:2px; }
.ic-hud__row { display:grid; grid-template-columns:4em 1fr auto; align-items:center; gap:6px; font-size:max(14px, ${t(13)}); }
.ic-hud.is-minimal :is(.ic-hud__row span,.ic-hud__heart .ic-hud__num,.ic-hud__posture .ic-hud__label) { display:none; }
.ic-hud.is-minimal .ic-hud__row { grid-template-columns:1fr; min-height:18px; }
.ic-hud.is-minimal .ic-notice:not(.is-warn) { display:none; }
.ic-hud__label { font-weight: 700; color: var(--th-text-title); white-space: nowrap; }
.ic-hud__num { color:var(--th-text-title); font-weight: 800; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ic-bar { position: relative; height: 5px; border-radius: 3px; background: var(--th-bar-track); overflow: hidden; }
.ic-bar__fill { position: absolute; inset: 0 auto 0 0; width: calc(var(--v, 0) * 100%); background: var(--c, var(--th-text)); border-radius: inherit; }
.ic-bar__over { position: absolute; inset: 0 auto 0 0; width: calc(var(--s, 0) * 100%); background: var(--th-shield); }
.ic-hud__self.is-down { opacity: .6; }
.ic-hud__down { font-size: 14px; color: var(--th-negative); white-space: nowrap; }
.ic-hud__down:empty { display: none; }
.ic-hud__money { color:var(--th-text-title); position:absolute; left:calc(8px + var(--hud-width) + max(18px,${u(18)})); top:10px; min-height:44px;
  padding:8px 14px; display:flex; align-items:center; gap:6px; font-size:max(14px,${t(13)}); font-weight:700; font-variant-numeric:tabular-nums; }
.ic-hud__money .ic-coin { width:${u(20)}; height:${u(20)}; background:url("/assets/immortality-cultivation/ui/results/results-icon.v1-spirit-sand.webp") center/contain no-repeat; }
.ic-hud__heart { height:56px; padding:0 calc(14px + ${u(24)}); display:flex; align-items:center; gap:10px;
  background:none; border:0; border-image:var(--th-plaque-img) var(--th-plaque-slice) fill / ${u(7)} ${u(24)} stretch; }
.ic-hud__heart .ic-hud__head, .ic-hud__heart .ic-hud__row { display:contents; }
.ic-hud__heart :is(.ic-hud__label,.ic-hud__num) { font-size:max(16px,${t(14)}); color:var(--th-text-title); }
.ic-hud__heart .ic-hud__num { order:2; }
.ic-hud__heart .ic-bar { flex:1; height:10px; }
.ic-hud__heart.is-low .ic-hud__label { color:var(--kit-urgent); }
.ic-hud__posture .ic-hud__label { white-space:normal; }
.ic-hud__posture[hidden] { display: none; }
.ic-hud__posture.is-broken .ic-hud__label { color: var(--th-posture-broken); }
.ic-hud__posture.is-immune .ic-bar__fill { opacity: .45; }
.ic-hud__head { display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 14px; }
.ic-hud__wave, html[data-theme] body .ic-overlay button.ic-shop-handle[data-tier] {
  position:absolute; right:calc(16px + max(108px,10vh)); top:10px; min-height:44px;
  --rim-inset:0; padding:8px 16px; font:800 max(14px,${t(14)}) var(--kit-font-battle); display:flex; align-items:center; gap:8px;
}
html[data-theme] body .ic-overlay button.ic-shop-handle[data-tier] {
  z-index:36; pointer-events:auto; background:none; border:0; border-image:var(--th-tab-img) var(--th-tab-slice) fill / 13px 16px 4px;
}
.ic-shop-handle kbd { font:inherit; color:var(--th-text-title); }
.ic-hud__cards { position: absolute; display: grid; gap: var(--card-gap); grid-auto-rows: var(--card-cell); overflow-y: auto; overflow-x: hidden; scrollbar-width: none; pointer-events: auto; }
.ic-hud__cards::-webkit-scrollbar { display: none; }
.ic-hud__card { position:relative; box-sizing:border-box; width:var(--card-cell); height:var(--card-cell); padding:5px;
  background:var(--th-bg-panel-solid); border:0; border-image:var(--th-icon-frame-img) var(--th-icon-frame-slice) / 5px;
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
  border-image:var(--th-row-img) var(--th-row-slice) fill / ${u(4)} ${u(8)} stretch; }
.ic-notice.is-warn { color: var(--kit-urgent); }
.ic-notice.is-good { color: var(--th-positive); }
.ic-notice.is-soft { color: var(--th-text-muted); }

/* ── Wave card (canon §4.1, §13.3): per gate family icon and count; marks; peak strip ── */
.ic-wave { position: absolute; width: ${u(340)}; padding: ${u(10)} ${u(12)}; display: grid; gap: ${u(8)}; pointer-events: none; }
.ic-wave[hidden] { display: none; }
.ic-wave__head { display: flex; justify-content: space-between; align-items: baseline; gap: ${u(8)}; }
.ic-wave__title { font-size: ${t(18)}; font-weight: 800; }
.ic-wave__marks { display: flex; gap: ${u(6)}; color: var(--th-text-muted); }
.ic-wave__gates { display: grid; gap: ${u(6)}; }
.ic-wave__gate { display: grid; grid-template-columns: minmax(${u(72)}, max-content) 1fr; align-items: center; gap: ${u(6)}; font-size: ${t(13)}; }
.ic-wave__gate-name { font-weight: 800; color: var(--th-text-muted); white-space: nowrap; }
.ic-wave__foes { display: flex; flex-wrap: wrap; gap: ${u(4)} ${u(8)}; }
.ic-wave__foe { display: inline-flex; align-items: center; gap: ${u(3)}; white-space: nowrap; font-weight: 700; }
.ic-wave__foe .ic-icon { color: var(--fc, var(--th-text)); }
.ic-wave__foe.is-elite { text-decoration: underline; text-underline-offset: 3px; }
.ic-strip { position: relative; height: ${u(10)}; border-radius: 3px; background: var(--th-strip-bg); overflow: hidden; }
.ic-strip__peak { position: absolute; top: 0; bottom: 0; background: var(--th-strip-peak); }
.ic-strip__beat { position: absolute; top: 3px; width: 3px; height: 4px; margin-left: -1px; background: var(--th-text); border-radius: 1px; }
.ic-wave__foot { font-size: ${t(13)}; color: var(--th-text-muted); display: flex; justify-content: space-between; gap: ${u(8)}; }

/* ── Shop strip (mouse) and shop mode (Backquote key), canon §5.1, §14.3, D45 ── */
.ic-shop { position: absolute; left: auto; right: 8px; top:var(--drawer-y); bottom:calc(100vh - var(--ic-quyet-top, calc(100vh - var(--ic-quyet-h))) + 8px); width: ${ZONE_PX.drawer.viewWidth * 100}vw; max-width: ${ZONE_PX.drawer.maxWidth}px; min-width: ${ZONE_PX.drawer.minWidth}px; padding: 8px; display:flex; flex-direction:column; gap:6px; pointer-events:auto; z-index:34; }
 .ic-shop[hidden], .ic-shop__msg:empty { display:none; }
.ic-shopmode { z-index:35; }
.ic-shop { color:var(--th-text); font-size:max(13px,${t(13)}); line-height:1.36; }
.ic-shop__head { display:flex; justify-content:center; }
.ic-shop__title,.ic-shop__section { font-weight:800; font-size:max(15px,${t(15)}); }
.ic-shop > * { flex:none; }
html[data-theme] body .ic-shop > .ic-content { --fade-size:calc(12px * var(--ui, 1)); }
.ic-shop > .ic-shop__scroll { flex:1 1 0; }
.ic-shop > .ic-shop__slots { flex:0 1 auto; }
.ic-shop__scroll,.ic-shop__slots { box-sizing:border-box; min-height:0; overflow:auto; overflow-anchor:none; scrollbar-width:thin; padding-inline:5px; }
.ic-shop__row { display:grid; grid-template-columns:minmax(0,1fr); gap:5px; }
.ic-shop__tabs,.ic-shop__actions,.ic-shop__summary,.ic-shop__quote,.ic-shop__price,.ic-shop__group { display:flex; align-items:center; gap:5px; }
html[data-theme] body .ic-shop button[data-tier] {
  min-width:44px; min-height:44px; transform:none!important; font:inherit;
  display:flex; align-items:center; gap:6px; text-align:left; padding:5px 12px;
  &.ic-shop__tab {
    justify-content:center; padding:4px; font-weight:700; font-size:min(1em,1.28vw);
    background:var(--th-bg-page);
    border-image:var(--th-tab-img) var(--th-tab-slice) fill / ${u(9)} ${u(12)} ${u(2)};
    &[aria-selected=true] { flex:1; border-image-source:var(--th-tab-img); }
    &[aria-selected=false]::before { border-image:none; }
  }
  &.ic-shop__act[data-tier=secondary] {
    --btn-image:url("/assets/immortality-cultivation/ui/themes/lacquer/btn-secondary.webp");
    --btn-hover:var(--btn-image); --btn-width:9px 11px; --btn-slice:37 44 37 44; --btn-inset:0;
    flex:1; padding:6px; justify-content:center; font-weight:bold; }
  &[data-target]::before { border-image:var(--th-empty-slot-img) var(--th-empty-slot-slice) fill / 5px 10px; }
}
.ic-shop__icon,.ic-shop__small,.ic-shop__portrait { flex:none; border-image:var(--th-icon-frame-img) var(--th-icon-frame-slice) / 5px; }
.ic-shop__icon { width:${u(40)}; height:${u(40)}; }
.ic-shop__small,.ic-shop__plus { width:${u(32)}; height:${u(32)}; }
.ic-shop__portrait { width:${u(64)}; height:${u(64)}; }
.ic-shop__category { width:${u(24)}; height:${u(24)}; }
.ic-shop__coin { width:${u(16)}; height:${u(16)}; }
.ic-shop__info { min-width:0; }
.ic-shop__name,.ic-shop__label { display:block; text-wrap:balance; overflow-wrap:anywhere; }
.ic-shop__price { color:var(--th-price); font-weight:800; font-variant-numeric:tabular-nums; }
.is-poor .ic-shop__price { opacity:.62; color:var(--th-text-title); }
.ic-shop__need { color:var(--th-text); }
.ic-shop__row:not(.measure-hints) .ic-shop__item:not(:hover,:focus) .ic-shop__need { display:none; }
.ic-shop__group { padding:4px 12px; border-image:var(--th-empty-slot-img) var(--th-empty-slot-slice) fill / 5px 10px; opacity:.84; }
.ic-shop__detail {
  flex:none; box-sizing:border-box; padding:9px 5px;
  background:var(--th-bg-panel-solid); display:flex; flex-direction:column; gap:4px;
  &::before { content:""; flex:none; height:6px; border-image:var(--th-divider-img) var(--th-divider-slice) fill / 5px 39px 0; }
  & .ic-shop__name { font:700 1.14em/1.48 var(--th-font-display); color:var(--th-text-title); }
}
.ic-shop__detail[aria-hidden=true] { position:absolute; inset-inline:0; top:0; visibility:hidden; }
.ic-shop__copy { display:contents; }
.ic-shop__detail.no-icon .ic-shop__portrait { display:none; }
.ic-shop__slots .ic-shop__detail.no-icon:has(.ic-shop__actions) {
  & .ic-shop__copy { display:block; }
  & .ic-shop__summary, & .ic-shop__info { display:contents; }
  & .ic-shop__use, & .ic-shop__description { display:inline; }
  & .ic-shop__use::after { content:" · "; }
}
.ic-shop.is-compact .ic-shop__row:has([data-item][aria-pressed=true]) > :is([aria-pressed=true],.ic-shop__detail) { order:1; }
.ic-shop.is-compact .ic-shop__detail { padding-block:5px; gap:1px; }
.ic-shop__quote,.ic-shop__msg.is-confirm { font-weight:700; }
.ic-shop__legend, .ic-shop__section { background:var(--th-bg-page); color:var(--th-text-title); }
.ic-shop__legend { display:flex; flex-wrap:wrap; justify-content:center; gap:2px .72em; font-size:clamp(12px, ${t(12)},1vw); }
.ic-shop__legend span { white-space:nowrap; position:relative; }
.ic-shop__legend span + span::before { content:"·"; position:absolute; right:calc(100% + .22em); }
.ic-shop__legend kbd { font:800 1em var(--kit-font-battle); color:var(--th-text-title); }
.ic-shop__legend kbd + kbd { margin-left:3px; }

/* ── Thu Hoạch (canon §17): learning and RPG lines apart; Sổ Từ ── */
.ic-results { position: absolute; left: 50%; top: calc((100vh - var(--ic-quyet-h)) / 2); translate: -50% -50%; width: min(${u(760)}, calc(100vw - 32px)); max-height: calc(100vh - var(--ic-quyet-h) - 32px); overflow: visible; padding: ${u(16)} ${u(20)}; display: grid; grid-template-rows:auto minmax(0,1fr) auto; gap: ${u(12)}; pointer-events: auto; z-index: 55; }
html[data-theme] body .ic-results .ic-results__body {
  overflow:auto; min-height:0; padding-block:2px ${u(6)}; display:flex; flex-direction:column; gap:${u(8)};
  & > * { flex:none; }

}
.ic-results .is-waiting, .ic-results .is-waiting * { pointer-events:none !important; }
.ic-results__icon { width:${u(20)}; height:${u(20)}; vertical-align:middle; margin-right:${u(6)}; }
.ic-results__book p { margin:0; }
.ic-results__hint { font-size:${t(14)}; line-height:1.5; padding-bottom:2px; }
.ic-results--art { grid-template-rows:auto auto minmax(0,1fr) auto; }
.ic-results[hidden] { display: none; }
.ic-results__title { margin: 0; font-size: ${t(26)}; font-weight: 800; }
.ic-results__stars { font-size: ${t(22)}; letter-spacing: 0.1em; color: var(--th-heart); }
.ic-results__cols { display: grid; grid-template-columns: 1fr 1fr; gap: ${u(14)}; }
.ic-results__col { display: grid; align-content: start; gap: ${u(4)}; }
.ic-results__col h3 { margin: 0 0 ${u(4)}; font-size: ${t(14)}; letter-spacing: 0.04em; color: var(--th-text-muted); }
.ic-results__line { display: flex; justify-content: space-between; gap: ${u(10)}; font-size: ${t(15)}; border-bottom: 1px solid var(--th-results-divider); padding: 2px 0; }
.ic-results__line b { font-weight:800; font-variant-numeric: tabular-nums; }
.ic-results__foot { font-size: ${t(13)}; color: var(--th-text-muted); }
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
.ic-menu__hint { font-size: ${t(13)}; color: var(--th-text-muted); min-height: 1.2em; }
.ic-menu__hint.is-confirm { color: var(--kit-urgent); font-weight: 700; }

/* ── Linh Sa motes flying to the HUD (visual only, D34) ── */
.ic-motes { position: absolute; inset: 0; pointer-events: none; z-index: 31; }
.ic-mote { position: absolute; left: 0; top: 0; width: ${u(8)}; height: ${u(8)}; margin: ${u(-4)} 0 0 ${u(-4)}; border-radius: 50%; background: var(--kit-money); box-shadow: 0 0 ${u(6)} var(--th-money-glow); will-change: transform; }
.ic-mote[hidden] { display: none; }

/* ── Reduced motion (canon §24): only opt-in fades in the DOM ── */
html[data-motion="reduce"] .ic-app *, html[data-motion="reduce"] .ic-app *::before, html[data-motion="reduce"] .ic-app *::after { transition: none !important; animation: none !important; }

${THEME_ART_CSS}

[data-theme] .ic-overlay .ic-shopmode.ic-shop { padding: calc(13px * var(--ui, 1)) calc(20px * var(--ui, 1)); }
[data-theme] .ic-overlay .ic-shopmode .ic-shop__title { padding-block: calc(7px + 3px * var(--ui)) calc(7px + 7px * var(--ui)); }
[data-theme] .ic-overlay .ic-shopmode .ic-shop__title::before {
  bottom: calc(4px * var(--ui)); border-image-width: calc(3px * var(--ui)) calc(24px * var(--ui));
}
[data-theme] .ic-overlay .ic-shopmode .ic-shop__title::after {
  height: calc(4px * var(--ui)); border-image-width: calc(3px * var(--ui)) calc(24px * var(--ui)) 0;
}
[data-theme] .ic-menu.ic-panel { padding: calc(17px * var(--ui, 1)) calc(21px * var(--ui, 1)); }
.ic-themes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .6em; padding: 5px; }
.ic-themes label {
  position: relative; display: grid; gap: .3em; align-content: start; text-align: center;
  padding: .5em; border: 1px solid var(--th-edge-dim); background: var(--th-bg-row);
  color: var(--th-text); cursor: pointer; overflow-wrap: anywhere;
}
.ic-themes label:has(:disabled) { cursor: default; }
.ic-themes input { position: absolute; opacity: 0; width: 100%; height: 100%; margin: 0; cursor: inherit; }
.ic-themes span { color: var(--th-text-muted); }
.ic-theme-preview {
  font-weight: 800; display: grid; place-items: center; min-height: 2.7em; background: var(--th-bg-page) center / 76% auto no-repeat;
  background-size: 76% auto, 100% 100%;
}

/* UI-08. The dialog and navigation stay fixed while the middle column scrolls. */
html[data-theme] body .kit-qs:has(.kit-qs__dialog[data-panel="settings"]:not([aria-hidden="true"])) .kit-qs__bar {visibility:hidden;}
html[data-theme] body .ic-menu.ic-panel {
  display: grid; gap: 8px; box-sizing: border-box; width: min(94vw, max(560px, ${u(540)}));
  color: var(--th-text-title); font-size: ${t(16)};
  &:has(.ic-help) { width: min(95vw, max(900px, ${u(850)})); }
  & .ic-menu__list { display: grid; gap: 12px; overflow: visible; padding: 5px 4%; }
  & .ic-menu__item { justify-content: center; font: inherit; font-weight: 700; min-height: 48px; padding-block: 7px; }
  & .ic-menu__title:focus { outline:none; }
  & .ic-menu__title:focus-visible::before { border-image-source: var(--th-row-focus-img); border-image-slice:var(--th-row-focus-slice); filter:brightness(3); }
  & .ic-help { grid-template-columns: repeat(2,1fr); gap: 6px 5%; }
  & .ic-help div { background:var(--th-bg-page); display: flex; justify-content: space-between; align-items: center; }
  & .ic-help p { grid-column: 1/-1; margin: .6em 0 0; text-align: center; }
}
.ic-nav-icon { width: ${u(32)}; height: ${u(32)}; flex: none; object-fit: contain;
  background: var(--th-icon-frame-img) center / contain no-repeat; }
:is(.ic-menu,.ic-settings) .ic-menu__hint { text-align:center; color: var(--th-text-title); min-height: 0; }
.ic-legend { grid-column: 1/-1; text-align: center; white-space: nowrap; color: var(--th-text-title); font-size: max(16px, ${t(14)}); padding: 9px 0; }
:is(.ic-menu,.ic-settings,.ic-lpanel) kbd { display:inline-block; min-width:1.6em; padding:0 .35em; margin:0 .15em;
  border:1px solid var(--th-tinh-key-edge); border-bottom-width:2px; border-radius:4px; color:var(--th-text-title);
  font:600 .9em/1.5 "Be Vietnam Pro",system-ui,sans-serif; text-align:center; }
html[data-theme] body :is(.ic-menu,.kit-qs__dialog[data-panel="settings"]) [data-tier]:is([data-tier="primary"],[data-tier="secondary"]) {
  --btn-image: url("/assets/immortality-cultivation/ui/themes/lacquer/btn-secondary.webp");
  --btn-slice: 37 44 37 44;
  &[data-tier="primary"] { --btn-image: url("/assets/immortality-cultivation/ui/themes/lacquer/btn-primary.webp"); --btn-slice:48 224 48 224; }
  --btn-hover: var(--btn-image);
}
html[data-theme] body .kit-qs__dialog[data-panel="settings"] .kit-qs__panel {
  width: min(96vw, 1600px); height: min(calc(100vh - 36px),1020px); overflow: hidden;
  padding: 20px 3vw 14px; border-color: transparent; color:var(--th-text-title);
  display: grid; grid-template-rows: auto minmax(0,1fr);
  font: 500 max(16px, ${t(16)})/1.35 "Be Vietnam Pro",system-ui,sans-serif;
  & .kit-qs__head { height: 52px; justify-content: center; margin: 0 0 10px; }
  & .kit-qs__title { color:inherit; font-size:1.45em; padding: 6px 3em;
    border-image: var(--th-plaque-img) var(--th-plaque-slice) fill / 7px 24px; }
  & .kit-qs__close { position:absolute; top:22px; right:3vw; font-size:1em; min-height:44px; }
  & :is(.kit-qs__body,.kit-qs__row--slot,.kit-qs__slot) { display:block; height:100%; min-height:0; padding:0; margin:0; font: inherit; }
}
.ic-settings {
  height:100%; display:grid; grid-template-columns: 24% minmax(0,1fr) 25%; grid-template-rows:minmax(0,1fr) auto auto; column-gap: 1.5%;
  & h3 { margin: 0 0 .45em; font:700 1.17em/1.3 var(--th-font-display); color:var(--th-text-title); }
  & .ic-menu__hint { grid-column:1/-1; }
  & .ic-rail { display:grid; align-content:start; gap:clamp(8px,1.7vh,20px); padding:24px 3%; }
  & .ic-content { overflow-y:auto; overflow-x:hidden; min-height:0; padding-inline:4%; }
  & .ic-content h3:not(:first-child) { margin-top:1em; }
  & .ic-preview { margin-top:24px; align-self:start; padding:1.25em 8%; line-height:1.5; overflow-wrap:anywhere;
    border-image:var(--th-panel-img) var(--th-panel-slice) fill / 7px 9px;
    & h3 { text-align:center; background:var(--th-bg-page); }
    & h3::after { content:""; display:block; height:8px; margin:.45em 0 .7em;
      border-image:var(--th-divider-img) var(--th-divider-slice) fill / 5px 30px 0; }
  }
  & .ic-word-preview { background:var(--th-bg-page); display:flex; margin-top:2em; justify-content:center; }
  & .ic-themes { font-size:.87em; }
  & .ic-themes span { color:var(--th-text-title); }
}
html[data-theme] body .ic-settings :is(.ic-tab,.ic-setting)[data-tier] {
  width:100%; display:flex; align-items:center; gap:.55em; min-height: max(44px, ${u(38)});
  border:0; padding: 6px 5%; color:var(--th-text-title); font:inherit; text-align:left;
  &.ic-tab { min-height: max(56px, ${u(54)}); padding-inline:6%; font-weight:600;
    &:not([aria-selected="true"])::before { border-image:var(--th-tab-img) var(--th-tab-slice) fill / 13px 16px 4px; filter:brightness(.56); }
    &[aria-selected="true"] { background:var(--th-bg-page) var(--th-tab-img) center / 100% 100% no-repeat; }
  }
  &.ic-setting { margin: 0 0 7px; justify-content:space-between; flex-wrap:wrap; }
  &:is(.ic-bindings > button) { margin-bottom:4px; }
  &.ic-setting:not([aria-pressed="true"]):not([data-tier="secondary"])::before { border-image-slice: var(--th-row-slice) fill; filter:brightness(.6); }
  &.ic-setting[aria-disabled="true"] kbd { margin-left:auto; }
  &.ic-setting[data-tier="secondary"] { justify-content:center; margin-top:13px; }
  & small { flex-basis:100%; font-size:.85em; }
  &[aria-disabled="true"] {cursor:default;}
  &.ic-setting[role=switch] > span:first-child { flex:1; min-width:0; }
  & .ic-switch { flex:none; width:3em; height:1.5em; background-position:center; background-size:contain; background-repeat:no-repeat; }
  &.ic-setting:has(input) { flex-wrap:nowrap; }
  & input[type="range"]:focus-visible {outline:none;}
  & input[type="range"] { appearance:none; min-width:0; width:36%; height:44px; margin-left:auto; cursor:pointer;
    background:url("/assets/immortality-cultivation/ui/pause-panel/slider-track-fill.webp") left center / var(--fill) 12px no-repeat,
    url("/assets/immortality-cultivation/ui/pause-panel/slider-track-empty.webp") center / 100% 12px no-repeat; }
  & input[type="range"]::-webkit-slider-thumb { appearance:none; width:32px; height:32px; background:var(--knob) center / contain no-repeat; }
  & input[type="range"] { --knob:url("/assets/immortality-cultivation/ui/pause-panel/slider-knob-normal.webp"); }
  & input[type="range"]:hover { --knob:url("/assets/immortality-cultivation/ui/pause-panel/slider-knob-hover.webp"); }
  & input[type="range"]:active { --knob:url("/assets/immortality-cultivation/ui/pause-panel/slider-knob-active.webp"); }
}
${["on","off"].map(state=>`
.ic-setting[aria-checked="${state==="on"}"] .ic-switch { background-image:url("/assets/immortality-cultivation/ui/pause-panel/toggle-${state}-normal.webp"); }
.ic-setting[aria-checked="${state==="on"}"]:hover .ic-switch { background-image:url("/assets/immortality-cultivation/ui/pause-panel/toggle-${state}-hover.webp"); }
`).join("")}
`;
