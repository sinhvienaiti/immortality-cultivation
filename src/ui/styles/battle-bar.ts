// Standard five-skill bar. The separate wing layout owns its pouch and positions.
export const BATTLE_BAR_CSS = `
.ic-hud-wings .ic-bq__slot-icon { display:none }
.ic-bq:not(.ic-hud-wings) {
  --label:max(14px, calc(14px * var(--ic-text-scale)));
  --disc:72px;
  --ink:var(--hud-ivory);
  --item:52px;
  --gap:clamp(8px, .72vw, 14px);
  left:1.65vw; right:1.65vw; bottom:clamp(8px,2vh,24px);
  padding:0; gap:var(--gap); overflow:visible; border:0; background:none;
  grid-template-columns:repeat(5,minmax(0,1fr)) max-content;
  color:var(--ink); align-items:center;
  & .ic-bq__cell {
    border:none; background:none; border-radius:0; opacity:1; align-items:center;
    isolation:isolate; padding:4px 20px 4px 6px; column-gap:24px; row-gap:0;
    height:90px; grid-template-columns:var(--disc) minmax(0,1fr); justify-items:start;
    grid-template-rows:minmax(18px,max-content) minmax(24px,max-content); font-size:var(--label);
  }
  & :is(.ic-bq__slot-icon,.ic-bq__ring,.ic-bq__ready) {
    grid-area:1/1/3/2; margin-block:-24px; align-self:center; justify-self:center; width:var(--disc); aspect-ratio:1;
    border-radius:50%; position:relative;
  }
  & .ic-bq__slot-icon {
    background:center / 82% no-repeat;
    filter:drop-shadow(0 1px 2px var(--hud-outline));
  }
  & .ic-bq__slot-icon::after, & .ic-bq__item::after {
    content:""; position:absolute; inset:-2px; pointer-events:none; border-radius:50%;
    background:var(--hud-ring) center / contain no-repeat; box-shadow:inset 0 0 0 1px var(--to);
    filter:drop-shadow(0 0 1px var(--hud-outline));
  }
  & .ic-bq__ring { overflow:hidden; }
  & .ic-bq__item .ic-bq__ring {margin:0}
  & .ic-bq__cell[data-state="dim"]:not(:has(.ic-bq__letter:not([hidden]))):has(.ic-bq__note:empty) .ic-bq__name {grid-row:1/3}
  & .ic-bq__ring > i { background:var(--battle-cool); }
  & .ic-bq__name, & .ic-bq__note {
    grid-area:1/2; font:600 var(--label)/1.25 "Be Vietnam Pro",sans-serif; color:var(--ink);
    white-space:normal; overflow:visible; letter-spacing:normal; text-wrap:balance;
  }
  & .ic-bq__word-float, & .ic-bq__note {grid-area:2/2}
  & .ic-bq__cell:not(.ic-bq__item) :is(.ic-bq__name,.ic-bq__note,.ic-bq__letter) {
    -webkit-text-stroke:var(--hud-stroke); paint-order:stroke fill; text-shadow:var(--hud-shadow);
  }
  & .ic-bq__word {color:var(--ink); font-size:calc(30px * var(--ic-text-scale)); opacity:1}
  & .ic-bq__cell:not(.ic-bq__item) .ic-bq__letter {
    text-shadow:0 1px .35em color-mix(in srgb,var(--hud-outline) 35%,transparent);
  }
  /* Retain the chosen face and engraving over opaque, outlined type. */
  & .ic-word-ink {opacity:.14}
  & .is-next .ic-word-ink {display:none}
  & :is([data-state="cooldown"],.is-preview,.is-cooling) :is(.ic-bq__name,.ic-bq__note) {
    color:var(--hud-cooling); font-weight:600;
  }
  & :is(.has-energy,.is-ultimate-ready) :is(.ic-bq__name,.ic-bq__note) {
    color:var(--hud-ready); font-weight:800;
  }
  & .is-typing .ic-bq__name {color:var(--hud-jade); font-weight:800}
  & .ic-bq__cell:not(.ic-bq__item) .ic-bq__word-float:not(:has(.ic-bq__letter:not([hidden]))),
  & .ic-bq__note:empty, & .has-meaning:not(.is-typing) .ic-bq__note {display:none}

  & .ic-bq__cell:not(.has-meaning,.has-energy):has(.ic-bq__note:not(:empty)) .ic-bq__word-float { display:none }
  & :is(.is-typing.has-meaning,.has-energy) .ic-bq__note {
    position:absolute; grid-area:auto; bottom:calc(100% + 6px); left:50%; transform:translateX(-50%);
    width:max-content; max-width:calc(100% - 6px); box-sizing:border-box; padding:7px 14px;
    text-align:center; overflow-wrap:anywhere;
  }
  & .ic-bq__badge {
    top:auto; bottom:6px; left:calc(6px + var(--disc) / 2); right:auto; transform:translateX(-50%);
    font-size:var(--label); color:var(--th-keycap-ink); background:var(--th-keycap-paper); border-radius:8px; z-index:2;
  }
  & .is-typing .ic-bq__word:not(.keeps-letters) .ic-bq__letter.is-done::after {
    content:""; position:absolute; visibility:visible; inset:auto 0 0; height:3px;
    background:var(--hud-jade);
  }
  & .ic-bq__word.is-hinting {--next-ink:currentColor}
  & .is-typing .ic-bq__letter.is-next {
    -webkit-text-fill-color:var(--next-ink,var(--hud-jade)); font-weight:800;
    text-decoration:underline solid var(--hud-jade) 2px; text-underline-offset:.12em;
  }
  & .ic-bq__cell .ic-bq__letter.is-error {
    -webkit-text-fill-color:var(--hud-danger); font-weight:900;
    text-decoration:underline double var(--hud-danger); text-underline-offset:.12em;
  }
  & .ic-bq__items {align-items:center; gap:var(--gap); padding:0; border:0}
  & .ic-bq__item {
    grid-template-columns:1fr; grid-template-rows:1fr; padding:0; width:var(--item); height:var(--item);
    background:var(--item-art) center / 78% no-repeat; border-radius:50%;
  }
  & .ic-bq__item .ic-bq__ring { position:absolute; inset:0; width:100%; }
  & .ic-bq__item .ic-bq__name, & .ic-bq__item .ic-bq__word-float {
    display:block; position:absolute; grid-area:auto; right:-4px; bottom:-6px;
    font-size:0; z-index:2; line-height:1; overflow:visible;
  }
  & .ic-bq__item .ic-bq__word-float { top:-6px; bottom:auto; left:-4px; right:auto }
  & .ic-bq__item .ic-bq__word:empty {display:none}
  & .ic-bq__item :is(.ic-bq__word,.ic-bq__key) {
    display:inline-block; font:700 var(--label)/1.4 "Be Vietnam Pro"; color:var(--th-keycap-ink);
    background:var(--th-keycap-paper); border-radius:99px; padding:0 5px; font-variant-numeric:tabular-nums;
  }
  & .ic-bq__extras:not(:empty) {
    display:flex; gap:8px; position:absolute; right:0; bottom:calc(100% + 10px);
  }
  & .ic-bq__extras .ic-bq__cell {
    grid-template-columns:1fr; justify-items:center; padding-inline:12px;
    /* Three temporary words stay to the right of the hero at both play sizes. */
    width:clamp(160px,14vw,310px); column-gap:0;
  }
  & .ic-bq__extras :is(.ic-bq__name,.ic-bq__word-float,.ic-bq__note) {grid-column:1}
  &:has(.ic-bq__extras:not(:empty)) .ic-bq__words :is(.is-typing.has-meaning,.has-energy) .ic-bq__note {bottom:calc(100% + 106px)}
  & .ic-bq__extras .is-typing.has-meaning .ic-bq__note {grid-area:auto}
  &.is-stacked {
    --disc:clamp(44px,3.6vw,56px);
    --label:max(14px,calc(clamp(12px, .86vw, 14px) * var(--ic-text-scale)));
  }
  &.is-stacked .ic-bq__words .ic-bq__cell {
    padding:6px 10px; column-gap:24px; height:auto; min-height:calc(var(--disc) + 18px + 39px * var(--ic-text-scale));
    grid-template-rows:minmax(var(--disc),max-content) 1fr;
  }
  &.is-stacked .ic-bq__words :is(.ic-bq__ring,.ic-bq__ready,.ic-bq__slot-icon) {grid-row:1; margin:0}
  &.is-stacked .ic-bq__words :is(.ic-bq__word-float,.ic-bq__note) {grid-column:1/-1; justify-self:center; text-align:center}
  &.is-stacked .ic-bq__words .ic-bq__badge {bottom:auto;top:1px;left:calc(10px + var(--disc) / 2)}
  &.is-stacked .ic-bq__words .ic-bq__name {overflow-wrap:anywhere}
  &.is-see-through .ic-bq__slot-icon {opacity:.72}
}
.ic-quyet.is-hushed .ic-bq .is-typing .ic-bq__letter.is-done::after {visibility:hidden}
html[data-word-contrast=high] .ic-bq:not(.ic-hud-wings) {
  --th-text-title:var(--hud-ivory); --th-text-muted:var(--hud-ivory); --th-negative:var(--hud-danger);
  & .ic-bq__cell:not(.ic-bq__item), & .ic-bq__note:not(:empty) {background:var(--hud-outline); border-radius:14px}
  & .ic-word-ink {display:none}
  & .is-typing .ic-bq__letter.is-next:not(.is-error) {-webkit-text-fill-color:var(--ink)}
}
`;
