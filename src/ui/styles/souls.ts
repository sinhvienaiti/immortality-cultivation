import { HUD_INK } from "../hud-legibility";


export const SOUL_ART = "/assets/immortality-cultivation/ui/souls/";
export const SOUL_CSS = `
.soul-field,.ic-bq.soul-bar {
  --s-ink:${HUD_INK}; --s-paper:#fff9e8; --s-jade:#a2ffeb; --s-price:#ffda94; --s-muted:#d7e0e4; --s-danger:#FFA3B4; --s-typed:#FFE3A0;
  color:var(--s-paper); font:600 max(16px,1.7vh)/1.2 "Be Vietnam Pro",sans-serif;
}
.soul-field { position:absolute; inset:0; z-index:15; pointer-events:none; overflow:hidden; transition:opacity 150ms; opacity:0 }
.soul-field.is-live { opacity:1 }
.soul-bar.he .soul-store { position:relative; width:12vh; height:100%; margin-inline:1vw }
.soul-bar.he .soul-store div { display:none }
.soul-bar.he .soul-store strong { position:absolute; left:50%; bottom:1.1vh; translate:-50% 0; font-size:max(24px,3.3vh); color:#fff; -webkit-text-stroke:.16em var(--s-ink); text-shadow:0 0 .5em #000a }
.soul-field.he-fire { --s-flash:#fff3bd; --s-typed:#FFC163; --s-ink:#1d0a05; --typing-next:#FFF7DC; --typing-glow:#ff7d14 }
.soul-field.he-fire .soul-type .ic-bq__letter.is-done { text-shadow:0 0 .14em #ff5a10b0; animation:he-hoa-nguoi 420ms linear both }
.soul-field.he-ice { --s-flash:#c6f2ff; --s-typed:#BFEBFF; --s-ink:#06203f; --typing-next:#FFFFFF; --typing-glow:#39b2ff }
.soul-field.he-ice .soul-type .ic-bq__letter.is-done { text-shadow:0 0 .10em #58c4ffb0; animation:he-bang-dong 520ms steps(1,end) both }
@keyframes he-bang-dong { 0% { color:#fff; text-shadow:0 0 .34em #8fdcff } 34% { color:#eafaff } 60% { color:#BFEBFF; text-shadow:0 0 .10em #58c4ffb0 } }
.soul-field.he-thunder { --s-flash:#eadbff; --s-typed:#E6DCFF; --s-ink:#12062f; --typing-next:#FFFFFF; --typing-glow:#8d5bff }
.soul-field.he-thunder .soul-type .ic-bq__letter.is-done { text-shadow:0 0 .12em #8d5bffc0; animation:he-loi-giat 260ms steps(1,end) both }
@keyframes he-loi-giat { 0% { color:#fff; text-shadow:0 0 .4em #b79bff } 14% { color:#6c4bd0 } 28% { color:#fff; text-shadow:0 0 .4em #b79bff } 46% { color:#7e5fe0 } 60% { color:#f3edff } 80%,100% { color:#E6DCFF; text-shadow:0 0 .12em #8d5bffc0 } }
@keyframes he-hoa-nguoi { 0%,24% { color:#fffbe8; text-shadow:0 0 .30em #ffb23e } 45% { color:#ffe17a; text-shadow:0 0 .26em #ff8416 } 72% { color:#ff9c33; text-shadow:0 0 .20em #ff4d08 } 100% { color:#FFC163; text-shadow:0 0 .14em #ff5a10b0 } }
.soul-field.he:is(.still,.ink-off) .soul-type .ic-bq__letter.is-done { animation:none; text-shadow:none }
.soul-field [hidden],.soul-bar [hidden] { display:none!important }
.soul-orb,.soul-burst { position:absolute; top:0; left:0; will-change:transform;  }
.soul-strikes { position:absolute; inset:0 auto auto 0; will-change:transform }
.soul-orb { display:grid; place-items:center }
.soul-type { display:flex; color:rgb(255 249 232 / var(--letter-alpha,1)); line-height:1; white-space:nowrap; text-align:center;
  text-shadow:0 2px 4px #040d20a6; font-weight:700 }
.soul-type .ic-bq__letter { position:relative; -webkit-text-stroke:.135em var(--s-ink); paint-order:stroke fill }
.soul-field.in-film .soul-type { text-shadow:0 2px 4px var(--s-ink),0 0 6px var(--s-ink) }
.soul-field.in-film .soul-type .ic-bq__letter { -webkit-text-stroke-width:.16em }
.soul-field.in-film .soul-guide { left:50%; translate:-50% 0; bottom:10.5%; text-align:center }
.soul-type .ic-bq__letter.is-done { color:var(--s-typed) }
html[data-word-contrast=high] .soul-type .ic-bq__letter { position:relative; -webkit-text-stroke:.175em #000 }
html[data-word-contrast=high] .soul-type .ic-bq__letter:not(.is-done,.is-next,.is-error) { color:rgb(255 255 255 / var(--letter-alpha,1)) }
.soul-meaning,.soul-guide,.soul-bar b,.soul-store strong {
  -webkit-text-stroke:4px var(--s-ink); paint-order:stroke fill; text-shadow:0 2px 6px #060b18a0
}
.soul-meaning,.soul-guide { position:absolute; top:100%; left:50%; translate:-50% 0; color:var(--s-paper); padding:.2em .6em; text-align:center; width:max-content; max-width:22vw; font-size:max(16px,1.7vh) }
.soul-burst .soul-meaning { top:50%; translate:-50% -50%; }
.soul-guide { top:auto; bottom:11%; left:2%; translate:0; line-height:1.45; padding:.35em 1em; color:var(--s-paper) }
.soul-guide strong { color:var(--s-price); font-weight:700 }
.soul-guide .soul-skip { margin-left:.6em; font:inherit; color:var(--s-jade); background:none; border:0; text-decoration:underline; cursor:pointer }
.soul-field.is-live .soul-skip { pointer-events:auto }
.soul-guide:has(.golden-guide:not([hidden])) { max-width:none; text-align:left }
.golden-guide { color:var(--s-jade); white-space:nowrap }
.golden-art,.golden-line,.golden-time,.golden-result { position:absolute }
.golden-art { max-width:none; z-index:-1 }
.golden-line { white-space:pre; font-kerning:none; letter-spacing:0 }
.golden-line .ic-bq__letter { flex:none; white-space:pre }
.soul-field .golden-line .gap:not(.is-done,.is-next,.is-error) { color:var(--s-jade) }
.golden-line .hinted:not(.is-next) { opacity:.62 }
.golden-soul.solved .gap { color:var(--s-jade); text-shadow:0 0 .22em currentColor }
.golden-result { translate:-50% -50%; color:var(--s-price); font-size:2.6vh; line-height:1; font-weight:700;
  font-variant-numeric:lining-nums tabular-nums; -webkit-text-stroke:.13em var(--s-ink); paint-order:stroke fill }
.golden-time > div { transform-origin:0 0; transform:rotate(-90deg) translateX(-100%);
  mask:url("${SOUL_ART}duoi-khi.webp") center/100% 100% no-repeat; background:var(--s-price) }
.golden-time.low > div { background:var(--s-danger) }
.ic-quyet .ic-bq.soul-bar:not(.ic-hud-wings) {
  display:flex; align-items:center; justify-content:center; gap:min(1vw,2vh); left:50%; right:auto; translate:-50% 0;
  bottom:.7vh; height:8.2vh; width:max-content; max-width:98vw; padding:0 3vw;
  background:none;
  font-variant-numeric:tabular-nums; color:var(--s-paper);
}
.soul-slot { position:relative; display:flex; gap:.45em; align-items:center; width:min(9vw,15vh); height:100% }
.soul-slot i {
  position:relative; display:block; width:min(5.6vw,6.5vh); aspect-ratio:1; background:#0b132266 center/96% no-repeat;
  border-radius:50%; box-shadow:0 0 0 2px #0b1322a0; opacity:.52;
}
.soul-slot i::after { content:""; position:absolute; inset:-2px; background:var(--vong) center/contain no-repeat }
.soul-slot.ready i { opacity:1; box-shadow:0 0 0 2px var(--s-jade),0 0 10px #89eadd77 }
.soul-slot i span { position:absolute; inset:0; border-radius:50%; background:#03091ac9 }
.soul-slot kbd { position:absolute; left:-.45em; bottom:.25em; padding:.04em .28em; border-radius:.3em; background:var(--s-paper); color:var(--s-ink); font:700 max(14px,1.7vh) "Be Vietnam Pro",sans-serif }
.soul-slot b { color:var(--s-muted); font:500 max(16px,1.95vh) "Be Vietnam Pro",sans-serif }
.soul-slot.ready b { color:var(--s-price); font:800 max(22px,2.65vh) "Be Vietnam Pro",sans-serif }
.soul-slot.item { width:min(6.8vw,10vh) }
.soul-slot.item i { width:min(4vw,5vh) }
.soul-slot.item.ready i { box-shadow:none }
.soul-slot.item.ready b { color:var(--s-paper); font:600 max(16px,1.85vh) "Be Vietnam Pro",sans-serif }
.soul-store { display:grid; justify-items:center; row-gap:.2vh; margin-inline:.5vw }
.soul-store strong { font:700 max(24px,3.7vh)/1 Georgia,serif; color:var(--s-jade); text-shadow:0 0 8px #51dcd388 }
.soul-store div { display:flex }
.soul-store i { width:min(.75vw,1.5vh); aspect-ratio:1; background:url("${SOUL_ART}bong.webp") center/100% no-repeat; opacity:.42 }
.soul-store i.full { opacity:1; filter:brightness(1.8); background-color:var(--s-jade); border-radius:50% }
`;
