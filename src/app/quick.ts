import { isComposingKey } from "../kit/input";
import { paperKey, paperSheet } from "../ui/paper-ink";
import { trackFocus } from "../ui/theme/art-css";
import { QuickSettings, type QuickPanel, type QuickIcons, type QuickRow, type QuickSettingsOptions, type QuickValue } from "../kit/ui/quick-settings";
import { LETTER_TATTOO_NAMES } from "../ui/letter-tattoo";
import { LIVING_TEXT_OPTIONS } from "../ui/living-text";
import { EFFECT_LABELS, ELEMENT_LABELS, QUALITY_LABELS, type Tab } from "../ui/settings/rows";
import { mountShell, type GameOptions } from "../ui/settings/shell";
import { LETTER_EFFECT_NAMES } from "../ui/word-fx-effect";
import { WORD_STYLE_NAMES } from "../ui/word-style";
import { KITS, SKINS, isSkinChoice } from "../ui/theme/kits";
import { TEXT_SCALES, type SettingsV1 } from "./storage";

export const KEYBOARD_CHOICES = [{ value: "off", label: "Off" }, { value: "cultivation", label: "Cultivation" }] as const;

function isChoice<T extends string>(labels: Record<T, string>, value: QuickValue): value is T {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(labels, value);
}
type PickerOptions = Pick<QuickSettingsOptions, "getValues" | "onChange" | "context">;

export function mountTheme(host: HTMLElement, options: PickerOptions): void {
  const doc = host.ownerDocument;
  const locked = () => (typeof options.context === "function" ? options.context() : options.context) !== "title";
  const current = options.getValues().skin ?? "path";
  const group = doc.createElement("div");
  group.className = "ic-themes";
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-label", "Interface style");
  group.setAttribute("aria-disabled", String(locked()));
  for (const id of ["path", ...SKINS] as const) {
    const name = id === "path" ? "Follow my path" : KITS[id].label;
    const label = doc.createElement("label");
    const radio = doc.createElement("input");
    radio.type = "radio";
    label.dataset.tier = radio.dataset.tier = "quiet";
    radio.name = "ic-theme";
    radio.value = id;
    radio.checked = current === id;
    radio.disabled = locked();
    radio.setAttribute("aria-disabled", String(radio.disabled));
    radio.setAttribute("aria-label", name);
    // The settings shell owns Enter and vertical focus. Native radios own left/right and Space.
    radio.onclick = event => {
      if (locked()) event.preventDefault();
      else options.onChange("skin", id);
    };
    const preview = doc.createElement("span");
    preview.className = "ic-theme-preview";
    preview.setAttribute("aria-hidden", "true");
    if (id !== "path") preview.style.background = KITS[id].tokens.chinh;
    else label.className = "ic-follow-path";
    label.classList.add("pi-control", "cg-choice");
    label.append(radio, name);
    if (id !== "path") label.append(preview);
    group.append(label);
  }
  host.append(group);
  if (locked()) {
    const hint = doc.createElement("div");
    hint.textContent = "Change on the home screen";
    host.append(hint);
  }
}

export function settingsRows(mount: (host: HTMLElement) => void): QuickRow[] {
  return [{ kind:"slot", id:"shell", mount }];
}
export function quickPatch(id: string, value: QuickValue): Partial<SettingsV1> {
  if (id === "hud" && (value === "full" || value === "minimal")) return { hud:value };
  if (id === "damageNumbers" && (value === "off" || value === "simple" || value === "full")) return { damageNumbers:value };
  if (id === "skin" && isSkinChoice(value)) return { skin:value };
  if (id === "wordStyle" && isChoice(WORD_STYLE_NAMES, value)) return { wordStyle: value };
  if (id === "letterEffect" && isChoice(LETTER_EFFECT_NAMES, value)) return { letterEffect: value };
  if (id === "wordElement" && isChoice(ELEMENT_LABELS, value)) return { wordElement: value };
  if (id === "livingText" && isChoice(LIVING_TEXT_OPTIONS, value)) return { livingText: value };
  if (id === "letterTattoo" && isChoice(LETTER_TATTOO_NAMES, value)) return { letterTattoo: value };
  if (id === "typingFx" && isChoice(EFFECT_LABELS, value)) return { typingFx: value };
  if (id === "textScale") {
    const textScale = TEXT_SCALES.find(scale => String(scale) === value);
    return textScale === undefined ? {} : { textScale };
  }
  if (id === "quality" && isChoice(QUALITY_LABELS, value)) return { quality: value };
  if (id === "motion" && (value === "system" || value === "reduce" || value === "full")) return { motion: value };
  if (id === "keyboard" && (value === "off" || value === "cultivation")) return { keySounds: value !== "off" };
  if ((id === "muted" || id === "pronunciation" || id === "learnMeaning" || id === "highContrastWords" || id === "keyHints") && typeof value === "boolean") return { [id]: value };
  if (["master", "music", "effects", "keyboardVolume", "voice", "ui"].includes(id) && typeof value === "number" && Number.isFinite(value)) return { [id]: Math.max(0, Math.min(100, value)) };
  return {};
}
/** xa136: xm73 direction A (jade medallion) for the corner buttons; the row icons stay empty until they have art. */
// `?.`: node scripts import this module without Vite's import.meta.env.
export const QUICK_ICON_BASE = `${import.meta.env?.BASE_URL ?? "/"}assets/immortality-cultivation/ui/settings-icons/crystal/`;
export function quickIcons(): QuickIcons {
  return {
    "hud-settings": QUICK_ICON_BASE + "hud-settings.webp",
    "hud-sound": QUICK_ICON_BASE + "hud-sound.webp",
    "hud-sound-muted": QUICK_ICON_BASE + "hud-sound-muted.webp",
  };
}
export function createQuickSettings(options: GameOptions & { blocked?: () => boolean; paused?: () => boolean }) {
  let last: Tab = "general";
  let shell: ReturnType<typeof mountShell> | undefined;
  let fromPause = false;
  // The kit listens on window before the shell can reject a composing Escape.
  const win = (options.host?.ownerDocument ?? document).defaultView!;
  function guard(event: KeyboardEvent) {
    const shortcut = event.key === "F1" || event.key === "F2" || (quick.isOpen && event.key === "Escape");
    if ((shortcut && (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented)) ||
        ((shortcut || quick.isOpen) && isComposingKey(event))) event.stopImmediatePropagation();
  }
  class GameSettings extends QuickSettings {
    override destroy() {
      win.removeEventListener("keydown", guard, true);
      super.destroy();
    }
    openFromPause() {
      fromPause = true;
      this.open("settings");
    }
    override open(panel: QuickPanel) {
      if (!this.isOpen && options.blocked?.()) return;
      if (!this.isOpen && options.paused?.()) fromPause = true;
      if (panel === "sound") {
        last = "audio";
        shell?.select(last);
      }
      super.open("settings");
    }
    override toggle(panel: QuickPanel) {
      if (this.isOpen && (panel === "settings" || shell?.tab === "audio")) this.dismiss();
      else this.open(panel);
    }
    dismiss(resume = true) {
      fromPause = false;
      super.close({resume});
    }
    override close(opts?: {resume?: boolean}) {
      if (opts) return this.dismiss(opts.resume);
      if (shell?.back()) return;
      const back = fromPause;
      this.dismiss(!back);
      if (back) options.onBack?.();
    }
  }
  const mount = (host: HTMLElement) => {
    paper.open();
    shell = mountShell(host, options, last, fromPause, box=>mountTheme(box,options),
      ()=>quick.refresh(), ()=>quick.close({resume:false}));
    return () => {
      last = shell!.tab;
      paper.close();
      shell!.dispose();
      shell = undefined;
    };
  };
  win.addEventListener("keydown", guard, true);
  const quick: GameSettings = new GameSettings({ ...options, icons:quickIcons(), settingsRows:settingsRows(mount), soundRows:[], countdownMs: () => 0 });
  for (const [key, value] of Object.entries({ bg: "var(--th-bg-panel-solid)", text: "var(--th-text)", muted: "var(--th-text-muted)", accent: "var(--th-accent)",
    "title-font": "var(--th-font-display)" })) quick.root.style.setProperty(`--kit-qs-${key}`, value);
  const panel = quick.root.querySelector<HTMLElement>('.kit-qs__dialog[data-panel="settings"] .kit-qs__panel')!;
  const dialog = panel.parentElement!;
  const paper = paperSheet(dialog, "settings", options.route);
  dialog.addEventListener("keydown", event => {
    if (!dialog.querySelector("[data-target=true]") && paperKey(dialog, event)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
  panel.dataset.themeArt = "panel";
  trackFocus(panel);
  const close = panel.querySelector<HTMLButtonElement>(".kit-qs__close")!;
  close.dataset.tier = "primary";
  close.classList.add("pi-control", "cg-close");
  close.removeAttribute("title");
  // Keep the visual header position and let the kit trap follow actual DOM order.
  panel.append(close);
  panel.parentElement!.addEventListener("click", event=>{
    const target = event.target as HTMLElement;
    if (target.closest(".kit-qs__close,.kit-qs__backdrop")) {
      event.stopPropagation();
      quick.dismiss();
    }
  },true);
  const bar = quick.root.querySelector<HTMLElement>(".kit-qs__bar")!;
  bar.dataset.keepout = "";
  bar.style.right = "calc(160px * var(--ui, 1))";
  return quick;
}
