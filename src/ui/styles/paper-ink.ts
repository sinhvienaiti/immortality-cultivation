// Like CLOUD_GLASS_SCOPE, install the colour tokens separately from component CSS.
export const PAPER_INK_SCOPE = `
.pi-crest { --pi-foil-light:#fff6bd }
.ch-peek { --pi-peek-text:#fff8e7; --pi-peek-shadow:#090d12; --pi-peek-shade:#0b1519c9 }
.pi-sheet {
  --pi-ink:#fff7e7; --pi-sub:#e0daca; --pi-gold:#ffdd99; --pi-type:#ace6e2; --pi-warn:#ffb49e;
  --pi-flip:#141616; --pi-wash:#0b0d13; --pi-filter:sepia(.22) brightness(.98);
  --pi-brown:#231b16; --pi-indigo:#10172a; --pi-jade:#0c201e; --pi-red:#271616;
  --pi-track:#66666670; --pi-locked:#c4bbaa;
  --court-shadow:0 0 2px #071427,0 0 4px #071427,0 0 6px #071427,0 0 10px #071427;
}
 .pi-sheet:is([data-paper=character],[data-scene=win]) {
    --pi-ink:#fff9e8; --pi-sub:#d5e9ff; --pi-gold:#ffe3a4; --pi-type:#aef9ee;
    --pi-locked:#c3d3e5; --pi-wash:var(--pi-indigo);
  }
.pi-sheet[data-ink=dark]:not([data-scene=win]) {
    --pi-ink:#201d19; --pi-sub:#342d25; --pi-gold:#702f0b; --pi-type:#11484a; --pi-warn:#8c2118;
    --pi-locked:#5f503d; --pi-flip:#fff3da; --pi-wash:#f6ebd6; --pi-filter:invert(1) sepia(.2) brightness(1.12);
}
:is(#ic-overlay,body) dialog.ic-progress.pi-sheet[data-paper=words] {
  --pi-ink:#231a13; --pi-type:#073c35; --pi-warn:#7c2017;
  --pi-gold:#602d0b; --pi-sub:#352a21; --study-bronze:#995305;
}
html.ic-cloud-glass #ic-overlay .ic-results.ic-panel.pi-sheet[data-paper][data-scene=lose] {
  --pi-wash:#080f1d; --pi-ink:#fff6e5; --pi-sub:#d3deee; --pi-gold:#ffd394;
  --pi-type:#fff1d4; --pi-flip:#251508; --pi-warn:#ffc9b4;
  --lamp:#ffc174;
  --pi-reeds-start:black;
  --pi-reeds-shade:linear-gradient(90deg,rgba(5,13,27,.7),rgba(6,14,29,.66) 27%,rgba(7,15,29,.62) 39%,rgba(8,16,30,.31) 50%,transparent 62%);
}
html.ic-cloud-glass #ic-overlay .ic-results.ic-panel.pi-sheet[data-paper=results][data-scene=pause][data-ink] {
  --pi-wash:#080f1d; --pi-ink:#fff6e5; --pi-sub:#dbe7f7; --pi-gold:#ffdda6;
  --pi-type:#fff1d4; --pi-flip:#251508; --pi-warn:#ffc9b4;
  --sun:#ffc174;
  --lake-shadow:0 0 2px #1a1226, 0 0 4px #1a1226, 0 0 9px #1a1226, 0 0 9px #1a1226;
}
`;

// xu73. Layout in 1080p units, zoom only the content, never the scene.
export const PAPER_INK_CSS = `
@font-face {
  font-family:PaperTitle; font-weight:300 700; font-display:swap;
  src:url("/assets/immortality-cultivation/ui/fonts/cormorant-garamond.ttf");
}
@keyframes pi-drift { to { translate:-6% -2% } }
@keyframes pi-settle { from { translate:0 4px; filter:blur(2px); opacity:.5 } }
@keyframes pi-breathe { 50% { translate:0 -1.25px; filter:brightness(1.035) } }
:is(#ic-overlay,body) .pi-sheet[data-paper] {
  --pi-stroke:url("/assets/immortality-cultivation/ui/scenes/brush-shop.webp");
  --pi-paper:url("/assets/immortality-cultivation/ui/popup-brush/panel-parchment.webp");
  --pi-shade:url("/assets/immortality-cultivation/ui/ornaments/shop-shade.webp");
  --pi-scale:var(--ic-text-scale,1); --grow:max(0,var(--pi-scale) - 1);
  --pi-zoom:tan(atan2(min(100vh,56.25vw),1080px));
  --pi-copy:calc(22px * var(--pi-scale)); --pi-small:calc(18px * var(--pi-scale));
  --pi-edge:color-mix(in srgb,var(--pi-ink) 27%,transparent);
  --pi-dark:color-mix(in srgb,var(--pi-wash) 75%,transparent);
  --pi-well:color-mix(in srgb,var(--pi-wash) 45%,transparent);
  &[data-paper=shop] { --pi-wash:var(--pi-brown) }
  &:is([data-paper=settings],[data-paper=pause]) { --pi-wash:var(--pi-indigo) }
  &[data-paper=skills] { --pi-wash:var(--pi-jade) }
  &[data-scene=lose] { --pi-wash:var(--pi-red) }
  --pi-haze:color-mix(in srgb,var(--pi-wash) 32%,transparent);
  --pi-ground:linear-gradient(100deg,var(--pi-well),var(--pi-haze) 75%),var(--pi-scene,none) center/cover,var(--pi-wash);
  background:var(--pi-ground);
  & > .pi-stage {
    position:absolute; inset:0; z-index:-4; pointer-events:none; overflow:hidden;
    background:var(--pi-ground);
    background-size:cover; background-position:center;
  }
  & > .pi-stage > canvas { display:block; width:100%; height:100%; object-fit:cover }
  & > .pi-stage::after {
    content:""; position:absolute; inset:0;
    background:linear-gradient(100deg,var(--pi-well),transparent 78%);
  }
  &[data-ink=dark] > .pi-stage::after { background:linear-gradient(95deg,var(--pi-well) 30%,transparent 84%) }
  &[data-npc] > .ic-painting::after { content:none!important }
  & > .pi-npc {
    &[hidden] { display:none }
    &:is([data-id=F5],[data-id=F8]) { transform:scaleX(-1) }
    position:absolute; z-index:-2; pointer-events:none; overflow:hidden;
    filter:sepia(.11) saturate(.94) brightness(.96) drop-shadow(0 6px 5px var(--pi-well));
    &:is([data-id=M9],[data-id=M10]) { filter:none }
    & > img, & > canvas { position:absolute; max-width:none; max-height:none; display:block }
    & > canvas { inset:0; width:100%; height:100%; visibility:hidden }
    &[data-playing] > img { visibility:hidden }
    &[data-playing] > canvas { visibility:visible }
  }
  &[data-stage-still] > .ic-painting, &[data-stage-still] > .ic-painting::before,
  &[data-stage-still] > .ic-painting::after { animation:none!important; transition:none!important }
  color:var(--pi-ink); isolation:isolate; text-shadow:none; overflow:hidden;
  font:400 var(--pi-copy)/1.42 Lexend,sans-serif; font-variant-numeric:tabular-nums lining-nums;
  &::before {
    content:""; position:absolute; inset:0; z-index:-1; pointer-events:none; mask:none;
    background:linear-gradient(var(--pi-wash),transparent 20% 80%,var(--pi-wash)); opacity:.95;
  }
  & > .ic-painting {
    position:absolute; pointer-events:none; z-index:-2; inset:0 0 0 auto; width:min(100%,177.78vh);
    background:url("/assets/immortality-cultivation/ui/ornaments/mist-back.webp") right bottom/62% auto no-repeat;
    /* Both mist images end inside the stage. Fade before their left edges. */
    mask-image:linear-gradient(transparent,black 15% 81%,transparent 99%),linear-gradient(90deg,transparent 42%,black 56%);
    mask-composite:intersect;
    &::after {
      content:""; position:absolute; inset:14% 0 0 auto; width:43%; transform:scaleX(-1);
      background:var(--pi-figure) center top/contain no-repeat;
      filter:var(--pi-grade,sepia(.29) brightness(.91)) drop-shadow(1px 0 2px var(--pi-edge)) drop-shadow(0 16px 20px var(--pi-dark));
    }
    &::before {
      content:""; position:absolute; inset:auto -4% -10% auto; width:62%; height:50%; z-index:1;
      background:url("/assets/immortality-cultivation/ui/ornaments/mist-front.webp") center/contain no-repeat;
      animation:pi-drift 14s ease-in-out infinite alternate; opacity:.45;
    }
  }
  & .pi-corners { position:absolute; inset:0; pointer-events:none; z-index:-1; }
  & [data-corner] { position:absolute; width:min(12vw,21vh); aspect-ratio:1; opacity:.39; background:center/contain no-repeat }
  & [data-corner^=t] { top:0 } & [data-corner^=b] { bottom:0 }
  & [data-corner$=l] { left:0 } & [data-corner$=r] { right:0 }
  & :is(button,label)[data-tier], & .pi-link {
    isolation:isolate; box-sizing:border-box; padding:0; margin:0; position:relative;
    font:inherit; color:inherit; background:none; border:none; outline:none; border-radius:0; box-shadow:none;
    transition:translate 160ms ease-out,scale 120ms,color 120ms;
    &:hover:enabled { color:var(--pi-gold); translate:0 -2px }
    &:focus-visible { outline:2px solid var(--pi-gold); outline-offset:-2px }
    &:disabled { color:var(--pi-sub) }
    &::before { content:none }
  }
  & :is(.ic-shop__title,.kit-qs__title,.ic-menu__title) {
    position:relative; inset:auto; translate:none; margin:0; padding:0; color:var(--pi-ink);
    text-align:left; font:600 calc(76px + 32px * var(--grow))/1.08 PaperTitle,serif;
    letter-spacing:-.02em; animation:pi-breathe 4.8s ease-in-out infinite;
    &::after { content:none }
  }
  & :is(.ic-legend,.ic-shop__legend,.ic-menu__hint) { font:400 var(--pi-small)/1.4 Lexend; color:var(--pi-sub) }
  & kbd { background:none; padding:0 .18em; border:0; margin:0; min-width:0; color:var(--pi-gold); font:600 1em Lexend }
  & .pi-nav {
    zoom:var(--pi-zoom); position:absolute; z-index:4; left:50%; translate:-50%; top:43px;
    display:flex; align-items:center; height:78px; color:var(--pi-ink); font:400 calc(26px * var(--pi-scale))/1 Lexend;
  }
  & .pi-link {
    width:calc(202px + 72px * var(--grow)); height:100%; letter-spacing:.025em;
    &.ic-key-hint { width:70px; font-size:.75em; color:var(--pi-gold) }
    &[aria-disabled=true], &[aria-disabled=true]:hover { color:var(--pi-locked); font-weight:300; cursor:help }
    & + .pi-link:not(.ic-key-hint)::after { content:""; position:absolute; inset:18px auto 18px 0; width:1px; background:linear-gradient(transparent,var(--pi-edge),transparent) }
  }
  & .pi-note:not(:empty) {
    position:absolute; top:100%; left:50%; translate:-50%; width:max-content; padding:6px 22px;
    color:var(--pi-ink); font-size:var(--pi-small); isolation:isolate;
    &::before { content:""; position:absolute; inset:-8% -10%; z-index:-1; background:var(--pi-wash);
      mask:var(--pi-stroke) center/120% 120% no-repeat }
  }
  & :is(.pi-link[aria-current],.pi-primary,.pi-row:focus-within,.ic-menu__item:focus,.ic-help-back,.ic-themes label:has(:checked)) {
    color:var(--pi-flip); font-weight:600; outline:none;
    &:hover:enabled { color:var(--pi-flip) }
    & :is(kbd,small,strong,input+span) { color:inherit }
  }
  & :is(.pi-link[aria-current],.pi-primary,.ic-help-back,.ic-themes label:has(:checked),
    .pi-tile.is-chosen,.ic-shop__slot:is(.is-cursor,[aria-pressed=true]),.pi-row:focus-within,
    :is(.ic-rail,.ic-shop__tabs) [role=tab][aria-selected=true])::before {
    content:""; position:absolute; inset:0; z-index:-1; pointer-events:none; opacity:1;
    background:var(--pi-paper) 50% 37%/150% 200%; filter:var(--pi-filter);
    mask:var(--pi-stroke) center/100% 100% no-repeat; border-radius:0;
  }
  /* At large text sizes keep both ends on solid ink, clear of the adjacent keys. */
  & .pi-link[aria-current]:is([data-page=settings],[data-page=words])::before {
    inset-inline:calc(-18% * var(--grow));
    mask-size:calc(100% + 24% * var(--grow)) 100%;
  }
  & :is(.ic-rail,.ic-shop__tabs) {
    display:flex; flex-flow:row nowrap; position:relative; height:76px; isolation:isolate; align-items:center;
    border:0; border-radius:0; padding:0; gap:0; background:none; overflow:visible;
    &::before { content:none }
    & [role=tab] {
      display:grid; place-items:center; width:auto; height:100%; min-height:0; flex:none;
      padding:0 1.06em; white-space:nowrap; font:600 1em/1.25 Lexend; color:var(--pi-sub);
    }
    & [role=tab][aria-selected=true] {
      color:var(--pi-flip); outline:none; font-weight:600;
      &:hover:enabled { color:var(--pi-flip) }
      &::before { mask-size:112% 100% }
    }
  }
  & :is(.pi-detail,.ic-preview,.ic-menu)::before {
    content:""; position:absolute; inset:-60px -104px; z-index:-1; pointer-events:none;
    background:var(--pi-dark); mask:var(--pi-shade) center/122% 120% no-repeat;
  }
  & .pi-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:18px }
  & .pi-tile[data-tier] { display:grid; place-items:center; background:var(--pi-well); height:142px }
  & .pi-tile.is-chosen { background:none; scale:1.035; &::before { inset:-4px -7px; mask-size:155% 107%; rotate:-2deg } }
  & .pi-primary[data-tier] { display:flex; justify-content:center; align-items:center; min-width:9em; min-height:72px; gap:.5em; font-weight:600 }
}
html[data-word-contrast=high] #ic-overlay .pi-sheet[data-paper] {
  --pi-locked:var(--pi-sub); --pi-sub:var(--pi-ink); --pi-dark:var(--pi-wash); --pi-well:var(--pi-dark);
  --pi-filter:grayscale(1) brightness(1.5);
  &[data-ink=dark] { --pi-filter:invert(1) brightness(.5) }
}

#ic-overlay .kit-qs__dialog.pi-sheet[data-paper=settings] {
  /* The settings panel zooms with the scene. Keep the floor in screen pixels. */
  --pi-min-note:calc(14px / var(--pi-zoom));
  --pi-small:max(var(--pi-min-note), 18px * var(--pi-scale));
  /* The mirrored frame includes the floor and the contact shadows. */
  & > .pi-npc[data-id=M10] {
    z-index:-1; right:1.5%; bottom:0; height:min(64vh,36vw); transform:scaleX(-1);
  }
  & .kit-qs__backdrop { background:none; backdrop-filter:none; animation:none; &::before { content:none } }
  & .kit-qs__panel {
    zoom:var(--pi-zoom); position:absolute; inset:155px 6.6% 0; z-index:1; padding:0;
    width:auto; height:auto; max-height:none; overflow:visible; pointer-events:none; border:0;
    color:var(--pi-ink); font:inherit; background:none; box-shadow:none; border-radius:0; animation:none;
    grid-template-rows:100px minmax(0,1fr); gap:20px; --window-line:var(--pi-gold);
  }
  & .ic-settings {
    container-type:inline-size;
    grid-template-columns:minmax(0,1.8fr) minmax(0,1fr); column-gap:6%;
    grid-template-rows:auto minmax(0,1fr) auto 96px; row-gap:10px;
    max-width:1730px;
  }
  & :is(.ic-rail,.ic-content,.ic-preview,.kit-qs__close,.kit-qs__head) { pointer-events:auto }
  & .ic-rail {
    grid-column:1/-1; width:fit-content; max-width:60%; z-index:2;
    height:auto; flex-wrap:wrap; font-size:max(var(--pi-min-note),var(--pi-copy));
    & [role=tab] { height:76px }
    /* Keep both rows clear of the preview on the right at large text sizes. */
    @container (width < 65em) {
      display:grid; grid-template-columns:repeat(3,max-content); justify-items:start;
    }
  }
  & .ic-content { overflow-x:hidden; padding:12px 20px 24px; margin-left:-20px; scroll-padding-block:26px; scrollbar-color:var(--pi-edge) transparent }
  & .ic-content h3 { font-size:var(--pi-small); padding:8px 35px; text-transform:uppercase; letter-spacing:.16em; color:var(--pi-type) }
  & .ic-content h3:not(:first-child) { margin-top:15px }
  & .pi-row {
    min-height:calc(70px + 16px * var(--grow)); padding:12px 22% 12px 8%; gap:.4em;
    justify-content:space-between; border-bottom:1px solid var(--pi-edge); font-size:1.06em;
    & strong, & kbd { font-weight:600; color:var(--pi-gold) }
    & small { flex-basis:100%; margin-left:4%; font-size:var(--pi-small); color:var(--pi-sub) }
    & strong::before { content:"‹"; margin-right:.85em }
    & strong::after { content:"›"; margin-left:.85em }
    &[data-setting=pace] strong::before, &[data-setting=pace] strong::after { content:none }
    &[aria-pressed=true] { font-weight:600; color:var(--pi-gold) }
    &:focus-within::before {
      inset:-8% -1.2%;
      mask:url("/assets/immortality-cultivation/ui/scenes/brush.webp") center/100% 100% no-repeat;
    }
    &:focus-within {
      color:var(--pi-flip); --window-line:var(--pi-flip); --ranh:var(--pi-track);
      & :is(kbd,small,strong,input+span) { color:var(--pi-flip) } }
    &.cg-range:focus-within input[type=range] {
      background:linear-gradient(90deg,var(--pi-flip) var(--fill),var(--pi-track) var(--fill)) center / 100% 4px no-repeat;
    }
    &.cg-range:focus-within input::-webkit-slider-thumb { background:var(--pi-flip) }
    &.cg-toggle:focus-within .ic-switch { background:var(--pi-flip); &::before { background:var(--pi-ink) } }
    &[data-target=true] { outline:2px dashed var(--pi-gold) }
  }
  & .ic-themes { grid-template-columns:repeat(3,minmax(0,1fr)); gap:6px }
  & .ic-themes label { display:flex; align-items:center; justify-content:center; gap:.6em; padding:10px 5%; min-height:58px; font-size:.9em }
  & .ic-themes label:has(:checked)::before { mask-size:120% 119% }
  & .ic-themes label:focus-within { outline:2px solid var(--pi-gold) }
  & .ic-theme-preview { width:1em; height:1em; border-radius:0; flex:none }
  & .ic-theme-box > div + div { color:var(--pi-sub); font-size:var(--pi-small); text-align:center }
  & .ic-preview {
    position:absolute; top:-140px; right:-4%; width:42%; max-height:238px; overflow:auto;
    isolation:isolate; padding:12px 24px; box-sizing:border-box; border:0; color:var(--pi-sub); line-height:1.25;
    font-size:max(var(--pi-min-note), var(--pi-copy));
    &::before { inset:0; mask-size:155% 140% }
    & h3 { font:700 1.45em/1.08 PaperTitle,serif; color:var(--pi-ink); margin:0 0 .22em; animation:pi-settle .16s ease-out }
    &:has(.ic-word-stage) {
      display:grid; grid-template-columns:minmax(0,1fr) 205px; gap:0 12px; align-content:center;
      & .ic-word-stage { grid-area:1/2/3/3; align-self:center; margin:0; min-height:0; height:154px }
    }
    &:has(.ic-ranks) {
      line-height:1.2; padding-block:7px;
      & h3 { margin-bottom:3px }
      & .ic-ranks-title { float:left; color:var(--pi-gold); font-size:var(--pi-small); margin:.25em 1em 0 0 }
      & .ic-ranks { margin-top:4px }
      & .ic-rank { width:38px }
    }
  }
  & .ic-menu__hint { grid-column:1; text-align:left; min-height:0; color:var(--pi-gold) }
  & .ic-legend { text-align:left; align-self:center; grid-column:1; padding:0 190px 0 56px; grid-row:4 }
  & .kit-qs__close[data-tier] {
    position:absolute; top:auto; bottom:19px; right:40%; font-size:var(--pi-small);
    min-width:6em; height:58px; color:var(--pi-ink);
  }
}

#ic-overlay .ic-menu-veil.pi-sheet[data-paper=pause] {
  --pi-figure:url("/assets/immortality-cultivation/ui/paper-ink/muc-dam-nam.webp");

  --pi-grade:saturate(.74) brightness(.92) hue-rotate(24deg);
  & .ic-menu {
    position:absolute; inset:55% auto auto 27%; zoom:var(--pi-zoom); translate:-50% -50%; isolation:isolate;
    width:calc(665px + 300px * var(--grow)); padding:68px 88px 74px;
    color:var(--pi-ink); text-align:center; font:inherit; animation:none;
    &::before { inset:-30px; mask-size:116% 117%; backdrop-filter:blur(10px); background:var(--pi-well) }
  }
  & .pi-corners { z-index:-1 }
  & [data-corner] { aspect-ratio:1.5; width:200px; opacity:.7 }
  & .cg-caption { color:var(--pi-gold); font-size:var(--pi-small); text-transform:uppercase; letter-spacing:.18em }
  & .ic-menu__title { text-align:center; margin:5px auto 24px }
  & .ic-menu__list { position:static; display:grid; grid-auto-rows:78px; gap:6px; width:100% }
  & .ic-menu__list:not(.ic-help) { width:max-content; margin-inline:auto; gap:9px }
  & .ic-menu__item[data-tier] {
    width:100%; min-width:0; justify-content:start; font:500 1.18em/1.25 Lexend; padding:0 1.4em; text-align:left;
    &::before { content:none }
    &:focus { color:var(--pi-flip); outline:none }
    &:focus span { position:relative }
    &:focus span::before {
      content:""; position:absolute; inset:calc(50% - 38px) -1.4em; z-index:-1; pointer-events:none;
      background:var(--pi-paper) center/150% 200%; filter:var(--pi-filter);
      mask:var(--pi-stroke) center/100% 100% no-repeat;
    }
  }
  & .ic-menu :is(.ic-menu__hint,.ic-legend) { position:static; background:none; border-radius:0; margin:14px auto 0; text-align:center; max-width:none }
  & .ic-menu .ic-menu__hint { color:var(--pi-gold); min-height:3em; display:grid; align-items:center; text-wrap:balance }
  & .ic-menu:has(.ic-help) {
    width:970px; left:32%;
    &::before {
      background:var(--pi-dark);
      mask:var(--pi-shade) center/147% 128% no-repeat,
        radial-gradient(ellipse 64% 55%,black 75%,transparent);
    }
  }
  & .ic-menu .ic-help { height:400px; grid-auto-rows:auto; text-align:left; gap:12px 32px; font-size:.92em }
  & .ic-help-back[data-tier] { position:relative; inset:auto; margin:10px auto 0; justify-content:center; width:9em; height:65px }
}
html body :is(#ic-overlay,body) .pi-sheet[data-paper],
html body > dialog.ic-progress.pi-sheet[data-paper] {
  &[data-paper=skills] > .pi-stage::after {
    background:linear-gradient(90deg,var(--pi-well) 10%,transparent 50%,color-mix(in srgb,var(--pi-wash) 60%,transparent) 79%);
  }
}
`;
