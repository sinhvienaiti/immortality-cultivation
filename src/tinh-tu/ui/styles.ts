import { THEME_ART_CSS } from "../../ui/theme/art-css";
/**
 * Grey-box styles of the Tĩnh Tu page (canon §16, §21.1, §24): still water
 * as a gradient, giấy dó slips told apart by rim and icon (also in greyscale),
 * words 30 px Be Vietnam Pro 700, IPA in Noto Sans, no shaking, reduced
 * motion turns every animation off. Kit semantic colours only for their
 * meaning (var(--kit-typing) typed letters; var(--kit-urgent) a slip about to leave).
 * Owner: Lane 8.
 */
export const TT_CSS = `
:root { color-scheme: dark; }
* { box-sizing: border-box; }
html, body { margin: 0; height: 100%; }
body { background: var(--th-tinh-bg); color: var(--th-tinh-text); font: 1rem/1.5 "Be Vietnam Pro", "Segoe UI", system-ui, sans-serif; }
.tt-app { height: 100dvh; container-type: size; overflow-wrap: anywhere; display: flex; flex-direction: column; }
.tt-top { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; padding: .6rem 1.4rem; border-bottom: 1px solid var(--th-tinh-top-edge); color: var(--th-tinh-top-text); font-size: .95rem; }
.tt-top b { color: var(--th-tinh-text); font-weight: 700; }
.tt-ime { margin: .5rem 1.4rem 0; padding: .5rem .9rem; border: 2px solid var(--th-tinh-accent); border-radius: 6px; background: var(--th-tinh-ime-bg); color: var(--th-tinh-ime-text); }
.tt-main { flex: 1; display: flex; flex-direction: column; padding: 1rem 1.4rem; min-height: 0; }
.tt-keys { padding: .5rem 1.4rem .8rem; color: var(--th-tinh-keys-text); font-size: .9rem; border-top: 1px solid var(--th-tinh-keys-edge); }
.tt-keys kbd { display: inline-block; min-width: 1.6em; padding: 0 .35em; margin: 0 .15em; border: 1px solid var(--th-tinh-key-edge); border-bottom-width: 2px; border-radius: 4px; color: var(--th-tinh-key-text); font: 600 .85rem/1.5 "Be Vietnam Pro", system-ui, sans-serif; text-align: center; }
h1 { margin: 0 0 .4rem; font-size: 1.7rem; font-weight: 700; }
h2 { margin: 1rem 0 .4rem; font-size: 1.15rem; font-weight: 700; color: var(--th-tinh-heading); }
.tt-muted { color: var(--th-tinh-muted); }
.tt-note { min-height: 1.5em; margin: .6rem 0 0; padding: .5rem .8rem; border-left: 4px solid var(--th-tinh-accent); background: var(--th-tinh-note-bg); }
.tt-note:empty { display: none; }
.tt-source { font-size: .92rem; color: var(--th-tinh-source); }

/* Flex siblings keep their margins separate. Preserve the original paragraph spacing. */
.tt-home, .tt-card { display: flex; flex-direction: column; min-height: 0; }
.tt-home h1, .tt-card h1, .tt-home p, .tt-card p { margin-bottom: 0; }
.tt-home .tt-source { margin-top: 1rem; }
.tt-home .tt-rows { margin-top: .92rem; }
.tt-card .tt-kq { margin-top: 1rem; }
.tt-rows, .tt-kq { overflow-y: auto; grid-auto-rows: max-content; }
.tt-row .tt-progress { flex: none; max-width: 30%; }

/* Tĩnh Thất */
.tt-rows { list-style: none; margin: .8rem 0 0; padding: 0; display: grid; gap: .45rem; max-width: 60rem; }
.tt-row { display: flex; align-items: baseline; gap: .8rem; padding: .6rem .9rem; border: 2px solid var(--th-tinh-row-edge); border-radius: 8px; background: var(--th-tinh-row-bg); }
.tt-row .tt-num { min-width: 1.6rem; color: var(--th-tinh-accent); font-weight: 700; }
.tt-row .tt-title { font-weight: 700; }
.tt-row .tt-detail { color: var(--th-tinh-detail); font-size: .95rem; }
.tt-row .tt-progress { margin-left: auto; font-weight: 700; }
.tt-home .tt-row.tt-row--lesson { color: var(--th-text-title); min-height: 44px; }
.tt-home .tt-row.tt-row--lesson .tt-detail { color: var(--th-tinh-lesson-detail); }
.tt-home .tt-row.tt-row--lesson .tt-num { color: var(--th-tinh-lesson-number); }
.tt-row .tt-done { color: var(--th-tinh-text); border: 2px solid var(--th-tinh-text); border-radius: 999px; padding: 0 .5rem; font-size: .85rem; }
.tt-choice { display: inline-flex; gap: .4rem; align-items: baseline; }
.tt-choice b { padding: 0 .4rem; border-bottom: 2px solid var(--th-tinh-text); }

/* Khẩu Quyết */
.tt-kq { list-style: none; margin: .8rem 0 0; padding: 0; display: grid; gap: .5rem; max-width: 52rem; }
.tt-kq li { display: grid; grid-template-columns: minmax(0, min(9.5rem, 28vw)) minmax(0, min(10rem, 26vw)) minmax(0, 1fr) 2rem; align-items: baseline; gap: .8rem; padding: .55rem .9rem; border: 2px solid var(--th-tinh-row-edge); border-radius: 8px; background: var(--th-tinh-row-bg); }
.tt-kq li.is-current { border-color: var(--th-tinh-text); background: var(--th-tinh-current); }
.tt-kq li.is-done { opacity: .72; }
.tt-kq .tt-kq-word { font-size: 1.6rem; font-weight: 700; letter-spacing: .02em; }
.tt-kq .tt-kq-check { font-weight: 700; color: var(--th-tinh-text); }
.tt-ipa { font-family: "Noto Sans", "Charis SIL", "Be Vietnam Pro", system-ui, sans-serif; color: var(--th-tinh-ipa); }
.tt-typed { background: var(--kit-typing); color: var(--th-tinh-typed-ink); border-radius: 3px; }
.tt-first { text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 5px; }
.tt-err-word { animation: tt-err var(--th-t-med) var(--th-ease-in); }

/* Session */
.tt-session { flex: 1; display: flex; flex-direction: column; min-height: 0; }
.tt-hud { display: flex; flex-wrap: wrap; gap: .4rem 1.6rem; align-items: baseline; font-size: 1.05rem; }
.tt-hud .tt-time { font-size: 1.6rem; font-weight: 700; min-width: 4.5rem; }
.tt-hud .tt-minh-dots span { display: inline-block; width: .85rem; height: .85rem; margin-right: .2rem; border: 2px solid var(--th-tinh-text); border-radius: 50%; vertical-align: -1px; }
.tt-hud .tt-minh-dots span.is-typed { background: var(--th-tinh-text); }
.tt-topic { margin: .5rem 0 .2rem; font-size: 1.15rem; }
.tt-topic b { font-size: 1.35rem; color: var(--th-tinh-topic); }
.tt-water { position: relative; flex: 1; min-height: min(20rem, 38dvh); margin-top: .4rem; border-radius: 14px; overflow: hidden;
  background: repeating-linear-gradient(180deg, var(--th-tinh-ripple) 0 2px, transparent 2px 26px), linear-gradient(180deg, var(--th-tinh-water-top) 0%, var(--th-tinh-water-mid) 55%, var(--th-tinh-water-bottom) 100%);
  display: grid; grid-template-columns: repeat(var(--points), minmax(0, 1fr)); gap: 1rem; padding: 1.4rem 1.2rem 2.2rem; }
.tt-point { position: relative; display: flex; align-items: center; justify-content: center; }
.tt-point::after { content: ""; position: absolute; bottom: -1.3rem; left: 50%; width: 7.5rem; height: 1.1rem; transform: translateX(-50%); border-radius: 50%; border: 2px solid var(--th-tinh-point-edge); }
.tt-paper { position: relative; width: min(100%, 15.5rem); min-height: 7.2rem; padding: .7rem .8rem .9rem; border-radius: 6px; background: var(--th-tinh-paper-bg); color: var(--th-tinh-paper-ink);
  box-shadow: 0 6px 14px var(--th-tinh-paper-shadow); animation: tt-drift var(--th-t-slow) var(--th-ease-in); display: flex; flex-direction: column; gap: .2rem; }
.tt-paper .tt-icon { position: absolute; top: .45rem; right: .5rem; width: 1.6rem; height: 1.6rem; }
.tt-paper .tt-icon svg { width: 100%; height: 100%; }
.tt-paper .tt-word { font-size: 30px; font-weight: 700; line-height: 1.2; letter-spacing: .02em; padding-right: 1.6rem; }
.tt-paper .tt-meaning { font-size: .98rem; line-height: 1.3; color: var(--th-tinh-meaning); }
.tt-paper .tt-meaning .tt-ipa { color: var(--th-tinh-meaning-ipa); font-size: .9rem; }
.tt-paper .tt-life { margin-top: auto; height: 6px; border-radius: 3px; background: var(--th-tinh-life-track); overflow: hidden; }
.tt-paper .tt-life i { display: block; height: 100%; background: var(--th-tinh-life-fill); }
.tt-paper.look-minh { outline: 4px solid var(--th-tinh-minh-edge); outline-offset: 3px; box-shadow: 0 0 0 10px var(--th-tinh-minh-halo), 0 6px 14px var(--th-tinh-paper-shadow); }
.tt-paper.look-minh .tt-icon { color: var(--th-tinh-minh-icon); }
.tt-paper.look-other { border: 3px dashed var(--th-tinh-other-edge); background: var(--th-tinh-other-bg); }
.tt-paper.look-other .tt-icon { color: var(--th-tinh-other-icon); }
.tt-paper.look-tamma { background: linear-gradient(180deg, var(--th-tinh-tamma-top) 0%, var(--th-tinh-tamma-bottom) 100%); color: var(--th-tinh-tamma-text); border: 3px solid var(--th-tinh-tamma-edge); }
.tt-paper.look-tamma .tt-icon { color: var(--th-tinh-tamma-icon); }
.tt-paper.look-tamma .tt-life { background: var(--th-tinh-tamma-track); }
.tt-paper.look-tamma .tt-life i { background: var(--th-tinh-tamma-fill); }
.tt-paper.is-locked { box-shadow: 0 0 0 3px var(--kit-typing), 0 6px 14px var(--th-tinh-paper-shadow); }
.tt-paper.look-minh.is-locked { box-shadow: 0 0 0 10px var(--th-tinh-minh-halo), 0 0 0 3px var(--kit-typing), 0 6px 14px var(--th-tinh-paper-shadow); }
.tt-paper.in-grace .tt-life i { background: var(--kit-urgent); }
.tt-paper.tt-err { animation: tt-err var(--th-t-med) var(--th-ease-in); }
.tt-legend { display: flex; flex-wrap: wrap; gap: .5rem 1.4rem; margin-top: .7rem; color: var(--th-tinh-source); font-size: .92rem; }
.tt-legend span { display: inline-flex; align-items: center; gap: .4rem; }
.tt-legend i { display: inline-block; width: 1.5rem; height: 1rem; border-radius: 3px; background: var(--th-tinh-paper-bg); }
.tt-legend i.look-minh { outline: 3px solid var(--th-tinh-minh-edge); outline-offset: 2px; }
.tt-legend i.look-other { border: 2px dashed var(--th-tinh-other-edge); background: var(--th-tinh-other-bg); }
.tt-legend i.look-tamma { background: var(--th-tinh-tamma-legend); border: 2px solid var(--th-tinh-tamma-edge); }
.tt-legend svg { width: 1.1rem; height: 1.1rem; }

/* End */
.tt-end-score { font-size: 1.35rem; font-weight: 700; margin: .2rem 0; }
.tt-words { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); gap: .4rem .8rem; max-width: 64rem; }
.tt-words li { padding: .4rem .7rem; border: 2px solid var(--th-tinh-row-edge); border-radius: 6px; background: var(--th-tinh-row-bg); }
.tt-words li b { font-size: 1.15rem; }
.tt-words li.is-missed { border-style: dashed; }
.tt-linh-ngo { display: inline-block; margin-left: .6rem; padding: 0 .6rem; border: 2px solid var(--th-tinh-text); border-radius: 999px; }

@keyframes tt-drift { from { transform: translateY(-1.6rem); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes tt-err { 0% { outline: 3px solid var(--th-tinh-error); } 100% { outline: 3px solid transparent; } }
.tt-reduce *, .tt-reduce *::before, .tt-reduce *::after { animation: none !important; transition: none !important; }
@media (max-height: 760px) { .tt-paper { min-height: 6.4rem; } .tt-water { min-height: min(17rem, 36dvh); padding-top: 1rem; } h1 { font-size: 1.45rem; } }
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
  .tt-home .tt-row.tt-row--lesson { padding-block: 9px; }
  .tt-water { gap: min(1rem, 1vw); padding: 1dvh 1vw 2rem; }
}

${THEME_ART_CSS}
html[data-theme] .tt-home .tt-rows { padding-block-start: calc(var(--fade-size) + 6px); }
`;
