export const LAKESIDE_CSS = `
/* Keep the ledger and its navigation inside x=110..860 on the 1920 painting. */
@keyframes lake-fade { from { opacity:0 } }
@keyframes lake-breath { 50% { transform:scale(1.018); filter:brightness(1.06) } }
html.ic-cloud-glass #ic-overlay .ic-results.ic-panel.pi-sheet[data-paper=results][data-scene=pause][data-ink] {
  --left:5.72917vw; --column:39.0625vw;
  --copy:calc(min(2.05vh,1.155vw) * var(--pi-scale));
  --row:max(42px,5.95vh);
  display:grid; grid-template-columns:minmax(0,1fr);
  grid-template-rows:11vh auto minmax(0,1fr) auto auto; gap:2.35vh;
  padding:2.6vh calc(100% - var(--left) - var(--column)) 7.8vh var(--left);
  align-content:stretch; justify-items:stretch;
  background:var(--pi-wash); color:var(--pi-ink);
  &::before, & > .ic-painting { display:none }
  /* Fade the composited painting after decode. */
  & > .pi-stage { background:var(--pi-wash) }
  & > .pi-stage:empty { opacity:0 }
  &:not([data-still-lake=true]) > .pi-stage:has(> canvas) { animation:lake-fade 1.25s ease-in-out }
  & > .pi-stage > img { display:block; width:100%; height:100%; object-fit:cover }
  & > .pi-stage::after { content:none }
  & :is(.pi-link,.ic-results__head,.ic-summary,.ic-results__body,.ic-results__hint),
  & .ic-book__word, & button.cg-control:not(.cg-primary) { text-shadow:var(--lake-shadow) }
  & .pi-corners { opacity:.25 }
  &:not([data-still-lake=true]):not(:has(.pi-stage > *)) .pi-corners { opacity:0 }
  & .pi-crest::after { display:none }
  &:not([data-still-lake=true]):has(.pi-stage canvas) .pi-corners { animation:lake-fade .5s 1.5s backwards }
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
  & .ic-summary__words { gap:.84vh; overflow-wrap:anywhere }
  & .ic-summary__words span { color:var(--pi-ink); font:600 1.36em/1.2 PaperTitle }
  & .ic-results__cols { grid-template-columns:repeat(auto-fit,minmax(min(100%,14em),1fr)) }
  & .ic-results__line b { color:var(--pi-gold) }
  & .ic-book, & .ic-book__word { color:var(--pi-ink); font:inherit; min-width:0 }
  & .ic-book__copy { min-width:0; max-width:100%; overflow-wrap:anywhere }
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
    &:focus { color:var(--pi-gold); font-weight:700; text-shadow:var(--lake-shadow),0 0 .65em var(--sun) }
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
        background:linear-gradient(100deg,var(--sun),var(--pi-gold) 56%,var(--sun)),var(--pi-paper) center/146% 220%;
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
  &:not([data-still-lake=true]) .ic-summary__stat b { animation:lake-breath 2.4s ease-in-out infinite }
  &[data-still-lake=true] :is(.ic-results__title,.ic-summary__stat b),
  &:has(> .pi-stage > img) :is(.ic-results__title,.ic-summary__stat b) { animation:none!important }
  @media (aspect-ratio < 3/2) {
    --column:58vw;

  }
}

`;
