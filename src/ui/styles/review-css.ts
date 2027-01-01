export const REVIEW_CSS = `
/* Direction 1, on-tap-mau. Keep the paused match mounted for focus restoration. */
#ic-app:has(.ic-lpanel:not([hidden])) :is(#ic-quyet,.ic-run-cards,.ic-hud,.ic-wave,.ic-notices,
  .ic-change-skill,.ic-shop-handle,.kit-qs__bar,.soul-field,.ic-slot4-choice,.ic-orn,.ic-shop-strip),
#ic-app:has(.ic-lpanel:not([hidden])) :is(#ic-quyet,.ic-run-cards,.ic-hud,.soul-field) * {
  visibility:hidden!important;
}
#ic-overlay .ic-lpanel {
  --u-r:min(100vh / 1080,100vw / 1920);
  --type-r:calc(var(--u-r) * var(--ic-text-scale,1));
  --ink-r:#141c3a; --note-r:#29375e; --gold-r:#542900; --hud-jade:#075035; --hud-danger:#831733;
  --brush-r:#233c78; --ease-r:cubic-bezier(.2,.8,.2,1);
  --petal-r:url("/assets/immortality-cultivation/ui/word-style/petal-E.png");
  position:fixed; inset:0; z-index:70; overflow:hidden; outline:none; pointer-events:auto;
  background:#cdeaff; color:var(--ink-r); text-align:left;
  font:500 calc(24 * var(--type-r))/1.25 Lexend,sans-serif; font-variant-numeric:tabular-nums;
  animation:ic-fade .28s ease-out;
}
#ic-overlay .ic-lpanel[hidden], #ic-overlay .ic-lpanel [hidden] { display:none!important }
.ic-lpanel *, .ic-lpanel *::before, .ic-lpanel *::after { box-sizing:border-box }
.ic-lpanel__scene,.ic-lpanel__sky,.ic-lpanel__art,.ic-lpanel__mist,.ic-lpanel__flock {
  position:absolute; inset:0; pointer-events:none;
}
/* Keep the entire 16:9 painting at the right. Extend only empty sky on wide monitors. */
.ic-lpanel__scene { left:auto; top:50%; translate:0 -50%; width:min(177.77778vh,133.33333vw);
  height:min(100vh,75vw); transition:scale .72s var(--ease-r) }
.ic-lpanel__sky { width:100%; height:100%; max-width:none }
.ic-lpanel__sky:first-child { transform:scaleX(-1); left:-100% }
.ic-lpanel__chest,.ic-lpanel__chest-anchor { position:absolute }
.ic-lpanel__film,.ic-lpanel__hand { position:absolute; inset:0; width:100%; height:100%; max-width:none }
/* Its top-left is the petal destination. Only the soft centre of xu72's
   original light mask attenuates the pearl. The hand stays above it. */
.ic-lpanel__chest-anchor { width:68%; aspect-ratio:1 }
.ic-lpanel__chest-anchor::before {
  content:""; position:absolute; inset:0; translate:-50% -50%;
  background:center/contain no-repeat url("/assets/immortality-cultivation/ui/review/mote.png");
  filter:brightness(0); opacity:max(0,calc(-1 * var(--light,0))); transition:opacity .32s ease;
}
.ic-lpanel.is-lit .ic-lpanel__scene { scale:1.025 }
.ic-lpanel__mist { background:radial-gradient(ellipse 52% 66% at 25% 56%,#f7fdfff5,#eefaff9e 57%,transparent) }
.ic-lpanel__art {
  inset:50% auto auto calc(126 * var(--u-r) + max(0px, (100vw - 177.77778vh) * .4));
  translate:0 -50%; width:calc(840 * var(--u-r)); height:calc(1080 * var(--u-r));
}
.ic-lpanel__cloud,.ic-lpanel__crane {
  position:absolute; opacity:.9; filter:grayscale(.35) brightness(1.55) contrast(.68) drop-shadow(0 0 10px white);
}
.ic-lpanel__cloud { width:calc(620 * var(--u-r)); top:calc(-146 * var(--u-r)); left:calc(-276 * var(--u-r));
  transform:scaleX(-1); mask-image:linear-gradient(90deg,black 55%,transparent 96%) }
.ic-lpanel__crane { width:calc(480 * var(--u-r)); top:calc(-14 * var(--u-r)); left:calc(124 * var(--u-r));
  rotate:-7deg; animation:review-crane 7s ease-in-out infinite }
.ic-lpanel__stage { position:absolute; inset:0; pointer-events:auto }
.ic-lpanel__head,.ic-lpanel__step,.ic-lpanel__purse,.ic-lpanel__result,.ic-lpanel__reward,.ic-lpanel__actions,.ic-lpanel__keys {
  display:flex; align-items:center;
}
.ic-lpanel__head { position:absolute; top:25.35%; translate:0 -50%; width:100%; gap:calc(30 * var(--u-r)); white-space:nowrap }
.ic-lpanel__step { gap:calc(14 * var(--u-r)); font-weight:700; font-size:calc(27 * var(--type-r)) }
.ic-lpanel__step i { width:calc(46 * var(--u-r)); aspect-ratio:1; background:center/contain no-repeat url("/assets/immortality-cultivation/ui/settings-icons/crystal/result-lotus-empty.webp"); opacity:.4; transition:scale .25s,opacity .25s }
.ic-lpanel__step i.now { opacity:1; scale:1.1 }
.ic-lpanel__step i.right { opacity:1; scale:1.2; background-image:url("/assets/immortality-cultivation/ui/settings-icons/crystal/result-lotus-full.webp") }
.ic-lpanel__step i.wrong { opacity:.86; scale:.86; rotate:-22deg; filter:sepia(1) saturate(7) hue-rotate(300deg) }
#ic-overlay .ic-lpanel__title { padding:0; margin:0; color:var(--note-r); font:500 calc(26 * var(--type-r))/1.15 Lexend,sans-serif; letter-spacing:-.02em }
#ic-overlay .ic-lpanel__title::after { content:none }
.ic-lpanel__purse,.ic-lpanel__reward { color:var(--gold-r); gap:.25em; white-space:nowrap }
.ic-lpanel__purse { margin-left:auto; margin-right:5%; font-weight:700; font-size:calc(28 * var(--type-r)) }
.ic-lpanel__purse::before,.ic-lpanel__reward::before {
  content:""; width:1.15em; aspect-ratio:1; background:currentColor;
  mask:url("/assets/immortality-cultivation/ui/scenes/spirit-sand.webp") center/contain no-repeat;
}
.ic-lpanel__word,.ic-lpanel__answer {
  position:absolute; top:43.5%; left:0; translate:0 -50%; display:flex; white-space:nowrap;
  font:700 calc(180 * var(--u-r))/1.1 Lexend,sans-serif; color:var(--ink-r);
}
.ic-lpanel__run { display:flex }
.ic-lpanel .ic-bq__letter { flex:none; position:relative; height:1.1em; text-align:center; letter-spacing:0 }
.ic-lpanel .ic-word-ink { left:50%!important; top:50%!important; translate:-50% -50% }
.ic-lpanel__petal,.ic-lpanel__mote { position:absolute; pointer-events:none; background:var(--petal-r) center/contain no-repeat }
.ic-lpanel__petal { left:50%; top:60%; width:.36em; aspect-ratio:1; translate:-50% -50%; opacity:.92; animation:review-bob 3.4s ease-in-out infinite }
.ic-lpanel__petal.here { scale:1.5; opacity:1; animation-duration:1.5s }
.ic-bq__letter:nth-child(2n) .ic-lpanel__petal { animation-delay:-1.2s }
.ic-bq__letter:nth-child(3n) .ic-lpanel__petal { animation-delay:-2.3s }
.ic-lpanel__mote { left:0; top:0; aspect-ratio:1 }
.ic-lpanel__flock { z-index:3 }
.ic-lpanel__clue { display:contents }
.ic-lpanel__hint { position:absolute; top:63%; translate:0 -50%; left:15%; width:85%; overflow-wrap:anywhere }
.ic-lpanel__mean { font-size:min(calc(60 * var(--type-r)),calc(79 * var(--u-r))); font-weight:650; letter-spacing:-.015em; line-height:1.15 }
.ic-lpanel__ipa { color:var(--note-r); font:400 calc(30 * var(--type-r))/1.25 Lexend,"Noto Sans",sans-serif; margin-top:.18em }
.ic-lpanel.is-pick .ic-lpanel__hint { left:calc(var(--choices-r) + 16%); width:calc(84% - var(--choices-r)); top:62.5% }
.ic-lpanel.is-pick .ic-lpanel__mean { font-size:calc(30 * var(--type-r)) }
.ic-lpanel.is-pick .ic-lpanel__ipa { font-size:calc(26 * var(--type-r)) }
#ic-overlay .ic-lpanel button {
  font:inherit; border:0; background:none; box-shadow:none; padding:0; min-height:0; margin:0;
  color:inherit; outline:none; display:flex; align-items:center; cursor:pointer; transition:translate .18s var(--ease-r);
}
#ic-overlay .ic-lpanel button:disabled { cursor:default }
#ic-overlay .ic-lpanel button:enabled:is(:focus-visible,:hover) { translate:0 -.12em }
#ic-overlay .ic-lpanel button:focus-visible kbd { box-shadow:0 0 0 2px var(--ink-r) }
#ic-overlay .ic-lpanel kbd {
  display:inline-grid; place-items:center; min-width:1.7em; height:1.7em; padding:0 .45em; margin:0;
  border:0; border-radius:.48em; background:#fffffff0; color:var(--ink-r); box-shadow:0 2px 7px #2c4a8024;
  font:600 calc(18 * var(--type-r))/1 Lexend,sans-serif;
}
#ic-overlay .ic-lpanel .ic-lpanel__listen {
  position:absolute; top:63%; left:0; transform:none!important; margin-top:calc(-46 * var(--u-r));
  width:calc(92 * var(--u-r)); aspect-ratio:1; justify-content:center;
}
#ic-overlay .ic-lpanel.is-pick .ic-lpanel__listen { left:calc(var(--choices-r) + 1%) }
.ic-lpanel__listen::before,.ic-lpanel__listen::after { content:""; position:absolute; inset:4%; border-radius:50%;
  background:radial-gradient(circle at 40% 28%,white,#ffffff9c 60%,#ffffff40) }
.ic-lpanel__listen::after { inset:-10%; background:url("/assets/immortality-cultivation/ui/souls/bong.webp") center/contain no-repeat; animation:review-turn 16s linear infinite }
#ic-overlay .ic-lpanel__listen img { position:relative; width:48%; height:auto; filter:none }
.ic-lpanel__listen:disabled img { opacity:.48; filter:grayscale(1) }
.ic-lpanel__listen span { position:absolute; clip-path:inset(50%); width:1px; height:1px; overflow:hidden }
.ic-lpanel__listen kbd { position:absolute; bottom:-6%; right:-12%; z-index:1 }
.ic-lpanel__listen:focus-visible::before { box-shadow:0 0 0 2px var(--note-r) }
.ic-lpanel__choices { position:absolute; left:-2%; top:56%; display:grid; gap:calc(6 * var(--u-r)); width:var(--choices-r) }
#ic-overlay .ic-lpanel .ic-lpanel__choice {
  position:relative; isolation:isolate; text-align:left; font-weight:600; white-space:normal;
  height:calc(84 * var(--u-r)); gap:calc(18 * var(--u-r)); padding:0 12% 0 9%;
  font-size:min(calc(36 * var(--type-r)),calc(44 * var(--u-r))); overflow-wrap:anywhere;
}
.ic-lpanel__choice::before { content:""; position:absolute; inset:0; z-index:-1; background:#ffffffe0;
  mask:url("/assets/immortality-cultivation/ui/scenes/brush.webp") center/100% 100% no-repeat }
#ic-overlay .ic-lpanel .ic-lpanel__choice:enabled:is(:hover,:focus-visible) { color:white; translate:.26em 0 }
.ic-lpanel__choice:enabled:is(:hover,:focus-visible)::before { background:var(--brush-r) }
.ic-lpanel__result { position:absolute; top:76%; translate:0 -50%; max-width:98%; gap:.32em; flex-wrap:wrap; overflow-wrap:anywhere; font-size:calc(32 * var(--type-r)); font-weight:500 }
.ic-lpanel__result.is-right { color:var(--hud-jade); font-weight:700; font-size:calc(43 * var(--type-r)) }
.ic-lpanel__result.is-wrong { color:var(--hud-danger) }
.ic-lpanel__result.is-wrong > span { color:var(--ink-r) }
.ic-lpanel__result strong { color:var(--hud-danger); font-weight:800 }
.ic-lpanel__reward { margin-left:.85em; font-size:1.17em; font-weight:750; animation:review-land .32s .16s var(--ease-r) both }
.ic-lpanel__reward small { font-size:.54em; font-weight:600 }
.ic-lpanel__actions { position:absolute; bottom:3%; gap:1.35em; font-size:calc(19 * var(--type-r)) }
.ic-lpanel__keys,#ic-overlay .ic-lpanel__actions button { gap:.34em }
#ic-overlay .ic-lpanel .ic-lpanel__submit { font-weight:700; color:var(--hud-jade); animation:review-arrive .16s var(--ease-r) }
.ic-lpanel__result:not(:empty) { animation:review-arrive .24s var(--ease-r) }
.ic-lpanel.is-lit .ic-lpanel__word { animation:review-pop .48s var(--ease-r) }
.ic-lpanel__stage.is-correction .ic-lpanel__word .ic-bq__letter { animation:review-arrive .23s var(--delay-r) var(--ease-r) both }
html[data-word-contrast=high] #ic-overlay .ic-lpanel { --ink-r:#080d20; --note-r:#172240; --gold-r:#3c1d00 }
html[data-word-contrast=high] .ic-lpanel__petal { filter:contrast(1.6) saturate(1.45) drop-shadow(0 1px 2px #16334d) }
#ic-overlay .ic-lpanel.is-still,#ic-overlay .ic-lpanel.is-still *,#ic-overlay .ic-lpanel.is-still *::before,#ic-overlay .ic-lpanel.is-still *::after {
  animation:none!important; transition:none!important;
}
#ic-overlay .ic-lpanel.is-still .ic-lpanel__scene { scale:none }
@keyframes review-arrive { from { opacity:0; transform:translateY(10px) } }
@keyframes review-pop { 38% { scale:1.045 } }
@keyframes review-land { from { opacity:0; scale:.78 } 66% { scale:1.08 } }
@keyframes review-crane { 50% { translate:2% -4% } }
@keyframes review-bob { 50% { transform:translateY(-16%) rotate(-8deg) } }
@keyframes review-turn { to { rotate:360deg } }
`;
