import { LAKESIDE_CSS } from "./lakeside";

// Page composition in the same 1080-unit space as the Shop and Quick Settings.
export const PAPER_PAGES_CSS = `
#ic-overlay .ic-loadout.pi-sheet[data-paper] {
  --th-text:var(--pi-ink); --th-text-title:var(--pi-ink); --th-accent:var(--pi-type);
  position:absolute; inset:0; width:auto; height:auto; max-height:none; translate:none;
  display:grid; grid-template-columns:minmax(0,1fr); grid-template-rows:auto minmax(0,1fr) auto auto;
  gap:1vh; padding:14vh 12vw 4vh 6.6vw; border:0; box-shadow:none;
  & > :is(.ic-loadout__head,.ic-loadout__body,.ic-loadout__slots,.ic-loadout__warning) { zoom:var(--pi-zoom) }
  & .ic-loadout__head { gap:40px; min-height:94px }
  & .ic-loadout__title { font:700 74px/1 PaperTitle; background:none; border:none; padding:0; animation:pi-breathe 4.8s infinite }
  & .ic-loadout__hint { font-size:var(--pi-small); color:var(--pi-sub); text-align:left; text-wrap:balance }
  & .ic-loadout__done { padding:12px 24px; font-weight:600; color:var(--pi-ink); & kbd { color:inherit } }
  & .ic-loadout__skill[data-tier]:not(.is-chosen) { background:var(--pi-haze) }
  & .ic-loadout__slot[aria-pressed=true]:hover { color:var(--pi-flip) }
  & .ic-loadout__filter[aria-pressed=true]:hover { color:var(--pi-flip) }
  & .ic-loadout__slot .ic-loadout__art { width:68px; height:68px }
  & .ic-loadout__body { grid-row:2; grid-template-columns:minmax(0,54fr) minmax(0,40fr); gap:6% }
  & .ic-loadout__filters { flex:none; flex-wrap:wrap; gap:4px; padding:0; font-size:var(--pi-small); overflow:auto; scrollbar-width:thin }
  & .ic-loadout__filter[data-tier] { min-height:56px; padding:0 .52em; flex:none; font-weight:600 }
  & .ic-loadout__total { color:var(--pi-type) }
  & .ic-loadout__grid { scrollbar-color:var(--pi-edge) transparent; gap:8px; padding:4px; scroll-snap-type:y proximity; --gutter:4px }
  & .ic-loadout__book { min-width:0 }
  & .ic-loadout__group {
    grid-template-columns:repeat(var(--loadout-cols),minmax(0,1fr)); grid-auto-rows:94px; gap:8px 15px;
    & h3 { position:absolute; clip-path:inset(100%); height:1px; width:1px; overflow:hidden }
  }
  & .ic-loadout__skill[data-tier] {
    justify-content:center; padding:0; gap:0; scroll-margin:4px;
    & > img { width:78px; height:78px; object-fit:contain; filter:drop-shadow(0 2px 5px var(--pi-dark)) }
    & .ic-loadout__copy strong { display:none }
    & .ic-loadout__copy { position:absolute; inset:0; pointer-events:none }
    & .ic-loadout__where { position:absolute; bottom:2px; right:0; font:700 0 Lexend; color:var(--pi-gold); text-shadow:0 1px 4px var(--pi-wash) }
    & .ic-loadout__new { position:absolute; top:0; left:0 }
    &::after { content:none }
    &[data-slot] .ic-loadout__where { font-size:15px; bottom:2px; right:0; padding:1px 4px }
    &[data-slot] .ic-loadout__where { background:none; isolation:isolate }
    &[data-slot] .ic-loadout__where::before { content:""; position:absolute; inset:-6% -12%; z-index:-1; background:var(--pi-wash); mask:var(--pi-stroke) center/135% 125% no-repeat }
  }
  & .ic-loadout__new { font:700 15px Lexend; background:var(--pi-type); color:var(--pi-flip) }
  & .ic-loadout__details {
    align-items:stretch; justify-content:safe center; text-align:left; padding:10px 28px;
    background:none; border:0; overflow:auto; scrollbar-width:thin; gap:14px; position:relative; isolation:isolate;
    & .ic-loadout__media { height:218px; flex:0 1 218px; width:100%; align-self:center }
    & :is(img.ic-loadout__still,video) { mask:var(--pi-shade) center/112% 110% no-repeat }
    & .ic-loadout__summary { gap:22px }
    & .ic-loadout__summary img { width:88px; height:88px }
    & .ic-loadout__role { color:var(--pi-type); font:600 var(--pi-small) Lexend; text-transform:uppercase; letter-spacing:.13em }
    & h3 { font:700 48px/1.04 PaperTitle; animation:pi-settle .24s ease-out }
    & > strong { font:600 1em Lexend; color:var(--pi-gold) }
    & > p { margin:0; padding-top:.65em; border-top:1px solid var(--pi-edge) }
    & .ic-loadout__action { font-weight:500; font-size:var(--pi-small) }
  }
  & .ic-loadout__slots {
    display:flex; gap:12px; border-top:1px solid var(--pi-edge); padding-top:10px;
    font-size:var(--pi-small); order:3;
  }
  & :is(.ic-loadout__slot[data-tier],.pi-fixed) {
    display:grid; grid-template-columns:78px minmax(0,1fr); align-items:center; justify-content:center; min-width:0;
    flex:1; gap:0; text-align:left; padding:14px 12px; white-space:normal;
    & strong { font:700 26px/1.02 PaperTitle; color:inherit }
    & small { font-size:.86em }
    & .ic-loadout__line { font-weight:600 }
  }
  & .pi-fixed { order:-1; color:var(--pi-sub); grid-template-rows:auto auto; align-content:center }
  & .pi-fixed img { grid-row:1/3; width:68px }
  & .ic-loadout__warning { order:4; font-size:var(--pi-small); color:var(--pi-warn) }
  & :is(.ic-loadout__slot,.ic-loadout__filter)[aria-pressed=true], & .ic-loadout__skill.is-chosen {
    color:var(--pi-flip);
    & .ic-loadout__line { color:inherit }
    &::before { content:""; position:absolute; inset:0; z-index:-1; background:var(--pi-paper) center/150% 200%; mask:var(--pi-stroke) center/140% 110% no-repeat }
  }
}
#ic-overlay .ic-pace.pi-sheet[data-paper] {
  font:500 max(16px, var(--pi-copy))/1.25 Lexend;
  width:100vw; height:100dvh; max-height:none; padding:6vh 8vw; border:0; border-radius:0; box-shadow:none;
  grid-template-columns:min(56vw,calc(700px + 320px * var(--grow))); align-content:center;
  grid-template-rows:auto auto minmax(0,max-content) auto auto;
  & .ic-pace__title { border:0; font:700 1.95em/1.1 PaperTitle; animation:pi-breathe 4.8s ease-in-out infinite }
  & .ic-pace__list { grid-template-columns:minmax(0,1fr); padding-inline:0; scrollbar-color:var(--pi-edge) transparent }
  & .ic-pace__row[data-tier] {
    display:grid; width:100%; padding:.4em 10%; text-align:left; white-space:normal;
    & .ic-pace__key { color:var(--pi-gold) }
    & .ic-pace__hint { color:var(--pi-sub) }
    &[aria-current] {
      color:var(--pi-flip); outline:none;
      & > * { color:inherit }
      &::before { content:""; position:absolute; inset:0; z-index:-1; background:var(--pi-ink);
        mask:var(--pi-stroke) center/113% 114% no-repeat }
    }
  }
  & .ic-pace__back[data-tier] { padding:.4em 1em; font-weight:600; color:var(--pi-gold) }
}
#ic-overlay .ic-slot4-choice.pi-sheet[data-paper] {
  border-radius:0; box-shadow:none; padding:6vh 3vw 3vh; font-size:calc(1.7vh * var(--pi-scale)); border:0;
  & legend { padding:0; background:none; border:0; font:700 3.6vh PaperTitle; color:inherit }
  & button[data-tier] { padding:.6em 1em }
  & button[aria-pressed=true] { color:var(--pi-gold); font-weight:600 }
  & button strong { font:700 1.35em PaperTitle }
  & button small { color:var(--pi-sub) }
  & img { border:none }
  & [data-corner] { width:18% }
}
#ic-overlay .pi-sheet[data-paper] .ic-loadout__details::before {
  content:""; position:absolute; inset:-5%; z-index:-1; background:var(--pi-dark);
  mask:var(--pi-shade) center/120% 126% no-repeat;
}
body dialog.ic-progress.pi-sheet[data-paper] {
  --ink:var(--pi-ink); --detail:var(--pi-sub); --blue:var(--pi-type); --prize:var(--pi-gold);
  --jade:var(--pi-type); --stroke:var(--pi-ink); --serif:PaperTitle,serif; --sans:Lexend,sans-serif;
  --wash:.55; --night:linear-gradient(transparent,transparent);
  font-size:calc(1.97 * var(--u) * var(--pi-scale));
  & .pb-frame { top:12%; height:86%; translate:0; right:50%; transform:translateX(50%) }
  & .pb-paint { mask-image:linear-gradient(90deg,transparent 0%,black 15%),linear-gradient(transparent,black 12% 84%,transparent); mask-composite:intersect }
  & .pb-frame::before, & .pb-frame::after { content:none }
  & .pb-paint { opacity:.32; filter:sepia(.52) saturate(.65); mix-blend-mode:multiply }
  & .pb-light { filter:sepia(.44); mix-blend-mode:multiply }
  & .pb-here { color:var(--pi-flip) }
  & .pb-action { white-space:nowrap }
  & .ic-book__title::after { content:none }
  & .pb-line { left:8% }
  & .pb-title { animation:pi-breathe 4.8s ease-in-out infinite }
  & .pb-goal { width:47%; grid-template-columns:1fr auto 4em; font-size:calc((3.1 + var(--grow)) * var(--u)) }
  & .pb-number { font-family:Lexend; font-size:.82em; color:var(--pi-gold) }
  & .pb-cultivation b { font-size:1.6em }
  & .pb-group { font-size:calc((2.5 + var(--grow)) * var(--u)) }
  & .pb-description { font-size:max(14px, 1.8 * var(--u) * var(--pi-scale)); line-height:1.16 }
  & .pb-icon { max-height:100% }
  & .pb-track { color:var(--pi-edge) }
  & .pb-action kbd { border:0; background:none }
  & button { text-decoration:none; font-family:Lexend }
  & .pb-action { left:73%; top:93%!important; font:600 calc(2.3 * var(--u) * var(--pi-scale)) Lexend; padding:.6em 2em;
    color:var(--pi-flip); width:auto; height:auto; text-shadow:none; isolation:isolate }
  & .pb-action::before { content:""; position:absolute; inset:0; z-index:-1; background:var(--pi-ink); mask:var(--pi-stroke) center/115% 105% no-repeat }
  & .pb-action kbd { color:inherit!important; box-shadow:none }
  & button:is(:hover,:focus-visible) { text-decoration:none; scale:1.04 }
  &:is([data-page=rewards],[data-page=words],[data-page=goals]) {
    & .pb-action { left:43% }
    & .pb-more { left:8% }
    &::before { opacity:.26!important }
  }
  &[data-page=rewards] .pb-action { left:24% }
  & .pb-list { left:8% }
  & .pb-more { top:91%!important }
  & .pi-words { position:absolute; inset:16% 34% 11% 8%; overflow:auto; scrollbar-width:thin; padding:1em; }
  & .ic-book { font:inherit; color:inherit; gap:.7em }
  & .ic-book__title { color:var(--pi-type); font:700 1.65em PaperTitle; text-transform:none; letter-spacing:0 }
  & .ic-book__list { grid-template-columns:repeat(auto-fill,minmax(10em,1fr)) }
  & .ic-book__word[data-tier] { padding:.4em; text-align:left; align-items:start; font:inherit; white-space:normal; gap:.2em }
  & .ic-book__en { color:var(--pi-gold); font:700 1.4em PaperTitle }
  & :is(.ic-book__vi,.ic-book__ipa,.ic-book__empty) { color:inherit; font-size:max(14px, 1em) }
  & .ic-book__word:is(:hover,:focus-visible) { color:var(--pi-type); background:var(--pi-well) }
}
@keyframes study-drift {
  0% { opacity:0; transform:translate(0,0) }
  28%,62% { opacity:.55 }
  100% { opacity:0; transform:translate(7vw,9vh) }
}
:is(#ic-overlay,body) dialog.ic-progress.pi-sheet[data-paper=words] {
  --pi-ground:var(--pi-wash);
  &::before, & > .pi-stage::after { content:none }
  & .pi-corners { display:none }
  & > .pi-stage, & .pb-frame {
    inset:50% auto auto 50%; translate:-50% -50%; transform:none;
    width:calc(177.77778 * var(--u)); height:calc(100 * var(--u));
  }
  & > .pi-stage > img { display:block; width:100%; height:100% }
  & > .pi-stage > .study-fibre {
    position:absolute; height:auto; opacity:0; animation:study-drift linear infinite;
  }
  & > .pi-stage > canvas {
    position:absolute; left:47.916667%; top:1.851852%; height:96.296296%; width:47.1875%;
    max-width:none; max-height:none; object-fit:fill;
  }
  & .pi-nav { left:calc(50% - 382px - 86px * var(--grow)); top:calc(50% - 508px); font-weight:500 }
  & .pi-link:not(.ic-key-hint) { width:calc(188px + 26px * var(--grow)) }
  & .pi-link[data-page=words] { width:calc(216px + 116px * var(--grow)); white-space:nowrap }
  & .pi-link[data-page=words][aria-current]::before { inset-inline:0; mask-size:116% 126% }
  & .pi-link.ic-key-hint { width:60px; color:var(--pi-ink); font-weight:700; background:radial-gradient(ellipse,var(--pi-wash) 0%,transparent 70%) }
  & .pb-title { left:5.73%; top:17.45%!important; translate:0; transform:translateY(-50%); font-size:calc((6.9 + 3 * var(--grow)) * var(--u)) }
  & .pb-action { left:5.73%; top:93.2%!important }
  & .pi-words {
    inset:calc(22.6% + 4% * var(--grow)) auto 12% 5.73%;
    width:32.29%; padding:0; overflow:auto; overscroll-behavior:contain;
    scroll-padding-block:1em; scrollbar-color:var(--pi-gold) transparent;
  }
  & .ic-book { gap:.38em; padding:0 .55em .4em 0; font-size:calc(1.95 * var(--u) * var(--pi-scale)) }
  & .ic-book__title { font:700 1.6em/1.17 PaperTitle,serif; padding:0; margin:0 }
  & .ic-book__title[data-kind=mistyped] { color:var(--pi-warn) }
  & .ic-book__title[data-kind=due] { color:var(--pi-gold) }
  & .ic-book__list {
    grid-template-columns:repeat(auto-fit,minmax(min(100%,12em),1fr));
    padding:0; gap:.15em 1.1em; margin-bottom:.49em;
  }
  & .ic-book__word[data-tier] {
    padding:.21em .22em; color:var(--pi-ink); font:inherit; min-height:2.5em;
    align-items:stretch; line-height:1.23; gap:.05em; transition:translate .16s ease;
    &:is(:hover,:focus-visible) { scale:none; translate:.15em 0; background:none }
    &:is(:hover,:focus-visible) .ic-book__en { color:var(--pi-type); text-decoration:underline; text-underline-offset:.14em }
    &:disabled { opacity:1 }
  }
  & .ic-book__copy { gap:0 .3em }
  & .ic-book__listen { display:none }
  & .ic-book__copy:has(> .ic-book__listen)::before {
    content:""; width:1.12em; height:1.12em; flex:none;
    mask:url("${import.meta.env?.BASE_URL ?? "/"}assets/immortality-cultivation/ui/settings-icons/crystal/hud-sound.webp") center/contain no-repeat;
    background:var(--pi-type); transition:background-color .14s ease;
  }
  & .ic-book__word:is(:hover,:focus-visible) .ic-book__copy::before {
    background-color:var(--study-bronze);
  }
  & .ic-book__en { font:700 1.44em/1.08 PaperTitle,serif; color:var(--pi-ink) }
  & :is(.ic-book__vi,.ic-book__ipa,.ic-book__empty) { font-size:1em; color:var(--pi-sub) }
  & .ic-book__ipa { font-size:.92em }
}
html[data-motion=reduce] .ic-progress * { animation:none!important; transition:none!important }

/* Keep the portrait, count-up and scrollable ledger in the xu71 composition. */
html.ic-cloud-glass #ic-overlay .ic-results.ic-panel.pi-sheet[data-paper][data-scene] {
  --pi-figure:url("/assets/immortality-cultivation/ui/paper-ink/muc-dam-nam.webp");
  &[data-scene=win] {
    --left:5vw; --column:40vw;
    & > .pi-stage { background:var(--pi-wash) }
    & > .pi-stage > img { width:100%; height:100%; object-fit:cover }
    & > .pi-stage::after, & .pi-corners, & > .ic-painting, &::before { display:none }
    & .pi-nav {
      left:96px; translate:none;
      & .pi-link:not(.ic-key-hint) { width:calc(184px + 66px * var(--grow)) }
    }
    &:has(.ic-details[aria-expanded=true]) .ic-results__stars { visibility:hidden }
    & :is(.ic-results__title,.ic-summary,.ic-results__body,.ic-results__hint,.pi-link:not([aria-current])),
    & button.cg-control:not(:focus):not(.cg-primary), &:has(button.cg-control:focus) button.cg-primary:not(:focus) {
      text-shadow:var(--court-shadow);
    }
    & .ic-results__stars { filter:drop-shadow(0 0 4px var(--pi-wash)) }
  }
  --pi-grade:sepia(.16) saturate(.87); --column:min(44vw,78vh);
  --page-ink:var(--pi-ink); --page-label:var(--pi-sub); --page-score:var(--pi-gold);
  --page-up:var(--pi-type); --page-learn:var(--pi-type); --page-danger:var(--pi-warn);
  --page-warning:var(--pi-warn); --page-legendary:var(--pi-gold); --serif:PaperTitle,serif;
  --copy:calc(2vh * var(--pi-scale)); --row:max(42px,5.6vh);
  background:var(--pi-ground);
  color:var(--pi-ink); font:500 var(--copy)/1.35 Lexend;
  &::before { background:linear-gradient(var(--pi-wash),transparent 22% 78%,var(--pi-wash)); mask:none }
  & .ic-painting { animation:painting-in 320ms ease-out }
  & .ic-results__title { font:700 7.6vh/1 PaperTitle; top:23vh; animation:pi-breathe 4.8s infinite }
  & .ic-results__stars { top:12vh; color:var(--pi-sub) }
  & .ic-summary__stat b { font-family:Lexend }
  & .ic-results__foot { gap:1.2vh .6vw }
  & button.cg-control {
    display:flex; justify-content:center; min-width:10em; padding:0 1.4em; gap:.35em;
    font:500 var(--copy) Lexend; background:none; border:0; color:var(--pi-ink);
    border-radius:0; box-shadow:none; text-shadow:none; outline:none; isolation:isolate;
    &:is(:hover,:focus-visible,:active) { box-shadow:none; color:var(--pi-gold) }
    & kbd { font:700 .9em Lexend; color:var(--pi-gold); background:none; box-shadow:none; border:0; padding:0 }
    &:focus-visible::after { content:none }
  }
  &:not([data-scene=lose],[data-scene=pause]) button.cg-control:focus, &:not([data-scene=lose],[data-scene=pause]):not(:has(button.cg-control:focus)) button.cg-primary {
    color:var(--pi-flip); font-weight:600;
    &::before {
      content:""; position:absolute; inset:-5% -4%; background:var(--pi-paper) center/160% 220%;
      mask:var(--pi-stroke) center/112% 110% no-repeat; filter:var(--pi-filter); z-index:-1; opacity:1;
    }
    & kbd { color:inherit }
  }
  &:not([data-scene=lose],[data-scene=pause])[data-waiting-for-ink] :is(.pi-link[aria-current],button.cg-control:is(:focus,.cg-primary)) {
    color:var(--pi-gold);
    &::before { content:none }
    & kbd { color:inherit }
  }
  & .ic-details { position:absolute; left:var(--left); top:55vh }
  & .ic-book__word[data-tier] { font:inherit; color:inherit; background:none; box-shadow:none; padding:.2em; text-align:left }
  & .ic-book__word:is(:hover,:focus-visible) { color:var(--pi-type); background:var(--pi-well) }
  & .ic-book__en { font-family:PaperTitle; font-size:1.3em }
  &:has(.ic-details[aria-expanded=true]) {
    & .ic-results__title { top:16%; font-size:6vh }
    & .ic-results__body { top:21vh; height:calc(67vh - 4 * var(--stride)); overflow:auto }
    & .ic-details { top:calc(89vh - 4 * var(--stride)) }
  }
}

/* Keep the ledger and its navigation inside x=110..860 on the 1920 painting. */
@keyframes reeds-corners { from { opacity:0 } }
@keyframes reeds-breath { 50% { transform:scale(1.018); filter:brightness(1.06) } }
html.ic-cloud-glass #ic-overlay .ic-results.ic-panel.pi-sheet[data-paper][data-scene=lose] {
  --left:5.72917vw; --column:39.0625vw;
  --copy:calc(min(2.05vh,1.155vw) * var(--pi-scale));
  --row:max(42px,5.95vh);
  display:grid; grid-template-columns:minmax(0,1fr);
  grid-template-rows:11vh auto minmax(0,1fr) auto auto; gap:2.35vh;
  padding:2.6vh calc(100% - var(--left) - var(--column)) 7.8vh var(--left);
  align-content:stretch; justify-items:stretch;
  background:var(--pi-wash); color:var(--pi-ink);
  &::before, & > .ic-painting { display:none }
  & > .pi-stage { background:var(--pi-wash) }
  & > .pi-stage > img { display:block; width:100%; height:100%; object-fit:cover }
  & > .pi-stage::after {
    background:var(--pi-reeds-shade);
  }
  /* Keep the text scrim off the black frame until the field comes in. */
  &:not([data-still-loss=true]) > .pi-stage:empty { background:var(--pi-reeds-start) }
  &:not([data-still-loss=true]) > .pi-stage:empty::after { content:none }
  & > .pi-stage:has(> canvas)::after { animation:reeds-corners .45s .85s backwards }
  & .pi-corners { opacity:.25 }
  &:not([data-still-loss=true]):not(:has(.pi-stage > *)) .pi-corners { opacity:0 }
  & .pi-crest::after { display:none }
  &:not([data-still-loss=true]):has(.pi-stage canvas) .pi-corners { animation:reeds-corners .5s 1.5s backwards }
  & .pi-nav {
    grid-row:1; position:relative; inset:auto; translate:none; zoom:1;
    height:6vh; align-self:center; justify-content:space-between;
    font:500 calc(1.94vh * var(--pi-scale))/1 Lexend;
  }
  & .pi-link {
    min-width:0; flex:auto; width:auto; height:100%; padding-inline:.5em;
    white-space:nowrap; letter-spacing:0; color:var(--pi-sub);
    &.ic-key-hint { width:auto; flex:none; font-size:.88em; color:var(--pi-gold) }
    &[aria-current] { color:var(--pi-ink); font-weight:700 }
    &[aria-current]::before { content:none }
    &:hover:enabled { color:var(--pi-gold) }
  }
  & .ic-results__head {
    grid-row:2; display:flex; align-items:center; gap:1.2vw; justify-content:space-between;
    min-width:0; margin-top:3vh;
  }
  & .ic-results__title {
    position:static; translate:none; white-space:normal; text-wrap:balance;
    color:var(--pi-ink); letter-spacing:-.025em;
    font:700 min(8.65vh,calc(7.95vh * var(--pi-scale)))/1.08 PaperTitle;
    &[data-long=true] { font-size:calc(3.14vh * var(--pi-scale)) }
  }
  & :is(.ic-summary,.ic-results__body) {
    grid-row:3; position:static; width:auto; min-width:0; height:auto; min-height:0;
    max-height:none; padding:.45vh .5vw .65vh 0; overflow:auto;
    scrollbar-color:var(--pi-sub) transparent; align-content:start;
    --row-size:var(--copy); overscroll-behavior:contain;
  }
  & .ic-summary { gap:3.35vh }
  & .ic-summary__stat { min-width:0; align-self:start; gap:.9vh }
  & .ic-summary__stat b {
    font:600 calc(4.65vh * var(--pi-scale))/1.15 Lexend; letter-spacing:-.035em;
    font-variant-numeric:tabular-nums lining-nums; color:var(--pi-gold);
    transform-origin:left center; width:fit-content;
  }
  & .ic-summary__stat span { font-size:.97em }
  & .ic-summary__stat b[data-wide] { font-size:calc(3.3vh * var(--pi-scale)) }
  & .ic-summary__stat:nth-child(2) b { animation-delay:-.55s }
  & .ic-summary__stat:nth-child(3) b { animation-delay:-1.1s }
  & .ic-summary__words { gap:.84vh }
  & .ic-summary__words span { color:var(--pi-ink); font:600 1.36em/1.2 PaperTitle }
  & .ic-results__cols { grid-template-columns:repeat(auto-fit,minmax(min(100%,14em),1fr)) }
  & .ic-results__line b { color:var(--pi-gold) }
  & .ic-book, & .ic-book__word { color:var(--pi-ink); font:inherit; min-width:0 }
  & .ic-book__copy { max-width:100% }
  & .ic-book__vi, & .ic-book__ipa { color:var(--pi-sub) }
  & .ic-results__hint {
    position:static; grid-row:4; width:auto; color:var(--pi-sub); padding:0;
  }
  & .ic-results__foot {
    position:static; grid-row:5; width:auto; grid-template-columns:repeat(2,minmax(0,1fr));
    gap:1.3vh 1.35vw; grid-auto-rows:var(--row);
  }
  & button.cg-control {
    position:relative; inset:auto; width:100%; height:var(--row); min-width:0; padding:0 .3em;
    font-size:var(--copy); color:var(--pi-ink); gap:.52em; white-space:nowrap;
    & kbd { color:var(--pi-gold); font-size:.84em }
    &:hover:enabled { color:var(--pi-gold) }
    &:active:enabled { scale:.97 }
    &:focus { color:var(--pi-gold); font-weight:700; text-shadow:0 0 .65em var(--lamp) }
    &:focus::before { content:none }
    &:focus kbd { color:var(--pi-gold) }
    &.ic-details { flex:none; width:7em; font-size:.96em }
    &.cg-primary {
      &, &:focus, &:hover:enabled { color:var(--pi-flip); font-weight:700; text-shadow:none }
      &:focus kbd { color:inherit }
      font-size:min(3.05vh,calc(1.14 * var(--copy)));
      & kbd { color:inherit }
      &::before {
        content:""; position:absolute; inset:-9% -2%; z-index:-1; opacity:1;
        background:linear-gradient(100deg,var(--lamp),var(--pi-gold) 56%,var(--lamp)),var(--pi-paper) center/146% 220%;
        background-blend-mode:multiply; filter:brightness(1.12);
        mask:var(--pi-stroke) center/calc(109% + 42% * var(--grow)) calc(108% + 26% * var(--grow)) no-repeat;
      }
      &:hover:enabled::before { filter:brightness(1.21) }
      &:focus-visible::before { filter:brightness(1.18) }
    }
  }
  &:has(.ic-details[aria-expanded=true]) {
    & .ic-results__head { margin:0 }
    & .ic-results__head button.ic-details { inset:auto }
    & .ic-results__title[data-long=true] { font-size:calc(3.14vh * var(--pi-scale)) }
    & .ic-results__title:not([data-long=true]) { font-size:6vh }
    & .ic-results__body { height:auto; top:auto; gap:1.3vh }
  }
  &:not([data-still-loss=true]) .ic-summary__stat b { animation:reeds-breath 2.4s ease-in-out infinite }
  &[data-still-loss=true] .ic-results__title,
  &:has(> .pi-stage > img) :is(.ic-results__title,.ic-summary__stat b) { animation:none!important }
  @media (aspect-ratio < 3/2) {
    --column:58vw;
    & > .pi-stage::after { background:linear-gradient(90deg,var(--pi-wash),var(--pi-dark) 53%,transparent 81%) }
  }
}

${LAKESIDE_CSS}

/* The Hidden Paths fork uses the paper theme. */
html.ic-cloud-glass #ic-overlay .ic-modes.path-study {
  --ink:var(--key); --font-title:PaperTitle,serif;
  --paper:url("/assets/immortality-cultivation/ui/popup-brush/panel-parchment.webp");
  --brush:url("/assets/immortality-cultivation/ui/scenes/brush-shop.webp");
  --chosen:var(--cg-white); --tint:invert(1) sepia(.3);
  &.path-study h1 { font:700 calc(6.3 * var(--u))/1.08 var(--font-title); animation:pi-breathe 4.8s ease-in-out infinite }
  & .cg-control, & [data-way] {
    background:none!important; box-shadow:none!important; backdrop-filter:none; border:none; border-radius:0;
    outline:none; color:var(--ink); isolation:isolate; text-decoration:none;
    & kbd { font:700 1em Lexend; color:inherit; border:none; background:none; box-shadow:none; padding:0 }
  }
  & .cg-control:enabled:is(:hover,:focus-visible) { color:var(--amber) }
  & .cg-control:enabled:is(.cg-primary,[aria-selected=true],[aria-pressed=true],.is-match),
  & [data-way]:enabled:is(:hover,:focus-visible,.is-match) {
    color:var(--chosen); font-weight:700;
    &::before { content:""; position:absolute; inset:-4% -5%; z-index:-1; pointer-events:none; opacity:1;
      background:var(--paper) center/150% 200%; mask:var(--brush) center/110% 110% no-repeat; filter:var(--tint) }
    & kbd, & strong { color:inherit; background:none }
  }
  &.path-study [data-way] {
    font:500 var(--body)/1.32 Lexend; padding:1em 2.7em; color:var(--ink);
    &::before { inset:-10% -6%; mask-size:108% 115% }
    & strong { font:700 1.65em/1.1 var(--font-title); color:var(--jade) }
    &[data-way=risk] strong, & b { color:var(--ruby) }
    &:disabled { color:var(--muted); opacity:1 }
    &:enabled:is(:focus-visible,:hover,.is-match) strong { color:inherit }
  }
}
html.ic-cloud-glass[data-family=demon] #ic-overlay .ic-modes.path-study {
  --ink:var(--cg-white); --chosen:var(--cg-ink); --tint:sepia(.17);
}
#ic-overlay .ic-wave {
  & .pi-corners { position:absolute; inset:0; pointer-events:none; overflow:hidden; border-radius:inherit }
  & [data-corner] { position:absolute; width:20%; aspect-ratio:1.5; opacity:.62; background:center/contain no-repeat }
  & [data-corner^=t] { top:1% } & [data-corner^=b] { bottom:1% }
  & [data-corner$=l] { left:1% } & [data-corner$=r] { right:1% }
}
#ic-overlay .ic-run-cards__name { font-family:PaperTitle,serif; animation:pi-breathe 4.8s ease-in-out infinite }
#ic-overlay .ic-wave[data-theme-art] {
  border:none; border-radius:0; box-shadow:none; isolation:isolate; background:none;
  &::before { content:""; position:absolute; inset:-8%; z-index:-1; pointer-events:none;
    background:var(--cg-ink); opacity:.97; mask:url("/assets/immortality-cultivation/ui/ornaments/shop-shade.webp") center/140% 168% no-repeat }
  & :is(.ic-wave__title,.ic-wave__boss-name) { font-family:PaperTitle,serif }
  & [data-corner] { opacity:.28; width:15% }
  & .ic-wave__enter.cg-control {
    color:var(--cg-ink); background:none; border:0; border-radius:0; box-shadow:none;
    &::before { content:""; position:absolute; inset:0 -4%; z-index:-1; pointer-events:none;
      background:var(--cg-white); mask:url("/assets/immortality-cultivation/ui/scenes/brush-shop.webp") center/114% 114% no-repeat }
  }
}
#ic-overlay .pi-sheet[data-paper] :is(.ic-menu__hint.is-confirm,.ic-shop__msg.is-confirm) {
  animation:pi-settle 180ms ease-out; color:var(--pi-gold); font-weight:600;
}

#ic-overlay .ic-run-cards {
  & .ic-run-cards__heading { font-family:PaperTitle,serif }
  & .ic-run-cards__seeds { color:var(--cg-white) }
  & .ic-run-cards__commands > span, & .ic-run-cards__key {
    position:relative; isolation:isolate; box-shadow:none; border-radius:0; background:none;
    &::before {
      content:""; position:absolute; inset:-5% -7%; z-index:-1;
      background:var(--cg-contrast-glass); mask:url("/assets/immortality-cultivation/ui/scenes/brush-shop.webp") center/115% 115% no-repeat;
    }
  }
  & .ic-run-cards__key::before { mask-size:145% 120% }
}
html.ic-cloud-glass #ic-overlay .ic-veil:not(.is-soft) {
  background:var(--cg-count);
  & .ic-veil__text {
    background:none; border-radius:0; isolation:isolate;
    &::before { content:""; position:absolute; inset:-10% -12%; z-index:-1;
      background:var(--cg-contrast-glass); mask:url("/assets/immortality-cultivation/ui/scenes/brush-shop.webp") center/110% 112% no-repeat }
  }
}

#ic-overlay:has(.ic-loadout:not([hidden])) { z-index:60 }
#ic-overlay .ic-loadout.pi-sheet[data-paper] {
  border-radius:0;
  & .pi-link[data-tier] { display:grid; place-items:center; text-align:center }
  & .ic-loadout__details { overflow-x:hidden; scrollbar-color:var(--pi-edge) transparent }
  & .ic-loadout__slot[aria-pressed=true] { color:var(--pi-flip) }
  & .ic-loadout__slot[aria-pressed=true]::before { inset:-4% -3%; mask-size:116% 118% }
}
html.ic-cloud-glass #ic-overlay .ic-shop.pi-sheet .ic-shop__page kbd {
  background:none; box-shadow:none; padding:0; color:var(--pi-gold); min-width:0;
}
html.ic-cloud-glass #ic-overlay .ic-shop.pi-sheet .ic-shop__page .ic-shop__buy kbd { color:inherit }
html.ic-cloud-glass #ic-overlay .ic-modes.path-study section button[data-way]:enabled:is(:focus-visible,:hover,.is-match) {
  color:var(--chosen)!important;
  & > * { color:inherit!important }
  &::before { inset:-1% -5%; mask-size:124% 128% }
}
html.ic-cloud-glass #ic-overlay .ic-wave[data-theme-art] .ic-wave__enter.cg-control {
  &::before { opacity:1!important; mask-size:133% 120% }
  opacity:1;
  & kbd { background:none }
  &:disabled {
    color:var(--cg-mist); filter:none; background:none; box-shadow:none;
    &::before { width:auto; height:auto; inset:0 -4%; background:var(--cg-contrast-glass) }
  }
}
`;
