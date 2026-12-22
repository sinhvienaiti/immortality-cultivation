/** Radios paint their focus on the adjacent chip, not the transparent input. */
export function trackFocus(panel: HTMLElement): void {
  const paint = (event: FocusEvent, on: boolean) => {
    const el = event.target as HTMLElement;
    if (!el.matches('[data-tier="primary"],[data-tier="secondary"],[data-tier="quiet"]')) return;
    const surface = el.matches(".kit-qs__radio") ? el.nextElementSibling : el.closest(".ic-themes label") ?? el;
    surface?.classList.toggle("is-focus", on);
  };
  panel.addEventListener?.("focusin", event => paint(event, true));
  panel.addEventListener?.("focusout", event => paint(event, false));
}

/** Scroll hints follow both user scrolling and reflow after opening a panel. */
export function watchScrollEdges(box: HTMLElement): (() => void) | undefined {
  const view = box.ownerDocument.defaultView;
  if (!view?.ResizeObserver) return;
  const sync = (): void => {
    box.classList.toggle("th-scroll", box.scrollHeight > box.clientHeight);
    const remaining = box.scrollHeight - box.clientHeight - box.scrollTop;
    box.classList.toggle("is-scroll-top", box.scrollTop > 0.5);
    box.classList.toggle("is-scroll-bottom", remaining > 0.5);
  };
  box.addEventListener("scroll", sync, { passive: true });
  const resize = new view.ResizeObserver(sync);
  const mutation = new view.MutationObserver(sync);
  resize.observe(box);
  mutation.observe(box, { childList: true, subtree: true });
  return () => { resize.disconnect(); mutation.disconnect(); box.removeEventListener("scroll",sync); };
}

// Keep the panel and title cuts identical in the game and Meditation.
export const THEME_ART_CSS = `
html[data-theme] body :is(.ic-content, .ic-pace__list, .kit-qs__panel, .tt-rows, .tt-kq) {
  --fade-size: calc(24px * var(--ui, 1));
  scroll-padding-block: var(--fade-size);
  padding-block: var(--fade-size);
  &.kit-qs__panel { padding-block-start: calc(32px * var(--ui, 1)); }
  &.is-scroll-top { --fade-start: var(--fade-size); }
  &.is-scroll-bottom { --fade-end: var(--fade-size); }
  &.th-scroll:is(.is-scroll-top, .is-scroll-bottom) {
    mask-image: linear-gradient(to bottom, transparent, black var(--fade-start, 0px),
      black calc(100% - var(--fade-end, 0px)), transparent);
  }
}
::view-transition-old(root), ::view-transition-new(root) { animation-duration: var(--th-t-med); }
[data-theme] [data-theme-art="panel"] {
  border-image: var(--th-panel-img) var(--th-panel-slice) fill /
    calc(7px * var(--ui, 1)) calc(9px * var(--ui, 1)) stretch;
  background-color: var(--th-bg-panel);
  border-radius: 0;
}
[data-theme] :is(.ic-menu__title, .ic-lpanel__title, .ic-shopmode .ic-shop__title, .ic-results__title:not(.ic-results__accessible-title), .tt-main h1:first-of-type) {
  position: relative; isolation: isolate; text-align: center; font-family: var(--th-font-display);
  font-weight: 700; color: var(--th-text-title);
  padding: calc(15px * var(--ui, 1)) calc(34px * var(--ui, 1)) calc(21px * var(--ui, 1));
}
[data-theme] :is(.ic-menu__title, .ic-lpanel__title, .ic-shopmode .ic-shop__title, .ic-results__title:not(.ic-results__accessible-title), .tt-main h1:first-of-type)::before {
  content: ""; position: absolute; inset: 0 0 calc(7px * var(--ui, 1)); z-index: -1;
  border-image: var(--th-plaque-img) var(--th-plaque-slice) fill /
    calc(7px * var(--ui, 1)) calc(24px * var(--ui, 1)) stretch;
}
[data-theme] :is(.ic-menu__title, .ic-lpanel__title, .ic-shopmode .ic-shop__title, .ic-results__title:not(.ic-results__accessible-title), .tt-main h1:first-of-type)::after {
  content: ""; position: absolute; inset: auto 0 0; height: calc(6px * var(--ui, 1));
  border-image: var(--th-divider-img) var(--th-divider-slice) fill /
    calc(5px * var(--ui, 1)) calc(39px * var(--ui, 1)) 0 stretch;
}
/* Keep the xn34 button caps outside the hit area. The quiet rows, selected
   edge and focus halo all use the same geometry across the two entry points. */
html[data-theme] body :is([data-tier="primary"], [data-tier="secondary"], [data-tier="quiet"]):not(input) {
  position: relative; isolation: isolate; border-radius: 0; border-color: transparent;
  background: var(--th-bg-page); color: var(--th-text-title);
  min-height: 44px; box-sizing: border-box; cursor: pointer;
  transition: transform var(--th-t-fast) var(--th-ease-out);
  &:is(:focus-visible,:hover,.is-focus) { transition-timing-function:var(--th-ease-in); }
  &:active:not(:disabled) { transform:scale(.97) !important; }
  scroll-margin-block: 6px;
  --rim-inset: -1px;
  &::before, &::after {
    content: ""; position: absolute; pointer-events: none; inset: 0; z-index: -1;
  }
  &::before {
    border-image: var(--th-row-img) var(--th-row-slice) / 4px 8px stretch;
  }
  &:disabled { opacity: 1; cursor: default; }
  &:is([data-tier="primary"], [data-tier="secondary"]) {
    --rim-inset: 0;
    --btn-slice: var(--th-btn-secondary-slice);
    --btn-width: 8px 21px;
    --btn-inset: 5px 0;
    --btn-image: var(--th-btn-secondary-img);
    --btn-disabled: url("/assets/immortality-cultivation/ui/action-buttons-a/secondary-A-disabled.webp");
    --btn-hover: url("/assets/immortality-cultivation/ui/action-buttons-a/secondary-A-hover.webp");
    border: 0; padding: 12px 28px; justify-content: center;
    &:not(.tt-row) { white-space: nowrap; }
    &::before {
      border-image: var(--btn-image) var(--btn-slice) / var(--btn-width) / var(--btn-inset) stretch;
      filter: contrast(1.42) brightness(.8);
    }
    &:active::before { border-image-source: var(--btn-hover); }
    &:disabled::before { border-image-source: var(--btn-disabled); }
  }
  &[data-tier="primary"] {
    --btn-slice: var(--th-btn-primary-slice);
    --btn-width: 10px 26px;
    --btn-inset: 6px 0;
    --btn-image: var(--th-btn-primary-img);
    --btn-disabled: url("/assets/immortality-cultivation/ui/action-buttons-a/primary-A-disabled.webp");
    --btn-hover: url("/assets/immortality-cultivation/ui/action-buttons-a/primary-A-hover.webp");
    padding-inline: 33px;
  }
  /* Keep gold end caps out of the dark reading area of full-width rows. */
  &.ic-menu__item[data-tier="secondary"] { --btn-width: 8px 12px; --btn-inset: 5px 2px; }
  &.tt-row { --btn-width: 10px 12px; --btn-inset: 6px 2px; justify-content: start; padding-inline: 28px; }
  &.ic-menu__item[aria-pressed="true"] { padding-inline-start: 15px; }
  &.tt-row[data-tier="quiet"] { --rim-inset: -2px; }
  &.tt-row[aria-pressed="false"] :is(.tt-detail,.tt-num) { color: var(--th-text-title); }
  &.kit-qs__chip { display: inline-flex; align-items: center; padding-inline: max(12px, .65em); }
  &.ic-shop__act { padding-inline: 12px; }
  &:is([aria-pressed="true"],[aria-selected="true"],[aria-checked="true"]:not([role="switch"]),:has(> input:checked),input:checked + .kit-qs__chip) {
    border-image: var(--th-row-selected-img) var(--th-row-selected-slice) / 4px 8px stretch;
    /* Show only the centre jade of the supplied medallion at chip scale. */
    &:not(.tt-row)::before, &.tt-row .tt-num::before {
      content: ""; position: absolute; inset: 50% auto auto 3px;
      translate: 0 -50%; width: 6px; height: 6px; border-image: none;
      background: var(--th-mark-selected-img) center / 15px 15px no-repeat;
      filter: brightness(1.4) saturate(1.4);
    }
    &.tt-row .tt-num::before { left: 14px; }
  }
  &:is(.tt-row[aria-pressed="false"],.ic-word-choice[aria-pressed="false"],input:not(:checked) + .kit-qs__chip) {
    background-color: var(--th-tinh-row-bg); filter: brightness(.7);
  }
  &[data-target="true"] { outline: 2px dashed var(--th-accent-2); outline-offset: -5px; }
  &:is(:focus-visible,:hover,.is-focus,.is-cursor,.tt-row.is-selected,:has(> input:focus-visible),input:focus-visible + .kit-qs__chip,.kit-qs__opt:hover .kit-qs__chip):not(:disabled,:has(> input:disabled)) {
    z-index: 2; filter: none; box-shadow: 0 0 6px var(--th-accent);
    transform: scale(1.04);
    &:not([data-target]) { outline: none; }
    &::after {
      inset: var(--rim-inset);
      z-index: 1;
      border-image: var(--th-row-focus-img) var(--th-row-focus-slice) / 2px 4px stretch;
      filter: brightness(19) sepia(.28) drop-shadow(0 0 0 var(--th-text-title)) drop-shadow(0 0 0 var(--th-text-title));
    }
  }
}
html[data-theme] .kit-qs .kit-qs__opt input:checked + .kit-qs__chip[data-tier="quiet"] {
  color: var(--th-text-title); background: var(--th-bg-page); border-color: transparent;
}
html[data-theme] .kit-qs__opt input { z-index: 3; }
html[data-theme] .ic-menu.ic-panel { background-color: var(--th-bg-page); }
html[data-theme] .tt-rows { padding-inline: 3%; }
html[data-theme][data-motion="reduce"] body [data-tier]:not(input):is(:active,:not(:active)) { transform:none !important; }
html[data-key-hints="off"] :is(.ic-legend:not([data-mode="bind"]),.ic-lpanel__keys,.ic-shop__legend,.ic-shop-handle kbd,.ic-slot4-choice kbd,.ic-key-hint,.ic-bq__key,.ic-pace__key,.ic-pace__keys,.tt-keys) { display:none !important; }
@keyframes ic-screen { from { opacity:.45; } }
@keyframes ic-panel-in { from { opacity:.55; scale:.985; } }
@keyframes ic-fade { from { opacity:0; } }
html[data-theme] :is(.ic-menu,.ic-lpanel,.kit-qs__panel,.ic-slot4-choice,.ic-shop,.ic-wave) {
  animation:ic-panel-in var(--th-t-med) var(--th-ease-in);
}
html[data-theme] :is(.ic-pace,.tt-main,.ic-menu-veil) {
  animation:ic-screen var(--th-t-slow) var(--th-ease-in);
}
html[data-theme][data-motion="reduce"] :is(.ic-app,.tt-app) :is(.ic-menu,.ic-lpanel,.kit-qs__panel,.ic-slot4-choice,.ic-shop,.ic-wave,.ic-pace,.tt-main) {
  animation:ic-fade var(--th-t-fade) var(--th-ease-in) !important;
}
`;
