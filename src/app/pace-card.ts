// Source: games/dragon-hold/src/app/pace-card.ts @06cd4e6 (adapted: canon §4.3, D18 — a "chưa biết" row (25 WPM, re-measured after wave 1, D41); rows from typing-pace.ts paceChoices; its own keys while open (it comes before the match's key router): ↑ ↓, Enter, digits)
/**
 * The speed card (canon §4.3, D18): asks how fast the player types before the
 * first match (and again from the pause menu). Rows: the measured speed when
 * there is one, "Chưa biết" (25 WPM; the first match re-measures k after wave
 * 1), then presets. A row's digit picks it, ↑ ↓ move, Enter picks, a click
 * picks; the pick is remembered for the next visit (typing-pace.ts).
 * Owner: Lane 3.
 */
import { isComposingKey } from "../kit/input";
import { paperSheet } from "../ui/paper-ink";
import type { SeatProfile } from "../content/types";
import type { SkillProfile } from "../kit/balance/profile";
import { installStyle, node } from "../ui/learning-frame";
import { watchScrollEdges } from "../ui/theme/art-css";
import { paceChoices, rememberPick, type PaceChoice } from "./typing-pace";

export interface PaceCardChoice {
  readonly profile: SeatProfile;
  /** "Chưa biết": k is recomputed after wave 1 (D41). */
  readonly unknown: boolean;
}

export interface PaceCardOptions {
  readonly beforeModes?: boolean;
  /** The stored `.skill` profile (storage.ts loadSkill): its measured speed is the first row. */
  readonly skill?: SkillProfile | null;
  /** The last pick (typing-pace.ts readPaceMemory), preselected when nothing was measured. */
  readonly lastPick?: number | null;
  /** Remember the pick (default true; tests pass false). */
  readonly remember?: boolean;
  readonly blocked?: () => boolean;
}

const STYLE_ID = "ic-pace-card-style";
const CSS = `
html[data-theme] .ic-app:has(.ic-pace) #ic-canvas { visibility:hidden; }
html[data-theme] .ic-pace {
  position: fixed; left: 50%; top: 50%; translate: -50% -50%; z-index: 80;
  width: min(92vw, 41rem); max-height: calc(100dvh - 32px); pointer-events: auto;
  box-sizing: border-box; padding: 22px 28px; display: grid; gap: 8px;
  grid-template-rows: auto auto minmax(0,1fr) auto auto;
  color: var(--th-text-title); font: 500 max(16px, 18px * var(--ic-text-scale))/1.35 var(--kit-font-battle);
}
.ic-pace__back { justify-self:center; padding:.45em 1.5em; font:inherit; color:inherit }
.ic-pace__title { font: 600 1.4em/1.25 var(--th-font-display); text-align: center; padding: 12px 24px;
  border-bottom:1px solid var(--th-edge-dim); }
.ic-pace__lead, .ic-pace__keys { text-align: center; font-size: max(16px, .94em); }
.ic-pace__list { display:grid; grid-auto-rows:max-content; gap:6px; padding-inline: 4%; min-height:0; overflow:auto; }
html[data-theme] body .ic-pace__row[data-tier] { display:grid; grid-template-columns:auto 1fr; column-gap:16px;
  align-items:center; min-height:60px; cursor:pointer; padding:6px 16px; border:0; font:inherit; text-align:left; }
.ic-pace__key { grid-row:span 2; font-weight:800; color:var(--th-price); }
.ic-pace__label { font-weight:700; }
.ic-pace__hint { grid-column:2; font-size:max(16px, .88em); color:var(--th-text-muted); }
html[data-key-hints="off"] .ic-pace__row :is(.ic-pace__label,.ic-pace__hint) { grid-column:1/-1; }
`;

/** The digit that picks row `index` (1–9), or "" past 9. */
export const rowDigit = (index: number): string => (index < 9 ? String(index + 1) : "");

/** Shows the card in `host` and resolves with the pick; the card removes itself. */
export function showPaceCard(host: HTMLElement, options: PaceCardOptions = {}): Promise<PaceCardChoice | null> {
  const doc = host.ownerDocument;
  const view = doc.defaultView;
  installStyle(doc, STYLE_ID, CSS);
  const { choices, selected } = paceChoices(options.skill, options.lastPick);
  const card = node(doc, "section", "ic-pace");
  card.dataset.themeArt = "panel";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-label", "Typing speed");
  const list = node(doc, "div", "ic-pace__list");
  card.append(
    node(doc, "div", "ic-pace__title", "How fast do you type?"),
    node(
      doc,
      "div",
      "ic-pace__lead",
      "Your speed sets the pace and word length. Pick \"Not sure\" to check your speed after wave 1.",
    ),
    list,
    node(doc, "div", "ic-pace__keys", options.beforeModes ? "↑ ↓ Select · Enter Choose mode" : "↑ ↓ Select · Enter Start"),
  );
  const back = node(doc, "button", "ic-pace__back", "Esc · Back");
  back.type = "button";
  back.dataset.tier = "quiet";
  card.append(back);
  const sheet = paperSheet(card, "pace");
  sheet.open();
  host.append(card);
  const unwatch = watchScrollEdges(list);
  let index = selected;
  return new Promise((resolve) => {
    const rows = choices.map((choice: PaceChoice, k) => {
      const row = node(doc, "button", "ic-pace__row");
      row.type = "button";
      row.dataset.tier = "quiet";
      row.dataset.row = String(k);
      row.dataset.wpm = String(choice.profile.e);
      row.dataset.unknown = String(choice.unknown);
      row.append(node(doc, "span", "ic-pace__key", rowDigit(k)), node(doc, "span", "ic-pace__label", choice.label), node(doc, "span", "ic-pace__hint", choice.hint));
      row.addEventListener("click", e => pick(k, e));
      row.addEventListener("pointerenter", () => select(k));
      return row;
    });
    list.replaceChildren(...rows);
    function select(next: number): void {
      index = (next + rows.length) % rows.length;
      rows.forEach((row, k) => {
        row.classList.toggle("is-on", k === index);
        if (k === index) row.setAttribute("aria-current", "true");
        else row.removeAttribute("aria-current");
      });
      rows[index]?.focus?.({ preventScroll: true });
      rows[index]?.scrollIntoView?.({ block: "nearest" });
    }
    back.addEventListener("click", e => pick(null, e));
    function pick(k: number | null, click?: MouseEvent): void {
      const choice = k === null ? null : choices[k];
      if (choice === undefined) return;
      view?.removeEventListener("keydown", onKey, { capture: true });
      unwatch?.();
      if (click?.detail && view) {
        // The second down targets a different element once the card has gone.
        const guard = (e: MouseEvent) => {
          if (e.detail && Math.hypot(e.clientX - click.clientX, e.clientY - click.clientY) < 8) {
            e.preventDefault();
            e.stopImmediatePropagation();
          }
        };
        view.addEventListener("click", guard, true);
        view.setTimeout(() => view.removeEventListener("click", guard, true), 450);
      }
      sheet.close();
      card.remove();
      if (!choice) return resolve(null);
      if (options.remember !== false && !choice.unknown) rememberPick(choice.profile.e);
      resolve({ profile: choice.profile, unknown: choice.unknown });
    }
    function onKey(event: KeyboardEvent): void {
      if (options.blocked?.() || event.defaultPrevented || isComposingKey(event) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === "Escape") { if (!event.repeat) pick(null); }
      else if (event.code === "Tab") {
        const next = doc.activeElement === back ? (event.shiftKey ? rows.length - 1 : 0) : index + (event.shiftKey ? -1 : 1);
        if (next < 0 || next >= rows.length) back.focus();
        else select(next);
      }
      else if (event.code === "ArrowUp") select(index - 1);
      else if (event.code === "ArrowDown") select(index + 1);
      else if (event.code === "Enter" || event.code === "NumpadEnter") { if (!event.repeat) pick(doc.activeElement === back ? null : index); }
      else if (/^Digit[1-9]$/.test(event.code)) { if (!event.repeat) pick(Number(event.code.slice(5)) - 1); }
      else return;
      event.preventDefault();
      event.stopPropagation();
    }
    view?.addEventListener("keydown", onKey, { capture: true });
    select(index);
  });
}
