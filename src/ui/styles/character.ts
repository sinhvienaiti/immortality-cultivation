export const CHARACTER_CSS = `
@keyframes ch-foil { from { background-position:130% center } to { background-position:-30% center } }
@keyframes ch-ink { from { transform:translateY(6px); opacity:0 } }
.pi-corners > .pi-crest {
  position:absolute; top:1.7%; width:min(calc(var(--span) * min(.05208vw,.09259vh)),16%);
  aspect-ratio:1; background:var(--foil) center/contain no-repeat;
  &[data-place$=l] { left:1.3% }
  &[data-place$=r] { right:1.3% }
  &[data-place^=b] { top:auto; bottom:1.7% }
  &::after {
    content:""; position:absolute; inset:0; mask:var(--foil) center/contain no-repeat;
    background:linear-gradient(108deg, transparent 42%,var(--pi-foil-light) 50%,transparent 58%) 130% 50%/280% 100% no-repeat;
    animation:ch-foil 1.1s .12s ease-out both;
  }
}
.pi-sheet[data-ink=dark] .pi-crest { filter:brightness(.77) saturate(1.16) }
.pi-corners:has(.pi-crest[data-place=tl]) [data-corner=tl],
.pi-corners:has(.pi-crest[data-place=tr]) [data-corner=tr] { opacity:.14 !important }
#ic-overlay .pi-sheet[data-paper]:has(.pi-link[data-page=character]) .pi-link:not(.ic-key-hint) {
  width:calc(196px - 12px * var(--grow));
  &[data-page=character] { width:calc(222px + 172px * var(--grow)) }
}
#ic-overlay:has(.ic-character:not([hidden])) { z-index:80 }
#ic-overlay .ic-character.pi-sheet[data-paper] {
  position:absolute; inset:0; z-index:200; pointer-events:auto; outline:0;
  background:var(--pi-wash);
  &::before, & > .pi-stage::after, & > .pi-corners { display:none }
  & > .pi-stage > img { width:100%; height:100%; object-fit:cover }
  & .pi-nav {
    left:calc(50% - 889px); translate:none; top:32px; height:68px;
    font-size:calc(21px * var(--pi-scale)); text-shadow:var(--court-shadow);
    & .pi-link { width:auto!important; padding:0 .48em; letter-spacing:0; text-shadow:inherit }
    & .pi-link[aria-current] { text-shadow:none }
    & .pi-link.ic-key-hint { padding:0 .28em }
  }
  & .ch-body {
    position:absolute; width:1920px; height:1080px; left:50%; top:50%; translate:-50% -50%; zoom:var(--pi-zoom);
    --ch-body:calc(21px * var(--pi-scale)); --ch-index:calc(18px * var(--pi-scale)); --ch-num:calc(29px * var(--pi-scale));
    text-shadow:var(--court-shadow); font-size:var(--ch-body); font-variant-numeric:tabular-nums;
    & img { object-fit:contain; pointer-events:none }
    & button[data-tier] { cursor:pointer; text-shadow:inherit; font:inherit; line-height:1.12; letter-spacing:0; text-transform:none }
    & button[aria-pressed=true] { color:var(--pi-type) }
  }
  & .ch-label {
    color:var(--pi-gold); font:600 var(--ch-index)/1.2 Lexend; text-transform:uppercase; letter-spacing:.16em;
  }
  & .ch-summary {
    position:absolute; inset:140px auto auto 73px; width:calc(575px + 424px * var(--grow)); height:853px;
    display:grid; grid-template-rows:155px 371px; gap:12px; pointer-events:none;
    & > * { pointer-events:auto }
  }
  & .ch-realm[data-tier] { display:flex; flex-direction:row-reverse; justify-content:space-between; gap:12px; align-items:center; text-align:left }
  & .ch-stamp {
    flex:none; position:relative; display:grid; place-items:center; width:114px; height:114px; font:700 calc(43px + 18px * var(--grow))/1 PaperTitle;
    & img { position:absolute; width:100%; height:100% }
  }
  & .ch-name {
    font:700 calc(68px + 18px * var(--grow))/1 PaperTitle; display:block; letter-spacing:-.03em; margin-top:.08em;
    animation:pi-breathe 4.8s ease-in-out infinite;
  }
  & .ch-long .ch-name { font-size:calc(45px + 10px * var(--grow)) }
  & .ch-stats, & .ch-info { overflow:auto; scrollbar-width:thin; scrollbar-color:var(--pi-edge) transparent; overscroll-behavior:contain }
  & .ch-stats {
    display:grid; grid-template-columns:minmax(0, .91fr) minmax(0, 1.09fr);
    align-content:start; column-gap:23px; padding-right:5px;
    & h3 { grid-column:1/-1; margin:9px 0 3px; font:700 calc(30px * var(--pi-scale))/1.12 PaperTitle; text-transform:none; letter-spacing:0 }
    &:has(> :nth-child(10)) { grid-template-columns:1fr }
  }
  & .ch-stat[data-tier] {
    display:flex; align-items:center; gap:8px; text-align:left; min-height:calc(70px - 22px * var(--grow));
    color:var(--pi-sub); font-weight:500;
    & strong { margin-left:auto; font-size:var(--ch-num); white-space:nowrap; font-weight:600; color:var(--pi-ink) }
    & small, & .ch-empty { font-size:var(--ch-index); color:var(--pi-sub); font-weight:400 }
    &[aria-pressed=true] { text-decoration:underline; text-underline-offset:.2em }
  }
  & .ch-skills {
    position:absolute; left:73px; top:694px; width:calc(575px + 424px * var(--grow));
    display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); text-align:left;
    & .ch-label { grid-column:1/-1; font:700 calc(32px * var(--pi-scale))/1 PaperTitle; text-transform:none; letter-spacing:0 }
  }
  & .ch-slot[data-tier] {
    display:flex; flex-direction:column; align-items:center; font-size:calc(17px * var(--pi-scale)); color:var(--pi-type);
    & > :first-child { position:absolute; top:8px; left:3px; color:var(--pi-ink) }
    & img { width:90px; height:90px; transition:scale .18s }
    &:is(:hover,[aria-pressed=true]) img { scale:1.12 }
    & .ch-item { overflow-wrap:anywhere; max-width:100%; font-weight:500; line-height:1.03; letter-spacing:calc(-.04em * var(--grow)) }
    & .ch-lock { position:absolute; top:60px; color:var(--pi-gold) }
  }
  & .ch-actions { position:absolute; bottom:0; width:100%; height:68px; display:flex; gap:32px; justify-content:space-between }
  & .ch-actions .pi-primary[data-tier] { text-shadow:none }
  & .ch-actions button[data-tier] {
    flex:1; min-width:0; display:flex; align-items:center; justify-content:center; gap:15px;
    font:700 calc(34px * var(--pi-scale))/1 PaperTitle;
  }
  & .ch-info {
    position:absolute; top:calc(51% + 118px * var(--grow)); translate:0 -50%; left:calc(670px + 414px * var(--grow)); background:color-mix(in srgb,var(--pi-wash) 89%,transparent);
    width:calc(435px - 142px * var(--grow)); box-sizing:border-box; max-height:calc(765px - 70px * var(--grow)); padding:10px 15px;
    font-size:calc(21px * var(--pi-scale)); text-align:left; overflow-wrap:anywhere; outline-offset:-3px;
    & > :is(img,h2,strong,p) { animation:ch-ink .2s ease-out }
    & img { display:block; width:calc(123px - 90px * var(--grow)); height:auto; margin:0 0 12px }
    & h2 { font:700 calc(51px + 14px * var(--grow))/1.05 PaperTitle; margin:6px 0 22px }
    & p { margin:9px 0; padding:9px 0; border-block:1px solid var(--pi-edge); color:var(--pi-sub) }
    & .ch-line { display:flex; flex-wrap:wrap; align-items:baseline; gap:3px 12px; margin:7px 0 }
    & strong { margin-left:auto; font-weight:600; font-size:calc(1em - 6px * var(--grow)) }
    & .ch-up, & .ch-trend { color:var(--pi-type) }
    & .ch-down { color:var(--pi-warn) }
    & .ch-trend { display:flex; flex-wrap:wrap; gap:.5em }
    & .ch-trend span + span::before { content:"→ "; color:var(--pi-sub) }
  }
  &.ch-reading .ch-info { animation:ch-ink .18s both }
  & footer {
    display:flex; align-items:center; justify-content:flex-end; position:absolute; bottom:28px; left:48px;
    font-size:var(--ch-index);
    & kbd { margin:0 8px 0 29px }
  }
}
#ic-overlay .ch-peek {
  position:absolute; width:18vw; top:26%; left:1.2%; transform:translateY(-50%);
  color:var(--pi-peek-text); text-shadow:0 1px 3px var(--pi-peek-shadow),0 0 5px var(--pi-peek-shadow); pointer-events:none;
  font:500 calc(min(1vw,1.78vh) * var(--ic-text-scale,1))/1.54 Lexend; font-variant-numeric:tabular-nums;
  &[data-position="4"], &[data-position="8"] { right:1.2%; left:auto }
  &[data-position="2"], &[data-position="8"] { top:72% }
  &::before { content:""; position:absolute; inset:-30% -20%; z-index:-1; background:var(--pi-peek-shade); mask:url("/assets/immortality-cultivation/ui/ornaments/shop-shade.webp") center/100% 100% no-repeat }
  & span { display:flex; justify-content:space-between }
  & strong { font-weight:600 }
}
html[data-motion=reduce] .ic-character *, html[data-motion=reduce] .ic-character *::before, html[data-motion=reduce] .ic-character *::after { animation:none!important; transition:none!important }
html[data-motion=reduce] .pi-crest::after { display:none }
@media (prefers-reduced-motion:reduce) {
  html:not([data-motion=full]) .pi-crest::after { display:none }
  html:not([data-motion=full]) .ic-character * , html:not([data-motion=full]) .ic-character *::after,
  html:not([data-motion=full]) .ic-character *::before { animation:none!important; transition:none!important }
}
`;
