import { menuIcon } from "./key-legend";
import { installStyle, node } from "./learning-frame";

const STYLE_ID = "ic-panel-style";
/** Review panel presentation, shown only between waves. */
export const PANEL_CSS = `
.ic-lpanel {
  position: fixed; left: 50%; top: calc(var(--bar-top) / 2); translate: -50% -50%; z-index: 60; box-sizing: border-box;
  max-height: calc(var(--bar-top) - 16px); overflow-y: auto; scroll-padding-block: 14px;
  width: min(92vw, calc(640px * var(--ui, 1))); padding: calc(20px * var(--ui, 1)) calc(30px * var(--ui, 1));
  display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; gap: calc(10px * var(--ui, 1)); pointer-events: auto;
  color: var(--th-text); font-family: var(--kit-font-battle); text-align: center; outline: none;
  --review-body: calc(max(18px, 18px * var(--ui, 1)) * var(--ic-text-scale, 1));
  --review-caption: calc(max(14px, 14px * var(--ui, 1)) * var(--ic-text-scale, 1));
}
.ic-lpanel:focus-visible { outline: 2px solid var(--nhan); }
.ic-lpanel[hidden] { display: none; }
.ic-lpanel__title { font-size: calc(22px * var(--ui, 1) * var(--ic-text-scale, 1)); letter-spacing: .04em; }
.ic-lpanel__step { font-size: var(--review-caption); color: var(--th-text-muted); }
.ic-lpanel__word { font: 700 calc(40px * var(--ui, 1) * var(--ic-text-scale, 1))/1.2 var(--th-font-display); color: var(--th-text-title); }
.ic-lpanel__ipa { font-family: var(--kit-font-ipa); color: var(--th-text-muted); }
.ic-lpanel__word:empty, .ic-lpanel__ipa:empty, .ic-lpanel__mean:empty, .ic-lpanel__choices:empty, .ic-lpanel__result:empty { display: none; }
.ic-lpanel__mean, .ic-lpanel__ipa, .ic-lpanel__result { font-size: var(--review-body); line-height: 1.3; }
.ic-lpanel__answer { min-height: calc(44px * var(--ui, 1)); font-size: calc(32px * var(--ui, 1)); font-weight: 700; letter-spacing: 0.12em; color: var(--kit-typing); }
.ic-lpanel__answer:empty { display: none; }
.ic-lpanel__answer .b { color: var(--th-review-blank); }
.ic-lpanel__answer .x { color: var(--th-review-wrong); text-decoration: underline wavy var(--th-review-wavy); }
.ic-lpanel__choices { display: grid; gap: 7px; width: 100%; }
.ic-lpanel button { display: flex; align-items: center; gap: 10px; font: 700 var(--review-body)/1.25 var(--kit-font-battle); }
.ic-lpanel__choice { padding: 7px 18px; border: 0; text-align: left; }
.ic-lpanel__result { font-weight: 700; }
.ic-lpanel__result.is-right { color: var(--kit-typing); }
.ic-lpanel__result.is-wrong { color: var(--th-review-wrong); }
.ic-lpanel__actions, .ic-lpanel__keys { display: flex; justify-content: center; flex-wrap: wrap; gap: 12px 22px; }
.ic-lpanel__actions { margin-block: 10px; }
.ic-lpanel__keys { font-size: var(--review-caption); color: var(--th-text-muted); gap: 5px 16px; }
.ic-lpanel__keys span { white-space: nowrap; }
@media (max-height: 800px) {
  .ic-lpanel:has(.ic-lpanel__choice) {
    & .ic-lpanel__keys { display: none; }
    gap: 4px; padding-block: 12px;
    & .ic-lpanel__actions { margin-block: 6px; }
    & .ic-lpanel__choice { padding-block: 5px; }
    /* Give the correction and the Close button room alongside wrapped answers. */
    &:has(.is-wrong) {
      gap: 3px;
      & .ic-lpanel__word { font-size: calc(32px * var(--ui, 1) * var(--ic-text-scale, 1)); }
      & :is(.ic-lpanel__ipa, .ic-lpanel__mean, .ic-lpanel__result) { font-size: var(--review-caption); }
      & .ic-lpanel__choice { font-size: calc(16px * var(--ic-text-scale, 1)); padding-block: 3px; }
      & .ic-lpanel__actions { margin-block: 5px; }
    }
  }
}
`;

export interface PanelBox {
  readonly root: HTMLElement;
  readonly title: HTMLElement;
  readonly step: HTMLElement;
  readonly word: HTMLElement;
  readonly ipa: HTMLElement;
  readonly mean: HTMLElement;
  readonly choices: HTMLElement;
  readonly answer: HTMLElement;
  readonly result: HTMLElement;
  readonly listen: HTMLButtonElement;
  readonly actions: HTMLElement;
  readonly submit: HTMLButtonElement;
  readonly close: HTMLButtonElement;
  readonly keys: HTMLElement;
}

/** The DOM of a learning panel (review card), hidden until opened. */
export function panelBox(host: HTMLElement, label: string): PanelBox {
  const doc = host.ownerDocument;
  installStyle(doc, STYLE_ID, PANEL_CSS);
  const root = node(doc, "div", "ic-lpanel");
  root.hidden = true;
  root.tabIndex = -1;
  root.dataset.themeArt = "panel";
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", label);
  const listen = node(doc, "button", "ic-lpanel__listen");
  const submit = node(doc, "button", "ic-lpanel__submit");
  const close = node(doc, "button", "ic-lpanel__close");
  listen.type = submit.type = close.type = "button";
  listen.dataset.tier = close.dataset.tier = "secondary";
  submit.dataset.tier = "primary";
  listen.setAttribute("aria-label", "Listen again");
  listen.append(menuIcon(doc, "listen"), doc.createTextNode("Listen"));
  const box: PanelBox = {
    root,
    title: node(doc, "div", "ic-lpanel__title"),
    step: node(doc, "div", "ic-lpanel__step"),
    word: node(doc, "div", "ic-lpanel__word"),
    ipa: node(doc, "div", "ic-lpanel__ipa"),
    mean: node(doc, "div", "ic-lpanel__mean"),
    choices: node(doc, "div", "ic-lpanel__choices"),
    answer: node(doc, "div", "ic-lpanel__answer"),
    result: node(doc, "div", "ic-lpanel__result"),
    listen, submit, close,
    actions: node(doc, "div", "ic-lpanel__actions"),
    keys: node(doc, "div", "ic-lpanel__keys"),
  };
  root.append(box.title, box.step, box.word, box.ipa, box.mean, box.listen, box.choices, box.answer, box.result, box.actions, box.keys);
  host.append(root);
  return box;
}

/** Letters typed against a target: each letter that differs is marked, blanks for the rest. */
export function drawAnswer(doc: Document, target: HTMLElement, typed: string, length: number, against?: string): void {
  const parts: Node[] = [];
  for (let k = 0; k < typed.length; k += 1) {
    const ch = typed[k]!;
    if (against !== undefined && ch !== against[k]) parts.push(node(doc, "span", "x", ch));
    else parts.push(doc.createTextNode(ch));
  }
  parts.push(node(doc, "span", "b", "_".repeat(Math.max(0, length - typed.length))));
  target.replaceChildren(...parts);
}

