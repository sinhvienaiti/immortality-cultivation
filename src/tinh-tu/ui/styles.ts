import { THEME_ART_CSS } from "../../ui/theme/art-css";
export const TT_CSS = `
:root { color-scheme: light; }
:root[data-family=demon] { color-scheme: dark; }
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body { background: var(--troi) center/cover; background-color: var(--mist); color: var(--th-tinh-text); font: 1rem/1.5 "Be Vietnam Pro", "Segoe UI", system-ui, sans-serif; }
.tt-app { height: 100dvh; container-type: size; overflow-wrap: anywhere; display: flex; flex-direction: column; }
.tt-top { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; padding: .6rem 1.4rem; position: relative; color: var(--th-text-muted); font-size: .95rem; }
.tt-top::after, .tt-keys::before { content: ""; position: absolute; inset-inline: 0; height: 5px;
  border-top:1px solid var(--to); }
.tt-top::after { bottom: 0; }
.tt-keys::before { top: 0; }
.tt-top b { color: var(--th-tinh-text); font-weight: 700; }
.tt-ime { margin: .5rem 1.4rem 0; padding: .5rem .9rem; font-weight: 700; filter: drop-shadow(0 0 4px var(--th-accent)); color: var(--th-tinh-ime-text); }
.tt-main { flex: 1; display: flex; flex-direction: column; padding: 1rem 1.4rem; min-height: 0; }
.tt-view { display: contents; }
.tt-keys { padding: .5rem 1.4rem .8rem; color: var(--th-text-muted); font-size: .9rem; position: relative; }
.tt-keys kbd { display: inline-block; min-width: 1.6em; padding: 0 .35em; margin: 0 .15em; color: var(--th-tinh-key-text); font: 600 max(14px,.85rem)/1.5 "Be Vietnam Pro", system-ui, sans-serif; text-align: center; }
h1 { margin: 0 0 .4rem; font-size: 1.7rem; font-weight: 700; }
h2 { margin: 1rem 0 .4rem; font-size: 1.15rem; font-weight: 700; color: var(--th-tinh-heading); }
.tt-muted { color: var(--th-text-muted); }
.tt-note { flex: none; min-height: 1.5em; margin: .6rem 0 0; padding: .5rem .8rem; color: var(--th-text-muted); }
.tt-note, .tt-ime { background:var(--th-bg-row); border:1px solid var(--to); }
.tt-note:empty { display: none; }
.tt-source { font-size: .92rem; color: var(--th-text-muted); }

/* Hall and Mantra */
.tt-home, .tt-card { flex: 1; display: flex; flex-direction: column; min-height: 0; line-height: 1.35; }
.tt-home h1, .tt-card h1 { margin: 0; line-height: 1.25; }
.tt-home p, .tt-card p, .tt-rows, .tt-kq { width: min(100%, 72rem); margin: .45rem auto 0; }
.tt-rows, .tt-kq { flex: 1; list-style: none; display: flex; flex-direction: column; overflow-y: auto; padding: 0; gap: .55rem; }
/* Only the controls share spare height. Keep the separator at its art size. */
.tt-row, .tt-kq li { flex: 1 0 auto; }
.tt-divider { flex: 0 0 6px; border-top:1px solid var(--to); }
.tt-row { display: flex; align-items: center; gap: .7rem; padding: .45rem .9rem; }
.tt-row > img { flex: none; width: min(64px, 3rem); height: min(64px, 3rem); object-fit: contain; }
.tt-row > img:first-child { margin-left: 2rem; }
.tt-row .tt-num { min-width: 1.3rem; font-weight: 700; }
.tt-row .tt-title { font-size: 1.1rem; font-weight: 700; }
.tt-lesson { flex: 1; }
.tt-meter { display: block; height: 5px; margin-top: .25rem; background: color-mix(in srgb, var(--th-accent) 24%, transparent); }
.tt-meter::before { content: ""; display: block; height: 100%; width: var(--mastery); background: var(--th-accent); }
.tt-row .tt-detail { color: var(--th-text-muted); font-size: .95rem; }
.tt-row .tt-progress { display: flex; align-items: center; flex: none; margin-left: auto; font-weight: 700; }
.tt-progress > img { width: 1.6rem; height: 1.6rem; margin-right: .5rem; }
.tt-choice { display: inline-flex; gap: .4rem; align-items: baseline; flex-shrink: 0; }
.tt-choice b { color: var(--th-text); }

/* Khẩu Quyết */
.tt-kq li { display: grid; grid-template-columns: min(9.5rem, 22vw) min(9rem, 20vw) minmax(0, 1fr) 2rem;
  align-items: center; gap: .7rem; padding: .5rem 1rem; background:var(--th-bg-row); border:1px solid var(--to); }
.tt-kq li.is-current { position: relative; isolation: isolate; color: var(--th-text-title); }
.tt-kq li.is-current::before { content: ""; position: absolute; inset: 0; z-index: -1;
  background:var(--o-chon); border:2px solid var(--nhan); }
.tt-kq .tt-kq-word { font-size: 1.55rem; font-weight: 700; line-height: 1.3; }
.tt-kq-check img { display: block; width: 1.8rem; height: 1.8rem; }
.tt-ipa { font-family: "Noto Sans", "Charis SIL", "Be Vietnam Pro", system-ui, sans-serif; color: var(--th-tinh-ipa); }
html[data-word-contrast=high] :is(.tt-kq-word,.tt-word) {
  --page-next:var(--hud-next); --page-done:var(--hud-ready); --page-glow:var(--hud-next-glow); --th-tinh-error:var(--hud-danger);
  color:white; background:var(--hud-outline);
}
.tt-typed { color:var(--page-done); }
.tt-first { display:inline-block; scale:1.07; color:var(--page-next); -webkit-text-stroke:.035em currentColor; text-shadow:0 0 .14em var(--page-glow); }
.tt-reduce .tt-first { scale:none; }
.tt-reduce :is(.tt-err-word,.tt-err) .tt-first { color:var(--th-tinh-error); text-shadow:none; }
:is(.tt-err-word,.tt-err) .tt-first { animation:tt-refuse 140ms; }
@keyframes tt-refuse { 0%,25%,50%,75%,90% { color:var(--th-tinh-error); text-shadow:none } 25%,75% { translate:-.08em } 50% { translate:.08em } }
.tt-err-word { animation: tt-err var(--th-t-med) var(--th-ease-in); }

/* Session */
.tt-session { flex: 1; display: flex; flex-direction: column; min-height: 0; }
.tt-hud { display: flex; flex-wrap: wrap; gap: .2rem 1rem; justify-content: space-between; align-items: center; font-size: 1.05rem; font-variant-numeric: tabular-nums; }
.tt-time { font-size: 1.6rem; font-weight: 700; min-width: 4rem; }
.tt-minh-dots { display: inline-flex; gap: 3px; vertical-align: middle; }
.tt-minh-dots img { width: max(20px, 1.25rem); height: max(20px, 1.25rem); }
:is(.tt-minh-dots,.tt-words) img[src*="-empty-"] { filter: brightness(2); }
.tt-topic { margin-bottom: .3rem; color: var(--th-text-muted); }
.tt-topic b { font-size: 1.25rem; color: var(--th-text-title); }
.tt-water { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(var(--points), minmax(0, 1fr));
  gap: 1.1cqw; padding: 1rem 1.3cqw 2rem;
  background: var(--troi) center / cover;
  position: relative; isolation: isolate; }
.tt-water::before { content: ""; position: absolute; inset: 0; background: color-mix(in srgb, var(--th-bg-page) 43%, transparent); z-index: -1; }
.tt-point { position: relative; display: grid; place-items: center; min-height: 0; grid-template-columns: minmax(0,1fr); }
.tt-point::after { content: ""; position: absolute; bottom: -1.5rem; width: min(75%, 10rem); height: 2.2rem;
  background: url("/assets/immortality-cultivation/fx/still-mind-b/lotus-pad-t1.png") center / 100% 100%; opacity: .55; z-index: -1; }
.tt-paper, .tt-legend i { position: relative; isolation: isolate; }
.tt-paper { width: min(100%, 19rem); min-height: 8.5rem; padding: 26px 24px 24px; color: var(--th-tinh-paper-ink);
  animation: tt-drift var(--th-t-slow) var(--th-ease-in); display: flex; flex-direction: column; gap: .45rem; }
.tt-paper::before, .tt-legend i::before { content: ""; position: absolute; inset: 0; z-index: -1;
  background:var(--surface); border:1px solid var(--to); border-radius:16px; }
.look-minh::before { filter: drop-shadow(0 0 4px var(--th-accent)); }
.look-other::before { filter: grayscale(.9) brightness(.87); }
.tt-paper.look-tamma, .tt-legend .look-tamma { color: var(--th-tinh-tamma-text); }
.look-tamma.tt-paper::before, .tt-legend i.look-tamma::before { border-color:var(--nguy); }
.tt-paper.is-locked { filter: drop-shadow(0 0 3px var(--kit-typing)) drop-shadow(0 0 8px var(--kit-typing)); }
.tt-paper.is-locked.look-minh::before { filter: none; }
.tt-paper .tt-icon { position: absolute; top: 17px; right: 16px; }
.tt-icon img { display: block; width: 2.25rem; height: 2.25rem; object-fit: contain; }
.tt-paper .tt-word { font-size: max(30px, min(1.875rem, 3cqw)); font-weight: 700; line-height: 1.2; white-space: nowrap; }
.tt-icon + .tt-word { padding-right: 2.25rem; }
.tt-paper .tt-meaning { font-size: .98rem; line-height: 1.3; color: var(--th-tinh-meaning); }
.tt-paper .tt-meaning .tt-ipa { color: var(--th-tinh-meaning); font-size: .9rem; white-space: nowrap; }
.tt-paper .tt-life { margin-top: auto; height: 6px; border-radius: 3px; background: var(--th-tinh-life-track); overflow: hidden; }
.tt-paper .tt-life i { display: block; height: 100%; background: var(--th-tinh-life-fill); }
.tt-paper.look-tamma .tt-life { background: var(--th-tinh-tamma-track); }
.tt-paper.look-tamma .tt-life i { background: var(--th-tinh-tamma-fill); }
.tt-paper.in-grace .tt-life i { background: var(--kit-urgent); }
.tt-paper.tt-err { animation: tt-err var(--th-t-med) var(--th-ease-in); }
.tt-legend { display: flex; justify-content: space-evenly; flex-wrap: wrap; gap: .3rem .7rem; margin-top: .45rem; color: var(--th-text-muted); font-size: .92rem; }
.tt-legend span { display: inline-flex; align-items: center; gap: .4rem; }
.tt-legend span:last-child:not(:has(i)) { justify-content: center; width: 100%; }
.tt-legend i { display: grid; place-items: center; width: 2.7rem; height: 2rem; }
.tt-legend i::before, .tt-legend i.look-tamma::before { border-radius: 5px; }
.tt-legend img { width: 1.75rem; height: 1.75rem; object-fit: contain; }
@container (width < 65rem) {
  .tt-paper .tt-icon { top: -.6rem; right: -.45rem; }
  .tt-icon + .tt-word { padding-right: .8rem; }
  .tt-paper { padding-inline: 23px; gap: .3rem; }
  .tt-legend { font-size: .875rem; }
}

/* End */
.tt-end { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.tt-end-score { font-size: 1.4rem; color: var(--th-text-title); font-weight: 700; margin: .1rem 0; text-align: center; }
.tt-end__body { flex: 1; min-height: 0; overflow-y: auto; padding-inline: 12px; width: min(100%, 74rem); margin-inline: auto; line-height: 1.35; }
.tt-end__body:focus-visible { outline: 3px solid var(--th-accent); outline-offset: -3px; }
.tt-end__body p { margin: 0 0 .25rem; }
.tt-end__body h2 { margin: .4rem 0 .25rem; }
/* Fit a short result on a laptop while keeping longer lists scrollable. */
@container (height < 46rem) {
  .tt-end__body p { margin-bottom: .1rem; }
  .tt-end__body h2 { margin: .3rem 0 .2rem; }
  .tt-end__body .tt-words { row-gap: .4rem; }
  .tt-end__body .tt-words li { padding-block: .3rem; }
  .tt-end .tt-actions { padding-block: .5rem .3rem; }
}
.tt-end__body h2::after { content: ""; display: block; height: 6px; margin-top: .2rem;
  border-top:1px solid var(--to); }
.tt-words { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: .4rem .65rem; }
.tt-words li { padding: .4rem .8rem; background:var(--th-bg-row); border:1px solid var(--to); }
.tt-words li b { font-size: 1.15rem; }
.tt-words img, .tt-done img { width: 1.5rem; height: 1.5rem; vertical-align: middle; }
.tt-done { display: inline-flex; align-items: center; gap: .25rem; margin-left: .6rem; color: var(--th-text-title); }
/* Beside plain text the flex label would take its baseline from the lotus. */
.tt-end__body .tt-done { display: inline-block; white-space: nowrap; }
.tt-end__body .tt-done img { margin: -.2rem .25rem -.2rem 0; }
.tt-actions { flex: none; display: flex; justify-content: center; gap: 1.5rem; padding: 1rem 0 .55rem; }
.tt-actions button { font: inherit; font-weight: 700; line-height: 1.25; }
@container (height >= 50rem) {
  .tt-home .tt-muted, .tt-card .tt-muted { margin-top: 1rem; font-size: 1.1rem; }
  .tt-rows, .tt-kq { gap: .85rem; margin-top: .8rem; }
  .tt-home:has(.tt-note:empty) { padding-bottom: 5dvh; }
  .tt-row > img { width: 64px; height: 64px; }
  .tt-row .tt-title { font-size: 1.25rem; }
  .tt-meter { height: 6px; margin-top: .4rem; }
  .tt-kq li { font-size: 1.1rem; }
  .tt-end__body h2 { margin: .85rem 0 .5rem; }
  .tt-words { row-gap: .65rem; }
  .tt-words li { padding-block: .75rem; }
}
@container (width < 46rem) { .tt-words { grid-template-columns: repeat(2,minmax(0,1fr)); } }

@keyframes tt-drift { from { transform: translateY(-1.6rem); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes tt-err { 0% { outline: 3px solid var(--th-tinh-error); } 100% { outline: 3px solid transparent; } }
.tt-reduce *, .tt-reduce *::before, .tt-reduce *::after { animation: none !important; transition: none !important; }
@media (max-height: 760px) { .tt-paper { min-height: 6.4rem; } h1 { font-size: 1.45rem; } }
/* Compare available height with scaled text, including changes to the root font. */
@container (height < 43rem) {
  .tt-top, .tt-main, .tt-keys { padding-block: clamp(4px, 1dvh, .5rem); }
  /* Keep the scrolling list inside the 7px frame plus a clear text gutter. */
  .tt-main[data-theme-art="panel"] { padding-block: 17px; }
  .tt-home, .tt-card { line-height: 1.25; }
  .tt-home :is(.tt-muted, .tt-source, .tt-rows), .tt-card :is(.tt-muted, .tt-kq),
  .tt-note { margin-top: min(.5rem, 1dvh); }
  .tt-rows, .tt-kq { gap: min(.45rem, .7dvh); }
  .tt-row, .tt-kq li { padding: min(.5rem, .55dvh) min(.9rem, 1.5vw); gap: min(.8rem, 1vw); }

  .tt-water { padding-block: .7rem 1.6rem; }
}

${THEME_ART_CSS}
html[data-family=demon] .tt-app img[src*="/settings-icons/crystal/"] { filter:invert(1) hue-rotate(180deg); }
html[data-theme] .tt-app .tt-main { background: color-mix(in srgb,var(--mist) 85%,var(--surface)); }
html[data-theme] .tt-app .tt-home .tt-muted { color: var(--ink); }
html[data-theme] .tt-app :is(.tt-top,.tt-keys) { background: var(--surface); }
html[data-family="demon"] .tt-app .tt-main { background: var(--surface); }
html[data-theme] .tt-main h1:first-of-type { padding-block: 10px 17px; }
html[data-theme] .tt-main :is(.tt-rows,.tt-kq,.tt-end__body) { --fade-size: 14px; }
html[data-theme] .tt-main .tt-rows { padding-block-start: 20px; }
html[data-theme] .tt-home :is(.tt-muted,.tt-source), html[data-theme] .tt-card .tt-muted, html[data-theme] .tt-main .tt-kq { padding-inline: 3%; }
/* The list keeps 3% each side for its focus glow; its note follows that edge. */
.tt-main :is(.tt-home,.tt-card) .tt-note { width: calc(min(100%, 72rem) - 6%); }
html[data-theme] .tt-app .tt-main .tt-home p.tt-note {
  width: calc(min(100% - var(--orn-room, 0px), 72rem) - 6%);
  margin-inline-start: calc(var(--orn-side, max(0px, (100% - 72rem) / 2)) + 3%);
}
html[data-theme] body .tt-home .tt-row[data-tier] { padding-block: .42rem; }
html[data-theme] body .tt-home .tt-row[data-tier]:not(.is-selected,[aria-pressed=true]) {
  background: var(--wash);
}
@container (height < 46rem) {
  html[data-theme] body .tt-home .tt-row[data-tier] { padding-block: 6px; }
  .tt-home { line-height: 1.25; }
  .tt-row > img { width: min(2.5rem, 52px); height: min(2.5rem, 52px); }
  .tt-meter { height: 4px; margin-top: 3px; }
}
`;
