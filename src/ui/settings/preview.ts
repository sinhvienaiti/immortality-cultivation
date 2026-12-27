import { createWordFlight } from "../word-flight";
import { createWordPreview, installWordStyles } from "../word-style";
import { LETTER_EFFECT_MODULES } from "../word-fx-effect";
import { motionReduced } from "../skin";
import type { SettingsV1, LetterEffectSetting } from "../../app/storage";

export function wordPreview(veil: HTMLElement, initial: SettingsV1, onLetterDeparture?: (effect: LetterEffectSetting) => void) {
  const doc = veil.ownerDocument;
  installWordStyles(doc);
  const now = () => performance.now();
  let current = initial;
  let previewEffect: LetterEffectSetting = "fly-up", previewId = 0, raf = 0;
  let previewStart = 0, previewTyped = 0;
  const previewFlight = createWordFlight(veil, () => "full", () => previewEffect, () => current.wordStyle, onLetterDeparture, () => current.letterTattoo);
  const stopPreview = (): void => {
    if (raf) doc.defaultView!.cancelAnimationFrame(raf);
    raf = 0;
    previewFlight.cancel("preview",previewId,0); previewFlight.paint(now(),true,()=>[]);
  };
  const animatePreview = (word: HTMLElement, effect: LetterEffectSetting, retain: boolean): void => {
    stopPreview(); previewEffect = effect; previewStart = now(); previewTyped = 0; previewId += 1;
    const frame = (): void => {
      if (!word.isConnected) { stopPreview(); return; }
      const at = now(), letters = [...word.children] as HTMLElement[];
      while (previewTyped < letters.length && at - previewStart >= previewTyped * 110) {
        const i = previewTyped++;
        previewFlight.capture({key:"preview",seat:0,generation:previewId,actionId:i,letterIndex:i,text:"blade"[i]!,direction:"attack"},word,[letters[i]!],at,motionReduced(doc.documentElement));
        if (!retain) letters[i]!.style.visibility = "hidden";
      }
      previewFlight.paint(at,motionReduced(doc.documentElement),()=>[]);
      if (at - previewStart < Math.max(1200, (letters.length - 1) * 110 + LETTER_EFFECT_MODULES[effect].duration + 80)) raf = doc.defaultView!.requestAnimationFrame(frame);
      else { letters.forEach(letter => {letter.style.visibility="visible";}); stopPreview(); }
    };
    raf = doc.defaultView!.requestAnimationFrame(frame);
  };


  return {
    show(card: HTMLElement, settings: SettingsV1, retain = false) {
      current = settings;
      const word = createWordPreview(doc, current.wordStyle, current.letterTattoo);
      card.append(word);
      if (!motionReduced(doc.documentElement) && current.motion !== "reduce") animatePreview(word, current.letterEffect, retain);
    },
    stop: stopPreview,
    dispose() { stopPreview(); previewFlight.dispose(); },
  };
}
