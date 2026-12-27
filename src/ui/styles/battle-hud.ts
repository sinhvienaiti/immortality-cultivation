import { sceneRoot } from "../theme/paintings";

export const BATTLE_HUD_CSS = `
.ic-overlay {
  --status:var(--surface);
  --caption:max(14px,calc(clamp(12px, .84vw, 16px) * var(--ic-text-scale)));
  --edge:clamp(12px,1.66vw,32px);
  --top-edge:clamp(10px,1.48vh,16px);
  --selected:color-mix(in srgb,var(--nhan) 42%,var(--ink));
}
/* Only the forecast and card surfaces still use the theme's panel ink. */
html[data-family=light] .ic-overlay {
  --status:color-mix(in srgb,var(--battle-reverse) 96%,transparent);
}
.ic-hud :is(.ic-hud__left,.ic-hud__wave,.ic-hud__money,.ic-notice) {
  --ink:var(--hud-ivory);
  color:var(--ink);
}
.ic-hud .ic-hud__left, .ic-hud__left .ic-panel, .ic-hud .ic-hud__wave, .ic-hud .ic-hud__money,
.ic-overlay .kit-qs .kit-qs__bar .kit-qs__corner, html[data-theme] body .ic-overlay button.ic-shop-handle[data-tier] {
  background:none; border:0; border-radius:0; box-shadow:none; backdrop-filter:none;
}
.ic-hud__left :is(.ic-hud__label,.ic-hud__num,.ic-hud__down),
.ic-hud__wave span, .ic-hud__money span, .ic-overlay .ic-shop-handle span, .ic-hud .ic-notice {
  -webkit-text-stroke:var(--hud-stroke); paint-order:stroke fill; text-shadow:var(--hud-shadow);
}
.ic-hud .ic-hud__left {
  left:var(--edge); top:var(--top-edge); width:min(490px,34vw); gap:0;
  font-size:var(--caption); font-variant-numeric:tabular-nums;
}
.ic-hud__left .ic-panel {padding:0 14% 0 6%; min-width:0; color:var(--ink)}
.ic-hud__left .ic-hud__self:has(.ic-hud__row + .ic-hud__row) {min-height:78px}
.ic-hud__left .ic-hud__self {align-content:center; gap:8px; min-height:39px; opacity:1}
.ic-hud__left .ic-hud__heart {height:39px; gap:10px}
.ic-hud__left .ic-hud__posture {gap:4px; padding-block:6px}
.ic-hud .ic-hud__left :is(.ic-hud__row,.ic-hud__head,.ic-hud__label,.ic-hud__num,.ic-hud__down) {
  font-size:var(--caption); font-weight:600; color:var(--ink);
}
.ic-hud .ic-hud__left .ic-hud__num {font-weight:700}
.ic-hud:not(.is-minimal) .ic-hud__row {grid-template-columns:4.4em 1fr minmax(4.6em,max-content); gap:10px}
.ic-hud__left .ic-hud__heart .ic-hud__label {min-width:4.4em}
.ic-hud__left .ic-hud__heart .ic-hud__num {min-width:4.6em}
.ic-hud .ic-hud__left .is-low :is(.ic-hud__label,.ic-hud__num), .ic-hud .ic-hud__left .ic-hud__down {
  color:var(--hud-danger); font-weight:800;
}

/* The mask is always the full track. Only its visible interval changes. */
.ic-hud__left .ic-bar {
  --brush:url("${sceneRoot}hud-brush.webp") center / 100% 100% no-repeat;
  height:12px; border-radius:0; background:none; overflow:visible;
  filter:drop-shadow(0 1px 1px var(--hud-outline));
}
.ic-hud__left .ic-life .ic-bar {height:20px}
.ic-hud__left .ic-bar__fill, .ic-hud__left .ic-bar__over {
  position:absolute; inset:0; width:100%; mask:var(--brush);
}
.ic-hud__left .ic-bar::before {
  content:""; position:absolute; inset:0; mask:var(--brush);
  background:color-mix(in srgb,var(--hud-outline) 50%,transparent);
}
.ic-hud__left .ic-bar__fill {
  background:var(--hud-energy);
  clip-path:inset(0 calc(100% - var(--v,0) * 100%) 0 0);
}
.ic-hud__left .ic-hud__heart > .ic-bar .ic-bar__fill {background:var(--hud-core)}
.ic-hud__left .ic-life .ic-bar__fill {background:var(--hud-health)}
.ic-hud__left .ic-hud__posture .ic-bar__fill {background:var(--hud-gold)}
.ic-hud__left .ic-bar__over {
  top:auto; height:12px; background:var(--th-shield);
  clip-path:inset(0 calc(100% - var(--s,0) * 100%) 0 0);
}

.ic-hud .ic-hud__wave {
  top:var(--top-edge); right:auto; left:50%; translate:-50% 0; padding:0;
  min-height:52px; width:min(460px,26vw); text-align:center;
  flex-direction:column; justify-content:center; gap:2px;
}
.ic-hud__wave:has(.ic-wave-goal:not([hidden])) {min-height:72px}
.ic-wave-title, .ic-hud__money span:last-child {
  font:700 calc(24px * var(--ic-text-scale))/1.1 "IC Imperial Gold","Be Vietnam Pro",serif;
  letter-spacing:.02em; font-variant-numeric:lining-nums tabular-nums;
}
.ic-wave-goal {font:600 calc(15px * var(--ic-text-scale))/1.2 "Be Vietnam Pro",sans-serif}
.ic-wave-progress {
  position:relative; display:flex; justify-content:space-between; align-items:center; width:66%; height:16px;
  filter:drop-shadow(0 0 1px var(--hud-outline));
}
.ic-wave-progress[hidden] {display:none}
.ic-wave-progress::before {
  content:""; position:absolute; inset:4px -8%; background:var(--ink); opacity:.75;
  mask:url("${sceneRoot}hud-wave.webp") center / 100% 100% no-repeat;
}
.ic-wave-progress i {
  position:relative; width:8px; height:8px; rotate:45deg; border-radius:2px;
  background:var(--ink); box-shadow:0 0 0 2px var(--hud-outline);
}
.ic-wave-progress i.is-reached {
  width:12px; height:12px; background:var(--hud-jade);
  box-shadow:0 0 0 2px var(--hud-outline),0 0 8px var(--hud-jade);
}

/* The shared settings bar is pinned 8px from the right. */
.ic-overlay .kit-qs .kit-qs__bar {margin-right:calc(var(--edge) - 8px); top:var(--top-edge); gap:10px}
.ic-overlay .kit-qs .kit-qs__bar .kit-qs__corner {
  width:44px; min-width:44px; height:44px; padding:6px;
}
html[data-theme] body .ic-overlay .kit-qs .kit-qs__bar .kit-qs__corner img {
  filter:brightness(0) invert(1) sepia(.12) drop-shadow(0 0 1px var(--hud-outline))
    drop-shadow(0 0 1px var(--hud-outline)) drop-shadow(0 1px 2px var(--hud-outline));
}
.ic-hud .ic-hud__money, html[data-theme] body .ic-overlay button.ic-shop-handle[data-tier] {
  top:var(--top-edge); right:calc(var(--edge) + 162px); left:auto; padding:0 16px; gap:8px;
  height:44px; min-height:44px; font:600 var(--caption) "Be Vietnam Pro",sans-serif;
}
.ic-hud__money span:last-child {font-size:calc(26px * var(--ic-text-scale)); color:var(--hud-gold)}
.ic-overlay:has(.ic-shop-handle:not([hidden])) .ic-hud__money {right:calc(var(--edge) + 302px)}
.ic-overlay .ic-shop-handle span {color:var(--hud-ivory)}
.ic-overlay .ic-shop-handle kbd, .ic-hud .ic-hud__card-stack {
  background:var(--th-keycap-paper); color:var(--th-keycap-ink); border-radius:8px;
  padding:0 .3em; font-size:var(--caption); font-weight:700;
}
html[data-theme] body .ic-overlay .kit-qs .kit-qs__bar .kit-qs__corner:is(:hover,:focus-visible),
html[data-theme] body .ic-overlay button.ic-shop-handle[data-tier][aria-expanded]:enabled:is(:hover,:focus-visible,.is-focus) {
  outline:2px solid var(--hud-jade); outline-offset:-2px; filter:drop-shadow(0 0 2px var(--hud-outline));
}
.ic-hud .ic-hud__card:is(:hover,:focus-visible) {outline:2px solid var(--selected); outline-offset:-3px}
.ic-hud .ic-hud__card {border-radius:50%; background:none; border:0}
.ic-hud .ic-hud__card img {filter:drop-shadow(0 1px 2px var(--hud-outline))}
.ic-hud .ic-notices {top:calc(var(--top-edge) + 56px); right:var(--edge); gap:8px; width:280px}
.ic-hud .ic-notice, .ic-hud .ic-hud__card-detail {
  width:280px; max-width:100%; padding:12px 16px; text-align:left; color:var(--ink);
  border-radius:16px; font:500 var(--caption)/1.4 "Be Vietnam Pro",sans-serif; overflow-wrap:anywhere;
}
.ic-hud .ic-hud__card-detail {background:var(--surface); border:1px solid var(--vien); box-shadow:var(--bong)}
.ic-hud .ic-hud__card-detail strong {font:600 27px/1.1 var(--th-font-display)}
.ic-hud .ic-notice {
  display:flex; align-items:center; gap:10px; min-height:56px; border:0;
  background:color-mix(in srgb,var(--hud-outline) 40%,transparent);
  box-shadow:0 0 8px color-mix(in srgb,var(--hud-outline) 20%,transparent);
}
.ic-hud .ic-notice::before {content:""; flex:none; width:8px; height:8px; background:currentColor; border-radius:50%}
.ic-hud .ic-notice.is-warn {color:var(--hud-danger); font-weight:700}
.ic-overlay .ic-wave {
  background:linear-gradient(90deg,transparent,var(--status) 12px calc(100% - 12px),transparent);
  border-radius:0; border:none; box-shadow:none; color:var(--ink); font-size:var(--caption);
}
html[data-theme] body .ic-wave .ic-camp {
  align-items:center; justify-content:center; gap:8px;
  & .ic-btn {
    min-height:44px; min-width:7em; padding:4px 12px;
    font:600 var(--caption) "Be Vietnam Pro"; color:var(--ink);
    border-radius:99px; border:1px solid var(--to);
    background:var(--nut-phu) center/100% 100% no-repeat,var(--surface);
    &:is(:hover,:focus-visible):enabled {outline:2px solid var(--selected); outline-offset:-2px}
    &:disabled {color:var(--ink-2); cursor:default}
  }
}
.ic-wave .ic-wave__title, .ic-wave .ic-wave__frame {background:none; border:none; padding:0}
.ic-wave :is(.ic-wave__title,.ic-wave__num,.ic-wave__label,.ic-wave__boss-name) {
  font:600 calc(var(--caption) * 1.25)/1.25 var(--th-font-display); color:var(--ink); letter-spacing:normal; text-transform:none;
}
.ic-wave :is(.ic-wave__gate-name,.ic-wave__more,.ic-wave__foot,.ic-wave__of) {color:var(--ink);font-size:var(--caption)}
html[data-theme] .ic-overlay .ic-wave {animation-duration:var(--th-t-slow)}
.ic-orn[data-screen="wave"] [data-layer]:not([data-layer="crest"]) {display:none}
.ic-orn[data-screen="wave"] [data-layer="crest"] {animation:none}
`;
