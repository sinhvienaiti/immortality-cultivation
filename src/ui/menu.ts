import { trackFocus } from "./theme/art-css";
import type { UiSound } from "../audio/hooks";
import type { KeyPanel } from "../app/input-router";
import { SHOP_MODE, type KeyAction } from "../content/rules";
import { el, keyCap } from "./skin";
import type { Preset } from "../content/types";
import { ACTION_LABELS, REMAPPABLE, SOUL_CONTROLS, keyFor, type Keymap } from "./settings/model";
import { sceneRoot } from "./theme/paintings";
import { keyLegend } from "./key-legend";

export type PauseMenu = KeyPanel & { open(cursor?: number): void; close(): void; dispose(): void };

export const PRESET_LABELS: Record<Preset, string> = {
  relax: "Relax", balanced: "Balanced", challenge: "Challenge", learn: "Learn",
};

export interface MenuSettings { readonly keymap: Keymap; readonly souls?: boolean }
export interface MenuCallbacks {
  settings?(): MenuSettings;
  onQuick?(panel: "settings"): void;
  onContinue?(): void;
  onRestart?(): void;
  onRetreat?(): void;
}
export const MENU_ITEMS = [
  { id: "continue", label: "Resume", icon: "resume", tier: "primary" },
  { id: "settings", label: "Settings", icon: "settings", tier: "quiet" },
  { id: "knowhow", label: "Controls", icon: "know-how", tier: "quiet" },
  { id: "restart", label: "Restart", icon: "restart", tier: "quiet" },
  { id: "retreat", label: "Quit run", icon: "quit-home", tier: "quiet" },
] as const;

export class MenuModel {
  isOpen = false;
  cursor = 0;
  page: "main" | "knowhow" = "main";
  hint = "";
  private until = -1;
  private pending?: "restart" | "retreat";
  constructor(private readonly callbacks: MenuCallbacks = {}) {}
  open(cursor = 0) {
    this.isOpen = true;
    this.page = "main";
    this.select(cursor);
  }
  close() { this.isOpen = false; }
  select(index: number) {
    this.cursor = index;
    this.hint = "";
    this.until = -1;
    this.pending = undefined;
  }
  handleAction(action: KeyAction, now: number): boolean {
    if (!this.isOpen) return false;
    if (this.page === "knowhow") {
      if (action === "escape") this.page = "main";
      return true;
    }
    if (action === "escape" && this.pending) {
      this.select(this.cursor);
      return true;
    }
    const n = MENU_ITEMS.length;
    if (action === "arrow-down" || action === "arrow-up") {
      this.select((this.cursor + (action === "arrow-down" ? 1 : -1) + n) % n);
    } else if (action === "enter" || action === "escape") {
      const id = action === "escape" ? "continue" : MENU_ITEMS[this.cursor]!.id;
      if (id === "knowhow") this.page = "knowhow";
      else if ((id === "restart" || id === "retreat") && (this.pending !== id || now > this.until)) {
        this.pending = id;
        this.until = now + SHOP_MODE.confirmMs;
        this.hint = id === "restart" ? "Confirm to restart this run." : "Confirm to quit. Keep half your Beast Cores and all study progress.";
      } else {
        this.close();
        if (id === "continue") this.callbacks.onContinue?.();
        if (id === "settings") this.callbacks.onQuick?.("settings");
        if (id === "restart") this.callbacks.onRestart?.();
        if (id === "retreat") this.callbacks.onRetreat?.();
      }
    }
    return true;
  }
}
export interface MenuOptions extends MenuCallbacks {
  now?: () => number;
  onSound?: (id: UiSound) => void;
}
export function createMenu(host: HTMLElement, options: MenuOptions = {}): PauseMenu & { model: MenuModel } {
  const model = new MenuModel(options);
  const doc = host.ownerDocument;
  const veil = el(doc, "div", "ic-menu-veil");
  veil.hidden = true;
  const panel = el(doc, "section", "ic-panel ic-menu");
  const painting = el(doc, "div", "ic-painting");
  painting.setAttribute("aria-hidden", "true");
  veil.dataset.scene = "pause";
  veil.append(painting);
  panel.dataset.themeArt = "panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  const title = el(doc, "h2", "ic-menu__title");
  const list = el(doc, "div", "ic-menu__list");
  const hint = el(doc, "div", "ic-menu__hint");
  hint.setAttribute("role", "status");
  const legend = el(doc, "div", "ic-legend");
  panel.append(title, list, hint, legend);
  veil.append(panel);
  host.append(veil);
  trackFocus(panel);

  // Start loading navigation icons before the first Escape, then reuse the buttons.
  const actions = MENU_ITEMS.map((item, i) => {
    const button = el(doc, "button", "ic-menu__item");
    button.dataset.tier = item.tier;
    const icon = el(doc, "span", "ic-nav-icon");
    icon.setAttribute("aria-hidden", "true");
    const mask = el(doc, "img");
    mask.src = sceneRoot + item.icon + ".webp";
    icon.style.maskImage = 'url("' + mask.src + '")';
    button.append(icon, el(doc, "span", "", item.label));
    button.onfocus = () => {
      if (model.cursor !== i) {
        model.select(i);
        hint.textContent = "";
        if (legend.dataset.mode === "confirm") keyLegend(legend, "pause", legendMap);
      }
    };
    button.onpointermove = event => {
      if (event.pointerType === "mouse" && model.cursor !== i) button.focus({ preventScroll: true });
    };
    button.onclick = () => { button.focus(); act("enter"); };
    return button;
  });

  // Keep the common Pause path ready. Help and remapping change the legend.
  let legendMap = options.settings?.().keymap ?? {};
  keyLegend(legend, "pause", legendMap);
  list.append(...actions);
  const back = el(doc, "button", "ic-help-back", "Back");
  back.dataset.tier = "primary";
  back.onclick = () => act("escape");
  function draw() {
    veil.hidden = !model.isOpen;
    if (veil.hidden) return;
    const settings = options.settings?.();
    const map = settings?.keymap ?? {};
    const help = model.page === "knowhow";
    title.textContent = help ? "Controls" : "Paused";
    panel.setAttribute("aria-label", title.textContent);
    hint.textContent = model.hint;
    list.classList.toggle("ic-help", help);
    const mode = help ? "help" : "pause";
    if (map !== legendMap || legend.dataset.mode !== mode) {
      legendMap = map;
      keyLegend(legend, mode, map);
    }
    if (help) {
      list.replaceChildren();
      for (const action of settings?.souls ? SOUL_CONTROLS : REMAPPABLE) {
        const line = el(doc, "div");
        line.append(el(doc,"span","",ACTION_LABELS[action]), el(doc,"kbd","",keyCap(keyFor(action,map))));
        list.append(line);
      }
      list.append(el(doc,"p","","Change keys in Settings › Controls"));
      panel.append(back);
      back.focus({preventScroll:true});
      list.scrollTop = 0;
      return;
    }
    back.remove();
    if (list.firstElementChild !== actions[0]) list.replaceChildren(...actions);
    actions[model.cursor]?.focus({preventScroll:true});
  }
  function act(action: KeyAction) {
    const page = model.page, index = model.cursor;
    if (page === "knowhow") {
      if (action === "enter") action = "escape";
      if (action === "arrow-up" || action === "arrow-down") list.scrollBy(0, action === "arrow-up" ? -60 : 60);
    }
    if (!model.handleAction(action, options.now?.() ?? performance.now())) return false;
    if (!model.isOpen) options.onSound?.("ui-panel-close");
    else if (page !== model.page) options.onSound?.(action === "escape" ? "ui-back" : "ui-panel-open");
    else if (index !== model.cursor) options.onSound?.("ui-cursor-move");
    else if (model.hint) options.onSound?.("ui-notify");
    if (index !== model.cursor) (list.children[model.cursor] as HTMLElement).focus();
    else if (page !== model.page || !model.isOpen) draw();
    hint.textContent = model.hint;
    if (model.isOpen && model.page === "main") {
      const mode = model.hint ? "confirm" : "pause";
      if (legend.dataset.mode !== mode) keyLegend(legend, mode, legendMap);
    }
    return true;
  }
  return {
    model, get isOpen() { return model.isOpen; },
    open(cursor) { model.open(cursor); draw(); options.onSound?.("ui-panel-open"); },
    close() { if (model.isOpen) options.onSound?.("ui-panel-close"); model.close(); draw(); },
    handleLetter: () => false, handleAction: act,
    dispose() { veil.remove(); },
  };
}
export { keyFor } from "./settings/model";
