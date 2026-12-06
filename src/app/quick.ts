import { QuickSettings, defaultSoundRows, type QuickRow, type QuickSettingsOptions, type QuickValue } from "../kit/ui/quick-settings";
import { PALETTE } from "../ui/styles/palette";
import type { SettingsV1 } from "./storage";

export const KEYBOARD_CHOICES = [{ value: "off", label: "Off" }, { value: "cultivation", label: "Cultivation" }] as const;
export function settingsRows(): QuickRow[] {
  return [
    { kind: "heading", id: "graphics", label: "Graphics" },
    { kind: "choice", id: "quality", label: "Quality", icon: "gfx-quality", options: ["low", "medium", "high"].map(value => ({ value, label: value[0]!.toUpperCase() + value.slice(1) })) },
    { kind: "toggle", id: "reducedMotion", label: "Reduced motion", icon: "gfx-motion" },
    { kind: "heading", id: "learning", label: "Learning" },
    { kind: "toggle", id: "learnMeaning", label: "Always show Vietnamese meaning", icon: "learn-meaning" },
    { kind: "button", id: "resume", label: "Resume", action: "resume", primary: true },
    { kind: "button", id: "quit", label: "Quit to title", action: "quit" },
  ];
}
export function quickPatch(id: string, value: QuickValue): Partial<SettingsV1> {
  if (id === "quality" && ["low", "medium", "high"].includes(String(value))) return { quality: value as SettingsV1["quality"] };
  if (id === "reducedMotion" && typeof value === "boolean") return { motion: value ? "reduce" : "full" };
  if (id === "keyboard" && (value === "off" || value === "cultivation")) return { keySounds: value !== "off" };
  if ((id === "muted" || id === "learnMeaning") && typeof value === "boolean") return { [id]: value };
  if (["master", "music", "effects", "keyboardVolume", "voice", "ui"].includes(id) && typeof value === "number" && Number.isFinite(value)) return { [id]: Math.max(0, Math.min(100, value)) };
  return {};
}
export function createQuickSettings(options: QuickSettingsOptions): QuickSettings {
  const quick = new QuickSettings({ ...options, icons: {}, settingsRows: settingsRows(), soundRows: defaultSoundRows({ keyboardProfiles: KEYBOARD_CHOICES }), countdownMs: 1000 });
  for (const [key, value] of Object.entries({ bg: PALETTE.panelSolid, text: PALETTE.text, muted: PALETTE.muted, accent: PALETTE.shield })) quick.root.style.setProperty(`--kit-qs-${key}`, value);
  const bar = quick.root.querySelector<HTMLElement>(".kit-qs__bar")!;
  bar.dataset.keepout = "";
  bar.style.right = "calc(160px * var(--ui, 1))";
  return quick;
}
