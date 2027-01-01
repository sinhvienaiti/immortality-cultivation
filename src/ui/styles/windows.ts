// Settings retains its framed sky. Pause and results share the painted stage.
export const WINDOW_CSS = `
html[data-theme] body .ic-overlay {
  --window-text:max(14px,calc(clamp(14px, .84vw, 16px) * var(--ic-text-scale)));
  --window-title:calc(clamp(32px, 2.2vw, 42px) * var(--ic-text-scale));
  --window-gap:clamp(12px, 1.85vh, 20px);
  --window-pad:clamp(24px, 2.7vw, 52px);
  --window-line:color-mix(in srgb,var(--nhan) 48%,var(--ink));
  --window-height:clamp(48px,6.12vh,66px);
  --window-fill:color-mix(in srgb,var(--battle-reverse) calc(var(--a-cua) * 100%),transparent);
  --window-press:color-mix(in srgb,var(--nhan) 22%,transparent);
}
/* The two families share the same silhouette. Reverse navy and pale blue
   together so the outline stays legible on the dark kits. */
html[data-family=demon] body .ic-overlay :is(.ic-nav-icon,.kit-qs__corner img,.ic-book__listen,.ic-shop img[src*="/settings-icons/crystal/"]) {
  filter:invert(1) hue-rotate(180deg);
}
html[data-family=demon] body .ic-overlay {
  --window-fill:color-mix(in srgb,var(--battle-reverse) 82%,transparent);
  --window-press:var(--th-bg-row);
}
html[data-theme] body .kit-qs__dialog[data-panel=settings] .kit-qs__backdrop {
  content:""; position:absolute; inset:0; background:var(--mist);
  backdrop-filter:blur(16px); isolation:isolate; pointer-events:auto;
  animation:ic-fade var(--th-t-slow) ease-out;
}
.kit-qs__dialog[data-panel=settings] .kit-qs__backdrop::before {
  content:""; position:absolute; inset:0; z-index:-2; background:var(--troi) center / cover; opacity:.78;
}
.ic-overlay:has(.ic-results:not([hidden]),.ic-menu-veil:not([hidden])) .kit-qs__bar { visibility:hidden; }
html[data-theme] body .ic-overlay .kit-qs__dialog[data-panel=settings] .kit-qs__panel {
  --ink:var(--page-ink); --ink-2:var(--page-ink); --window-line:var(--page-ink);
  --th-text:var(--page-ink); --th-text-muted:var(--page-ink); --th-text-title:var(--page-ink);
  border:1px solid var(--vien); border-radius:26px; box-shadow:var(--bong);
  /* The two painted ends keep their height. Only the clear centre stretches. */
  --cap:clamp(76px,9vw,146px);
  --foot:calc(var(--cap) * 2 / 3);
  --veil:color-mix(in srgb,var(--battle-reverse) 22%,transparent);
  background:
    linear-gradient(var(--veil),var(--veil)),
    var(--cua-tren) top / 100% var(--cap) no-repeat,
    var(--cua-duoi) bottom / 100% var(--foot) no-repeat,
    var(--cua-than) center var(--cap) / 100% calc(100% - var(--cap) - var(--foot) + 1px) no-repeat,
    var(--window-fill);
  color:var(--ink);
  font:500 var(--window-text)/1.45 "Be Vietnam Pro",system-ui,sans-serif;
  padding:var(--window-pad); box-sizing:border-box;
  & .kit-qs__title {
    font:600 var(--window-title)/1.08 var(--th-font-display);
    color:inherit; border:0; padding:0; margin:0; background:none; text-align:left;
    &::after { content:none; }
  }
  & :is(.ic-menu__hint,.ic-legend,kbd) {
    font-size:inherit; color:var(--ink-2); white-space:normal; text-align:center;
  }
  & kbd { display:inline-block; min-width:1.5em; margin:0 .15em; padding:0 .3em; font-family:inherit; color:var(--ink); }
  & .ic-nav-icon { width:clamp(24px,1.65vw,32px); height:auto; flex:none; }
  & :is(button,label)[data-tier] {
    color:inherit; font:inherit; cursor:pointer; border:1px solid transparent; min-height:44px;
    background:transparent; padding:6px 12px; white-space:normal;
    &:is([data-tier=primary],[data-tier=secondary]) {
      min-height:max(44px,calc(54px * var(--ui))); padding:8px 1em;
      border:1px solid var(--to); background:var(--nut-phu) center / 100% 100% no-repeat,color-mix(in srgb,var(--battle-reverse) 60%,transparent); font-weight:600;
    }
    &[data-tier=primary] {
      background:none;
      &::before {
        content:""; position:absolute; inset:0; z-index:-1; border-radius:inherit; opacity:.9;
        background:var(--nut-chinh) center / 100% 100% no-repeat,linear-gradient(var(--window-press),var(--window-press)),var(--chinh);
      }
      border-color:var(--nhan);
      box-shadow:0 4px 16px var(--to); min-width:176px;
    }
    &:is(:hover,:focus,.is-focus,:has(input:focus)):not(:disabled,:has(input:disabled)) {
      outline:2px solid var(--window-line); outline-offset:-2px;
      box-shadow:0 0 12px var(--to);
      &:not([data-tier=primary]) { background:var(--o-chon); }
    }
    &[data-tier=primary]:hover { filter:brightness(1.07); }
    &:active:not(:disabled) { filter:brightness(.92); }
  }
  & :is(.ic-content,.ic-help,.ic-preview,.ic-rail) {
    min-height:0; overflow:auto; scrollbar-width:thin; scrollbar-color:var(--nhan) transparent;
    scroll-padding-block:12px; --fade-size:16px;
  }
}
/* The typing preview can open before the in-game flight stylesheet is installed. */
.kit-qs__dialog[data-panel=settings] > .ic-word-flight {
  position:fixed; inset:0; width:100%; height:100%; pointer-events:none; z-index:46;
}
/* Six tabs stay in place. Only the options and preview need to scroll. */
html[data-theme] body .ic-overlay .kit-qs__dialog[data-panel=settings] .kit-qs__panel {
  width:min(80vw,1480px); height:75vh; overflow:hidden; padding-block:clamp(22px,3.2vh,36px);
  display:grid; grid-template-rows:auto minmax(0,1fr); gap:var(--window-gap);
  & .kit-qs__head { min-height:clamp(44px,5vh,54px); margin:0; justify-content:start; }
  & .kit-qs__close[data-tier] { position:absolute; right:var(--window-pad); top:clamp(22px,3.2vh,36px); }
  & :is(.kit-qs__body,.kit-qs__row--slot,.kit-qs__slot) { display:block; height:100%; min-height:0; padding:0; margin:0; font:inherit; }
  & .ic-settings {
    height:100%; display:grid; grid-template-columns:22% minmax(0,1fr) 24%;
    grid-template-rows:minmax(0,1fr) auto auto; column-gap:2%; row-gap:6px;
  }
  & h3 { margin:0; font-size:inherit; font-family:inherit; font-weight:600; color:var(--window-line); }
  & :is(.ic-menu__hint,.ic-legend) { grid-column:1/-1; }
  & .ic-rail { display:flex; flex-direction:column; padding:4px; gap:4px; border-right:1px solid var(--to); }
  & .ic-content { padding:4px 10px; }
  & .ic-content h3 { padding:6px 12px; }
  & .ic-content h3:not(:first-child) { margin-top:var(--window-gap); }
  & .ic-preview { padding:10px 0 12px 8%; border-left:1px solid var(--to); overflow-wrap:anywhere; color:var(--ink-2); }
  & [data-setting=pace] strong { font-variant-numeric:tabular-nums; }
  & .ic-preview h3 { margin-bottom:.75em; }
  & .ic-word-preview { color:var(--ink); display:flex; margin-top:1.5em; justify-content:center; }
  /* The sample is drawn as in a match: ivory, outlined, with the strike under its letters. */
  & .ic-word-stage {
    position:relative; isolation:isolate; display:grid; place-items:center; height:clamp(220px,32vh,300px); min-height:220px; padding-top:60px; box-sizing:border-box;
    margin-top:.8em; overflow:hidden; border-radius:12px;
    /* The painted stroke of the reward samples: light and dark strikes both read on it. */
    &::before {
      content:""; position:absolute; inset:calc(50% - 26px) 0 auto; height:112px; z-index:-1; background:var(--scene-stroke); opacity:.8;
      mask:url("/assets/immortality-cultivation/ui/scenes/brush.webp") center / 100% 100% no-repeat;
    }
    &[data-element] {
      padding-top:0;
      &::before { top:calc(50% - 56px); }
    }
    & > .soul-strikes, & > .ic-letter-strike { position:absolute; left:0; top:0; z-index:0; pointer-events:none; }
    & > .ic-word-preview { z-index:1; margin:0; font:700 48px/1.3 "Be Vietnam Pro",sans-serif; letter-spacing:.02em; color:var(--hud-ivory); }
    & .ic-bq__letter { position:relative; display:inline-block; }
    & .ic-bq__letter:not(.has-word-ink,.ic-lively), & .ic-bq__letter.is-next, & .ic-bq__letter.is-done {
      -webkit-text-stroke:4px var(--hud-outline)!important; -webkit-text-fill-color:currentColor!important; paint-order:stroke fill;
    }
    & .is-done > .ic-word-ink { visibility:hidden; }
  }
  & :is(.ic-tab,.ic-setting)[data-tier] {
    display:flex; align-items:center; width:100%; min-height:var(--window-height); gap:.5em;
    text-align:left; border-radius:0; border-bottom:1px solid var(--to); padding:5px 12px;
    &:is(:hover,:focus,.is-focus,:has(input:focus)) { border-radius:12px; }
    &[aria-disabled=true] { cursor:default; }
    & small { font:inherit; color:var(--ink-2); flex-basis:100%; }
    & kbd { margin-left:auto; }
    & strong { font-weight:600; }
  }
  & .ic-tab[data-tier] {
    flex:none; border-bottom:0; font-weight:600; padding-inline:6px; justify-content:start;
    &[aria-selected=true] { box-shadow:none; }
    &[aria-selected=true] span { border-bottom:2px solid var(--window-line); }
  }
  & .ic-setting[data-tier] {
    justify-content:space-between; flex-wrap:wrap;
    &[aria-pressed=true] { box-shadow:inset 0 0 0 2px var(--window-line); border-radius:12px; background:var(--o-chon); }
    &:has(input), &[role=switch] { flex-wrap:nowrap; }
    & input[type=range] {
      appearance:none; min-width:40px; width:38%; height:44px; margin:0 0 0 auto; cursor:pointer; outline:none;
      background:linear-gradient(90deg,var(--window-line) var(--fill),var(--ranh) var(--fill)) center / 100% 4px no-repeat;
    }
    & input[type=range]::-webkit-slider-thumb {
      appearance:none; width:20px; height:20px; border:1px solid var(--window-line);
      border-radius:50%; background:color-mix(in srgb,var(--th-contrast-ink) 92%,transparent); box-shadow:0 2px 6px var(--to);
    }
    & input + span { flex:none; min-width:3.2em; text-align:right; font-variant-numeric:tabular-nums; }
    & .ic-switch { flex:none; width:48px; padding:2px; border-radius:999px; background:var(--ranh); border:1px solid var(--window-line); }
    & .ic-switch::before { content:""; display:block; width:20px; height:20px; box-sizing:border-box; border:1px solid var(--window-line); border-radius:50%; background:color-mix(in srgb,var(--th-contrast-ink) 92%,transparent); }
    &[aria-checked=true] .ic-switch { background:color-mix(in srgb,var(--nhan) 84%,transparent); }
    &[aria-checked=true] .ic-switch::before { margin-left:auto; }
  }
  & .ic-theme-preview { opacity:.9; }
  & .ic-themes label[data-tier] { border:1px solid var(--to); }
  & .ic-themes label:has(:checked) { box-shadow:inset 0 0 0 2px var(--window-line); }
  & .ic-themes label:has(:disabled) { cursor:default; }
}

@keyframes painting-in { from { opacity:0 } }
@keyframes painting-drift { to { transform:scale(1.015) } }
@keyframes brush-on { from { clip-path:inset(0 100% 0 0) } to { clip-path:inset(0) } }
[data-scene=pause] { --painting:var(--scene-pause) }
[data-scene=win] { --painting:var(--scene-win) }
[data-scene=lose] { --painting:var(--scene-lose) }

html[data-theme] body .ic-overlay :is(.ic-menu-veil,.ic-results.ic-panel,.ic-shop)[data-scene] {
  position:absolute; inset:0; translate:none; width:auto; max-height:none; display:block; overflow:hidden;
  isolation:isolate; padding:0; background:var(--battle-reverse); animation:none; pointer-events:auto;
  border:none; border-radius:0; box-shadow:none;
  & > .ic-painting {
    position:absolute; inset:0; z-index:-2; pointer-events:none; transform-origin:right center;
    animation:painting-in 320ms ease-out, painting-drift 12s ease-out forwards;
    &::after { content:""; position:absolute; inset:0; background:var(--painting) right center / cover no-repeat; }
  }
  /* Ease both shoulders. At 1920 the steepest interval changes the
     wash by at most .83 * .79 * 4 / (.31 * 1920), even over black. */
  &::before {
    content:""; position:absolute; inset:0; pointer-events:none; z-index:-1;
    background:var(--scene-wash);
    /* The left edge of the painting stretches on ultrawide displays. */
    mask-size:clamp(100%,calc(220% - 213.333333vh),130%) 100%;
    mask-repeat:no-repeat;
    mask-image:linear-gradient(90deg,black 18%,color-mix(in srgb,black 99.4%,transparent) 20%,color-mix(in srgb,black 97.4%,transparent) 22%,
      color-mix(in srgb,black 94%,transparent) 24%,color-mix(in srgb,black 89.5%,transparent) 26%,color-mix(in srgb,black 10.5%,transparent) 57%,
      color-mix(in srgb,black 6%,transparent) 59%,color-mix(in srgb,black 2.6%,transparent) 61%,color-mix(in srgb,black 0.6%,transparent) 63%,transparent 65%);
  }
  &:has(.ic-help,.ic-details[aria-expanded=true])::before { background:var(--ledger-mist) }
  &:has(.ic-details[aria-expanded=true]) { --painting:var(--scene-lose) }
}
@media (aspect-ratio > 16/9) {
  html[data-theme] body .ic-overlay :is(.ic-menu-veil,.ic-results.ic-panel,.ic-shop)[data-scene] > .ic-painting {
    /* Extend the first 4% of the image. Crossfade back to the undistorted image. */
    &::before {
      content:""; position:absolute; inset:0 auto 0 0; width:calc(100% - 170.666667vh);
      background:var(--painting) left center / 2500% 100% no-repeat;
    }
    &::after {
      left:auto; width:calc(1600vh / 9); background-size:100% 100%;
      mask-image:linear-gradient(90deg,transparent,black 4%);
    }
  }
}
html[data-theme] body .ic-overlay :is(.ic-menu-veil .ic-menu.ic-panel,.ic-results.ic-panel[data-scene]) {
  --serif:Georgia,"Times New Roman",serif;
  --copy:max(14px,calc(1.95vh * var(--ic-text-scale)));
  --left:7vw;
  color:var(--page-ink); text-shadow:none;
  scrollbar-color:color-mix(in srgb,var(--page-ink) 40%,transparent) transparent;
  font:500 var(--copy)/1.35 "Be Vietnam Pro",sans-serif;
  & :is(.ic-menu__title,.ic-results__title) {
    position:absolute; top:22.65vh; left:var(--left); translate:0 -50%; white-space:nowrap;
    font:700 min(9.35vh,5.35vw)/1 var(--serif); color:inherit;
    margin:0; padding:0; border:0; background:none; text-align:left;
    &::after { content:none }
  }
  & :is(.ic-menu__item,.ic-help-back)[data-tier] {
    position:relative; isolation:isolate; display:flex; align-items:center; justify-content:start;
    width:max-content; min-height:44px; box-sizing:border-box;
    padding:0; text-align:left; white-space:nowrap;
    font:700 min(3.3vh,1.94vw)/1.2 var(--serif);
    color:inherit; background:none; border:0; box-shadow:none; border-radius:0;
    outline:none; cursor:pointer;
    &::before {
      content:""; position:absolute; z-index:-1; pointer-events:none;
      inset:0 -40% 0 -15%; background:var(--scene-stroke); mask:var(--brush) center / 100% 100% no-repeat;
      opacity:0;
    }
    &:is(:focus,.is-focus) {
      color:white; outline:none;
      &::before { opacity:1; animation:brush-on 180ms ease-out }
    }
  }
}
html[data-theme] body .ic-overlay .ic-menu-veil[data-scene] .ic-menu.ic-panel {
  position:absolute; inset:0; width:auto; max-height:none; overflow:visible;
  animation:none; background:none; padding:0; border:0; box-shadow:none;
  & .ic-menu__list {
    position:absolute; left:var(--left); top:33.15vh;
    display:grid; grid-auto-rows:8.71vh;
  }
  & .ic-menu__item[data-tier] {
    width:max-content; min-width:min(18.8vw,33vh); gap:1.55vw;
    font-size:min(4vh,2.28vw);
    &::before { inset:0 -48% 0 -4.6vh }
  }
  & :is(.ic-menu__hint,.ic-legend) {
    position:absolute; left:var(--left); top:calc(76.7vh + 30px);
    font-size:18px; line-height:1.3; color:var(--page-label); text-align:left;
  }
  /* The two-line confirmation reaches the darker edge of the painting at 720p. */
  &:has(.ic-menu__hint:not(:empty)) { color:var(--page-confirm) }
  & .ic-menu__hint:not(:empty) { font-weight:600; max-width:min(26vw,21em); text-wrap:balance; color:var(--page-warning); }
  & .ic-menu__hint:not(:empty) + .ic-legend { top:calc(76.7vh + 84px); color:var(--page-confirm) }
  & kbd {
    font-weight:700; line-height:1.25; font-size:inherit; font-family:inherit; color:inherit; background:none;
    margin:0; padding:0; border:0; min-width:0;
  }
  & .ic-help {
    width:38vw; height:39vh; overflow:auto; scrollbar-width:thin;
    grid-template-columns:repeat(2,minmax(0,1fr)); grid-auto-rows:auto; gap:.5em 5%;
    & div { display:flex; gap:.5em; justify-content:space-between; align-items:center }
    & p { grid-column:1/-1; margin:.4em 0 }
  }
  & .ic-help-back[data-tier] { position:absolute; left:30vw; top:74.8vh; height:6vh; min-width:10vw }
}
html.ic-cloud-glass #ic-overlay :is(.ic-shop__page,.ic-results,.mode-preview,.path-study) kbd {
  display:inline-block; box-sizing:border-box; min-width:1.7em; padding:.12em .48em; white-space:nowrap;
  border:0; border-radius:.5em; background:var(--cg-glass); color:var(--cg-gold); box-shadow:var(--cg-choice-shade);
  font:600 var(--cap,var(--cg-note))/1.42 var(--cg-font); text-align:center;
}
html.ic-cloud-glass #ic-overlay :is(.ic-shop__page,.ic-results,.mode-preview,.path-study) .cg-control kbd {
  background:var(--cg-key-light);
}
html.ic-cloud-glass #ic-overlay :is(.ic-shop__page,.ic-results) :is(.cg-primary,[aria-checked=true]):enabled kbd {
  background:var(--cg-key-dark); color:var(--cg-ink);
}
html.ic-cloud-glass #ic-overlay .ic-results.ic-panel[data-scene] {
  --serif:var(--cg-font); --copy:var(--cg-size); font-family:var(--cg-font);
  --row:max(44px,5.55vh); --stride:calc(var(--row) + 1.2vh);
  --column:min(37vw,67vh);
  --th-text:var(--page-ink); --th-text-title:var(--page-ink); --th-text-muted:var(--page-ink);
  & .ic-results__title { font-size:6.3vh; letter-spacing:-.035em }
  &[data-scene=win] .ic-results__title { top:23.4vh }
  & .ic-results__stars { position:absolute; left:var(--left); top:min(11.5vh,calc(17.5vh - 44px)); gap:.55vh; margin:0 }
  & :is(.ic-results__lotus,.ic-results__icon) {
    display:inline-block; background:currentColor; mask:var(--mark) center / contain no-repeat;
  }
  & .ic-results__icon { width:1.15em; height:1.15em; margin-right:.3em; vertical-align:-.18em }
  & .ic-results__lotus { width:61px; height:44px }
  & .ic-results__lotus[data-earned=true] { color:var(--page-legendary) }
  &[data-scene=lose] .ic-results__title { color:var(--page-danger) }
  & .ic-summary {
    position:absolute; left:var(--left); top:31vh; width:var(--column); max-height:23.5vh;
    display:grid; gap:1.9vh; overflow:auto; scrollbar-width:thin;
    font-size:var(--copy);
  }
  & .ic-summary__metrics { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)) }
  & .ic-summary__stat { display:flex; flex-direction:column-reverse; gap:.65vh; justify-content:end }
  & .ic-summary__stat b { font:700 4.45vh/1.06 var(--cg-font); font-variant-numeric:lining-nums tabular-nums }
  & .ic-summary__stat[data-score] b { color:var(--page-score); font-size:5.55vh }
  & :is(.ic-summary__stat span,.ic-summary__words strong) { color:var(--page-label); font-weight:500 }
  & .ic-summary__words { display:grid; gap:.6vh; overflow-wrap:anywhere }
  & .ic-summary__words span { font:700 1.28em/1.24 var(--serif); color:var(--page-learn) }
  & .cg-control:focus-visible::after {
    bottom:auto; top:50%; left:-18px; transform:translateY(-50%) rotate(90deg); width:26px; height:26px;
  }
  & .ic-details {
    position:absolute; left:var(--left); top:55vh; translate:none!important;
    min-width:9em; height:var(--row); padding-block:0;
  }
  & .ic-results__foot {
    position:absolute; left:var(--left); top:calc(55vh + var(--stride));
    display:grid; grid-template-columns:max-content max-content; grid-auto-rows:var(--row);
    justify-content:start; gap:1.2vh 1.2vw;
    & button { min-width:10em; padding:0 .95em; white-space:nowrap }
  }
  & .ic-results__hint {
    position:absolute; top:calc(55vh + 4 * var(--stride)); left:var(--left); width:var(--column);
    font-size:var(--copy); color:var(--page-warning);
  }
  & .ic-results__body {
    position:absolute; top:18vh; left:var(--left); width:var(--column); height:calc(69vh - 4 * var(--stride)); box-sizing:border-box;
    --fade-size:0px;
    --row-size:max(16px,calc(clamp(16px,2vh,22px) * var(--ic-text-scale,1)));
    font-size:var(--row-size); padding:1vh 0; gap:2vh; scrollbar-width:thin;
  }
  & .ic-results__cols { grid-template-columns:repeat(2,minmax(0,1fr)); gap:1.4vw }
  & .ic-results__line { font-size:var(--row-size); padding:.38vh 0; align-items:center; gap:.3em; overflow-wrap:anywhere }
  & .ic-results__line > span { color:var(--page-label) }
  & .ic-results__line b { font-weight:700; text-align:right; font-variant-numeric:lining-nums tabular-nums }
  & [data-tone=up] { color:var(--page-up) }
  & [data-tone=up]::before { content:"+" }
  & [data-tone=danger], & .ic-penalty { color:var(--page-danger) }
  & [data-tone=danger]::before { content:"! " }
  & .ic-penalty { display:block; font-size:inherit; font-weight:600 }
  & [data-tone=learn], & .ic-book__en { color:var(--page-learn) }
  & [data-tone=learn]::before { content:"+" }
  & .ic-book__en { font-size:max(18px,calc(1.1 * var(--row-size))) }
  & .ic-book__empty { font-size:var(--row-size) }
  & :is(.ic-results__col h3,.ic-book__title) {
    font:700 1.34em/1.25 var(--serif); color:inherit; text-transform:none; letter-spacing:normal; border:0;
    &::after { content:none }
  }
  & .ic-book__word[data-tier] {
    border:none; background:none; color:inherit; font-size:var(--row-size); white-space:normal;
    &:is(:focus-visible,:hover) { outline:none; background:var(--cg-light); box-shadow:var(--cg-glow); color:var(--cg-ink) }
    &:is(:focus-visible,:hover) :is(.ic-book__en,.ic-book__vi,.ic-book__ipa) { color:inherit }
  }
  @media (max-height:800px) {
    & .ic-results__body { gap:1vh; padding-block:.5vh }
    & .ic-results__line { padding-block:0 }
    & .ic-book__list { gap:2px 8px; padding-inline:0 }
    & .ic-book__word[data-tier] { padding-block:0 }
  }
  &:has(.ic-details[aria-expanded=true]) {
    & .ic-results__title { top:10vh; font-size:6vh }
    & .ic-results__stars { display:none }
    & .ic-details { top:calc(89vh - 4 * var(--stride)) }
    & .ic-results__foot { top:calc(89vh - 3 * var(--stride)) }
    & .ic-results__hint { top:89vh }
  }
}
html[data-theme][data-motion=reduce] body .ic-overlay :is(.ic-menu-veil,.ic-menu.ic-panel,[data-scene] .ic-painting) {
  animation:none !important;
}
`;
