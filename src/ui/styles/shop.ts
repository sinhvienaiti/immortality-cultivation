// Coordinates follow the approved 1920 × 1080 composition. The painting uses
// the same right anchor and feathered ultrawide extension as pause and results.
export const SHOP_CSS = `
.ic-overlay:has(.ic-shop:not([hidden])) :is(.kit-qs__bar,.ic-shop-handle,.ic-change-skill) { visibility:hidden; }
html[data-theme] body .ic-overlay .ic-shop.ic-panel[data-scene] {
  --painting:var(--scene-shop);
  --ink:var(--page-ink); --sub:var(--shop-sub); --price:var(--shop-price); --short:var(--shop-short); --common:var(--shop-common); --rare:var(--shop-rare); --attack:var(--shop-attack); --guard:var(--shop-guard); --heal:var(--shop-heal); --control:var(--shop-control); --talisman:var(--shop-talisman);
  --serif:Georgia,"Times New Roman",serif;
  --sans:"Be Vietnam Pro",sans-serif;
  --scale:clamp(1,var(--ic-text-scale,1),1.12);
  z-index:51; font:500 18px/1.3 var(--sans); color:var(--ink); text-shadow:none;
  font-variant-numeric:lining-nums tabular-nums;
  &[hidden] { display:none; }
  & > .ic-painting { animation:none; }
  &::before {
    background:var(--shop-mist);
    mask-image:linear-gradient(90deg,black 22%,color-mix(in srgb,black 98%,transparent) 34%,color-mix(in srgb,black 93%,transparent) 42%,color-mix(in srgb,black 82%,transparent) 50%,color-mix(in srgb,black 64%,transparent) 57%,color-mix(in srgb,black 42%,transparent) 64%,color-mix(in srgb,black 21%,transparent) 71%,color-mix(in srgb,black 7%,transparent) 78%,transparent 85%);
    mask-size:100% 100%;
  }
  & .ic-shop__page {
    position:absolute; left:7%; top:0; width:1000px; height:1080px;
    zoom:tan(atan2(min(100vh,56.25vw),1080px));
  }
  & .ic-shop__page button[data-tier] {
    display:flex; align-items:center; justify-content:start; white-space:nowrap; margin:0; padding:0;
    text-align:left; color:inherit; background:none; border:0; border-radius:0; box-shadow:none;
    outline:none; font:inherit; font-variant-numeric:lining-nums tabular-nums;
    &:is(:hover,:focus-visible):enabled { outline:2px solid currentColor; outline-offset:2px; }
  }
  & .ic-shop__head { position:absolute; inset:50px 0 auto; height:84px; display:flex; align-items:center; gap:28px; }
  & .ic-shop__title { padding:0; font:700 72px/1 var(--serif); color:var(--ink); }
  & .ic-shop__title::after { content:none; }
  & .ic-shop__time { margin-top:24px; color:var(--sub); font:italic 24px var(--serif); }
  & :is(.ic-shop__money,.ic-shop__price,.ic-shop__quote) {
    display:flex; align-items:center; gap:.32em; color:var(--price);
    font:700 30px/1.16 var(--serif); font-variant-numeric:lining-nums tabular-nums;
  }
  & .ic-shop__money { position:absolute; left:696px; font-size:42px; }
  & .ic-shop__coin { width:.943em; height:1.058em; background:currentColor; mask:center / contain no-repeat; }
  & .ic-shop__tabs { position:absolute; top:166px; left:0; display:grid; grid-template-columns:452px auto; }
  & .ic-shop__tabs .ic-shop__tab[data-tier] { width:max-content; font:700 21px var(--sans); color:var(--sub); }
  & .ic-shop__goods {
    position:absolute; inset:208px auto auto -16px; display:grid;
    grid-template:repeat(3,186px) / repeat(2,452px); grid-auto-flow:column;
  }
  & .ic-shop__goods button.ic-shop__item[data-tier] {
    gap:18px; padding-left:8px;
    &:hover:enabled { outline:none; }
    /* Focus describes; the brush alone says what Buy takes. */
    &:focus-visible:enabled { outline:2px solid var(--ink); outline-offset:-4px; border-radius:14px; }
    .ic-shopmode &.is-chosen { outline:none; }
    &.is-chosen {
      --ink:white; --sub:var(--chosen-sub); --price:var(--chosen-price); --short:var(--chosen-short); --common:var(--chosen-common); --rare:var(--chosen-rare); --attack:var(--chosen-attack); --guard:var(--chosen-guard); --heal:var(--chosen-heal); --control:var(--chosen-control); --talisman:var(--chosen-talisman);
      color:var(--ink);
    }
  }
  & :is(.ic-shop__item.is-chosen,.ic-shop__buy)::before {
    content:""; position:absolute; inset:-6px -12px calc(-10px - 40px * (var(--scale) - 1)) -48px; z-index:-1; pointer-events:none;
    background:var(--scene-stroke); mask:var(--brush-shop) center / 100% 100% no-repeat;
    transition:filter 90ms;
  }
  & .ic-shop__item.is-chosen:nth-child(n+4)::before { left:-42px; right:calc(-30px - 440px * (var(--scale) - 1)); }
  & :is(.ic-shop__item.is-chosen,.ic-shop__buy):active::before { filter:brightness(.72); }
  & .ic-shop__icon { width:116px; height:116px; object-fit:contain; }
  & .is-poor .ic-shop__icon { opacity:.6; }
  & .ic-shop__info { display:grid; grid-template-rows:41px 28px minmax(33px,auto) 36px; margin-top:10px; align-items:center; }
  & .ic-shop__name { font:700 calc(30px * var(--scale))/1.15 var(--serif); color:var(--ink); }
  & .ic-shop__meta { display:flex; align-items:center; gap:13px; font:600 calc(18px * var(--scale))/1.3 var(--sans); }
  & [data-type=Control] { color:var(--control); }
  & [data-type=Attack] { color:var(--attack); }
  & [data-type=Heal], & .ic-shop__owned { color:var(--heal); }
  & [data-type=Guard] { color:var(--guard); }
  & [data-type=Talisman] { color:var(--talisman); }
  & [data-rarity=Common] { color:var(--common); }
  & [data-rarity=Rare] { color:var(--rare); }
  & .ic-shop__pips { font:700 20px/1 Arial,sans-serif; letter-spacing:1px; margin-right:7px; }
  & :is(.ic-shop__owned,.ic-shop__full) { font:700 18px var(--sans); }
  & .ic-shop__effect { max-width:310px; white-space:normal; text-wrap:balance; color:var(--sub); font:500 calc(19px * var(--scale))/1.2 var(--sans); }
  & .ic-shop__effect strong { color:var(--ink); font-weight:700; }
  & .ic-shop__cost { display:flex; gap:8px; align-items:center; }
  & :is(.ic-shop__need,.ic-shop__full,.is-poor .ic-shop__price,.ic-shop__quote.is-poor) { color:var(--short); }
  & .ic-shop__need { font-weight:700; }
  & .ic-shop__sr { position:absolute; clip-path:inset(50%); width:1px; height:1px; overflow:hidden; }
  & .ic-shop__detail {
    position:absolute; top:764px; left:0; height:48px; width:925px; display:flex; align-items:center;
    gap:20px; color:var(--sub); font:500 18px/1.22 var(--sans);
  }
  & .ic-shop__about { flex:none; color:var(--ink); font-weight:700; margin-right:-8px; }
  & .ic-shop__use { flex:none; font-weight:600; }
  & .ic-shop__built { font:700 24px var(--serif); color:var(--ink); }
  & .ic-shop__detail .ic-shop__act[data-tier] { gap:10px; font:700 23px var(--serif); padding-inline:12px; }
  & .ic-shop__quote { font-size:26px; }
  & .ic-shop__section { position:absolute; top:837px; color:var(--sub); font:700 21px var(--sans); }
  & .ic-shop__slots { position:absolute; top:822px; left:108px; display:flex; gap:21px; color:var(--sub); }
  & .ic-shop__slots .ic-shop__slot[data-tier] {
    width:57px; height:57px; justify-content:center;
    border:2px solid color-mix(in srgb,currentColor 62%,transparent); border-radius:50%; font-weight:700;
    &:is(.is-cursor,[aria-pressed=true],:focus-visible) { border-color:var(--ink); outline:3px solid var(--ink); outline-offset:3px; }
    &[data-target] { border-color:var(--heal); color:var(--heal); border-style:dashed; }
    &:not([data-kind=pouch]) + [data-kind=pouch] { margin-left:40px; }
  }
  & .ic-shop__small { width:48px; height:48px; object-fit:contain; }
  & .ic-shop__badge { position:absolute; top:64px; color:var(--sub); font:700 18px/1.2 var(--sans); }
  & .ic-shop__msg { position:absolute; top:916px; color:var(--sub); font-weight:600; }
  & .ic-shop__msg.is-confirm { color:var(--price); font-weight:700; }
  & .ic-shop__msg.is-refused { color:var(--short); font-weight:700; }
  & .ic-shop__page :is(.ic-shop__buy,.ic-shop__close)[data-tier] {
    position:absolute; top:962px; height:72px; gap:16px; font:700 32px var(--serif);
  }
  & .ic-shop__page .ic-shop__buy[data-tier] { left:16px; width:197px; color:white; }
  & .ic-shop__page .ic-shop__buy::before { inset:-12px -76px -12px -60px; }
  & .ic-shop__page .ic-shop__buy:disabled { color:var(--sub); &::before { opacity:.16; } }
  & .ic-shop__close { left:336px; }
  & kbd {
    display:inline-block; background:var(--shop-key); color:var(--shop-cap); font:700 19px/1.65 var(--sans);
    border:1px solid color-mix(in srgb,var(--shop-cap) 45%,transparent); border-radius:8px; padding:0 11px;
  }
  & .ic-shop__legend {
    position:absolute; left:553px; top:964px; height:70px; display:grid; align-items:center;
    grid-template-columns:auto auto; column-gap:20px; font:600 18px var(--sans); color:var(--ink);
  }
  & .ic-shop__legend kbd { font-size:18px; padding:0 6px; }
  & .ic-shop__legend[data-mode=shop] :is(span:nth-child(3),span:nth-child(6)) { display:none; }
  & .ic-shop__flight { position:absolute; z-index:5; pointer-events:none; }
}
`;
