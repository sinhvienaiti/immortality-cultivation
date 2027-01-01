import type { MenuSound } from "./catalog";
import { isComposingKey } from "../kit/input/keys";
import type { SoundLevels, UiSound } from "./hooks";

interface UiDelegateOptions {
  /** Null disables input feedback for this surface. */
  levels: () => Pick<SoundLevels, "muted" | "master" | "ui"> | null;
  play: (id: UiSound) => void;
  hover?: (id: UiSound, gainDb: number) => void;
  menu?: (name: MenuSound) => void;
  mouseOnly?: boolean;
}

const CONTROL = 'button, a[href], input, select, [role="button"], [role="tab"], [role="switch"], [role="radio"], [role="option"], .tt-row, .ic-ime';
const PANEL = 'dialog[open], [role="dialog"], [role="alertdialog"], .kit-qs__dialog, .ic-shop, .ic-slot4-choice';
const CHOICE = '[role="tab"], [role="switch"], [role="radio"], [role="option"], [aria-pressed], [data-choice], input, select, .ic-shop__slot';
const LOCKED = ':disabled, [aria-disabled="true"], .is-locked, .is-poor';

function panels(doc: Document): Element[] {
  return [...doc.querySelectorAll(PANEL)].filter(node => !node.closest('[hidden], [aria-hidden="true"], dialog:not([open])'));
}

function control(event: Event): Element | null {
  const target = event.target as Element | null;
  return target?.closest?.(CONTROL) ?? target?.closest?.("label")?.control ?? null;
}

function action(node: Element): UiSound | null {
  if (node.closest(LOCKED)) return "ui-reject";
  // Pronunciation buttons and the audio sliders have their own feedback.
  if (node.matches('.ic-learn__speak, .ic-lpanel__listen, .ic-book__word, .ic-run-cards__card, .ic-setting input[type="range"]')) return null;
  const label = node.getAttribute("aria-label") || node.textContent?.trim() || "";
  if (node.matches(".kit-qs__close, .ic-lpanel__close, .ic-ime") || /^(back|close|return to|meditation hall)\b/i.test(label)) return "ui-back";
  if (node.matches(".ic-hud__card")) return "ui-panel-open";
  if (node.matches(".tt-row--lesson")) return "ui-confirm";
  if (node.matches(".tt-row") || node.matches(CHOICE)) return "ui-cursor-move";
  return "ui-confirm";
}

/** Observe before the router, then let the screen's own cue win the event. */
export function attachUiDelegate(win: Window, options: UiDelegateOptions) {
  const pending = new Map<number, UiSound | null>();
  const last = new Map<string, number>();
  let lastHover = -Infinity;
  let interacted = false;
  let disposed = false;

  function audible() {
    const levels = options.levels();
    return !disposed && interacted && levels && !levels.muted && levels.master > 0 && levels.ui > 0;
  }

  function emit(id: UiSound, hover = false) {
    if (!audible()) return;
    const now = win.performance.now();
    if (now - (last.get(id) ?? -Infinity) < 60 || (hover && now - lastHover < 120)) return;
    last.set(id, now);
    if (hover) {
      lastHover = now;
      options.hover?.(id, -20);
    } else options.play(id);
  }

  function defer(id: UiSound | null, resolve = () => id, hover = false) {
    if (!interacted || disposed || !options.levels()) return;
    const timer = win.setTimeout(() => {
      pending.delete(timer);
      const resolved = resolve();
      if (resolved) emit(resolved, hover);
    }, 0);
    pending.set(timer, id);
  }

  function claim(id?: string) {
    for (const timer of pending.keys()) win.clearTimeout(timer);
    pending.clear();
    if (id) last.set(id, win.performance.now());
  }

  function onSound(id: UiSound) {
    // Results counts independently of input. HUD notices bypass this wrapper.
    if ((id === "ui-panel-close" || id === "ui-panel-open") && [...pending.values()].includes("ui-back")) id = "ui-back";
    if (id !== "reward-tally-tick") claim();
    emit(id);
  }

  function menu(name: MenuSound) {
    if (!options.menu || !audible()) return;
    claim();
    options.menu(name);
  }

  function pointerDown(event: PointerEvent) {
    interacted = true;
    // Native disabled controls don't dispatch click.
    if (event.button === 0 && control(event)?.matches(":disabled")) defer("ui-reject");
  }

  function transition(node: Element | null, shortcut = false) {
    const fallback = node && action(node);
    const expanded = node?.getAttribute("aria-expanded");
    const before = panels(win.document);
    if (!node && !shortcut && !before.length) return;
    const setting = node?.matches(".ic-setting[data-setting]") && node.closest(".ic-settings");
    defer(fallback, () => {
      if (fallback === "ui-reject" || fallback === "ui-back") return fallback;
      const after = panels(win.document);
      if (setting && setting.querySelector("[data-choice]")) return "ui-panel-open";
      if (after.some(panel => !before.includes(panel)) ||
          (expanded === "false" && node?.getAttribute("aria-expanded") === "true")) return "ui-panel-open";
      if (fallback === "ui-cursor-move") return fallback;
      if (before.some(panel => !after.includes(panel)) ||
          (expanded === "true" && node?.getAttribute("aria-expanded") === "false")) return "ui-panel-close";
      return fallback;
    });
  }

  function click(event: MouseEvent) {
    if (event.button !== 0 || (options.mouseOnly && !event.detail)) return;
    if (event.detail) interacted = true;
    if (!interacted || !options.levels()) return;
    const node = control(event);
    if (options.menu && node?.matches(".ic-shop__item.is-poor")) return menu("insufficient");
    if (options.menu && node && !node.closest(LOCKED)) {
      if (node.matches(".pi-link:not([aria-current])")) {
        // Routed pages claim their own opening cue during the click. Only
        // play the tab fallback if the destination did not claim it.
        if (node.closest(".pi-nav")) return defer(null, () => { menu("main-tab"); return null; });
        return menu("main-tab");
      }
      if (node.matches(".ic-slot4-choice button")) return menu("equip");
      if (node.matches('[role=tab],.ic-loadout__filter')) return menu("sub-tab");
      if (node.matches(".ic-loadout__slot,.mode-name")) return menu("select");
    }
    // A speed pick replaces the match before deferred click feedback can run.
    if (node?.matches(".ic-pace__row")) onSound("ui-confirm");
    else transition(node);
  }

  function keyDown(event: KeyboardEvent) {
    interacted = true;
    if (isComposingKey(event) || event.altKey || event.ctrlKey || event.metaKey || !options.levels()) return;
    const key = event.code || event.key;
    if (options.menu && !event.repeat && win.document.activeElement?.closest(".ic-modes")) {
      if (key === "ArrowLeft" || key === "ArrowRight" || /^Digit[1-6]$/.test(key)) return menu("select");
      if (key === "ArrowUp" || key === "ArrowDown") return menu("sub-tab");
      if (key === "KeyV" && win.document.querySelector(".mode-preview:not([hidden])")) return menu("close");
      if (key === "KeyG" || key === "KeyR" || key === "KeyV") return menu("open");
    }
    // Never infer UI input from letters, Backspace, Space, or combat movement.
    // Native and routed button activation both come through click.
    if ((key === "Enter" || key === "NumpadEnter" || /^Digit[1-9]$/.test(key)) &&
        win.document.activeElement?.matches(".ic-pace__row")) {
      if (!event.repeat && (!key.startsWith("Digit") || win.document.querySelector(`.ic-pace__row[data-row="${Number(key.slice(5)) - 1}"]`))) onSound("ui-confirm");
    } else if (key === "F1" || key === "F2") {
      transition(null, true);
    } else if (key === "Escape") {
      if (!event.repeat && panels(win.document).some(p => !p.matches(".ic-realm, .ic-run-cards"))) defer("ui-back");
    } else if ((key === "Enter" || key === "NumpadEnter") && win.document.activeElement?.matches('[role="tab"]')) {
      defer("ui-cursor-move");
    } else if (key === "Tab" || key.startsWith("Arrow")) {
      const active = win.document.activeElement;
      const inPanel = active?.closest(PANEL);
      if (inPanel?.matches(".ic-realm, .ic-run-cards")) return;
      if (active?.matches('.ic-setting input[type="range"]') && (key === "ArrowLeft" || key === "ArrowRight")) return;
      defer("ui-cursor-move", () => {
        const next = win.document.activeElement;
        return (next !== active && next?.matches(CONTROL)) || (inPanel && event.defaultPrevented) ? "ui-cursor-move" : null;
      });
    }
  }

  function over(event: PointerEvent) {
    if (!interacted || event.pointerType === "touch") return;
    const item = control(event);
    if (options.menu && item?.closest(".pi-sheet,.ic-modes,.ic-run-cards") && !item.closest(LOCKED)) {
      if (!event.relatedTarget || !("nodeType" in event.relatedTarget) || !item.contains(event.relatedTarget as Node)) {
        if (audible()) options.menu("hover");
      }
      return;
    }
    if (!item?.matches('.ic-menu__item[data-tier="primary"]') || item.closest(LOCKED)) return;
    if (event.relatedTarget && "nodeType" in event.relatedTarget && item.contains(event.relatedTarget as Node)) return;
    defer("ui-cursor-move", undefined, true);
  }

  win.addEventListener("pointerdown", pointerDown, true);
  win.addEventListener("click", click, true);
  if (!options.mouseOnly) win.addEventListener("keydown", keyDown, true);
  if (options.hover || options.menu) win.addEventListener("pointerover", over, true);
  return {
    onSound, claim, menu,
    dispose() {
      disposed = true;
      claim();
      win.removeEventListener("pointerdown", pointerDown, true);
      win.removeEventListener("click", click, true);
      win.removeEventListener("keydown", keyDown, true);
      win.removeEventListener("pointerover", over, true);
    },
  };
}
