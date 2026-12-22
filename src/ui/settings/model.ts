import { bindable, bindingsFor, primaryCode } from "../../app/input-router";
import { KEYS, SHOP_MODE, type KeyAction } from "../../content/rules";
import { keyCap } from "../skin";

/** Command actions the player may remap (letters never, canon §5.1), in table order, once each. */
export const REMAPPABLE: readonly KeyAction[] = KEYS.map((binding) => binding.action).filter((action, k, all) => all.indexOf(action) === k);

export const ACTION_LABELS: Readonly<Record<KeyAction, string>> = {
  ultimate: "Release ultimate",
  backspace: "Delete letter",
  escape: "Unlock, close, pause",
  enter: "Start wave, submit",
  "item-1": "Item 1",
  "item-2": "Item 2",
  "item-3": "Item 3",
  shop: "Shop mode",
  "arrow-up": "Move up",
  "arrow-down": "Move down",
  "arrow-left": "Move left",
  "arrow-right": "Move right",
  upgrade: "Upgrade mechanism",
  sell: "Sell mechanism",
};

export { bindable };

export function keyFor(action: KeyAction, keymap: Readonly<Record<string, string>>): string {
  return primaryCode(bindingsFor(keymap), action);
}

const RESET_HINT = "Press again to reset all keys";


export type Keymap = Readonly<Record<string, string>>;
export class ControlsModel {
  keyCursor = 0;
  remapping = false;
  hint = "";
  private resetUntil = -1;
  constructor(private readonly settings: () => {keymap: Keymap}, private readonly save: (map: Keymap) => void) {}

  /** A key press while remapping: its event.code (true when it was used). */
  bindKey(code: string): boolean {
    if (!this.remapping) return false;
    if (code === "Escape") {
      this.remapping = false;
      this.hint = "";
      return true;
    }
    if (!bindable(code)) {
      this.hint = code.startsWith("Key") ? "Letters are for typing: choose another key" : "Key unavailable: choose another";
      return true;
    }
    const action = REMAPPABLE[this.keyCursor]!;
    const current = this.settings().keymap;
    const bindings = bindingsFor(current);
    const oldCode = primaryCode(bindings, action);
    const other = bindings.get(code);
    const keymap = { ...current };
    // Preserve implicit swaps from old saves even if the original override changes.
    for (const [key, owner] of bindings) {
      if (!KEYS.some(binding => binding.action === owner && binding.code === key)) keymap[owner] = key;
    }
    keymap[action] = code;
    if (other && other !== action) keymap[other] = oldCode;
    this.save(keymap);
    this.remapping = false;
    this.hint = ACTION_LABELS[action] + ": " + keyCap(code);
    if (other && other !== action) this.hint += " · " + ACTION_LABELS[other] + " moved to " + keyCap(oldCode);
    return true;
  }

  handleAction(action: KeyAction, now: number): boolean {
    const count = REMAPPABLE.length + 1;
    if (action === "enter" && this.keyCursor === REMAPPABLE.length) {
      this.remapping = false;
      if (this.resetUntil >= 0 && now <= this.resetUntil) {
        this.resetUntil = -1;
        this.save({});
        this.hint = "Keys reset to defaults";
      } else {
        this.resetUntil = now + SHOP_MODE.confirmMs;
        this.hint = RESET_HINT;
      }
      return true;
    }
    this.resetUntil = -1;
    if (this.hint === RESET_HINT) this.hint = "";
    switch (action) {
      case "arrow-up":
        this.keyCursor = (this.keyCursor + count - 1) % count;
        return true;
      case "arrow-down":
        this.keyCursor = (this.keyCursor + 1) % count;
        return true;
      case "enter":
        if (REMAPPABLE[this.keyCursor] === "escape") {
          this.remapping = false;
          this.hint = "Escape cannot be changed";
          return true;
        }
        this.remapping = true;
        this.hint = "Press a new key for " + ACTION_LABELS[REMAPPABLE[this.keyCursor]!] + " (Esc: cancel)";
        return true;
      case "escape":
        this.remapping = false;
        this.hint = "";
        return true;
      default:
        return true;
    }
  }

}
