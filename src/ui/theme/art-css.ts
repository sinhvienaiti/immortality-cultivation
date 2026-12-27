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
html[data-theme] :is(.tt-keys,.ic-menu,.ic-settings,.ic-lpanel) kbd {
  border: 1px solid var(--th-edge-dim);
  border-radius: 6px;
  background: var(--th-bg-row);
}
html[data-theme] body :is(.ic-content, .ic-pace__list, .kit-qs__panel, .tt-rows, .tt-kq, .tt-end__body) {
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
::view-transition-old(root), ::view-transition-new(root) { animation-duration: var(--skin-fade,var(--th-t-slow)); }
[data-theme] [data-theme-art="panel"] {
  border: 1px solid var(--th-edge);
  border-radius: 26px;
  background: var(--th-bg-panel);
  box-shadow: var(--bong);
  --kit-urgent: var(--nguy);
  --kit-typing: var(--th-accent);
}
[data-theme] :is(.ic-menu__title, .ic-lpanel__title, .ic-shopmode .ic-shop__title, .ic-results__title:not(.ic-results__accessible-title), .tt-main h1:first-of-type) {
  position: relative; isolation: isolate; text-align: center; font-family: var(--th-font-display);
  font-weight: 600; color: var(--th-text-title);
  padding: calc(15px * var(--ui, 1)) calc(34px * var(--ui, 1)) calc(21px * var(--ui, 1));
}
[data-theme] :is(.ic-menu__title, .ic-lpanel__title, .ic-shopmode .ic-shop__title, .ic-results__title:not(.ic-results__accessible-title), .tt-main h1:first-of-type)::after {
  content: ""; position: absolute; inset: auto 0 0; height: 1px;
  background: linear-gradient(90deg,transparent,var(--to),transparent);
}
html[data-theme] body :is([data-tier="primary"], [data-tier="secondary"], [data-tier="quiet"]):not(input) {
  position: relative; isolation: isolate; border-radius: 12px; border: 1px solid var(--th-edge-dim);
  background: var(--th-bg-row); color: var(--th-text-title);
  min-height: 44px; box-sizing: border-box; cursor: pointer; scroll-margin-block: 6px;
  transition: transform var(--th-t-fast) var(--th-ease-out);
  &:active:not(:disabled) { transform:scale(.97) !important; }
  &:disabled { opacity: 1; color: var(--th-button-disabled); cursor: default; }
  &:is([data-tier="primary"], [data-tier="secondary"]) {
    border-radius: 999px; padding: 12px 28px; justify-content: center;
    &:not(.tt-row) { white-space: nowrap; }
  }
  &[data-tier="primary"] { background: var(--chinh), var(--th-bg-row); padding-inline: 33px; }
  &.tt-row { justify-content: start; padding-inline: 28px; }
  &.kit-qs__chip { display: inline-flex; align-items: center; padding-inline: max(12px, .65em); }
  &.ic-shop__act { padding-inline: 12px; }
  &:is([aria-pressed="true"],[aria-selected="true"],[aria-checked="true"]:not([role="switch"]),:has(> input:checked),input:checked + .kit-qs__chip) {
    background: var(--th-bg-row-hover);
    box-shadow: inset 0 0 0 2px var(--nhan);
  }
  &[data-target="true"] { outline: 2px dashed var(--th-accent-2); outline-offset: -5px; }
  &:is(:focus-visible,:hover,.is-focus,.is-cursor,.tt-row.is-selected,:has(> input:focus-visible),input:focus-visible + .kit-qs__chip,.kit-qs__opt:hover .kit-qs__chip):not(:disabled,:has(> input:disabled)) {
    z-index: 2; outline: 2px solid var(--th-accent); outline-offset: 1px;
  }
}
html[data-theme] .kit-qs__opt input { z-index: 3; }
html[data-theme] .ic-menu.ic-panel { background-color: var(--th-bg-page); }
html[data-theme] .tt-rows { padding-inline: 3%; }
html[data-theme][data-motion="reduce"] body [data-tier]:not(input):is(:active,:not(:active)) { transform:none !important; }
html[data-key-hints="off"] :is(.ic-legend:not([data-mode="bind"]),.ic-lpanel__keys,.ic-shop__legend,.ic-shop-handle kbd,.ic-slot4-choice kbd,.ic-loadout kbd,.ic-key-hint,.ic-bq__key,.ic-pace__key,.ic-pace__keys,.tt-keys) { display:none !important; }
@keyframes ic-screen { from { opacity:.45; } }
@keyframes ic-panel-in { from { opacity:.55; scale:.985; } }
@keyframes ic-fade { from { opacity:0; } }
html[data-theme] :is(.ic-menu,.ic-lpanel,.kit-qs__panel,.ic-slot4-choice,.ic-loadout,.ic-shop,.ic-wave) {
  animation:ic-panel-in var(--th-t-med) var(--th-ease-in);
}
html[data-theme] :is(.ic-pace,.tt-main,.ic-menu-veil) {
  animation:ic-screen var(--th-t-slow) var(--th-ease-in);
}
html[data-theme][data-motion="reduce"] :is(.ic-app,.tt-app) :is(.ic-menu,.ic-lpanel,.kit-qs__panel,.ic-slot4-choice,.ic-loadout,.ic-shop,.ic-wave,.ic-pace,.tt-main) {
  animation:ic-fade var(--th-t-fade) var(--th-ease-in) !important;
}
`;
