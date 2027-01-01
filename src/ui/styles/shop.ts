export const SHOP_CSS = `
.ic-overlay:has(.ic-shop:not([hidden])) :is(.kit-qs__bar,.ic-shop-handle,.ic-change-skill) { visibility:hidden }
#ic-overlay .ic-shop.pi-sheet[data-paper=shop] {
  --pi-figure:url("/assets/immortality-cultivation/ui/paper-ink/muc-dam-nu.webp");
  --pi-column:calc(610px - 40px * var(--grow));
  --pi-width:calc(490px + 300px * var(--grow));
  z-index:51;
  /* Keep page and detail in the scene stacking context so screen reaches the painting. */
  & .ic-shop__page { zoom:var(--pi-zoom); position:absolute; inset:0 6% 0 6.6% }
  & .ic-shop__head { display:flex; align-items:center; gap:26px; position:absolute; top:155px; width:560px; height:100px }
  & .ic-shop__time { position:absolute; top:104%; left:0; font-size:var(--pi-small); color:var(--pi-sub) }
  & :is(.ic-shop__money,.ic-shop__tag,.ic-shop__quote) { display:flex; align-items:center; gap:.4em; color:var(--pi-gold); font-weight:600 }
  & .ic-shop__money { margin-left:auto; margin-right:60px; font-size:calc(32px * var(--pi-scale)) }
  & .ic-shop__coin { width:.95em; height:1.05em; mask:center/contain no-repeat; background:currentColor }
  & .ic-shop__tabs { position:absolute; top:310px }
  & .ic-shop__goods { position:absolute; top:406px; width:496px }
  & .ic-shop__icon { width:117px; height:117px; filter:drop-shadow(0 5px 6px var(--pi-dark)); transition:scale .16s }
  & .ic-shop__item {
    --rank:var(--pi-sub);
    &[data-rank=Rare] { --rank:var(--pi-type) }
    &[data-rank=Epic] { --rank:var(--pi-gold) }
    &::after { content:""; position:absolute; inset:auto 7% 0; height:3px; background:var(--rank) }
    &:is(:hover,:focus,.is-chosen) .ic-shop__icon { scale:1.08 }
    &:hover:enabled { translate:0 -5px }
    &.is-chosen:focus-visible { outline:none }
  }
  & .ic-shop__mark { position:absolute; z-index:1; top:4px; right:4px; background:var(--pi-wash); padding:0 .25em; font-size:var(--pi-small); color:var(--pi-gold); font-weight:600 }
  & .ic-shop__sr { position:absolute; width:1px; height:1px; clip-path:inset(50%); overflow:hidden; white-space:nowrap }
  & .ic-shop__detail { position:absolute; top:calc(188px - 64px * var(--grow)); left:var(--pi-column); width:var(--pi-width) }
  & .ic-shop__detail::before {
    inset:-100px -190px -195px; opacity:.56;
    mask-image:linear-gradient(90deg,transparent,black 18% 86%,transparent),linear-gradient(transparent,black 23% 86%,transparent);
    mask-composite:intersect; mask-size:100% 100%;
  }
  & .ic-shop__short { position:absolute; top:0; right:0; max-width:35%; text-align:right; margin:0 }
  & .ic-shop__peek { position:absolute; top:0; left:0; max-width:39%; text-wrap:balance }
  & .ic-shop__relic {
    position:relative; display:block; width:166px; height:calc(143px - 130px * var(--grow));
    margin:0 auto 14px; pointer-events:none; z-index:-1; mix-blend-mode:screen;
    & .ic-shop__portrait { width:100%; height:100%; object-fit:contain; filter:drop-shadow(0 0 13px var(--relic-light)) }
    & :is(video,canvas) {
      position:absolute; left:50%; top:40%; translate:-50% -50%; height:162%; width:auto; max-width:none;
      mask-image:linear-gradient(transparent,black 16% 78%,transparent 96%),
        linear-gradient(to right,transparent 9%,black 22% 78%,transparent 91%);
      mask-composite:intersect;
    }
    & [hidden] { display:none }
  }
  & .ic-shop__detail:has(.ic-shop__peek,.ic-shop__short) .ic-shop__relic :is(video,canvas) {
    height:122%; top:50%;
    mask-image:linear-gradient(transparent,black 14% 84%,transparent),
      linear-gradient(to right,transparent 28%,black 35% 65%,transparent 72%);
  }
  & :is(.ic-shop__grade,.ic-shop__section) { color:var(--pi-type); letter-spacing:.16em; text-transform:uppercase; font:500 var(--pi-small)/1.45 Lexend }
  & .ic-shop__about { margin:3px 0 12px; font:700 calc(56px + 30px * var(--grow))/1.12 PaperTitle,serif; animation:pi-settle .18s ease-out }
  & .ic-shop__line { display:flex; justify-content:space-between; line-height:1.55; color:var(--pi-sub) }
  & .ic-shop__line strong { font-weight:500; color:var(--pi-ink) }
  & .ic-shop__line:first-of-type, & .ic-shop__description { padding-top:10px; border-top:1px solid var(--pi-edge) }
  & .ic-shop__description { margin-top:10px; line-height:1.28; text-wrap:pretty }
  & .ic-shop__description strong, & .ic-shop__peek { color:var(--pi-gold) }
  & :is(.ic-shop__short,.ic-shop__peek) { display:inline-block; font-size:var(--pi-small); font-weight:600 }
  & .ic-shop__carry { position:absolute; top:789px; width:calc(880px + 280px * var(--grow)) }
  & .ic-shop__section { display:flex; align-items:center; gap:1em; color:var(--pi-sub) }
  & .ic-shop__section::after { content:""; flex:1; height:1px; background:linear-gradient(90deg,var(--pi-edge),transparent) }
  & .ic-shop__grade:is([data-rarity=Rare],[data-rarity=Epic])::before {
    content:""; display:inline-block; width:1.45em; height:1.25em; vertical-align:middle;
    background:url("/assets/immortality-cultivation/ui/crests/thao-thiet.webp") center/contain no-repeat;
  }
  & .ic-shop__grade::before { margin-right:.5em }
  & .ic-shop__slots { margin-top:15px; display:flex; gap:14px }
  & .ic-shop__slot {
    flex:1; display:grid; place-items:center; height:78px; background:var(--pi-well);
    &.is-cursor, &[aria-pressed=true] { background:none }
    &[data-target=true] { outline:2px dashed var(--pi-gold); outline-offset:-2px }
    &:focus-visible { outline:2px solid var(--pi-gold) }
  }
  & .ic-shop__empty { font-size:var(--pi-small) }
  & .ic-shop__small { width:68px; height:68px; object-fit:contain }
  & .ic-shop__badge { position:absolute; top:105%; font-size:var(--pi-small); color:var(--pi-sub) }
  & .ic-shop__purchase:not([hidden]) { position:absolute; display:flex; align-items:center; gap:24px; left:var(--pi-column); top:calc(650px + 84px * var(--grow)) }
  & .ic-shop__tag { font-size:1.3em }
  & .ic-shop__buy:disabled { color:var(--pi-flip); text-decoration:line-through }
  & .ic-shop__buy kbd { color:inherit }
  & .ic-shop__act { display:flex; align-items:center; gap:.65em; margin-top:20px; width:100%; font-size:1.12em; min-height:68px }
  & .ic-shop__quote { margin-left:auto }
  & .ic-shop__msg { position:absolute; bottom:116px; left:calc(925px + 245px * var(--grow)); right:0; padding:12px 30px; text-align:center; font-size:var(--pi-small); text-wrap:balance }
  & .ic-shop__msg:not(:empty) { background:linear-gradient(90deg,transparent,var(--pi-wash) 8% 92%,transparent) }
  & .ic-shop__msg.is-confirm { color:var(--pi-gold); font-weight:600 }
  & :is(.ic-shop__short,.is-refused,.is-poor.ic-shop__tag,.is-poor.ic-shop__quote) { color:var(--pi-warn) }
  & .ic-shop__close { position:absolute; bottom:24px; right:145px; height:56px; font-size:var(--pi-small); display:flex; gap:.5em; align-items:center }
  & .ic-shop__legend { display:flex; gap:1.3em; align-items:center; position:absolute; height:56px; bottom:24px; right:calc(160px + 157px * var(--pi-scale)) }
  & .ic-shop__legend[data-mode=shop] span:last-child { display:none }
  /* Keep the commands in front of the scene and clear of the counter. */
  &[data-npc] {
    & .ic-shop__legend { right:auto; left:0; gap:.9em }
    & .ic-shop__close { right:auto; left:calc(660px + 550px * var(--grow)) }
    & .ic-shop__msg { left:0; right:auto; width:540px; bottom:300px; padding:6px 10px }
  }
  & .ic-shop__flight { position:absolute; z-index:5; pointer-events:none }
}
`;
