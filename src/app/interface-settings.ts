import { createUiAudio, type SoundHooks } from "../audio/hooks";
import { attachUiDelegate } from "../audio/ui-delegate";
import { stopSpeech } from "../kit/speech/speech";
import { applySkin, type MotionWatch } from "../ui/skin";
import { applyTheme, resolveTheme } from "../ui/theme/tokens";
import { loadKey, type SettingsV1 } from "./storage";
import { saveSettings } from "./save";

export function interfaceSettings(doc: Document, read: () => SettingsV1, motion: MotionWatch,
  battle: () => SoundHooks | undefined = () => undefined) {
  const win = doc.defaultView!;
  const reduced = () => motion.reduced;
  const menuSound = createUiAudio(win, read(), read().keySounds, reduced);
  const uiSound = () => battle() ?? menuSound;
  const uiAudio = attachUiDelegate(win, {
    levels: read,
    play: id => uiSound().playUi(id),
    hover: (id, gainDb) => uiSound().mixer.play(id, win.performance.now(), { gainDb }),
  });
  function readability() {
    doc.documentElement.dataset.wordContrast = read().highContrastWords ? "high" : "normal";
    doc.documentElement.dataset.keyHints = read().keyHints ? "on" : "off";
  }
  readability();
  function apply(patch: Partial<SettingsV1>) {
    const settings = read();
    saveSettings(settings);
    if (patch.skin !== undefined) applyTheme(doc, resolveTheme(settings.skin, loadKey("save").value.path));
    if (patch.textScale !== undefined) applySkin(doc, settings.textScale);
    if (patch.motion !== undefined) motion.set(settings.motion);
    readability();
    menuSound.setLevels(settings);
    if (patch.keySounds !== undefined) menuSound.setBusMuted("typing", !settings.keySounds);
    if (patch.master !== undefined || patch.voice !== undefined || patch.muted !== undefined) stopSpeech();
  }
  function values(quality: string) {
    const s = read();
    return { skin:s.skin, master:s.master, muted:s.muted, music:s.music, effects:s.effects,
      keyboardVolume:s.keyboardVolume, voice:s.voice, ui:s.ui, wordStyle:s.wordStyle,
      letterEffect:s.letterEffect, livingText:s.livingText, letterTattoo:s.letterTattoo, typingFx:s.typingFx,
      textScale:String(s.textScale), keyboard:s.keySounds ? "cultivation" : "off",
      quality, reducedMotion:reduced(), learnMeaning:s.learnMeaning };
  }
  return { apply, uiAudio, values, preview(group: Parameters<typeof menuSound.preview>[0]) {
    uiAudio.claim();
    uiSound().preview(group);
  }, dispose() { uiAudio.dispose(); menuSound.dispose(); motion.dispose(); } };
}
