import type { Soundscape } from "../audio/soundscape";
import { bindPaperStage } from "../ui/paper-stage";
import type { MenuSound } from "../audio/catalog";
import { createUiAudio, type SoundHooks } from "../audio/hooks";
import { attachUiDelegate } from "../audio/ui-delegate";
import { applySkin, type MotionWatch } from "../ui/skin";
import { applyTheme, resolveTheme } from "../ui/theme/tokens";
import { loadKey, type SettingsV1 } from "./storage";
import { saveSettings } from "./save";

export function interfaceSettings(doc: Document, read: () => SettingsV1, motion: MotionWatch,
  battle: () => SoundHooks | undefined = () => undefined, quality = () => read().quality, loops?: Soundscape,
  surface: "menu" | "study" = "menu") {
  const win = doc.defaultView!;
  const reduced = () => motion.reduced;
  const menuSound = createUiAudio(win, read(), read().keySounds, reduced, !!loops, surface);
  loops?.setLevels(read());
  const stage = bindPaperStage(doc, loops?.overlay ?? menuSound.screenAmbience, quality);
  const uiSound = () => battle() ?? menuSound;
  const cues = { "ui-cursor-move":"select", "ui-panel-open":"open", "ui-panel-close":"close",
    "ui-back":"close", "ui-confirm":"select" } as const;
  const uiAudio = attachUiDelegate(win, {
    levels: read,
    menu: name => uiSound().uiSound(name),
    play: id => {
      if (id in cues && !doc.querySelector(".ic-lpanel:not([hidden])")) uiSound().uiSound(cues[id as keyof typeof cues]);
      else uiSound().playUi(id);
    },
    hover: (id, gainDb) => uiSound().mixer.play(id, win.performance.now(), { gainDb }),
  });
  function readability() {
    doc.documentElement.dataset.wordContrast = read().highContrastWords ? "high" : "normal";
    doc.documentElement.dataset.keyHints = read().keyHints ? "on" : "off";
  }
  readability();
  let previousKeys = read().keymap;
  function apply(patch: Partial<SettingsV1>) {
    const settings = read();
    if (Object.keys(patch).length) uiAudio.menu("adjust");
    saveSettings(settings, undefined, patch, previousKeys);
    previousKeys = settings.keymap;
    if (patch.skin !== undefined) applyTheme(doc, resolveTheme(settings.skin, loadKey("save").value.path));
    if (patch.textScale !== undefined) applySkin(doc, settings.textScale);
    if (patch.motion !== undefined) motion.set(settings.motion);
    readability();
    stage.refresh();
    menuSound.setLevels(settings);
    loops?.setLevels(settings);
    if (patch.keySounds !== undefined) menuSound.setBusMuted("typing", !settings.keySounds);
    if (patch.pronunciation === false) battle()?.voice?.stop();
  }
  function values(quality: string) {
    const s = read();
    return { skin:s.skin, master:s.master, muted:s.muted, music:s.music, effects:s.effects,
      keyboardVolume:s.keyboardVolume, voice:s.voice, pronunciation:s.pronunciation, ui:s.ui, wordStyle:s.wordStyle,
      letterEffect:s.letterEffect, wordElement:s.wordElement, livingText:s.livingText, letterTattoo:s.letterTattoo, typingFx:s.typingFx,
      textScale:String(s.textScale), keyboard:s.keySounds ? "cultivation" : "off",
      quality, reducedMotion:reduced(), learnMeaning:s.learnMeaning };
  }
  const studySound = (action: "type" | "back" | "right" | "wrong") => {
    if (action === "type" || action === "back") return menuSound.studyKey(action === "back");
    uiAudio.claim();
    menuSound.playUi(action === "right" ? "ui-confirm" : "ui-reject");
  };
  function menuAction(name: MenuSound) {
    uiAudio.claim();
    uiSound().uiSound(name);
  }
  function leaveMenu() {
    stage.dispose();
    uiAudio.dispose();
    motion.dispose();
    const finish = () => {
      win.clearTimeout(timer);
      win.removeEventListener("pagehide", finish);
      menuSound.dispose();
    };
    const timer = win.setTimeout(finish, 450);
    win.addEventListener("pagehide", finish);
  }
  return { apply, uiAudio, values, studySound, menuAction, leaveMenu, preview(group: Parameters<typeof menuSound.preview>[0]) {
    uiAudio.claim();
    uiSound().preview(group);
  }, dispose() { stage.dispose(); uiAudio.dispose(); menuSound.dispose(); motion.dispose(); } };
}
