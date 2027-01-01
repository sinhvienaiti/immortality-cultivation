// Source: games/.wt-ic-tuong-tac/src/lab/xu66.css (Cloud Glass only).
// The root sets tokens and the OS cursor. Opt in per control or screen.
export const CLOUD_GLASS_TOKENS = {
  "--cg-ink": "#182944",
  "--cg-gold": "#ffe3a0",
  "--cg-white": "#fff",
  "--cg-mist": "#e4efff",
  "--cg-glass": "linear-gradient(145deg,#243e62ed,#152949dc)",
  "--cg-light": "linear-gradient(155deg,#fffdf3,#ffdf94)",
  "--cg-well": "#102a4b9e",
  "--cg-sheen": "0 9px 24px #18366536,inset 0 2px 5px #ffffff21",
  "--cg-glow": "0 5px 22px #ffdc8566,inset 0 3px 6px #fff9",
  "--cg-contrast-glass": "#102746f7",
  "--cg-contrast-well": "#0d2341e8",
  "--cg-choice-shade": "inset 0 2px 5px #ffffff14",
  "--cg-card": "linear-gradient(#ffffff6b,#cbe9ff38 37%,#213b62eb 62%,#142d4bf2 90%,#2c4d71da)",
  "--cg-card-shade": "0 26px 46px #24447250,inset 0 6px 15px #fff9",
  "--cg-card-active": "0 24px 48px #1f45646e,inset 0 40px 65px #fff3c6c9,0 0 52px #fff3c9bd",
  "--cg-hover": "0 12px 32px #fff2ae99,inset 0 5px 10px #ffeaaf47",
  "--cg-press": "inset 0 7px 14px #1d375544",
  "--cg-focus-shade": "0 8px 32px #ffe49f99,inset 0 8px 20px #fffffe30",
  "--cg-arrow-shade": "#33385a",
  "--cg-disabled": "linear-gradient(165deg,#475f7bea,#243650cb)",
  "--cg-hud": "linear-gradient(145deg,#243e626e,#1529498a)",
  "--cg-key-dark": "#18294415",
  "--cg-track": "#b9dfff56",
  "--cg-scroll": "#adc9e599",
  "--cg-key-light": "#b9dfff22",
  "--cg-count": "radial-gradient(ellipse 32vh 28vh at center,#0e3054ed 12%,#1d315fcf 36%,transparent 100%)",
  "--cg-cursor-shade": "#132b51",
} as const;

export const CLOUD_GLASS_SCOPE = "html.ic-cloud-glass{" +
  Object.entries(CLOUD_GLASS_TOKENS).map(([key, value]) => key + ":" + value).join(";") + "}";

export const CLOUD_GLASS_CSS = `
html.ic-cloud-glass {
  --cg-ease:cubic-bezier(.2,.8,.2,1);
  --cg-font:"Lexend","Be Vietnam Pro",sans-serif;
  --cg-size:calc(clamp(15px,1.76vh,19px) * var(--ic-text-scale,1));
  --cg-note:calc(clamp(14px,1.5vh,16px) * var(--ic-text-scale,1));
  --cg-pause:url("/assets/immortality-cultivation/ui/scenes/moonlight/pause.webp");
  --cg-focus:url("/assets/immortality-cultivation/ui/offscreen-arrow/arrow-final-96.v2.png");
  --cg-lock:url("/assets/immortality-cultivation/ui/settings-icons/crystal/lock.webp");
  &, & * { cursor:var(--cg-arrow,auto) !important; }
  & :is(input:not([type]),input:is([type=text],[type=search],[type=number],[type=email],[type=password],[type=url],[type=tel]),textarea,[contenteditable]:not([contenteditable=false])) { cursor:text!important; }
  & input[type=range] { cursor:ew-resize!important; }
  & :is([draggable=true],[draggable=true] *) { cursor:grab!important; }
  & :is([draggable=true]:active,[draggable=true]:active *) { cursor:grabbing!important; }
  &[data-word-contrast=high] { --cg-glass:var(--cg-contrast-glass); --cg-well:var(--cg-contrast-well); --cg-mist:var(--cg-white); }
}
@media (prefers-contrast:more) {
  html.ic-cloud-glass { --cg-glass:var(--cg-contrast-glass); --cg-well:var(--cg-contrast-well); --cg-mist:var(--cg-white); }
}

/* Individual letters may have inline visibility:visible. Keep their layout while counting. */
.ic-cloud-glass #ic-app:has(.ic-countdown:not([hidden])) {
  & #ic-quyet.is-hushed :is(.ic-bq__word-float,.ic-bq__word-float *,.ic-bq__note),
  & .soul-field :is(.soul-type,.soul-type *,.soul-meaning) { visibility:hidden!important; }
}
.ic-cloud-glass #ic-overlay {
  & .cg-control {
    --face:var(--cg-glass); --shade:var(--cg-sheen);
    position:relative; box-sizing:border-box; isolation:isolate; display:inline-flex;
    align-items:center; justify-content:center; gap:.55em; min-height:44px; padding:.6em 1.3em;
    font:600 var(--cg-size)/1.28 var(--cg-font); font-variant-numeric:lining-nums tabular-nums;
    color:var(--cg-white); text-shadow:none; text-align:center; text-decoration:none;
    background:var(--face); box-shadow:var(--shade); border:none; border-radius:999px;
    outline:none; transform:none!important; overflow:visible;
    transition:translate 160ms var(--cg-ease),scale 160ms var(--cg-ease),box-shadow 160ms var(--cg-ease),
      filter 160ms var(--cg-ease),color 160ms var(--cg-ease),background-color 200ms var(--cg-ease);
    &::before { content:none; }
    &.cg-primary { --face:var(--cg-light); --shade:var(--cg-glow); color:var(--cg-ink); font-weight:700; }
    &:is(.cg-icon,.cg-close) { width:clamp(46px,5.56vh,60px); aspect-ratio:1; padding:0; min-width:0; }
    &.cg-close { font-size:0; }
    &.cg-close::before { content:"×"; position:static; background:none; opacity:1; font:500 clamp(30px,3.5vh,38px)/1 var(--cg-font); }
    &.cg-choice {
      --face:var(--cg-well); --shade:var(--cg-choice-shade);
      border-radius:1.1em; text-align:left; padding:.65em 1em;
    }
    &.cg-card {
      --face:var(--card-glass); --card-glass:var(--cg-card);
      --shade:var(--cg-card-shade);
      flex-direction:column; border-radius:2.3em; backdrop-filter:blur(9px);
    }
    &:is([aria-pressed=true],[aria-selected=true],[data-target=true],:has(> input:checked)) {
      --face:var(--cg-light); --shade:var(--cg-glow); color:var(--cg-ink); font-weight:700;
      transition-duration:200ms;
      &:not(.cg-tab) { translate:0 -2px; }
      &.cg-card { --face:var(--card-glass); color:var(--cg-white); scale:1.04; translate:0 -1em; --shade:var(--cg-card-active); }
    }
    &:not(:disabled,[aria-disabled=true],[aria-busy=true],:has(> input:disabled)) {
      &:hover {
        z-index:2; translate:0 -5px; scale:1.025; transition-duration:160ms;
        box-shadow:var(--cg-hover); filter:brightness(1.09);
      }
      &:active { transition-duration:120ms; translate:0 3px; scale:.95; filter:brightness(.91); box-shadow:var(--cg-press); }
    }
    &:is(:focus-visible,:has(> input:focus-visible)) {
      z-index:3; box-shadow:var(--cg-focus-shade);
      &::after {
        content:""; position:absolute; width:30px; height:32px; bottom:calc(100% - 5px); left:50%;
        background:var(--cg-focus) center/contain no-repeat; pointer-events:none;
        transform:translateX(-50%) rotate(180deg);
        filter:sepia(1) saturate(3) brightness(1.3) drop-shadow(0 3px 3px var(--cg-arrow-shade));
      }
      &:is(.cg-choice,.cg-tab,.cg-close,.cg-hud)::after {
        bottom:auto; top:50%; left:-17px; transform:translateY(-50%) rotate(90deg); width:26px; height:26px;
      }
    }
    &:is(:disabled,[aria-disabled=true],:has(> input:disabled)) {
      transition-duration:180ms; filter:grayscale(.95); opacity:1; color:var(--cg-mist);
      background:var(--cg-disabled); box-shadow:none;
      &:not(:has(.ic-nav-icon))::before { content:""; flex:none; width:1.25em; height:1.25em; background:var(--cg-lock) center/contain no-repeat; }
    }
    &:is(.cg-close,.cg-icon):is(:disabled,[aria-disabled=true],[aria-busy=true])::before {
      position:absolute; z-index:1; top:-.3em; right:-.5em; width:1.35em; height:1.35em;
      font-size:18px; border-radius:50%; background-color:var(--cg-ink); color:var(--cg-white);
    }
    &[aria-busy=true]::before { content:"…"; line-height:1; font-size:20px; animation:cg-wait .8s alternate infinite; }
  }
  & .cg-tip {
    position:absolute; top:calc(100% + 9px); right:0; padding:.6em 1em; border-radius:2em;
    color:var(--cg-mist); font:500 var(--cg-note)/1.3 var(--cg-font); white-space:nowrap;
    background:var(--cg-glass); box-shadow:var(--cg-sheen); pointer-events:none; animation:cg-in 160ms var(--cg-ease);
  }
  &:has(.ic-notice:not([hidden])) .cg-hud .cg-tip { display:none; }
  & .cg-hud {
    --face:var(--cg-hud);
    height:44px; min-height:44px; font-size:var(--caption); padding:0 16px;
    &.cg-icon { width:44px; padding:6px; }
    & img { width:100%; height:100%; object-fit:contain; }
    &[data-panel=settings] img { content:url("/assets/immortality-cultivation/ui/scenes/settings.webp"); }
    &[data-panel=sound] img { filter:invert(1) hue-rotate(180deg) brightness(1.45) drop-shadow(0 1px 2px var(--cg-ink)); }
    &:hover { --face:var(--cg-glass); }
    &.ic-shop-handle { position:absolute; }
  }
  & .ic-wave__enter.cg-primary {
    font-size:inherit; min-height:44px; padding:.38em .85em; flex-wrap:wrap; -webkit-text-stroke:0;
    & kbd { color:inherit; border:0; background:var(--cg-key-dark); border-radius:.5em; font-size:.85em; }
  }
  & .cg-tabs {
    --step:max(2.75em,6vh); --gap:6px;
    position:relative; isolation:isolate; padding:16px 18px; border:none; gap:var(--gap);
    background:var(--cg-well); border-radius:1.6em;
    &::before {
      content:""; position:absolute; inset:16px 18px auto; height:var(--step); z-index:-1;
      border-radius:4em; background:var(--cg-light); box-shadow:var(--cg-glow);
      transform:translateY(calc(var(--cg-index,0) * (100% + var(--gap))));
      transition:transform 220ms var(--cg-ease);
    }
    & .cg-tab {
      background:none; box-shadow:none; height:var(--step); padding:0 .85em; gap:.6em; justify-content:start;
      & span { border:0; }
      & img { filter:invert(1) hue-rotate(180deg) brightness(1.15); width:1.45em; }
      &[aria-selected=true] img { filter:none; }
    }
  }
  & .cg-range {
    & input[type=range] {
      background:linear-gradient(90deg,var(--cg-gold) var(--fill),var(--cg-track) var(--fill)) center/100% 6px no-repeat;
      accent-color:var(--cg-gold);
      &::-webkit-slider-thumb { background:var(--cg-gold); border:0; }
    }
    & input + span { color:var(--cg-gold); font-size:1.18em; font-weight:700; }
  }
  & .cg-toggle {
    & .ic-switch {
      box-sizing:border-box; width:3.1em; padding:.2em; border:0; background:var(--cg-track); transition:background 200ms var(--cg-ease);
      &::before { width:1.2em; height:1.2em; margin:0; border:0; background:var(--cg-white); transition:translate 200ms var(--cg-ease); }
    }
    &[aria-checked=true] .ic-switch {
      background:var(--cg-gold);
      &::before { translate:1.5em 0; background:var(--cg-ink); }
    }
  }

  & .cg-settings {
    & .kit-qs__backdrop { background:url("/assets/immortality-cultivation/ui/scenes/modes/mountains.webp") center/cover; backdrop-filter:none; }
    & .kit-qs__backdrop::before { content:none; }
    & .kit-qs__panel {
      --ink:var(--cg-white); --ink-2:var(--cg-mist); --window-line:var(--cg-gold);
      width:min(86vw,1610px); height:81vh; padding-inline:clamp(24px,2.5vw,48px);
      background:var(--cg-glass); box-shadow:var(--cg-sheen); backdrop-filter:blur(14px);
      border:0; border-radius:4vh; font:500 var(--cg-size)/1.4 var(--cg-font);
      font-variant-numeric:lining-nums tabular-nums; color:var(--cg-white);
    }
    & .kit-qs__title { font:650 calc(2.45 * var(--cg-size))/1.2 var(--cg-font); letter-spacing:-.04em; }
    & .cg-close { position:absolute; right:var(--window-pad); top:3vh; }
    & .ic-settings { grid-template-columns:23% minmax(0,1fr) 26%; column-gap:1.15%; }
    & .ic-content { padding:6px 24px 16px; scroll-padding:24px; }
    & :is(.ic-content,.ic-preview,.ic-rail) { scrollbar-color:var(--cg-scroll) transparent; }
    & .cg-range { min-height:0; padding-block:.47em; }
    & .cg-range input[type=range] { height:2.2em; }
    & .ic-content h3,.ic-ranks-title,.ic-menu__hint,.cg-caption {
      color:var(--cg-gold); font:650 var(--cg-note)/1.35 var(--cg-font); text-transform:uppercase; letter-spacing:.1em;
    }
    & .ic-setting { margin-top:9px; justify-content:space-between; gap:.45em; }
    & .ic-setting strong { color:var(--cg-gold); font-weight:700; }
    & .ic-setting small { font-size:var(--cg-note); font-weight:500; color:var(--cg-mist); }
    & .ic-setting[data-target=true] kbd { color:var(--cg-ink); }
    & .ic-setting input { outline:none; }
    & .ic-preview {
      padding:1.3em; border:0; border-radius:1.6em; background:var(--cg-well);
      color:var(--cg-mist); line-height:1.55;
      & h3 { font-size:1.4em; color:var(--cg-white); margin-bottom:.4em; line-height:1.25; letter-spacing:-.02em; }
    }
    & .ic-theme-box { color:var(--cg-mist); }
    & .ic-themes label { justify-content:center; text-align:center; flex-wrap:wrap; padding:.65em; }
    & .ic-theme-preview { width:100%; }
    & .ic-word-stage { margin-top:1em; }
    & .ic-menu__hint:empty { display:none; }
  }
  & :is(.cg-settings,.cg-pause) .ic-legend {
    font:500 var(--cg-note)/1.65 var(--cg-font); color:var(--cg-mist); text-align:center;
  }
  & :is(.cg-settings,.cg-pause) kbd {
    background:var(--cg-key-light); border:none; padding:.1em .42em; border-radius:.45em; color:var(--cg-gold);
    font-weight:600; font-family:var(--cg-font);
  }

  & .cg-pause {
    --painting:var(--cg-pause);
    &::before { content:none; }
    & .ic-painting { animation:none; }
    & .ic-menu {
      position:absolute; inset:50% auto auto 26%; translate:-50% -50%; width:max(45vh,20em);
      padding:4vh 2.3em; max-height:94vh; overflow:auto; background:var(--cg-glass);
      border-radius:4vh; box-shadow:var(--cg-sheen); text-align:center;
      font:500 var(--cg-size)/1.4 var(--cg-font); color:var(--cg-white);
    }
    & .cg-caption { color:var(--cg-gold); font:650 var(--cg-note)/1.3 var(--cg-font); letter-spacing:.15em; text-transform:uppercase; }
    & .ic-menu__title {
      position:static; translate:none; font:650 5.93vh/1.2 var(--cg-font); text-align:center;
      margin:.12em auto .55em; letter-spacing:-.04em;
    }
    & .ic-menu__list {
      position:static; display:grid; grid-template-columns:1fr 1fr; grid-auto-rows:auto;
      width:100%; gap:1.55vh .6em;
    }
    & .ic-nav-icon { display:none; }
    & .ic-menu__item:not(.cg-primary):focus-visible::after { left:0; top:50%; bottom:auto; transform:translate(-65%,-50%) rotate(90deg); }
    & .ic-menu__item {
      width:100%; min-width:0; min-height:max(44px,5.75vh); padding:.45em; grid-column:1/-1;
      font-size:1.11em; justify-self:center; max-width:max(28vh,13.5em);
      &[data-command=retreat] { grid-row:3; }
      &:is([data-command=knowhow],[data-command=restart]) { grid-column:auto; font-size:.91em; min-height:44px; --face:var(--cg-well); }
    }
    & .ic-menu:not(:has(.ic-help)) { overflow:visible; }
    & .ic-menu__hint {
      position:absolute; inset:calc(100% + .6em) 0 auto; margin:0; padding:.8em 1em;
      background:var(--cg-glass); border-radius:1.4em; text-align:center; color:var(--cg-gold);
      font-size:var(--cg-note); max-width:100%;
      &:empty { display:none; }
    }
    & .ic-legend { position:static; margin-top:1em; }
    & .ic-menu:has(.ic-help) { width:47vw; }
    & .ic-help { height:40vh; text-align:left; grid-template-columns:repeat(auto-fit,minmax(min(100%,16em),1fr)); }
    & .ic-help-back { position:relative; margin-top:1.6em; min-width:9em; }
  }
  &:has(.ic-countdown:not([hidden]),.ic-veil:not([hidden],.is-soft)) { z-index:90; }
  & .ic-veil:not(.is-soft) {
    z-index:150; background:var(--cg-pause) center/cover;
    & .ic-veil__text {
      position:absolute; left:26%; translate:-50% 0; padding:1em 1.4em; border:0;
      border-radius:2em; color:var(--cg-white); font:600 var(--cg-size)/1.4 var(--cg-font); background:var(--cg-glass);
    }
  }
  & .ic-countdown {
    position:absolute; inset:0; z-index:120; display:grid; place-items:center; pointer-events:auto;
    background:var(--cg-count);
    color:var(--cg-gold); font:700 calc(14.8vh * var(--ic-text-scale))/1 var(--cg-font);
    font-variant-numeric:tabular-nums; animation:cg-clear 3s ease-out both;
    & .cg-digit { animation:cg-beat 1s var(--cg-ease) both; }
  }
}
@keyframes cg-beat {
  0% { scale:.82; opacity:.45; }
  18% { scale:1.08; }
  42% { scale:1; opacity:1; }
  86% { scale:1.025; translate:0 -.02em; }
  100% { scale:.99; }
}
@keyframes cg-clear { from { backdrop-filter:blur(9px); } to { backdrop-filter:blur(0); } }
@keyframes cg-in { from { opacity:0; translate:0 5px; } }
@keyframes cg-wait { to { opacity:.55; translate:0 -4px; } }
.ic-cloud-glass[data-motion=reduce] #ic-overlay {
  & :is(.cg-control,.cg-tabs,.cg-tip,.ic-switch,.ic-countdown,.cg-digit),
  & :is(.cg-control,.cg-tabs,.ic-switch)::before {
    animation:none!important; transition:color 120ms,filter 120ms,opacity 120ms!important;
  }
  & .cg-control { scale:1!important; translate:none!important; }
  & .ic-countdown { backdrop-filter:blur(3px); }
}
`;
