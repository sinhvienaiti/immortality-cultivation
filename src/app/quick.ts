import { trackFocus } from "../ui/theme/art-css";
import { QuickSettings, type QuickPanel, type QuickIcons, type QuickRow, type QuickSettingsOptions, type QuickValue } from "../kit/ui/quick-settings";
import { LETTER_TATTOO_NAMES } from "../ui/letter-tattoo";
import { EFFECT_LABELS, type Tab } from "../ui/settings/rows";
import { mountShell, type GameOptions } from "../ui/settings/shell";
import { LETTER_EFFECT_NAMES } from "../ui/word-fx-effect";
import { WORD_STYLE_NAMES } from "../ui/word-style";
import { KITS, resolveTheme } from "../ui/theme/kits";
import { TEXT_SCALES, type SettingsV1 } from "./storage";

export const KEYBOARD_CHOICES = [{ value: "off", label: "Off" }, { value: "cultivation", label: "Cultivation" }] as const;

function isChoice<T extends string>(labels: Record<T, string>, value: QuickValue): value is T {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(labels, value);
}
type PickerOptions = Pick<QuickSettingsOptions, "getValues" | "onChange" | "context">;

export function mountTheme(host: HTMLElement, options: PickerOptions): void {
  const doc = host.ownerDocument;
  const locked = () => (typeof options.context === "function" ? options.context() : options.context) !== "title";
  const current = resolveTheme(options.getValues().theme as SettingsV1["theme"]);
  const group = doc.createElement("div");
  group.className = "ic-themes";
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-label", "Theme");
  group.setAttribute("aria-disabled", String(locked()));
  for (const kit of Object.values(KITS)) {
    const label = doc.createElement("label");
    const radio = doc.createElement("input");
    radio.type = "radio";
    label.dataset.tier = radio.dataset.tier = "quiet";
    radio.name = "ic-theme";
    radio.value = kit.id;
    radio.checked = current === kit.id;
    radio.disabled = locked() || !kit.available;
    radio.setAttribute("aria-disabled", String(radio.disabled));
    radio.setAttribute("aria-label", kit.label);
    // Native radios own arrows and Space, including skipping disabled cards.
    radio.onclick = event => {
      if (locked() || !kit.available) event.preventDefault();
      else options.onChange("theme", kit.id);
    };
    radio.onkeydown = event => {
      if (event.key === "Enter") {
        event.preventDefault();
        radio.click();
      }
    };
    const preview = doc.createElement("span");
    preview.className = "ic-theme-preview";
    preview.setAttribute("aria-hidden", "true");
    if (kit.available) {
      preview.style.backgroundImage = 'url("' + kit.pieces.plaque!.url + '"),url("' + kit.pieces.panel!.url + '")';
    } else preview.textContent = kit.id === "moon" ? "B" : "C";
    const note = doc.createElement("span");
    note.textContent = kit.available ? "Default" : "Coming soon";
    label.append(radio, preview, kit.label, note);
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
  if (id === "theme" && typeof value === "string" && Object.hasOwn(KITS, value)) {
    const kit = KITS[value as SettingsV1["theme"]];
    return kit.available ? { theme: kit.id } : {};
  }
  if (id === "wordStyle" && isChoice(WORD_STYLE_NAMES, value)) return { wordStyle: value };
  if (id === "letterEffect" && isChoice(LETTER_EFFECT_NAMES, value)) return { letterEffect: value };
  if (id === "letterTattoo" && isChoice(LETTER_TATTOO_NAMES, value)) return { letterTattoo: value };
  if (id === "typingFx" && isChoice(EFFECT_LABELS, value)) return { typingFx: value };
  if (id === "textScale") {
    const textScale = TEXT_SCALES.find(scale => String(scale) === value);
    return textScale === undefined ? {} : { textScale };
  }
  if (id === "quality" && ["low", "medium", "high"].includes(String(value))) return { quality: value as SettingsV1["quality"] };
  if (id === "motion" && (value === "system" || value === "reduce" || value === "full")) return { motion: value };
  if (id === "keyboard" && (value === "off" || value === "cultivation")) return { keySounds: value !== "off" };
  if ((id === "muted" || id === "learnMeaning" || id === "highContrastWords" || id === "keyHints") && typeof value === "boolean") return { [id]: value };
  if (["master", "music", "effects", "keyboardVolume", "voice", "ui"].includes(id) && typeof value === "number" && Number.isFinite(value)) return { [id]: Math.max(0, Math.min(100, value)) };
  return {};
}
/** xa136: xm73 direction A (jade medallion) for the corner buttons; the row icons stay empty until they have art. */
// `?.`: node scripts import this module without Vite's import.meta.env.
export const QUICK_ICON_BASE = `${import.meta.env?.BASE_URL ?? "/"}assets/immortality-cultivation/ui/settings-icons/`;
export function quickIcons(): QuickIcons {
  return {
    "hud-settings": QUICK_ICON_BASE + "hud-settings.webp",
    "hud-sound": QUICK_ICON_BASE + "hud-sound.webp",
    "hud-sound-muted": QUICK_ICON_BASE + "hud-sound-muted.webp",
  };
}
export function createQuickSettings(options: GameOptions) {
  let last: Tab = "general";
  let shell: ReturnType<typeof mountShell> | undefined;
  let fromPause = false;
  class GameSettings extends QuickSettings {
    openFromPause() {
      fromPause = true;
      this.open("settings");
    }
    override open(panel: QuickPanel) {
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
    shell = mountShell(host, options, last, fromPause, box=>mountTheme(box,{
      ...options, onChange(id, value) { options.onChange(id,value); quick.refresh(); },
    }),
      ()=>quick.refresh(), ()=>quick.close({resume:false}));
    return () => {
      last = shell!.tab;
      shell!.dispose();
      shell = undefined;
    };
  };
  const quick: GameSettings = new GameSettings({ ...options, icons:quickIcons(), settingsRows:settingsRows(mount), soundRows:[], countdownMs:()=>quick.context === "title" ? 0 : 1000 });
  for (const [key, value] of Object.entries({ bg: "var(--th-bg-panel-solid)", text: "var(--th-text)", muted: "var(--th-text-muted)", accent: "var(--th-accent)",
    "title-font": "var(--th-font-display)" })) quick.root.style.setProperty(`--kit-qs-${key}`, value);
  const panel = quick.root.querySelector<HTMLElement>('.kit-qs__dialog[data-panel="settings"] .kit-qs__panel')!;
  panel.dataset.themeArt = "panel";
  trackFocus(panel);
  const close = panel.querySelector<HTMLButtonElement>(".kit-qs__close")!;
  close.dataset.tier = "primary";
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
