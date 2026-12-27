import { el, keyCap } from "./skin";
import { keyFor, type Keymap } from "./settings/model";
import type { KeyAction } from "../content/rules";

const navigationArt: Readonly<Record<string, string>> = {
  "pause-resume": "play", "pause-settings": "hud-settings", "pause-know-how": "skill-book",
  "pause-restart": "replay", "pause-quit-home": "home-gate", "state-lock": "lock",
  "tab-general": "hud-settings", "tab-typing": "keyboard", "tab-display-theme": "monitor",
  listen: "hud-sound", "tab-audio": "music", "tab-controls": "mouse-controls", "tab-accessibility": "accessibility",
};

export function menuIcon(doc: Document, name: string) {
  const icon = el(doc, "img", "ic-nav-icon");
  icon.alt = "";
  const base = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/";
  const art = navigationArt[name];
  icon.src = base + (art ? "settings-icons/crystal/" + art : "icons-xu04/64/" + name) + ".webp";
  return icon;
}

const legends = {
  review: ["enter Submit", "backspace Delete", "escape Close"],
  reviewPick: ["item-1 item-2 item-3 Choose", "escape Close"],
  shop: ["left right Item", "up down Slot", "enter Buy/place", "upgrade Upgrade", "sell Sell", "escape Close"],
  drawer: ["shop Keyboard shop"],
  pause: ["up down Select", "enter Open", "escape Resume"],
  confirm: ["enter Confirm", "escape Cancel"],
  help: ["escape Back"],
  rail: ["up down Tab", "right enter Open", "escape Close"],
  railBack: ["up down Tab", "right enter Open", "escape Back"],
  row: ["left right Change", "enter Choose", "escape Back"],
  list: ["up down Preview", "enter Select", "escape Cancel"],
  bind: ["Press a key", "escape Cancel"],
};
export function keyLegend(box: HTMLElement, mode: keyof typeof legends, map: Keymap) {
  box.dataset.mode = mode;
  box.replaceChildren();
  legends[mode].forEach((entry, i) => {
    const grouped = mode === "shop" || mode === "drawer" || mode === "review" || mode === "reviewPick";
    const group = grouped ? el(box.ownerDocument, "span", "") : box;
    if (i && !grouped) box.append(" · ");
    const words = entry.split(" ");
    while (["left", "right", "up", "down", "enter", "upgrade", "sell", "escape", "shop", "backspace", "item-1", "item-2", "item-3"].includes(words[0]!)) {
      const key = words.shift()!;
      const action = ["left", "right", "up", "down"].includes(key) ? "arrow-" + key : key;
      group.append(el(box.ownerDocument, "kbd", "", keyCap(keyFor(action as KeyAction, map))));
    }
    group.append(" " + words.join(" "));
    if (grouped) box.append(group);
  });
}
